const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const Module = require("node:module");
const path = require("node:path");
const { after, before, test } = require("node:test");
const express = require("express");
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = process.env.JWT_SECRET || "ai-verification-test-secret";
process.env.ADMIN_JWT_SECRET = process.env.ADMIN_JWT_SECRET || "ai-verification-admin-secret";
process.env.AI_VERIFIER_AUTO_START = "false";
process.env.AI_VERIFY_ATTEMPT_TIMEOUT_MS = "1500";
process.env.AI_VERIFY_MAX_ATTEMPTS = "2";
process.env.AI_VERIFY_RETRY_BASE_DELAY_MS = "50";
process.env.AI_VERIFY_TARGET_SLA_MS = "60000";

const { SULLIA_CENTER } = require("../config/location");

function makeTractorDataUrl() {
    const imgPath = path.resolve(__dirname, "../../frontend/images/Walk-Behind-Power-Tiller.jpg");
    const buf = fs.readFileSync(imgPath);
    return `data:image/jpeg;base64,${buf.toString("base64")}`;
}

function makeRotavatorDataUrl() {
    const imgPath = path.resolve(__dirname, "../../frontend/images/Tractor-Mounted-Rotavator.jpg");
    const buf = fs.readFileSync(imgPath);
    return `data:image/jpeg;base64,${buf.toString("base64")}`;
}

let mockAiMode = "auto";
let mockAiDelayMs = 15;
let mockAiCalls = 0;
let mockAiServer;
let mockAiUrl;

const users = new Map([
    [1, {
        id: 1,
        name: "Farmer User",
        email: "farmer-ai@example.invalid",
        phone: "9876543210",
        role: "farmer",
        allowed_roles: ["farmer"],
        is_suspended: false,
        selected_location: "Sullia",
        selected_latitude: SULLIA_CENTER.latitude,
        selected_longitude: SULLIA_CENTER.longitude
    }],
    [2, {
        id: 2,
        name: "Owner User",
        email: "owner-ai@example.invalid",
        phone: "9876543211",
        role: "owner",
        allowed_roles: ["owner"],
        is_suspended: false,
        selected_location: "Sullia",
        selected_latitude: SULLIA_CENTER.latitude,
        selected_longitude: SULLIA_CENTER.longitude
    }]
]);
const machineryListings = new Map();
const aiJobs = new Map();
const verificationAuditLogs = [];
const adminAuditLogs = [];
let nextMachineryId = 1;
let nextAiJobId = 1;

function normSql(sql) {
    return String(sql || "").replace(/\s+/g, " ").trim();
}

