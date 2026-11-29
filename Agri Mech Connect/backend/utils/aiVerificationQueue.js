const crypto = require("crypto");
const {
    CLIP_MODEL_NAME,
    VERIFICATION_MESSAGES,
    buildScoreExplanation,
    extractListingImages,
    getAiVerifierTimeoutMs,
    getAiVerifierUrl,
    normalizeVerificationStatus,
    recordVerificationAudit,
    verifyListingWithAI
} = require("./aiVerifier");

let workerRunning = false;
let rerunRequested = false;
let pollTimer = null;
let slaTimer = null;
let retryTimer = null;
let activePoolRef = null;

function getAttemptTimeoutMs() {
    const raw = Number(process.env.AI_VERIFY_ATTEMPT_TIMEOUT_MS);
    if (Number.isFinite(raw) && raw >= 200) return raw;
    return getAiVerifierTimeoutMs();
}

function getTargetSlaMs() {
    const raw = Number(process.env.AI_VERIFY_TARGET_SLA_MS);
    if (Number.isFinite(raw) && raw >= 500) return raw;
    return 60000;
}

function getMaxAttempts() {
    const raw = Number(process.env.AI_VERIFY_MAX_ATTEMPTS);
    if (Number.isInteger(raw) && raw >= 1 && raw <= 10) return raw;
    return 3;
}

function getRetryBaseDelayMs() {
    const raw = Number(process.env.AI_VERIFY_RETRY_BASE_DELAY_MS);
    if (Number.isFinite(raw) && raw >= 50) return raw;
    return 1500;
}

function buildPayloadSignature(payload = {}) {
    const canonical = {
        name: String(payload.name || "").trim(),
        type: String(payload.type || "").trim(),
        brand: String(payload.brand || "").trim(),
        model: String(payload.model || "").trim(),
        description: String(payload.description || "").trim(),
        images: extractListingImages({ image_url: payload.image_url, images: payload.images })
    };
    return crypto.createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
}

async function runWithOptionalTransaction(pool, work) {
    if (typeof pool.connect !== "function") {
        return work(pool);
    }
    const client = await pool.connect();
    let inTx = false;
    try {
        await client.query("BEGIN");
        inTx = true;
        const result = await work(client);
        await client.query("COMMIT");
        inTx = false;
        return result;
    } catch (error) {
        if (inTx) {
            try {
                await client.query("ROLLBACK");
            } catch (rollbackErr) {
                console.error("Verification queue rollback failed:", rollbackErr.message);
            }
        }
        throw error;
    } finally {
        client.release();
    }
}

