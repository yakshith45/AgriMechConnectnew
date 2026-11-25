const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const AI_VERIFIER_URL = (process.env.AI_VERIFIER_URL || "http://127.0.0.1:8001").replace(/\/+$/, "");
const AI_VERIFIER_TIMEOUT_MS = Math.max(2000, Number(process.env.AI_VERIFIER_TIMEOUT_MS) || 25000);
const CLIP_MODEL_NAME = process.env.CLIP_MODEL_NAME || "openai/clip-vit-large-patch14";

const VERIFICATION_MESSAGES = {
    approved: "Your agricultural machinery listing has been verified successfully.",
    rejected: "This product is not related to agriculture. Only agricultural machinery and farming equipment are allowed.",
    manual_review: "Your listing requires admin verification before publication.",
    pending_review: "Your listing requires admin verification before publication.",
    missing_image: "Product image is required. Upload a genuine agricultural machinery photo before listing."
};

function extractListingImages(payload = {}) {
    const unique = [];
    const pushIfValid = value => {
        if (typeof value !== "string") return;
        const trimmed = value.trim();
        if (!trimmed || unique.includes(trimmed)) return;
        unique.push(trimmed);
    };

    pushIfValid(payload.image_url);
    if (Array.isArray(payload.images)) {
        for (const img of payload.images) {
            pushIfValid(img);
            if (unique.length >= 5) break;
        }
    }
    return unique;
}

function computeRawInputSha256(imageStr) {
    if (!imageStr || typeof imageStr !== "string") return null;
    const trimmed = imageStr.trim();
    if (trimmed.startsWith("data:image/") && trimmed.includes(";base64,")) {
        const [, b64] = trimmed.split(";base64,", 2);
        try {
            return crypto.createHash("sha256").update(Buffer.from(b64, "base64")).digest("hex");
        } catch {
            return crypto.createHash("sha256").update(trimmed).digest("hex");
        }
    }
    if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://") && trimmed.length < 512) {
        const rel = trimmed.replace(/^\/+/, "").replace(/\\/g, "/");
        if (!rel.includes("..")) {
            const candidateRoots = [
                path.resolve(__dirname, "../../frontend"),
                path.resolve(__dirname, "../../smartfarm/public")
            ];
            for (const root of candidateRoots) {
                const resolved = path.resolve(root, rel);
                if (resolved.startsWith(root + path.sep) && fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
                    try {
                        return crypto.createHash("sha256").update(fs.readFileSync(resolved)).digest("hex");
                    } catch {
                        // ignore file read fallback
                    }
                }
            }
        }
    }
    return crypto.createHash("sha256").update(trimmed).digest("hex");
}

function userMessageForStatus(status) {
    if (status === "approved") return VERIFICATION_MESSAGES.approved;
    if (status === "rejected") return VERIFICATION_MESSAGES.rejected;
    if (status === "missing_image") return VERIFICATION_MESSAGES.missing_image;
    return VERIFICATION_MESSAGES.manual_review;
}

async function callClipService(payload, { timeoutMs = AI_VERIFIER_TIMEOUT_MS, verifierUrl = AI_VERIFIER_URL } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
        const response = await fetch(`${verifierUrl}/verify-listing`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
            signal: controller.signal
        });

        const body = await response.json().catch(() => null);
        if (!response.ok || !body || !body.status) {
            const detail = body?.detail || body?.message || `HTTP ${response.status}`;
            throw new Error(`AI verifier returned invalid response: ${detail}`);
        }
        return { available: true, result: body };
    } catch (error) {
        const isTimeout = error?.name === "AbortError";
        return {
            available: false,
            timedOut: isTimeout,
            error: isTimeout
                ? `AI verification timed out after ${timeoutMs}ms.`
                : `AI verification service unreachable: ${error?.message || "Connection error"}`
        };
    } finally {
        clearTimeout(timer);
    }
}

