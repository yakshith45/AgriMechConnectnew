const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");

const DEFAULT_AI_VERIFIER_URL = "http://127.0.0.1:8001";
const AI_VERIFIER_URL = (process.env.AI_VERIFIER_URL || DEFAULT_AI_VERIFIER_URL).replace(/\/+$/, "");
const AI_VERIFIER_TIMEOUT_MS = Math.max(2000, Number(process.env.AI_VERIFIER_TIMEOUT_MS) || 25000);
const CLIP_MODEL_NAME = process.env.CLIP_MODEL_NAME || "openai/clip-vit-large-patch14";

const VERIFICATION_MESSAGES = {
    processing: "Automatic AI verification is currently processing your listing (target: under 60 seconds).",
    processing_slow: "AI verification is still processing (over 60 seconds elapsed). Status will update automatically once complete.",
    approved: "Your agricultural machinery listing has been verified and published successfully.",
    rejected: "This product is not related to agriculture. Only agricultural machinery and farming equipment are allowed.",
    pending_review: "Your listing requires Admin review before publication.",
    manual_review: "Your listing requires Admin review before publication.",
    failed: "Automatic AI verification failed after retries. Your listing and images are preserved for Admin review or retry.",
    missing_image: "Product image is required. Upload a genuine agricultural machinery photo before listing."
};

let localVerifierProcess = null;
let localStartupPromise = null;
let cleanupRegistered = false;

function getAiVerifierUrl() {
    return (process.env.AI_VERIFIER_URL || AI_VERIFIER_URL || DEFAULT_AI_VERIFIER_URL).replace(/\/+$/, "");
}

function getAiVerifierTimeoutMs() {
    return Math.max(500, Number(process.env.AI_VERIFIER_TIMEOUT_MS) || AI_VERIFIER_TIMEOUT_MS || 25000);
}

function normalizeVerificationStatus(status) {
    const clean = String(status || "").trim().toLowerCase();
    if (clean === "manual_review") return "pending_review";
    if (["processing", "pending_review", "approved", "rejected", "failed", "missing_image"].includes(clean)) {
        return clean;
    }
    return "pending_review";
}

function isLocalDefaultVerifierUrl(verifierUrl) {
    try {
        const parsed = new URL(verifierUrl);
        return ["127.0.0.1", "localhost"].includes(parsed.hostname) && String(parsed.port || "8001") === "8001";
    } catch {
        return false;
    }
}

function resolveLocalPythonExecutable() {
    const candidates = [
        process.env.AI_VERIFIER_PYTHON,
        "C:\\Program Files\\Python311\\python.exe",
        "python"
    ].filter(Boolean);
    for (const candidate of candidates) {
        if (candidate === "python" || fs.existsSync(candidate)) {
            return candidate;
        }
    }
    return null;
}

function stopLocalAiVerifier() {
    if (localVerifierProcess && !localVerifierProcess.killed) {
        try {
            localVerifierProcess.kill();
        } catch {
            // ignore shutdown cleanup errors
        }
        localVerifierProcess = null;
    }
}