async function enqueueVerificationJob(
    pool,
    {
        machineryId,
        ownerId,
        listingPayload,
        force = false,
        autoTrigger = true
    }
) {
    const cleanMachineryId = Number(machineryId);
    const cleanOwnerId = Number(ownerId);
    const uploadedImages = extractListingImages({
        image_url: listingPayload.image_url,
        images: listingPayload.images
    });
    const payload = {
        name: String(listingPayload.name || "").trim(),
        type: String(listingPayload.type || "Other Machinery").trim(),
        brand: String(listingPayload.brand || "").trim(),
        model: String(listingPayload.model || "").trim(),
        description: String(listingPayload.description || "").trim(),
        image_url: listingPayload.image_url || uploadedImages[0] || null,
        images: uploadedImages,
        requested_availability:
            listingPayload.requested_availability !== undefined
                ? Boolean(listingPayload.requested_availability)
                : (listingPayload.availability !== undefined ? Boolean(listingPayload.availability) : true)
    };
    const signature = buildPayloadSignature(payload);
    payload.signature = signature;
    const maxAttempts = getMaxAttempts();

    let enqueueOutcome;
    try {
        enqueueOutcome = await runWithOptionalTransaction(pool, async db => {
            const activeRes = await db.query(
                `SELECT *
                 FROM ai_verification_jobs
                 WHERE machinery_id = $1
                   AND status IN ('queued', 'processing')
                 ORDER BY id DESC
                 LIMIT 1
                 FOR UPDATE`,
                [cleanMachineryId]
            );
            const activeJob = activeRes.rows?.[0] || null;

            if (activeJob && !force) {
                const activeSig = activeJob.payload?.signature || buildPayloadSignature(activeJob.payload || {});
                if (activeSig === signature) {
                    return { deduplicated: true, job: activeJob };
                }
            }

            let nextGeneration = 1;
            const genRes = await db.query(
                `SELECT COALESCE(MAX(job_generation), 0)::BIGINT AS max_gen
                 FROM ai_verification_jobs
                 WHERE machinery_id = $1`,
                [cleanMachineryId]
            );
            nextGeneration = Number(genRes.rows?.[0]?.max_gen || 0) + 1;

            if (activeJob) {
                await db.query(
                    `UPDATE ai_verification_jobs
                     SET status = 'cancelled',
                         completed_at = NOW(),
                         last_error = $2,
                         updated_at = NOW()
                     WHERE id = $1`,
                    [activeJob.id, force ? "Superseded by admin re-verification request." : "Superseded by listing edit."]
                );
            }

            const insertRes = await db.query(
                `INSERT INTO ai_verification_jobs
                    (machinery_id, owner_id, job_generation, status, payload, attempts, max_attempts, next_run_at, started_at)
                 VALUES ($1, $2, $3, 'queued', $4::JSONB, 0, $5, NOW(), NOW())
                 RETURNING *`,
                [cleanMachineryId, cleanOwnerId, nextGeneration, JSON.stringify(payload), maxAttempts]
            );
            const createdJob = insertRes.rows[0];

            await db.query(
                `UPDATE machinery
                 SET verification_status = 'processing',
                     admin_active = FALSE,
                     verification_confidence = NULL,
                     verification_reason = $2,
                     ai_detected_category = 'Processing',
                     verified_at = NULL,
                     verification_job_id = $3,
                     verification_started_at = $4,
                     verification_completed_at = NULL,
                     verification_duration_ms = NULL,
                     verification_attempts = 0,
                     verification_last_error = NULL,
                     correction_requested = FALSE
                 WHERE id = $1`,
                [
                    cleanMachineryId,
                    VERIFICATION_MESSAGES.processing,
                    createdJob.id,
                    createdJob.started_at || new Date().toISOString()
                ]
            );

            return { deduplicated: false, job: createdJob };
        });
    } catch (error) {
        if (error?.code === "23505") {
            const existingRes = await pool.query(
                `SELECT * FROM ai_verification_jobs
                 WHERE machinery_id = $1 AND status IN ('queued', 'processing')
                 ORDER BY id DESC LIMIT 1`,
                [cleanMachineryId]
            );
            if (existingRes.rows?.length) {
                return { deduplicated: true, job: existingRes.rows[0] };
            }
        }
        throw error;
    }

    if (enqueueOutcome.deduplicated) {
        console.info("AI verification job deduplicated:", {
            machineryId: cleanMachineryId,
            existingJobId: enqueueOutcome.job.id,
            status: enqueueOutcome.job.status
        });
    } else {
        console.info("AI verification job enqueued:", {
            jobId: enqueueOutcome.job.id,
            machineryId: cleanMachineryId,
            generation: enqueueOutcome.job.job_generation,
            imagesCount: uploadedImages.length
        });
    }

    if (autoTrigger) {
        triggerWorker(pool);
    }
    return enqueueOutcome;
}

async function refreshOverdueProcessingStatuses(pool) {
    const slaMs = getTargetSlaMs();
    try {
        await pool.query(
            `UPDATE machinery
             SET verification_reason = $1
             WHERE verification_status = 'processing'
               AND verification_started_at IS NOT NULL
               AND EXTRACT(EPOCH FROM (NOW() - verification_started_at)) * 1000 >= $2
               AND COALESCE(verification_reason, '') IS DISTINCT FROM $1`,
            [VERIFICATION_MESSAGES.processing_slow, slaMs]
        );
    } catch (error) {
        if (!String(error?.message || "").includes("Unexpected test query")) {
            console.warn("Overdue processing status check skipped:", error.message);
        }
    }
}