async function checkDuplicateImageHashes(pool, imageHashes, { ownerId, listingId = null } = {}) {
    const shaList = (imageHashes || []).map(h => h?.sha256).filter(Boolean);
    const dhashList = (imageHashes || []).map(h => h?.dhash).filter(Boolean);
    if (!shaList.length && !dhashList.length) return null;

    try {
        const result = await pool.query(
            `SELECT mv.machinery_id, mv.verification_status, mv.ai_detected_category, m.owner_id
             FROM machinery_verifications mv
             LEFT JOIN machinery m ON m.id = mv.machinery_id
             WHERE (
                 (COALESCE(array_length($1::TEXT[], 1), 0) > 0 AND mv.image_sha256 = ANY($1::TEXT[]))
                 OR (COALESCE(array_length($2::TEXT[], 1), 0) > 0 AND mv.image_dhash = ANY($2::TEXT[]))
             )
               AND ($3::INT IS NULL OR mv.machinery_id IS DISTINCT FROM $3::INT)
             ORDER BY mv.created_at DESC
             LIMIT 5`,
            [shaList, dhashList, listingId ? Number(listingId) : null]
        );
        if (!result.rows?.length) return null;

        const priorRejected = result.rows.find(r => r.verification_status === "rejected");
        if (priorRejected) {
            return {
                conflictType: "previously_rejected",
                matchedListingId: priorRejected.machinery_id,
                reason: `Duplicate image matches a previously rejected non-agricultural listing (#${priorRejected.machinery_id}).`
            };
        }

        const otherOwnerMatch = result.rows.find(
            r => r.owner_id != null && ownerId != null && Number(r.owner_id) !== Number(ownerId)
        );
        if (otherOwnerMatch) {
            return {
                conflictType: "other_owner_duplicate",
                matchedListingId: otherOwnerMatch.machinery_id,
                reason: `Duplicate image detected matching another owner's existing listing (#${otherOwnerMatch.machinery_id}). Sent for Admin ownership verification.`
            };
        }
    } catch (error) {
        // Do not crash listing workflow if verification log lookup is unavailable in unit mocks
        if (!String(error?.message || "").includes("Unexpected test query")) {
            console.warn("Duplicate image hash check skipped:", error.message);
        }
    }
    return null;
}

async function verifyListingWithAI(
    pool,
    {
        ownerId = null,
        listingId = null,
        name,
        type,
        brand = "",
        model = "",
        description = "",
        image_url = null,
        images = []
    },
    options = {}
) {
    const uploadedImages = extractListingImages({ image_url, images });
    if (!uploadedImages.length) {
        return {
            status: "missing_image",
            adminActive: false,
            confidence: 0,
            detectedCategory: "missing image",
            reason: VERIFICATION_MESSAGES.missing_image,
            userMessage: VERIFICATION_MESSAGES.missing_image,
            model: CLIP_MODEL_NAME,
            inferenceMs: 0,
            scores: {},
            imageHashes: [],
            primarySha256: null,
            primaryDhash: null,
            serviceAvailable: true
        };
    }

    const fallbackHashes = uploadedImages.map(img => ({
        sha256: computeRawInputSha256(img),
        dhash: null
    }));

    const aiResponse = await callClipService(
        {
            title: String(name || "").trim(),
            description: String(description || "").trim(),
            selected_category: String(type || "Other Machinery").trim(),
            brand: String(brand || "").trim(),
            model: String(model || "").trim(),
            image_data: uploadedImages[0],
            images: uploadedImages
        },
        options
    );

    if (!aiResponse.available) {
        await checkDuplicateImageHashes(pool, fallbackHashes, { ownerId, listingId });
        return {
            status: "manual_review",
            adminActive: false,
            confidence: 0,
            detectedCategory: "Pending AI Verification",
            reason: `${aiResponse.error} Sent to Admin review queue for manual verification.`,
            userMessage: VERIFICATION_MESSAGES.manual_review,
            model: CLIP_MODEL_NAME,
            inferenceMs: 0,
            scores: { fallback: true, error: aiResponse.error },
            imageHashes: fallbackHashes,
            primarySha256: fallbackHashes[0]?.sha256 || null,
            primaryDhash: null,
            serviceAvailable: false
        };
    }

    const ai = aiResponse.result;
    let status = ["approved", "rejected", "manual_review"].includes(ai.status)
        ? ai.status
        : "manual_review";
    let confidence = Number.isFinite(Number(ai.confidence)) ? Number(ai.confidence) : 0;
    let detectedCategory = String(ai.detected_category || type || "Uncertain");
    let reason = String(ai.reason || "AI verification completed.");
    const imageHashes = Array.isArray(ai.image_hashes) && ai.image_hashes.length
        ? ai.image_hashes
        : fallbackHashes;

    // Cross-check image hashes against previously rejected or other-owner listings
    const dupConflict = await checkDuplicateImageHashes(pool, imageHashes, { ownerId, listingId });
    if (dupConflict) {
        if (dupConflict.conflictType === "previously_rejected" && status !== "rejected") {
            status = "rejected";
            confidence = Math.max(confidence, 0.92);
            reason = dupConflict.reason;
        } else if (dupConflict.conflictType === "other_owner_duplicate" && status === "approved") {
            status = "manual_review";
            reason = dupConflict.reason;
        }
    }

    return {
        status,
        adminActive: status === "approved",
        confidence,
        detectedCategory,
        reason,
        userMessage: userMessageForStatus(status),
        model: String(ai.model || CLIP_MODEL_NAME),
        inferenceMs: Number(ai.inference_ms) || 0,
        scores: {
            ...(ai.scores || {}),
            duplicate_within_upload: Boolean(ai.duplicate_within_upload),
            duplicate_db_conflict: dupConflict ? dupConflict.conflictType : null
        },
        imageHashes,
        primarySha256: imageHashes[0]?.sha256 || fallbackHashes[0]?.sha256 || null,
        primaryDhash: imageHashes[0]?.dhash || null,
        serviceAvailable: true
    };
}