async function ensureLocalAiVerifierRunning({
    verifierUrl = getAiVerifierUrl(),
    waitTimeoutMs = Number(process.env.AI_VERIFIER_STARTUP_WAIT_MS) || 18000
} = {}) {
    const autoSetting = String(process.env.AI_VERIFIER_AUTO_START || "").trim().toLowerCase();
    if (autoSetting === "false") return false;
    if (process.env.NODE_ENV === "test" && autoSetting !== "true") return false;
    if (!isLocalDefaultVerifierUrl(verifierUrl)) return false;

    const currentHealth = await checkAiVerifierHealth({ timeoutMs: 1200, verifierUrl });
    if (currentHealth.online) return true;

    if (localStartupPromise) {
        return localStartupPromise;
    }

    localStartupPromise = (async () => {
        const scriptPath = path.resolve(__dirname, "../../ai-verifier/main.py");
        if (!fs.existsSync(scriptPath)) return false;

        const pythonExe = resolveLocalPythonExecutable();
        if (!pythonExe) return false;

        const verifierDir = path.dirname(scriptPath);
        if (!localVerifierProcess || localVerifierProcess.exitCode !== null) {
            console.info("Starting local CLIP AI Verifier background service:", {
                pythonExe,
                verifierUrl
            });
            localVerifierProcess = spawn(pythonExe, ["-u", "main.py"], {
                cwd: verifierDir,
                windowsHide: true,
                stdio: ["ignore", "pipe", "pipe"],
                env: {
                    ...process.env,
                    USE_TF: "0",
                    TRANSFORMERS_NO_TF: "1",
                    HF_HUB_OFFLINE: process.env.HF_HUB_OFFLINE || "1",
                    TOKENIZERS_PARALLELISM: "false",
                    PYTHONUNBUFFERED: "1"
                }
            });

            localVerifierProcess.stdout?.on("data", chunk => {
                const line = String(chunk || "").trim();
                if (line && /ready|error|failed|running/i.test(line)) {
                    console.info("[ai-verifier]", line.slice(0, 300));
                }
            });
            localVerifierProcess.stderr?.on("data", chunk => {
                const line = String(chunk || "").trim();
                if (line && !/FutureWarning|clean_up_tokenization_spaces/i.test(line)) {
                    console.warn("[ai-verifier]", line.slice(0, 300));
                }
            });
            localVerifierProcess.once("exit", code => {
                console.warn("Local CLIP AI Verifier process exited:", { code });
                localVerifierProcess = null;
            });

            if (!cleanupRegistered) {
                cleanupRegistered = true;
                process.once("exit", stopLocalAiVerifier);
            }
        }

        const deadline = Date.now() + Math.max(2000, waitTimeoutMs);
        while (Date.now() < deadline) {
            if (!localVerifierProcess || localVerifierProcess.exitCode !== null) {
                return false;
            }
            const health = await checkAiVerifierHealth({ timeoutMs: 1200, verifierUrl });
            if (health.online) {
                return true;
            }
            await new Promise(resolve => setTimeout(resolve, 450));
        }
        return false;
    })().finally(() => {
        localStartupPromise = null;
    });

    return localStartupPromise;
}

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
    const norm = normalizeVerificationStatus(status);
    return VERIFICATION_MESSAGES[norm] || VERIFICATION_MESSAGES.pending_review;
}

function buildScoreExplanation(verification = {}) {
    const scores = verification.scores || {};
    if (typeof scores.score_explanation === "string" && scores.score_explanation.trim()) {
        return scores.score_explanation.trim();
    }
    const agriPct = Number.isFinite(Number(scores.agricultural_probability))
        ? `${Math.round(Number(scores.agricultural_probability) * 100)}%`
        : "N/A";
    const alignPct = Number.isFinite(Number(scores.listing_alignment_probability))
        ? `${Math.round(Number(scores.listing_alignment_probability) * 100)}%`
        : "N/A";
    const agriCos = Number.isFinite(Number(scores.max_agri_cosine_similarity))
        ? Number(scores.max_agri_cosine_similarity).toFixed(3)
        : "N/A";
    return `CLIP similarity indicator (heuristic score, not a guaranteed probability): agri share ${agriPct}, listing alignment ${alignPct}, max agri cosine ${agriCos}.`;
}