async function claimNextQueuedJob(pool) {
    return runWithOptionalTransaction(pool, async db => {
        const res = await db.query(
            `WITH next_job AS (
                SELECT id
                FROM ai_verification_jobs
                WHERE status = 'queued'
                  AND next_run_at <= NOW()
                ORDER BY next_run_at ASC, id ASC
                FOR UPDATE SKIP LOCKED
                LIMIT 1
            )
            UPDATE ai_verification_jobs j
            SET status = 'processing',
                attempts = j.attempts + 1,
                started_at = COALESCE(j.started_at, NOW()),
                updated_at = NOW()
            FROM next_job
            WHERE j.id = next_job.id
            RETURNING j.*`
        );
        return res.rows?.[0] || null;
    });
}

async function isJobStillActive(pool, job) {
    try {
        const res = await pool.query(
            `SELECT id, status, job_generation
             FROM ai_verification_jobs
             WHERE id = $1`,
            [job.id]
        );
        const current = res.rows?.[0];
        if (!current) return false;
        return current.status === "processing" && Number(current.job_generation) === Number(job.job_generation);
    } catch {
        return true;
    }
}

async function processNextVerificationJob(pool, options = {}) {
    await refreshOverdueProcessingStatuses(pool);

    const job = await claimNextQueuedJob(pool);
    if (!job) {
        return { processed: false };
    }

    const payload = job.payload || {};
    const startedAtMs = new Date(job.started_at || job.created_at || Date.now()).getTime();
    const slaMs = getTargetSlaMs();
    const attemptTimeoutMs = options.timeoutMs || getAttemptTimeoutMs();
    const verifierUrl = options.verifierUrl || getAiVerifierUrl();

    try {
        await pool.query(
            `UPDATE machinery
             SET verification_attempts = $2,
                 verification_status = 'processing'
             WHERE id = $1
               AND (verification_job_id IS NULL OR verification_job_id = $3)`,
            [job.machinery_id, job.attempts, job.id]
        );
    } catch {
        // ignore telemetry pre-update failure
    }

    let verification;
    try {
        verification = await verifyListingWithAI(
            pool,
            {
                ownerId: job.owner_id,
                listingId: job.machinery_id,
                name: payload.name,
                type: payload.type,
                brand: payload.brand || "",
                model: payload.model || "",
                description: payload.description || "",
                image_url: payload.image_url,
                images: payload.images || []
            },
            {
                timeoutMs: attemptTimeoutMs,
                verifierUrl
            }
        );
    } catch (unexpectedErr) {
        verification = {
            status: "pending_review",
            adminActive: false,
            confidence: 0,
            detectedCategory: "Verification Error",
            reason: unexpectedErr?.message || "Unexpected AI verification error",
            model: CLIP_MODEL_NAME,
            scores: { error: unexpectedErr?.message || "Unexpected error" },
            imageHashes: [],
            serviceAvailable: false
        };
    }

    if (!(await isJobStillActive(pool, job))) {
        console.info("AI verification job result ignored because a newer job superseded it:", {
            jobId: job.id,
            machineryId: job.machinery_id
        });
        return { processed: true, skipped: true, jobId: job.id };
    }

    const durationMs = Math.max(1, Date.now() - startedAtMs);
    const exceeded60s = durationMs > slaMs;

    if (verification.serviceAvailable === false) {
        const errMsg = String(verification.scores?.error || verification.reason || "AI service unavailable");
        console.error("AI verification attempt failed:", {
            jobId: job.id,
            machineryId: job.machinery_id,
            attempt: job.attempts,
            maxAttempts: job.max_attempts,
            durationMs,
            error: errMsg
        });

        if (Number(job.attempts) < Number(job.max_attempts)) {
            const delayMs = getRetryBaseDelayMs() * Number(job.attempts);
            const nextRunIso = new Date(Date.now() + delayMs).toISOString();
            const retryReason = exceeded60s
                ? VERIFICATION_MESSAGES.processing_slow
                : `AI verification is retrying automatically (attempt ${job.attempts} of ${job.max_attempts}).`;

            await pool.query(
                `UPDATE ai_verification_jobs
                 SET status = 'queued',
                     next_run_at = $2::TIMESTAMPTZ,
                     last_error = $3,
                     duration_ms = $4,
                     updated_at = NOW()
                 WHERE id = $1`,
                [job.id, nextRunIso, errMsg, durationMs]
            );
            await pool.query(
                `UPDATE machinery
                 SET verification_status = 'processing',
                     admin_active = FALSE,
                     verification_attempts = $2,
                     verification_last_error = $3,
                     verification_reason = $4
                 WHERE id = $1`,
                [job.machinery_id, job.attempts, errMsg, retryReason]
            );

            scheduleDelayedRetry(pool, delayMs + 25);
            return { processed: true, retrying: true, jobId: job.id, error: errMsg };
        }

        // Retries exhausted -> mark listing & job as failed without deleting records or images
        const failedScores = {
            ...(verification.scores || {}),
            error: errMsg,
            duration_ms: durationMs,
            attempts: job.attempts,
            sla_target_ms: slaMs,
            exceeded_60s: exceeded60s,
            score_explanation: `Verification job failed after ${job.attempts} attempt(s): ${errMsg}`
        };

        await runWithOptionalTransaction(pool, async db => {
            await db.query(
                `UPDATE ai_verification_jobs
                 SET status = 'failed',
                     completed_at = NOW(),
                     duration_ms = $2,
                     last_error = $3,
                     updated_at = NOW()
                 WHERE id = $1`,
                [job.id, durationMs, errMsg]
            );
            await db.query(
                `UPDATE machinery
                 SET verification_status = 'failed',
                     admin_active = FALSE,
                     verification_confidence = 0,
                     verification_reason = $2,
                     ai_detected_category = 'Verification Failed',
                     ai_raw_scores = $3::JSONB,
                     verified_at = NULL,
                     verification_completed_at = NOW(),
                     verification_duration_ms = $4,
                     verification_attempts = $5,
                     verification_last_error = $6
                 WHERE id = $1
                   AND (verification_job_id IS NULL OR verification_job_id = $7)`,
                [
                    job.machinery_id,
                    VERIFICATION_MESSAGES.failed,
                    JSON.stringify(failedScores),
                    durationMs,
                    job.attempts,
                    errMsg,
                    job.id
                ]
            );
            await recordVerificationAudit(db, {
                machineryId: job.machinery_id,
                ownerId: job.owner_id,
                imageUrl: payload.image_url,
                listingName: payload.name,
                selectedCategory: payload.type,
                verification: {
                    status: "failed",
                    confidence: 0,
                    detectedCategory: "Verification Failed",
                    reason: VERIFICATION_MESSAGES.failed,
                    model: CLIP_MODEL_NAME,
                    scores: failedScores,
                    primarySha256: verification.primarySha256 || null,
                    primaryDhash: null
                },
                jobId: job.id,
                processingDurationMs: durationMs,
                attemptNumber: job.attempts,
                errorMessage: errMsg,
                scoreExplanation: failedScores.score_explanation
            });
        });

        return { processed: true, failed: true, jobId: job.id, error: errMsg };
    }

    // Valid AI decision: approved, pending_review, or rejected
    const finalStatus = normalizeVerificationStatus(verification.status);
    const isApproved = finalStatus === "approved";
    const effectiveAvailability = finalStatus === "rejected"
        ? false
        : (payload.requested_availability ?? true);
    const scoreExplanation = buildScoreExplanation(verification);
    const enrichedScores = {
        ...(verification.scores || {}),
        score_explanation: scoreExplanation,
        duration_ms: durationMs,
        attempts: job.attempts,
        sla_target_ms: slaMs,
        exceeded_60s: exceeded60s
    };

    await runWithOptionalTransaction(pool, async db => {
        await db.query(
            `UPDATE ai_verification_jobs
             SET status = 'completed',
                 completed_at = NOW(),
                 duration_ms = $2,
                 last_error = NULL,
                 updated_at = NOW()
             WHERE id = $1`,
            [job.id, durationMs]
        );
        await db.query(
            `UPDATE machinery
             SET verification_status = $2,
                 admin_active = $3,
                 availability = $4,
                 verification_confidence = $5,
                 verification_reason = $6,
                 ai_detected_category = $7,
                 ai_raw_scores = $8::JSONB,
                 verified_at = CASE WHEN $3 THEN NOW() ELSE NULL END,
                 verification_completed_at = NOW(),
                 verification_duration_ms = $9,
                 verification_attempts = $10,
                 verification_last_error = NULL,
                 correction_requested = FALSE
             WHERE id = $1
               AND (verification_job_id IS NULL OR verification_job_id = $11)`,
            [
                job.machinery_id,
                finalStatus,
                isApproved,
                effectiveAvailability,
                verification.confidence,
                verification.reason,
                verification.detectedCategory,
                JSON.stringify(enrichedScores),
                durationMs,
                job.attempts,
                job.id
            ]
        );
        await recordVerificationAudit(db, {
            machineryId: job.machinery_id,
            ownerId: job.owner_id,
            imageUrl: payload.image_url,
            listingName: payload.name,
            selectedCategory: payload.type,
            verification: {
                ...verification,
                status: finalStatus,
                scores: enrichedScores
            },
            jobId: job.id,
            processingDurationMs: durationMs,
            attemptNumber: job.attempts,
            scoreExplanation
        });
    });

    console.info("AI verification job completed:", {
        jobId: job.id,
        machineryId: job.machinery_id,
        status: finalStatus,
        confidence: verification.confidence,
        durationMs,
        exceeded60s
    });

    return {
        processed: true,
        jobId: job.id,
        status: finalStatus,
        durationMs
    };
}