async function recordVerificationAudit(pool, {
    machineryId,
    ownerId,
    imageUrl,
    listingName,
    selectedCategory,
    verification
}) {
    if (!machineryId) return;
    try {
        await pool.query(
            `INSERT INTO machinery_verifications
                (machinery_id, owner_id, image_url, listing_name, selected_category,
                 verification_status, confidence, ai_detected_category, reason,
                 model_name, raw_scores, image_sha256, image_dhash)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::JSONB, $12, $13)`,
            [
                Number(machineryId),
                ownerId != null ? Number(ownerId) : null,
                imageUrl || null,
                String(listingName || "").slice(0, 200),
                String(selectedCategory || "").slice(0, 100),
                verification.status,
                verification.confidence,
                String(verification.detectedCategory || "").slice(0, 120),
                String(verification.reason || ""),
                verification.model || CLIP_MODEL_NAME,
                JSON.stringify(verification.scores || {}),
                verification.primarySha256 || null,
                verification.primaryDhash || null
            ]
        );
    } catch (error) {
        if (!String(error?.message || "").includes("Unexpected test query")) {
            console.warn("Could not store machinery_verifications audit record:", error.message);
        }
    }
}

async function checkAiVerifierHealth({ timeoutMs = 3000, verifierUrl = AI_VERIFIER_URL } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(`${verifierUrl}/health`, { signal: controller.signal });
        const data = await res.json().catch(() => null);
        return {
            online: Boolean(res.ok && data?.loaded),
            status: res.ok ? (data?.status || "ok") : "degraded",
            model: data?.model || CLIP_MODEL_NAME,
            device: data?.device || "cpu"
        };
    } catch (error) {
        return {
            online: false,
            status: "offline",
            model: CLIP_MODEL_NAME,
            error: error?.message || "Unreachable"
        };
    } finally {
        clearTimeout(timer);
    }
}

module.exports = {
    AI_VERIFIER_URL,
    AI_VERIFIER_TIMEOUT_MS,
    CLIP_MODEL_NAME,
    VERIFICATION_MESSAGES,
    extractListingImages,
    computeRawInputSha256,
    userMessageForStatus,
    callClipService,
    verifyListingWithAI,
    recordVerificationAudit,
    checkAiVerifierHealth
};