async function callClipService(payload, { timeoutMs = getAiVerifierTimeoutMs(), verifierUrl = getAiVerifierUrl() } = {}) {
    await ensureLocalAiVerifierRunning({
        verifierUrl,
        waitTimeoutMs: Math.min(18000, Math.max(4000, timeoutMs))
    });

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
            status: "pending_review",
            adminActive: false,
            confidence: 0,
            detectedCategory: "Pending AI Verification",
            reason: `${aiResponse.error} Sent to Admin review queue for verification.`,
            userMessage: VERIFICATION_MESSAGES.pending_review,
            model: CLIP_MODEL_NAME,
            inferenceMs: 0,
            scores: { fallback: true, error: aiResponse.error, timedOut: Boolean(aiResponse.timedOut) },
            imageHashes: fallbackHashes,
            primarySha256: fallbackHashes[0]?.sha256 || null,
            primaryDhash: null,
            serviceAvailable: false,
            timedOut: Boolean(aiResponse.timedOut)
        };
    }

    const ai = aiResponse.result;
    let status = normalizeVerificationStatus(ai.status);
    if (!["approved", "rejected", "pending_review"].includes(status)) {
        status = "pending_review";
    }
    let confidence = Number.isFinite(Number(ai.confidence)) ? Number(ai.confidence) : 0;
    const detectedCategory = String(ai.detected_category || type || "Uncertain");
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
            status = "pending_review";
            reason = dupConflict.reason;
        }
    }

    const scores = {
        ...(ai.scores || {}),
        duplicate_within_upload: Boolean(ai.duplicate_within_upload),
        duplicate_db_conflict: dupConflict ? dupConflict.conflictType : null
    };
    const explanation = buildScoreExplanation({ scores });
    scores.score_explanation = explanation;

    return {
        status,
        adminActive: status === "approved",
        confidence,
        detectedCategory,
        reason,
        scoreExplanation: explanation,
        userMessage: userMessageForStatus(status),
        model: String(ai.model || CLIP_MODEL_NAME),
        inferenceMs: Number(ai.inference_ms) || 0,
        scores,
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
    verification,
    jobId = null,
    processingDurationMs = null,
    attemptNumber = 1,
    errorMessage = null,
    scoreExplanation = null
}) {
    if (!machineryId) return;
    try {
        await pool.query(
            `INSERT INTO machinery_verifications
                (machinery_id, owner_id, image_url, listing_name, selected_category,
                 verification_status, confidence, ai_detected_category, reason,
                 model_name, raw_scores, image_sha256, image_dhash,
                 job_id, processing_duration_ms, attempt_number, error_message, score_explanation)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::JSONB, $12, $13,
                     $14, $15, $16, $17, $18)
             ON CONFLICT (job_id) WHERE job_id IS NOT NULL DO NOTHING`,
            [
                Number(machineryId),
                ownerId != null ? Number(ownerId) : null,
                imageUrl || null,
                String(listingName || "").slice(0, 200),
                String(selectedCategory || "").slice(0, 100),
                verification.status,
                verification.confidence ?? null,
                String(verification.detectedCategory || "").slice(0, 120),
                String(verification.reason || ""),
                verification.model || CLIP_MODEL_NAME,
                JSON.stringify(verification.scores || {}),
                verification.primarySha256 || null,
                verification.primaryDhash || null,
                jobId != null ? Number(jobId) : null,
                processingDurationMs != null ? Number(processingDurationMs) : null,
                Number(attemptNumber) || 1,
                errorMessage ? String(errorMessage).slice(0, 1000) : null,
                scoreExplanation || verification.scoreExplanation || buildScoreExplanation(verification)
            ]
        );
    } catch (error) {
        if (!String(error?.message || "").includes("Unexpected test query")) {
            console.warn("Could not store machinery_verifications audit record:", error.message);
        }
    }
}

async function checkAiVerifierHealth({ timeoutMs = 3000, verifierUrl = getAiVerifierUrl() } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(`${verifierUrl}/health`, { signal: controller.signal });
        const data = await res.json().catch(() => null);
        return {
            online: Boolean(res.ok && data?.loaded),
            status: res.ok ? (data?.status || "ok") : "degraded",
            model: data?.model || CLIP_MODEL_NAME,
            device: data?.device || "cpu",
            thresholds: data?.thresholds || null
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
    getAiVerifierUrl,
    getAiVerifierTimeoutMs,
    normalizeVerificationStatus,
    ensureLocalAiVerifierRunning,
    stopLocalAiVerifier,
    extractListingImages,
    computeRawInputSha256,
    userMessageForStatus,
    buildScoreExplanation,
    callClipService,
    verifyListingWithAI,
    recordVerificationAudit,
    checkAiVerifierHealth
};