function scheduleDelayedRetry(pool, delayMs) {
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = setTimeout(() => {
        retryTimer = null;
        triggerWorker(pool);
    }, Math.max(50, delayMs));
    if (typeof retryTimer.unref === "function") retryTimer.unref();
}

function triggerWorker(pool) {
    activePoolRef = pool || activePoolRef;
    if (!activePoolRef) return;

    if (workerRunning) {
        rerunRequested = true;
        return;
    }

    workerRunning = true;
    setImmediate(async () => {
        try {
            do {
                rerunRequested = false;
                let keepGoing = true;
                while (keepGoing) {
                    const res = await processNextVerificationJob(activePoolRef);
                    keepGoing = Boolean(res?.processed && !res?.retrying);
                }
            } while (rerunRequested);
        } catch (error) {
            console.error("AI verification background worker error:", error.message);
        } finally {
            workerRunning = false;
        }
    });
}

async function recoverPendingVerificationJobs(pool) {
    try {
        await pool.query(
            `UPDATE ai_verification_jobs
             SET status = 'queued',
                 next_run_at = NOW(),
                 updated_at = NOW()
             WHERE status = 'processing'`
        );
        const queuedRes = await pool.query(
            `SELECT COUNT(*)::INT AS count
             FROM ai_verification_jobs
             WHERE status = 'queued'`
        );
        const count = Number(queuedRes.rows?.[0]?.count || 0);
        if (count > 0) {
            console.info("Recovered queued AI verification jobs after startup:", { count });
            triggerWorker(pool);
        }
        await refreshOverdueProcessingStatuses(pool);
    } catch (error) {
        if (!String(error?.message || "").includes("Unexpected test query")) {
            console.warn("Could not recover pending AI verification jobs:", error.message);
        }
    }
}