function handleMockSql(rawSql, values = []) {
    const sql = normSql(rawSql);

    if (sql.includes("SELECT role, allowed_roles, is_suspended FROM users WHERE id = $1")) {
        const u = users.get(Number(values[0]));
        return { rows: u ? [{ role: u.role, allowed_roles: u.allowed_roles, is_suspended: u.is_suspended }] : [] };
    }
    if (sql.includes("SELECT selected_latitude, selected_longitude FROM users")) {
        const u = users.get(Number(values[0]));
        return { rows: u ? [{ selected_latitude: u.selected_latitude, selected_longitude: u.selected_longitude }] : [] };
    }
    if (sql.includes("SELECT id, name, email, role, is_active, token_version FROM admin_accounts")) {
        return { rows: [{ id: 1, name: "Root Admin", email: "admin@agrimach.local", role: "admin", is_active: true, token_version: 1 }] };
    }

    // Duplicate image hash lookup
    if (sql.includes("SELECT mv.machinery_id, mv.verification_status")) {
        const shaList = values[0] || [];
        const dhashList = values[1] || [];
        const excludeId = values[2];
        const matches = verificationAuditLogs
            .filter(log =>
                (excludeId == null || Number(log.machinery_id) !== Number(excludeId)) &&
                ((log.image_sha256 && shaList.includes(log.image_sha256)) ||
                 (log.image_dhash && dhashList.includes(log.image_dhash)))
            )
            .map(log => ({
                ...log,
                owner_id: machineryListings.get(log.machinery_id)?.owner_id ?? null
            }));
        return { rows: matches };
    }

    // Audit insert with idempotent job_id protection
    if (sql.includes("INSERT INTO machinery_verifications")) {
        if (sql.includes("reviewed_by_admin_id")) {
            const [
                machineryId, ownerId, imageUrl, listingName, selectedCategory,
                verificationStatus, confidence, aiDetectedCategory, reason,
                modelName, rawScores, reviewedBy, adminNote, scoreExplanation
            ] = values;
            const entry = {
                id: verificationAuditLogs.length + 1,
                machinery_id: Number(machineryId),
                owner_id: ownerId,
                image_url: imageUrl,
                listing_name: listingName,
                selected_category: selectedCategory,
                verification_status: verificationStatus,
                confidence,
                ai_detected_category: aiDetectedCategory,
                reason,
                model_name: modelName,
                raw_scores: typeof rawScores === "string" ? JSON.parse(rawScores) : rawScores,
                reviewed_by_admin_id: reviewedBy,
                admin_note: adminNote,
                score_explanation: scoreExplanation,
                reviewed_at: new Date().toISOString(),
                created_at: new Date().toISOString()
            };
            verificationAuditLogs.push(entry);
            return { rows: [entry] };
        }
        const [
            machineryId, ownerId, imageUrl, listingName, selectedCategory,
            verificationStatus, confidence, aiDetectedCategory, reason,
            modelName, rawScores, imageSha, imageDhash,
            jobId, processingDurationMs, attemptNumber, errorMessage, scoreExplanation
        ] = values;
        if (jobId != null && verificationAuditLogs.some(x => Number(x.job_id) === Number(jobId))) {
            return { rows: [] };
        }
        const entry = {
            id: verificationAuditLogs.length + 1,
            machinery_id: Number(machineryId),
            owner_id: ownerId,
            image_url: imageUrl,
            listing_name: listingName,
            selected_category: selectedCategory,
            verification_status: verificationStatus,
            confidence,
            ai_detected_category: aiDetectedCategory,
            reason,
            model_name: modelName,
            raw_scores: typeof rawScores === "string" ? JSON.parse(rawScores) : rawScores,
            image_sha256: imageSha,
            image_dhash: imageDhash,
            job_id: jobId != null ? Number(jobId) : null,
            processing_duration_ms: processingDurationMs,
            attempt_number: attemptNumber,
            error_message: errorMessage,
            score_explanation: scoreExplanation,
            created_at: new Date().toISOString()
        };
        verificationAuditLogs.push(entry);
        return { rows: [entry] };
    }

    // Queue table queries
    if (sql.includes("FROM ai_verification_jobs WHERE machinery_id = $1 AND status IN")) {
        const mId = Number(values[0]);
        const active = Array.from(aiJobs.values())
            .filter(j => j.machinery_id === mId && ["queued", "processing"].includes(j.status))
            .sort((a, b) => b.id - a.id);
        return { rows: active.slice(0, 1).map(j => ({ ...j })) };
    }
    if (sql.includes("SELECT COALESCE(MAX(job_generation), 0)::BIGINT AS max_gen")) {
        const mId = Number(values[0]);
        const maxGen = Array.from(aiJobs.values())
            .filter(j => j.machinery_id === mId)
            .reduce((mx, j) => Math.max(mx, Number(j.job_generation || 0)), 0);
        return { rows: [{ max_gen: maxGen }] };
    }
    if (sql.includes("UPDATE ai_verification_jobs SET status = 'cancelled'")) {
        if (sql.includes("WHERE id = $1")) {
            const j = aiJobs.get(Number(values[0]));
            if (j) {
                j.status = "cancelled";
                j.last_error = values[1];
                j.completed_at = new Date().toISOString();
            }
        } else {
            const mId = Number(values[0]);
            for (const j of aiJobs.values()) {
                if (j.machinery_id === mId && ["queued", "processing"].includes(j.status)) {
                    j.status = "cancelled";
                    j.completed_at = new Date().toISOString();
                }
            }
        }
        return { rows: [] };
    }
    if (sql.includes("INSERT INTO ai_verification_jobs")) {
        const [machineryId, ownerId, gen, payloadStr, maxAttempts] = values;
        const alreadyActive = Array.from(aiJobs.values()).find(
            j => j.machinery_id === Number(machineryId) && ["queued", "processing"].includes(j.status)
        );
        if (alreadyActive) {
            const dupErr = new Error("duplicate active job");
            dupErr.code = "23505";
            throw dupErr;
        }
        const nowIso = new Date().toISOString();
        const job = {
            id: nextAiJobId++,
            machinery_id: Number(machineryId),
            owner_id: Number(ownerId),
            job_generation: Number(gen),
            status: "queued",
            payload: typeof payloadStr === "string" ? JSON.parse(payloadStr) : payloadStr,
            attempts: 0,
            max_attempts: Number(maxAttempts),
            next_run_at: nowIso,
            started_at: nowIso,
            completed_at: null,
            duration_ms: null,
            last_error: null,
            created_at: nowIso
        };
        aiJobs.set(job.id, job);
        return { rows: [{ ...job }] };
    }
    if (sql.includes("WITH next_job AS")) {
        const now = Date.now();
        const queued = Array.from(aiJobs.values())
            .filter(j => j.status === "queued" && new Date(j.next_run_at).getTime() <= now)
            .sort((a, b) => new Date(a.next_run_at) - new Date(b.next_run_at) || a.id - b.id)[0];
        if (!queued) return { rows: [] };
        queued.status = "processing";
        queued.attempts += 1;
        queued.started_at = queued.started_at || new Date().toISOString();
        return { rows: [{ ...queued }] };
    }
    if (sql.includes("SELECT id, status, job_generation FROM ai_verification_jobs")) {
        const j = aiJobs.get(Number(values[0]));
        return { rows: j ? [{ id: j.id, status: j.status, job_generation: j.job_generation }] : [] };
    }
    if (sql.includes("UPDATE ai_verification_jobs SET status = 'queued', next_run_at = $2")) {
        const [jobId, nextRunIso, errMsg, durMs] = values;
        const j = aiJobs.get(Number(jobId));
        if (j) {
            j.status = "queued";
            j.next_run_at = nextRunIso;
            j.last_error = errMsg;
            j.duration_ms = durMs;
        }
        return { rows: [] };
    }
    if (sql.includes("UPDATE ai_verification_jobs SET status = 'failed'")) {
        const [jobId, durMs, errMsg] = values;
        const j = aiJobs.get(Number(jobId));
        if (j) {
            j.status = "failed";
            j.duration_ms = durMs;
            j.last_error = errMsg;
            j.completed_at = new Date().toISOString();
        }
        return { rows: [] };
    }
    if (sql.includes("UPDATE ai_verification_jobs SET status = 'completed'")) {
        const [jobId, durMs] = values;
        const j = aiJobs.get(Number(jobId));
        if (j) {
            j.status = "completed";
            j.duration_ms = durMs;
            j.last_error = null;
            j.completed_at = new Date().toISOString();
        }
        return { rows: [] };
    }
    if (sql.includes("FROM ai_verification_jobs") && sql.includes("queued_jobs")) {
        const all = Array.from(aiJobs.values());
        return {
            rows: [{
                queued_jobs: all.filter(j => j.status === "queued").length,
                running_jobs: all.filter(j => j.status === "processing").length,
                failed_jobs: all.filter(j => j.status === "failed").length,
                completed_jobs: all.filter(j => j.status === "completed").length,
                avg_duration_ms: 15
            }]
        };
    }

    // Machinery inserts & updates
    if (sql.includes("INSERT INTO machinery") && !sql.includes("machinery_verifications")) {
        const [
            ownerId, name, type, brand, model, description, price, priceUnit,
            specifications, location, latitude, longitude, imageUrl, submittedImagesJson, availability,
            availStartDate, availEndDate, availStartTime, availEndTime,
            adminActive, verificationStatus, verificationConfidence, verificationReason,
            aiDetectedCategory, aiRawScores, verifiedAt
        ] = values;
        const row = {
            id: nextMachineryId++,
            owner_id: ownerId,
            name,
            type,
            brand,
            model,
            description,
            price,
            price_unit: priceUnit,
            specifications: typeof specifications === "string" ? JSON.parse(specifications) : specifications,
            location,
            latitude,
            longitude,
            image_url: imageUrl,
            submitted_images: typeof submittedImagesJson === "string" ? JSON.parse(submittedImagesJson) : (submittedImagesJson || []),
            availability,
            admin_active: adminActive,
            verification_status: verificationStatus,
            verification_confidence: verificationConfidence,
            verification_reason: verificationReason,
            ai_detected_category: aiDetectedCategory,
            ai_raw_scores: typeof aiRawScores === "string" ? JSON.parse(aiRawScores) : aiRawScores,
            verified_at: verifiedAt,
            verification_started_at: new Date().toISOString(),
            verification_completed_at: null,
            verification_duration_ms: null,
            verification_attempts: 0,
            verification_last_error: null,
            verification_job_id: null,
            correction_requested: false,
            correction_note: null,
            admin_verification_note: null,
            created_at: new Date().toISOString(),
            availability_start_date: availStartDate,
            availability_end_date: availEndDate,
            availability_start_time: availStartTime,
            availability_end_time: availEndTime
        };
        machineryListings.set(row.id, row);
        return { rows: [{ ...row }] };
    }
    if (sql.includes("UPDATE machinery SET verification_reason = $1 WHERE verification_status = 'processing'")) {
        const [slowMsg, slaMs] = values;
        const now = Date.now();
        for (const m of machineryListings.values()) {
            if (m.verification_status === "processing" && m.verification_started_at) {
                if (now - new Date(m.verification_started_at).getTime() >= Number(slaMs)) {
                    m.verification_reason = slowMsg;
                }
            }
        }
        return { rows: [] };
    }
    if (sql.includes("UPDATE machinery SET verification_status = 'processing'")) {
        const [machineryId, reason, jobId, startedAt] = values;
        const m = machineryListings.get(Number(machineryId));
        if (m) {
            m.verification_status = "processing";
            m.admin_active = false;
            m.verification_confidence = null;
            m.verification_reason = reason;
            m.ai_detected_category = "Processing";
            m.verification_job_id = jobId;
            m.verification_started_at = startedAt;
            m.verification_completed_at = null;
            m.verification_duration_ms = null;
            m.verification_attempts = 0;
            m.verification_last_error = null;
            m.correction_requested = false;
        }
        return { rows: [] };
    }
    if (sql.includes("UPDATE machinery SET verification_attempts = $2")) {
        const [machineryId, attempts] = values;
        const m = machineryListings.get(Number(machineryId));
        if (m) m.verification_attempts = attempts;
        return { rows: [] };
    }
    if (sql.includes("UPDATE machinery SET verification_status = 'processing', admin_active = FALSE, verification_attempts = $2")) {
        const [machineryId, attempts, lastErr, reason] = values;
        const m = machineryListings.get(Number(machineryId));
        if (m) {
            m.verification_status = "processing";
            m.admin_active = false;
            m.verification_attempts = attempts;
            m.verification_last_error = lastErr;
            m.verification_reason = reason;
        }
        return { rows: [] };
    }
    if (sql.includes("UPDATE machinery SET verification_status = 'failed'")) {
        const [machineryId, reason, scoresJson, durMs, attempts, lastErr] = values;
        const m = machineryListings.get(Number(machineryId));
        if (m) {
            m.verification_status = "failed";
            m.admin_active = false;
            m.verification_confidence = 0;
            m.verification_reason = reason;
            m.ai_detected_category = "Verification Failed";
            m.ai_raw_scores = typeof scoresJson === "string" ? JSON.parse(scoresJson) : scoresJson;
            m.verification_completed_at = new Date().toISOString();
            m.verification_duration_ms = durMs;
            m.verification_attempts = attempts;
            m.verification_last_error = lastErr;
        }
        return { rows: [] };
    }
    if (sql.includes("UPDATE machinery SET verification_status = $2")) {
        const [machineryId, finalStatus, isApproved, effAvail, conf, reason, detCat, scoresJson, durMs, attempts] = values;
        const m = machineryListings.get(Number(machineryId));
        if (m) {
            m.verification_status = finalStatus;
            m.admin_active = isApproved;
            m.availability = effAvail;
            m.verification_confidence = conf;
            m.verification_reason = reason;
            m.ai_detected_category = detCat;
            m.ai_raw_scores = typeof scoresJson === "string" ? JSON.parse(scoresJson) : scoresJson;
            m.verification_completed_at = new Date().toISOString();
            m.verified_at = isApproved ? m.verification_completed_at : null;
            m.verification_duration_ms = durMs;
            m.verification_attempts = attempts;
            m.verification_last_error = null;
            m.correction_requested = false;
        }
        return { rows: [] };
    }
    if (sql.includes("UPDATE machinery SET name = COALESCE($1")) {
        const [
            name, type, brand, model, description, price, priceUnit, specifications,
            location, latitude, longitude, imageUrl, availability,
            hasSD, sd, hasED, ed, hasST, st, hasET, et, id, ownerId,
            shouldReverify, mergedImagesJson, procReason
        ] = values;
        const m = machineryListings.get(Number(id));
        if (!m || Number(m.owner_id) !== Number(ownerId)) return { rows: [] };
        for (const [k, v] of Object.entries({ name, type, brand, model, description, price, price_unit: priceUnit, location, latitude, longitude, image_url: imageUrl, availability })) {
            if (v !== null && v !== undefined) m[k] = v;
        }
        if (specifications !== null && specifications !== undefined) m.specifications = JSON.parse(specifications);
        if (hasSD) m.availability_start_date = sd;
        if (hasED) m.availability_end_date = ed;
        if (hasST) m.availability_start_time = st;
        if (hasET) m.availability_end_time = et;
        if (shouldReverify) {
            m.submitted_images = JSON.parse(mergedImagesJson);
            m.admin_active = false;
            m.verification_status = "processing";
            m.verification_reason = procReason;
            m.ai_detected_category = "Processing";
            m.verification_confidence = null;
            m.verified_at = null;
            m.verification_started_at = new Date().toISOString();
            m.verification_completed_at = null;
            m.verification_duration_ms = null;
            m.correction_requested = false;
        }
        return { rows: [{ ...m }] };
    }
    if (sql.includes("UPDATE machinery SET verification_status = $1")) {
        const [status, isApproved, adminId, note, id] = values;
        const row = machineryListings.get(Number(id));
        if (!row) return { rows: [] };
        const prevStatus = row.verification_status || "pending_review";
        row.verification_status = status;
        row.admin_active = isApproved;
        if (isApproved) {
            if (prevStatus !== "approved") row.availability = true;
            row.correction_requested = false;
        } else {
            row.availability = false;
        }
        row.verified_by_admin_id = adminId;
        row.admin_verification_note = note;
        row.verified_at = isApproved ? new Date().toISOString() : null;
        row.verification_completed_at = row.verification_completed_at || new Date().toISOString();
        return { rows: [{ ...row }] };
    }
    if (sql.includes("UPDATE machinery SET correction_requested = TRUE")) {
        const [note, id] = values;
        const row = machineryListings.get(Number(id));
        if (row) {
            row.correction_requested = true;
            row.correction_note = note;
        }
        return { rows: [] };
    }

    // Read queries
    if (sql.includes("FROM machinery m LEFT JOIN ai_verification_jobs j")) {
        const [id, ownerId] = values;
        const m = machineryListings.get(Number(id));
        if (!m || Number(m.owner_id) !== Number(ownerId)) return { rows: [] };
        const j = m.verification_job_id ? aiJobs.get(Number(m.verification_job_id)) : null;
        return {
            rows: [{
                ...m,
                job_status: j?.status || null,
                job_attempts: j?.attempts ?? null,
                job_max_attempts: j?.max_attempts ?? null,
                job_started_at: j?.started_at || null,
                job_completed_at: j?.completed_at || null,
                job_duration_ms: j?.duration_ms ?? null,
                job_last_error: j?.last_error || null
            }]
        };
    }
    if (sql.includes("FROM machinery WHERE id = $1 AND owner_id = $2")) {
        const m = machineryListings.get(Number(values[0]));
        return { rows: m && Number(m.owner_id) === Number(values[1]) ? [{ ...m }] : [] };
    }
    if (sql.includes("FROM machinery WHERE id = $1")) {
        const m = machineryListings.get(Number(values[0]));
        return { rows: m ? [{ ...m }] : [] };
    }
    if ((sql.includes("SELECT id, owner_id, name, type, brand, model") || sql.includes("SELECT id, owner_id, admin_active, verification_status")) && sql.includes("FROM machinery")) {
        return { rows: Array.from(machineryListings.values()).filter(r => r.owner_id === Number(values[0])) };
    }
    if (sql.includes("SELECT m.id, m.owner_id, m.name") && sql.includes("WHERE m.owner_id = $1")) {
        return { rows: Array.from(machineryListings.values()).filter(r => r.owner_id === Number(values[0])) };
    }
    if (sql.includes("AS total_verified") && sql.includes("FROM machinery")) {
        const all = Array.from(machineryListings.values());
        const slaMs = Number(values[0]) || 60000;
        const now = Date.now();
        return {
            rows: [{
                total_tracked: all.length,
                total_verified: all.filter(m => ["approved", "pending_review", "manual_review", "rejected"].includes(m.verification_status)).length,
                approved: all.filter(m => m.verification_status === "approved").length,
                pending_review: all.filter(m => ["pending_review", "manual_review"].includes(m.verification_status)).length,
                rejected: all.filter(m => m.verification_status === "rejected").length,
                processing: all.filter(m => m.verification_status === "processing").length,
                processing_over_60s: all.filter(m => m.verification_status === "processing" && m.verification_started_at && (now - new Date(m.verification_started_at).getTime()) >= slaMs).length,
                failed: all.filter(m => m.verification_status === "failed").length
            }]
        };
    }
    if (sql.includes("FROM machinery m JOIN users u ON u.id = m.owner_id") && sql.includes("LIMIT")) {
        let rows = Array.from(machineryListings.values()).map(m => {
            const j = m.verification_job_id ? aiJobs.get(Number(m.verification_job_id)) : null;
            return {
                ...m,
                owner_name: users.get(m.owner_id)?.name,
                owner_email: users.get(m.owner_id)?.email,
                owner_phone: users.get(m.owner_id)?.phone,
                job_status: j?.status || null,
                job_attempts: j?.attempts ?? null,
                job_max_attempts: j?.max_attempts ?? null,
                job_last_error: j?.last_error || null
            };
        });
        if (sql.includes("IN ('pending_review', 'manual_review', 'failed')")) {
            rows = rows.filter(r => ["pending_review", "manual_review", "failed"].includes(r.verification_status));
        } else if (sql.includes("IN ('pending_review', 'manual_review')")) {
            rows = rows.filter(r => ["pending_review", "manual_review"].includes(r.verification_status));
        } else if (sql.includes("verification_status, 'approved') = $")) {
            const filterVal = values.find(v => ["processing", "failed", "approved", "rejected", "pending_review", "manual_review"].includes(v));
            if (filterVal) rows = rows.filter(r => r.verification_status === filterVal);
        }
        return { rows };
    }
    if (sql.includes("SELECT COUNT(*)::INT AS total FROM machinery m JOIN users u")) {
        let rows = Array.from(machineryListings.values());
        if (sql.includes("IN ('pending_review', 'manual_review', 'failed')")) {
            rows = rows.filter(r => ["pending_review", "manual_review", "failed"].includes(r.verification_status));
        } else if (sql.includes("IN ('pending_review', 'manual_review')")) {
            rows = rows.filter(r => ["pending_review", "manual_review"].includes(r.verification_status));
        } else if (sql.includes("verification_status, 'approved') = $")) {
            const filterVal = values.find(v => ["processing", "failed", "approved", "rejected", "pending_review", "manual_review"].includes(v));
            if (filterVal) rows = rows.filter(r => r.verification_status === filterVal);
        }
        return { rows: [{ total: rows.length }] };
    }
    if (sql.includes("COUNT(*)::INT AS total_count")) {
        return { rows: [{ total_count: machineryListings.size, published_count: 0, published_available_count: 0 }] };
    }
    if (sql.includes("FROM machinery m") && sql.includes("ORDER BY m.created_at DESC")) {
        return { rows: [] };
    }
    if (sql.includes("WITH nearby AS")) {
        const rows = Array.from(machineryListings.values())
            .filter(m =>
                m.availability === true &&
                m.admin_active === true &&
                m.verification_status === "approved" &&
                m.latitude != null &&
                m.longitude != null
            )
            .map(m => ({
                ...m,
                owner_name: users.get(m.owner_id)?.name,
                distance_km: 0,
                total_bookings_count: 0,
                active_bookings: []
            }));
        return { rows };
    }
    if (sql.includes("WHERE m.availability = TRUE") && sql.includes("verification_status, 'pending_review') = 'approved'")) {
        const rows = Array.from(machineryListings.values()).filter(
            m => m.availability === true && m.admin_active === true && m.verification_status === "approved"
        );
        return { rows };
    }
    if (sql.includes("SELECT id, availability, admin_active, verification_status")) {
        const row = machineryListings.get(Number(values[0]));
        return { rows: row ? [{ ...row }] : [] };
    }
    if (sql.includes("INSERT INTO admin_audit_logs")) {
        adminAuditLogs.push({ sql, values });
        return { rows: [] };
    }

    throw new Error(`Unexpected test query: ${sql}`);
}