function startVerificationWorker(pool) {
    activePoolRef = pool;
    recoverPendingVerificationJobs(pool);

    if (!pollTimer) {
        pollTimer = setInterval(() => {
            if (activePoolRef) triggerWorker(activePoolRef);
        }, Math.max(1000, Number(process.env.AI_VERIFY_POLL_INTERVAL_MS) || 3000));
        if (typeof pollTimer.unref === "function") pollTimer.unref();
    }

    if (!slaTimer) {
        slaTimer = setInterval(() => {
            if (activePoolRef) refreshOverdueProcessingStatuses(activePoolRef);
        }, 5000);
        if (typeof slaTimer.unref === "function") slaTimer.unref();
    }
}

function stopVerificationWorker() {
    if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
    }
    if (slaTimer) {
        clearInterval(slaTimer);
        slaTimer = null;
    }
    if (retryTimer) {
        clearTimeout(retryTimer);
        retryTimer = null;
    }
    workerRunning = false;
    rerunRequested = false;
}

module.exports = {
    getAttemptTimeoutMs,
    getTargetSlaMs,
    getMaxAttempts,
    getRetryBaseDelayMs,
    buildPayloadSignature,
    enqueueVerificationJob,
    refreshOverdueProcessingStatuses,
    processNextVerificationJob,
    triggerWorker,
    recoverPendingVerificationJobs,
    startVerificationWorker,
    stopVerificationWorker
};