const databaseModulePath = require.resolve("../config/db");
const mockedDatabaseModule = new Module(databaseModulePath);
mockedDatabaseModule.filename = databaseModulePath;
mockedDatabaseModule.loaded = true;
mockedDatabaseModule.exports = {
    async query(sql, values = []) {
        return handleMockSql(sql, values);
    },
    async connect() {
        return {
            async query(sql, values = []) {
                if (["BEGIN", "COMMIT", "ROLLBACK"].includes(normSql(sql))) return { rows: [] };
                return handleMockSql(sql, values);
            },
            release() {}
        };
    }
};

let appServer;
let baseUrl;
let ownerToken;
let farmerToken;
let adminToken;
let savedDbCache;
let aiQueueModule;

async function waitForStatus(machineryId, predicate, timeoutMs = 4000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        const res = await fetch(`${baseUrl}/api/machinery-owner/${machineryId}/verification-status`, {
            headers: { Authorization: `Bearer ${ownerToken}` }
        });
        assert.equal(res.status, 200);
        const data = await res.json();
        if (predicate(data)) return data;
        await new Promise(resolve => setTimeout(resolve, 25));
    }
    throw new Error(`Timed out waiting for machinery #${machineryId} verification condition`);
}

before(async () => {
    mockAiServer = http.createServer((req, res) => {
        if (req.url === "/health") {
            if (mockAiMode === "down") {
                res.statusCode = 503;
                res.end(JSON.stringify({ status: "degraded", loaded: false }));
                return;
            }
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ status: "ok", loaded: true, model: "openai/clip-vit-large-patch14", device: "cpu" }));
            return;
        }
        if (req.url === "/verify-listing" && req.method === "POST") {
            mockAiCalls += 1;
            let raw = "";
            req.on("data", chunk => { raw += chunk; });
            req.on("end", () => {
                setTimeout(() => {
                    if (res.writableEnded) return;
                    if (mockAiMode === "down") {
                        res.statusCode = 503;
                        res.end(JSON.stringify({ detail: "Model not ready" }));
                        return;
                    }
                    const body = JSON.parse(raw);
                    const lowerTitle = String(body.title || "").toLowerCase();
                    const lowerDesc = String(body.description || "").toLowerCase();
                    res.setHeader("Content-Type", "application/json");

                    if (/iphone|phone|motorcycle|bike|television|tv|sofa|furniture|random|asdf/.test(`${lowerTitle} ${lowerDesc}`)) {
                        res.end(JSON.stringify({
                            status: "rejected",
                            confidence: 0.94,
                            detected_category: "non-agricultural consumer item",
                            reason: "Image/listing detected as non-agricultural product.",
                            model: "openai/clip-vit-large-patch14",
                            inference_ms: 42,
                            image_hashes: [{ sha256: `sha-${lowerTitle.slice(0, 12)}`, dhash: "0123456789abcdef" }],
                            duplicate_within_upload: false,
                            scores: {
                                agricultural_probability: 0.04,
                                unrelated_probability: 0.96,
                                max_agri_cosine_similarity: 0.141,
                                score_explanation: "CLIP heuristic similarity low for agriculture (0.141 vs 0.252 unrelated)."
                            }
                        }));
                        return;
                    }
                    if (/unclear|blurry|mismatch/.test(`${lowerTitle} ${lowerDesc}`)) {
                        res.end(JSON.stringify({
                            status: "manual_review",
                            confidence: 0.56,
                            detected_category: "Uncertain Equipment",
                            reason: "Uncertain classification or title/category mismatch; sent to Admin review.",
                            model: "openai/clip-vit-large-patch14",
                            inference_ms: 48,
                            image_hashes: [{ sha256: "sha-uncertain-1", dhash: "fedcba9876543210" }],
                            duplicate_within_upload: false,
                            scores: {
                                agricultural_probability: 0.56,
                                max_agri_cosine_similarity: 0.188,
                                score_explanation: "CLIP similarity borderline (56% agri share); requires admin review."
                            }
                        }));
                        return;
                    }
                    res.end(JSON.stringify({
                        status: "approved",
                        confidence: 0.97,
                        detected_category: body.selected_category || "Tractor",
                        reason: `Verified genuine agricultural machinery (${body.selected_category}).`,
                        model: "openai/clip-vit-large-patch14",
                        inference_ms: 35,
                        image_hashes: [{ sha256: `sha-ok-${body.title.length}`, dhash: "1111222233334444" }],
                        duplicate_within_upload: false,
                        scores: {
                            agricultural_probability: 0.97,
                            max_agri_cosine_similarity: 0.264,
                            score_explanation: "CLIP heuristic similarity indicator: agri share 97%, cosine 0.264."
                        }
                    }));
                }, mockAiDelayMs);
            });
            return;
        }
        res.statusCode = 404;
        res.end();
    });

    await new Promise(resolve => mockAiServer.listen(0, "127.0.0.1", resolve));
    mockAiUrl = `http://127.0.0.1:${mockAiServer.address().port}`;
    process.env.AI_VERIFIER_URL = mockAiUrl;
    process.env.AI_VERIFIER_TIMEOUT_MS = "800";

    savedDbCache = require.cache[databaseModulePath];
    require.cache[databaseModulePath] = mockedDatabaseModule;
    delete require.cache[require.resolve("../utils/aiVerifier")];
    delete require.cache[require.resolve("../utils/aiVerificationQueue")];
    delete require.cache[require.resolve("./machineryOwnerRoutes")];
    delete require.cache[require.resolve("./machineryRoutes")];
    delete require.cache[require.resolve("./bookingRoutes")];
    delete require.cache[require.resolve("./adminRoutes")];

    aiQueueModule = require("../utils/aiVerificationQueue");
    const machineryOwnerRoutes = require("./machineryOwnerRoutes");
    const machineryRoutes = require("./machineryRoutes");
    const bookingRoutes = require("./bookingRoutes");
    const adminRoutes = require("./adminRoutes");

    const app = express();
    app.use(express.json({ limit: "6mb" }));
    app.use("/api/machinery-owner", machineryOwnerRoutes);
    app.use("/api/machinery", machineryRoutes);
    app.use("/api/bookings", bookingRoutes);
    app.use("/api/admin", adminRoutes);

    await new Promise(resolve => {
        appServer = app.listen(0, "127.0.0.1", resolve);
    });
    baseUrl = `http://127.0.0.1:${appServer.address().port}`;

    ownerToken = jwt.sign({ id: 2, email: "owner-ai@example.invalid", role: "owner", locationConfirmed: true }, process.env.JWT_SECRET);
    farmerToken = jwt.sign({ id: 1, email: "farmer-ai@example.invalid", role: "farmer", locationConfirmed: true }, process.env.JWT_SECRET);
    adminToken = jwt.sign({ kind: "admin", adminId: 1, tokenVersion: 1 }, process.env.JWT_SECRET);
});

after(async () => {
    if (aiQueueModule) aiQueueModule.stopVerificationWorker();
    if (appServer) await new Promise(resolve => appServer.close(resolve));
    if (mockAiServer) await new Promise(resolve => mockAiServer.close(resolve));
    if (savedDbCache) require.cache[databaseModulePath] = savedDbCache;
    else delete require.cache[databaseModulePath];
});

test("Async AI Verification Lifecycle, Deduplication, >60s Processing, Failures & Admin Console", async () => {
    const tractorImage = makeTractorDataUrl();
    const rotavatorImage = makeRotavatorDataUrl();

    // 1. Missing photo is strictly blocked synchronously (no DB listing or job created)
    const noImageRes = await fetch(`${baseUrl}/api/machinery-owner`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({
            name: "Mahindra Tractor No Photo",
            type: "Tractor",
            price: 1200,
            location: "Sullia",
            latitude: SULLIA_CENTER.latitude,
            longitude: SULLIA_CENTER.longitude
        })
    });
    assert.equal(noImageRes.status, 400);
    assert.equal(machineryListings.size, 0);
    assert.equal(aiJobs.size, 0);

    // 2. Owner publishes valid tractor -> returns 202 IMMEDIATELY ('processing'), then completes async to 'approved'
    const tractorRes = await fetch(`${baseUrl}/api/machinery-owner`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({
            name: "Mahindra 575 DI Tractor",
            type: "Tractor",
            description: "45 HP farm tractor ready for tilling",
            price: 1500,
            location: "Sullia",
            latitude: SULLIA_CENTER.latitude,
            longitude: SULLIA_CENTER.longitude,
            image_url: tractorImage
        })
    });
    assert.equal(tractorRes.status, 202);
    const tractorPub = await tractorRes.json();
    assert.equal(tractorPub.verification_status, "processing");
    assert.equal(tractorPub.machinery.admin_active, false);

    // Non-admin access to admin AI verification endpoints must be blocked
    const unauthAdmin = await fetch(`${baseUrl}/api/admin/ai-verification`, {
        headers: { Authorization: `Bearer ${ownerToken}` }
    });
    assert.ok([401, 403].includes(unauthAdmin.status));

    const tractorFinal = await waitForStatus(tractorPub.machinery.id, s => s.verification_status === "approved");
    assert.equal(tractorFinal.admin_active, true);
    assert.equal(tractorFinal.availability, true);
    assert.ok(tractorFinal.verification_duration_ms >= 1);
    assert.equal(
        verificationAuditLogs.filter(l => l.machinery_id === tractorPub.machinery.id).length,
        1,
        "Exactly one audit record created for verification job"
    );

    // 3. Unrelated consumer item (even with spoofed approved flags) -> rejected asynchronously, record & image preserved
    const rejectedRes = await fetch(`${baseUrl}/api/machinery-owner`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({
            name: "iPhone 15 Pro Max",
            type: "Other Machinery",
            description: "Brand new smartphone",
            price: 1000,
            location: "Sullia",
            latitude: SULLIA_CENTER.latitude,
            longitude: SULLIA_CENTER.longitude,
            image_url: rotavatorImage,
            verification_status: "approved",
            admin_active: true
        })
    });
    assert.equal(rejectedRes.status, 202);
    const rejectedPub = await rejectedRes.json();
    const rejectedFinal = await waitForStatus(rejectedPub.machinery.id, s => s.verification_status === "rejected");
    assert.equal(rejectedFinal.admin_active, false);
    assert.equal(rejectedFinal.availability, false);
    assert.ok(machineryListings.get(rejectedPub.machinery.id).image_url, "Rejected listing & image must never be deleted");

    // 4. Uncertain / ambiguous listing -> pending_review asynchronously -> Admin approves -> visible to farmers
    const uncertainRes = await fetch(`${baseUrl}/api/machinery-owner`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({
            name: "Unclear Field Attachment",
            type: "Other Machinery",
            description: "Blurry field photo attachment",
            price: 800,
            location: "Sullia",
            latitude: SULLIA_CENTER.latitude,
            longitude: SULLIA_CENTER.longitude,
            image_url: rotavatorImage
        })
    });
    assert.equal(uncertainRes.status, 202);
    const uncertainPub = await uncertainRes.json();
    const uncertainFinal = await waitForStatus(uncertainPub.machinery.id, s => s.verification_status === "pending_review");
    assert.equal(uncertainFinal.admin_active, false);

    // Farmer search ONLY sees approved Tractor so far
    const searchBeforeAdmin = await fetch(`${baseUrl}/api/machinery?radius=25&category=all`, {
        headers: { Authorization: `Bearer ${farmerToken}` }
    });
    assert.deepEqual((await searchBeforeAdmin.json()).map(x => x.id), [tractorPub.machinery.id]);

    // Admin requests correction on uncertain item -> preserved with correction_requested = true & note
    const corrRes = await fetch(`${baseUrl}/api/admin/machinery/${uncertainPub.machinery.id}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ status: "correction", note: "Upload side-angle photo of attachment." })
    });
    assert.equal(corrRes.status, 200);
    assert.equal(machineryListings.get(uncertainPub.machinery.id).correction_requested, true);

    // Admin approves uncertain item -> becomes visible to Farmers
    const approveRes = await fetch(`${baseUrl}/api/admin/machinery/${uncertainPub.machinery.id}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ status: "approved", note: "Confirmed orchard implement." })
    });
    assert.equal(approveRes.status, 200);

    const searchAfterAdmin = await fetch(`${baseUrl}/api/machinery?radius=25&category=all`, {
        headers: { Authorization: `Bearer ${farmerToken}` }
    });
    assert.equal((await searchAfterAdmin.json()).length, 2);

    // Owner cannot renew rejected listing
    const renewRejected = await fetch(`${baseUrl}/api/machinery-owner/${rejectedPub.machinery.id}/renew`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({
            availability_start_date: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
            availability_end_date: new Date(Date.now() + 172800000).toISOString().slice(0, 10)
        })
    });
    assert.equal(renewRejected.status, 403);

    // 5. Slow AI (>60s simulated via AI_VERIFY_TARGET_SLA_MS=500 & 750ms inference) shows 'processing' + verification_over_60s=true cleanly while running
    process.env.AI_VERIFY_TARGET_SLA_MS = "500";
    mockAiDelayMs = 750;
    const slowRes = await fetch(`${baseUrl}/api/machinery-owner`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({
            name: "Slow Rotavator Check",
            type: "Tiller / Rotavator",
            description: "Heavy rotavator for field prep",
            price: 900,
            location: "Sullia",
            latitude: SULLIA_CENTER.latitude,
            longitude: SULLIA_CENTER.longitude,
            image_url: tractorImage
        })
    });
    assert.equal(slowRes.status, 202);
    const slowPub = await slowRes.json();

    // Test deduplication while slow job is processing: calling owner /reverify returns deduplicated=true, not a duplicate job
    const dupReverify = await fetch(`${baseUrl}/api/machinery-owner/${slowPub.machinery.id}/reverify`, {
        method: "POST",
        headers: { Authorization: `Bearer ${ownerToken}` }
    });
    assert.equal(dupReverify.status, 202);
    assert.equal((await dupReverify.json()).deduplicated, true);
    assert.equal(
        Array.from(aiJobs.values()).filter(j => j.machinery_id === slowPub.machinery.id && ["queued", "processing"].includes(j.status)).length,
        1,
        "Only 1 active verification job per listing allowed"
    );

    await new Promise(resolve => setTimeout(resolve, 560));
    const midSlowStatus = await (await fetch(`${baseUrl}/api/machinery-owner/${slowPub.machinery.id}/verification-status`, {
        headers: { Authorization: `Bearer ${ownerToken}` }
    })).json();
    assert.equal(midSlowStatus.verification_status, "processing");
    assert.equal(midSlowStatus.verification_over_60s, true);
    assert.equal(midSlowStatus.admin_active, false, "Must NEVER falsely report approved while still processing");

    const slowFinal = await waitForStatus(slowPub.machinery.id, s => s.verification_status === "approved");
    assert.equal(slowFinal.admin_active, true);
    process.env.AI_VERIFY_TARGET_SLA_MS = "60000";
    mockAiDelayMs = 15;

    // 6. Failed verification after retries -> status = 'failed', preserves image, 1 audit entry, retryable via /reverify
    mockAiMode = "down";
    const failRes = await fetch(`${baseUrl}/api/machinery-owner`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({
            name: "Offline AI Sprayer",
            type: "Adike (Arecanut) Sprayer",
            description: "High pressure orchard sprayer",
            price: 600,
            location: "Sullia",
            latitude: SULLIA_CENTER.latitude,
            longitude: SULLIA_CENTER.longitude,
            image_url: rotavatorImage
        })
    });
    assert.equal(failRes.status, 202);
    const failPub = await failRes.json();
    const failFinal = await waitForStatus(failPub.machinery.id, s => s.verification_status === "failed", 4000);
    assert.equal(failFinal.admin_active, false);
    assert.equal(failFinal.verification_attempts, 2);
    assert.ok(failFinal.verification_last_error);
    assert.ok(machineryListings.get(failPub.machinery.id).image_url, "Failed job must never delete image");
    assert.equal(
        verificationAuditLogs.filter(l => l.machinery_id === failPub.machinery.id && l.verification_status === "failed").length,
        1,
        "Exhausted retries must produce exactly 1 failed verification audit record"
    );

    // Admin console verification endpoint checks all summary counters + listing details + Retry AI
    const adminAiRes = await fetch(`${baseUrl}/api/admin/ai-verification`, {
        headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(adminAiRes.status, 200);
    const adminAiData = await adminAiRes.json();
    assert.equal(adminAiData.summary.approved, 3);
    assert.equal(adminAiData.summary.rejected, 1);
    assert.equal(adminAiData.summary.failed, 1);
    assert.equal(adminAiData.summary.processing, 0);
    assert.ok(adminAiData.items.some(item => item.owner_email === "owner-ai@example.invalid" && item.score_explanation));

    mockAiMode = "auto";
    const retryRes = await fetch(`${baseUrl}/api/admin/machinery/${failPub.machinery.id}/reverify`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ force: true })
    });
    assert.equal(retryRes.status, 202);
    const retriedFinal = await waitForStatus(failPub.machinery.id, s => s.verification_status === "approved");
    assert.equal(retriedFinal.admin_active, true);
    assert.ok(mockAiCalls >= 5);
});
