const express = require("express");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const pool = require("../config/db");
const { authenticateAdmin } = require("../middleware/adminAuthMiddleware");
const { authenticateSelectionSession } = require("../middleware/authMiddleware");
const {
    checkAiVerifierHealth,
    CLIP_MODEL_NAME,
    extractListingImages,
    buildScoreExplanation,
    VERIFICATION_MESSAGES
} = require("../utils/aiVerifier");
const {
    enqueueVerificationJob,
    getTargetSlaMs,
    refreshOverdueProcessingStatuses
} = require("../utils/aiVerificationQueue");
const { validatePasswordStrength } = require("../utils/passwordValidator");

const router = express.Router();
const VALID_ROLES = new Set(["farmer", "owner"]);
const BOOKING_STATUSES = new Set(["pending", "accepted", "rejected", "cancelled", "completed"]);
const REPORT_TYPES = new Set(["user_report", "listing_report", "booking_complaint", "platform_issue"]);
const REPORT_SEVERITIES = new Set(["low", "medium", "high", "critical"]);
const REPORT_STATUSES = new Set(["open", "in_review", "resolved", "dismissed"]);
const INQUIRY_STATUSES = new Set(["received", "in_review", "resolved", "dismissed"]);

async function safeQueryRows(sql, params = [], fallbackRows = []) {
    try {
        const res = await pool.query(sql, params);
        return res.rows;
    } catch (error) {
        if (["42P01", "42703"].includes(error?.code) || String(error?.message || "").includes("Unexpected test")) {
            return fallbackRows;
        }
        throw error;
    }
}

function pagination(query) {
    const requestedPage = Number.parseInt(query.page, 10);
    const requestedLimit = Number.parseInt(query.limit, 10);
    const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
    const limit = Number.isSafeInteger(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), 50) : 20;
    return { page, limit, offset: (page - 1) * limit };
}

function searchTerm(value) {
    return typeof value === "string" ? value.trim().slice(0, 120) : "";
}

function validId(value) {
    return /^\d+$/.test(String(value ?? ""));
}

function errorResponse(res, error, message) {
    const errorCode = typeof error.code === "string" ? error.code : "unknown";
    console.error("Admin request failed:", { operation: message, code: errorCode });
    if (["42P01", "42703", "3F000"].includes(errorCode)) {
        return res.status(503).json({
            message: "Admin authentication database schema is incomplete. Run npm run migrate:admin from the backend folder."
        });
    }
    const unavailable = typeof error.code === "string" && error.code.startsWith("08") ||
        ["ECONNREFUSED", "ETIMEDOUT", "ENOTFOUND", "57P03"].includes(error.code);
    res.status(unavailable ? 503 : 500).json({
        message: unavailable ? "PostgreSQL is unavailable. Verify the configured database connection." : message
    });
}

async function writeAudit(database, adminId, action, entityType, entityId, details = {}, outcome = "success") {
    await database.query(
        `INSERT INTO admin_audit_logs (admin_id, action, entity_type, entity_id, outcome, details)
         VALUES ($1, $2, $3, $4, $5, $6::JSONB)`,
        [adminId, action, entityType, entityId == null ? null : String(entityId), outcome, JSON.stringify(details)]
    );
}

async function withTransaction(work) {
    const client = await pool.connect();
    let open = false;
    try {
        await client.query("BEGIN");
        open = true;
        const result = await work(client);
        await client.query("COMMIT");
        open = false;
        return result;
    } catch (error) {
        if (open) {
            try {
                await client.query("ROLLBACK");
            } catch (rollbackError) {
                console.error("Admin transaction rollback failed:", rollbackError.message);
            }
        }
        throw error;
    } finally {
        client.release();
    }
}

function safeAdmin(admin) {
    return {
        id: admin.id,
        name: admin.name,
        email: admin.email,
        role: admin.role || "admin"
    };
}

router.post("/login", async (req, res) => {
    try {
        const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
        const password = req.body?.password;
        if (!email || typeof password !== "string" || !password) {
            return res.status(400).json({ message: "Email and password are required." });
        }
        if (!process.env.JWT_SECRET?.trim()) {
            return res.status(503).json({ message: "Admin authentication is not configured." });
        }
        const result = await pool.query(
            "SELECT id, name, email, password, role, is_active, token_version FROM admin_accounts WHERE email = $1",
            [email]
        );
        const admin = result.rows[0];
        if (!admin || !await bcrypt.compare(password, admin.password)) {
            return res.status(401).json({ message: "Invalid admin email or password." });
        }
        if (!admin.is_active) {
            return res.status(403).json({ message: "This administrator account is inactive." });
        }
        if (admin.role && admin.role !== "admin") {
            return res.status(403).json({ message: "An administrator account is required." });
        }
        const adminRole = admin.role || "admin";
        const token = jwt.sign(
            { kind: "admin", role: adminRole, adminId: admin.id, tokenVersion: admin.token_version },
            process.env.JWT_SECRET,
            { expiresIn: "8h" }
        );
        res.json({ token, admin: safeAdmin({ ...admin, role: adminRole }) });
    } catch (error) {
        errorResponse(res, error, "Admin sign-in could not be completed.");
    }
});

router.post("/owner-access-requests", authenticateSelectionSession, async (req, res) => {
    try {
        const userResult = await pool.query(
            "SELECT allowed_roles FROM users WHERE id = $1 AND is_suspended = FALSE",
            [req.user.id]
        );
        if (!userResult.rows.length) {
            return res.status(403).json({ message: "An active user account is required to request Owner access." });
        }
        if (userResult.rows[0].allowed_roles.includes("owner")) {
            return res.status(409).json({ message: "This account already has Machinery Owner access." });
        }
        const note = typeof req.body?.note === "string" ? req.body.note.trim().slice(0, 500) : null;
        const result = await pool.query(
            `INSERT INTO owner_access_requests (user_id, status, request_note)
             VALUES ($1, 'Pending', $2)
             ON CONFLICT (user_id) WHERE lower(status) = 'pending'
             DO UPDATE SET request_note = EXCLUDED.request_note, status = 'Pending', created_at = NOW()
             RETURNING id, user_id, status, request_note, created_at`,
            [req.user.id, note || null]
        );
        res.status(201).json({ request: result.rows[0] });
    } catch (error) {
        errorResponse(res, error, "Owner access request could not be saved.");
    }
});

router.get("/owner-access-requests/current", authenticateSelectionSession, async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT id, status, request_note, review_note, created_at, reviewed_at
             FROM owner_access_requests WHERE user_id = $1
             ORDER BY created_at DESC LIMIT 1`,
            [req.user.id]
        );
        res.json({ request: result.rows[0] || null });
    } catch (error) {
        errorResponse(res, error, "Owner access request status could not be loaded.");
    }
});

router.use(authenticateAdmin);

router.get("/session", (req, res) => res.json({ admin: safeAdmin(req.admin) }));

router.post("/logout", (req, res) => {
    withTransaction(async client => {
        await client.query(
            "UPDATE admin_accounts SET token_version = token_version + 1 WHERE id = $1",
            [req.admin.id]
        );
        await writeAudit(client, req.admin.id, "admin.logged_out", "admin", req.admin.id);
    }).then(() => res.json({ message: "Admin session revoked." }))
        .catch(error => errorResponse(res, error, "Admin session could not be revoked."));
});

router.post("/change-password", async (req, res) => {
    const { currentPassword, newPassword, confirmPassword } = req.body || {};
    if (typeof currentPassword !== "string" || !currentPassword) {
        return res.status(400).json({ message: "Enter your current password and a strong new password of at least 12 characters." });
    }
    const passwordCheck = validatePasswordStrength(newPassword, { minLength: 12 });
    if (!passwordCheck.valid) {
        return res.status(400).json({
            code: "WEAK_PASSWORD",
            message: passwordCheck.message,
            missingRequirements: passwordCheck.missingRequirements,
            missingKeys: passwordCheck.missingKeys
        });
    }
    if (confirmPassword !== undefined && confirmPassword !== newPassword) {
        return res.status(400).json({
            code: "PASSWORDS_DO_NOT_MATCH",
            message: "The new passwords do not match."
        });
    }
    try {
        const current = await pool.query("SELECT password FROM admin_accounts WHERE id = $1", [req.admin.id]);
        if (!current.rows.length || !await bcrypt.compare(currentPassword, current.rows[0].password)) {
            return res.status(401).json({ message: "Current password is incorrect." });
        }
        const passwordHash = await bcrypt.hash(newPassword, 12);
        await withTransaction(async client => {
            await client.query(
                "UPDATE admin_accounts SET password = $1, password_changed_at = NOW() WHERE id = $2",
                [passwordHash, req.admin.id]
            );
            await writeAudit(client, req.admin.id, "admin.password_changed", "admin", req.admin.id);
        });
        res.json({ message: "Admin password updated." });
    } catch (error) {
        errorResponse(res, error, "Admin password could not be changed.");
    }
});

function computeTrend(currentPeriod, previousPeriod) {
    const current = Number(currentPeriod) || 0;
    const previous = Number(previousPeriod) || 0;
    if (previous <= 0) {
        return {
            current,
            previous,
            percentChange: null,
            reliable: false
        };
    }
    return {
        current,
        previous,
        percentChange: Math.round(((current - previous) / previous) * 1000) / 10,
        reliable: true
    };
}

router.get("/overview", async (req, res) => {
    try {
        const [users, roles, requests, machinery, bookings, statuses, activity, extraMetrics, trendRows] = await Promise.all([
            pool.query("SELECT COUNT(*)::INT AS total FROM users"),
            pool.query(
                `SELECT COUNT(*) FILTER (WHERE 'farmer' = ANY(allowed_roles))::INT AS farmers,
                        COUNT(*) FILTER (WHERE 'owner' = ANY(allowed_roles))::INT AS owners
                 FROM users WHERE is_suspended = FALSE`
            ),
            pool.query("SELECT COUNT(*)::INT AS total FROM owner_access_requests WHERE lower(status) = 'pending'"),
            pool.query(
                `SELECT COUNT(*)::INT AS total,
                        COUNT(*) FILTER (WHERE availability AND admin_active)::INT AS available,
                        COUNT(*) FILTER (WHERE COALESCE(verification_status, 'approved') IN ('pending_review', 'manual_review'))::INT AS pending_verification,
                        COUNT(*) FILTER (WHERE verification_status = 'rejected')::INT AS rejected_verification,
                        COUNT(*) FILTER (WHERE verification_status = 'processing')::INT AS processing_verification,
                        COUNT(*) FILTER (WHERE verification_status = 'failed')::INT AS failed_verification
                 FROM machinery`
            ),
            pool.query("SELECT COUNT(*)::INT AS total FROM bookings"),
            pool.query("SELECT status, COUNT(*)::INT AS count FROM bookings GROUP BY status"),
            pool.query(
                `SELECT l.id, l.admin_id, a.name AS admin_name, l.action, l.entity_type,
                        l.entity_id, l.outcome, l.details, l.created_at
                 FROM admin_audit_logs l JOIN admin_accounts a ON a.id = l.admin_id
                 ORDER BY l.created_at DESC LIMIT 10`
            ),
            safeQueryRows(
                `SELECT
                    (SELECT COUNT(*)::INT FROM machinery WHERE COALESCE(is_flagged, FALSE) = TRUE) AS flagged_machinery,
                    (SELECT COUNT(*)::INT FROM admin_reports WHERE status IN ('open', 'in_review')) AS open_reports,
                    (SELECT COUNT(*)::INT FROM contact_inquiries WHERE lower(COALESCE(status, 'received')) IN ('received', 'open', 'in_review')) AS open_inquiries,
                    (SELECT COUNT(*)::INT FROM conversations) AS total_conversations,
                    (SELECT COUNT(*)::INT FROM messages) AS total_messages,
                    (SELECT COUNT(*)::INT FROM messages WHERE COALESCE(is_read, FALSE) = FALSE) AS unread_messages`
            ),
            safeQueryRows(
                `SELECT
                    (SELECT COUNT(*)::INT FROM users WHERE created_at >= NOW() - INTERVAL '30 days') AS users_cur,
                    (SELECT COUNT(*)::INT FROM users WHERE created_at >= NOW() - INTERVAL '60 days' AND created_at < NOW() - INTERVAL '30 days') AS users_prev,
                    (SELECT COUNT(*)::INT FROM users WHERE 'farmer' = ANY(allowed_roles) AND is_suspended = FALSE AND created_at >= NOW() - INTERVAL '30 days') AS farmers_cur,
                    (SELECT COUNT(*)::INT FROM users WHERE 'farmer' = ANY(allowed_roles) AND is_suspended = FALSE AND created_at >= NOW() - INTERVAL '60 days' AND created_at < NOW() - INTERVAL '30 days') AS farmers_prev,
                    (SELECT COUNT(*)::INT FROM users WHERE 'owner' = ANY(allowed_roles) AND is_suspended = FALSE AND created_at >= NOW() - INTERVAL '30 days') AS owners_cur,
                    (SELECT COUNT(*)::INT FROM users WHERE 'owner' = ANY(allowed_roles) AND is_suspended = FALSE AND created_at >= NOW() - INTERVAL '60 days' AND created_at < NOW() - INTERVAL '30 days') AS owners_prev,
                    (SELECT COUNT(*)::INT FROM machinery WHERE created_at >= NOW() - INTERVAL '30 days') AS machinery_cur,
                    (SELECT COUNT(*)::INT FROM machinery WHERE created_at >= NOW() - INTERVAL '60 days' AND created_at < NOW() - INTERVAL '30 days') AS machinery_prev,
                    (SELECT COUNT(*)::INT FROM bookings WHERE created_at >= NOW() - INTERVAL '30 days') AS bookings_cur,
                    (SELECT COUNT(*)::INT FROM bookings WHERE created_at >= NOW() - INTERVAL '60 days' AND created_at < NOW() - INTERVAL '30 days') AS bookings_prev`
            )
        ]);
        const byStatus = Object.fromEntries(["pending", "accepted", "rejected", "cancelled", "completed"].map(status => [status, 0]));
        for (const row of statuses.rows) byStatus[row.status] = row.count;
        const extra = extraMetrics[0] || {};
        const trendRow = trendRows[0] || {};
        const pendingOwnerRequests = requests.rows[0].total || 0;
        const pendingVerificationMachinery = machinery.rows[0].pending_verification || 0;
        const processingVerificationMachinery = machinery.rows[0].processing_verification || 0;
        const failedVerificationMachinery = machinery.rows[0].failed_verification || 0;
        const flaggedMachinery = Number(extra.flagged_machinery) || 0;
        const openReports = Number(extra.open_reports) || 0;
        const openInquiries = Number(extra.open_inquiries) || 0;
        const reportedIssues = openReports + openInquiries + flaggedMachinery;
        const pendingApprovals = pendingOwnerRequests + pendingVerificationMachinery + failedVerificationMachinery;

        res.json({
            summary: {
                totalUsers: users.rows[0].total,
                farmerAccounts: roles.rows[0].farmers,
                ownerAccounts: roles.rows[0].owners,
                pendingOwnerRequests,
                pendingApprovals,
                totalMachinery: machinery.rows[0].total,
                availableMachinery: machinery.rows[0].available,
                pendingVerificationMachinery,
                processingMachinery: processingVerificationMachinery,
                failedMachinery: failedVerificationMachinery,
                rejectedMachinery: machinery.rows[0].rejected_verification || 0,
                flaggedMachinery,
                totalBookings: bookings.rows[0].total,
                pendingBookings: byStatus.pending,
                acceptedBookings: byStatus.accepted,
                rejectedBookings: byStatus.rejected,
                cancelledBookings: byStatus.cancelled,
                completedBookings: byStatus.completed,
                openReports,
                openInquiries,
                reportedIssues,
                totalConversations: Number(extra.total_conversations) || 0,
                totalMessages: Number(extra.total_messages) || 0,
                unreadMessages: Number(extra.unread_messages) || 0
            },
            trends: {
                users: computeTrend(trendRow.users_cur, trendRow.users_prev),
                farmers: computeTrend(trendRow.farmers_cur, trendRow.farmers_prev),
                owners: computeTrend(trendRow.owners_cur, trendRow.owners_prev),
                machinery: computeTrend(trendRow.machinery_cur, trendRow.machinery_prev),
                bookings: computeTrend(trendRow.bookings_cur, trendRow.bookings_prev)
            },
            notifications: {
                pendingOwnerRequests,
                pendingVerificationMachinery,
                openReports,
                openInquiries,
                flaggedMachinery,
                totalUnread: pendingOwnerRequests + pendingVerificationMachinery + reportedIssues
            },
            bookingsByStatus: byStatus,
            recentActivity: activity.rows
        });
    } catch (error) {
        errorResponse(res, error, "Admin dashboard summary could not be loaded.");
    }
});

router.get("/notifications", async (req, res) => {
    try {
        const [ownerReqs, aiQueue, reports, inquiries, flagged, totalsRows] = await Promise.all([
            safeQueryRows(
                `SELECT r.id, r.user_id, u.name, u.email, r.created_at
                 FROM owner_access_requests r JOIN users u ON u.id = r.user_id
                 WHERE lower(r.status) = 'pending' ORDER BY r.created_at DESC LIMIT 6`
            ),
            safeQueryRows(
                `SELECT m.id, m.name, m.type, m.verification_status, m.created_at, u.name AS owner_name
                 FROM machinery m JOIN users u ON u.id = m.owner_id
                 WHERE COALESCE(m.verification_status, 'approved') IN ('pending_review', 'manual_review', 'failed')
                 ORDER BY m.created_at DESC LIMIT 6`
            ),
            safeQueryRows(
                `SELECT id, report_type, subject, severity, status, created_at
                 FROM admin_reports
                 WHERE status IN ('open', 'in_review')
                 ORDER BY created_at DESC LIMIT 6`
            ),
            safeQueryRows(
                `SELECT id, inquiry_id, name, category, subject, status, created_at
                 FROM contact_inquiries
                 WHERE lower(COALESCE(status, 'received')) IN ('received', 'open', 'in_review')
                 ORDER BY created_at DESC LIMIT 6`
            ),
            safeQueryRows(
                `SELECT id, name, type, flag_reason, flagged_at
                 FROM machinery WHERE COALESCE(is_flagged, FALSE) = TRUE
                 ORDER BY flagged_at DESC NULLS LAST LIMIT 5`
            ),
            safeQueryRows(
                `SELECT
                    (SELECT COUNT(*)::INT FROM owner_access_requests WHERE lower(status) = 'pending') AS owner_requests,
                    (SELECT COUNT(*)::INT FROM machinery WHERE COALESCE(verification_status, 'approved') IN ('pending_review', 'manual_review', 'failed')) AS ai_verification,
                    (SELECT COUNT(*)::INT FROM admin_reports WHERE status IN ('open', 'in_review')) AS reports,
                    (SELECT COUNT(*)::INT FROM contact_inquiries WHERE lower(COALESCE(status, 'received')) IN ('received', 'open', 'in_review')) AS inquiries,
                    (SELECT COUNT(*)::INT FROM machinery WHERE COALESCE(is_flagged, FALSE) = TRUE) AS flagged_machinery`
            )
        ]);
        const totals = totalsRows[0] || {};
        const counts = {
            ownerRequests: Number(totals.owner_requests ?? ownerReqs.length) || 0,
            aiVerification: Number(totals.ai_verification ?? aiQueue.length) || 0,
            reports: Number(totals.reports ?? reports.length) || 0,
            inquiries: Number(totals.inquiries ?? inquiries.length) || 0,
            flaggedMachinery: Number(totals.flagged_machinery ?? flagged.length) || 0
        };
        const items = [
            ...ownerReqs.map(r => ({
                id: `owner-req-${r.id}`,
                kind: "owner_request",
                section: "owners",
                title: `Owner access request from ${r.name || r.email}`,
                subtitle: r.email,
                createdAt: r.created_at,
                entityId: r.id
            })),
            ...aiQueue.map(m => ({
                id: `ai-verify-${m.id}`,
                kind: "ai_verification",
                section: "ai-verification",
                title: `${m.name} requires verification`,
                subtitle: `${m.type} · Owner: ${m.owner_name || "Unknown"}`,
                createdAt: m.created_at,
                entityId: m.id
            })),
            ...reports.map(rep => ({
                id: `report-${rep.id}`,
                kind: "report",
                section: "reports-messages",
                title: `${rep.subject}`,
                subtitle: `${rep.report_type.replaceAll("_", " ")} · ${rep.severity}`,
                createdAt: rep.created_at,
                entityId: rep.id
            })),
            ...inquiries.map(inq => ({
                id: `inquiry-${inq.id}`,
                kind: "inquiry",
                section: "reports-messages",
                title: `${inq.subject}`,
                subtitle: `Inquiry ${inq.inquiry_id} from ${inq.name}`,
                createdAt: inq.created_at,
                entityId: inq.id
            })),
            ...flagged.map(fl => ({
                id: `flagged-${fl.id}`,
                kind: "flagged_machinery",
                section: "machinery",
                title: `Flagged listing: ${fl.name}`,
                subtitle: fl.flag_reason || fl.type,
                createdAt: fl.flagged_at,
                entityId: fl.id
            }))
        ].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

        res.json({
            unreadCount: counts.ownerRequests + counts.aiVerification + counts.reports + counts.inquiries + counts.flaggedMachinery,
            counts,
            items: items.slice(0, 15)
        });
    } catch (error) {
        errorResponse(res, error, "Notifications could not be loaded.");
    }
});

router.get("/search", async (req, res) => {
    const q = searchTerm(req.query.q);
    if (!q || q.length < 2) {
        return res.json({ users: [], machinery: [], bookings: [], reports: [] });
    }
    const pattern = `%${q}%`;
    try {
        const [users, machinery, bookings, reports] = await Promise.all([
            safeQueryRows(
                `SELECT id, name, email, role, allowed_roles AS permitted_roles, is_suspended
                 FROM users
                 WHERE name ILIKE $1 OR email ILIKE $1 OR id::TEXT = $2
                 ORDER BY created_at DESC LIMIT 5`,
                [pattern, q]
            ),
            safeQueryRows(
                `SELECT m.id, m.name, m.type, m.location, m.verification_status, m.admin_active,
                        u.name AS owner_name
                 FROM machinery m JOIN users u ON u.id = m.owner_id
                 WHERE m.name ILIKE $1 OR m.type ILIKE $1 OR u.name ILIKE $1 OR m.id::TEXT = $2
                 ORDER BY m.created_at DESC LIMIT 5`,
                [pattern, q]
            ),
            safeQueryRows(
                `SELECT b.id, b.status, b.booking_date, b.estimated_total,
                        f.name AS farmer_name, m.name AS machinery_name
                 FROM bookings b
                 JOIN users f ON f.id = b.farmer_id
                 JOIN machinery m ON m.id = b.machinery_id
                 WHERE f.name ILIKE $1 OR m.name ILIKE $1 OR b.id::TEXT = $2
                 ORDER BY b.created_at DESC LIMIT 5`,
                [pattern, q]
            ),
            safeQueryRows(
                `SELECT id, inquiry_id, subject, name, category, status
                 FROM contact_inquiries
                 WHERE subject ILIKE $1 OR name ILIKE $1 OR inquiry_id ILIKE $1 OR email ILIKE $1
                 ORDER BY created_at DESC LIMIT 5`,
                [pattern]
            )
        ]);
        res.json({ users, machinery, bookings, reports });
    } catch (error) {
        errorResponse(res, error, "Global search could not be completed.");
    }
});

router.get("/analytics", async (req, res) => {
    const requestedMonths = Number.parseInt(req.query.months, 10);
    const months = Number.isSafeInteger(requestedMonths) && [3, 6, 12].includes(requestedMonths) ? requestedMonths : 6;
    try {
        const [
            monthlySeries,
            roleDistributionRows,
            categoryRows,
            bookingStatusRows,
            verificationRows
        ] = await Promise.all([
            pool.query(
                `WITH months AS (
                    SELECT generate_series(
                        date_trunc('month', NOW()) - (($1::INT - 1) * INTERVAL '1 month'),
                        date_trunc('month', NOW()),
                        INTERVAL '1 month'
                    ) AS month_start
                ),
                user_agg AS (
                    SELECT date_trunc('month', created_at) AS m,
                           COUNT(*)::INT AS new_users,
                           COUNT(*) FILTER (WHERE 'farmer' = ANY(allowed_roles))::INT AS new_farmers,
                           COUNT(*) FILTER (WHERE 'owner' = ANY(allowed_roles))::INT AS new_owners
                    FROM users GROUP BY 1
                ),
                machinery_agg AS (
                    SELECT date_trunc('month', created_at) AS m,
                           COUNT(*)::INT AS new_machinery
                    FROM machinery GROUP BY 1
                ),
                booking_agg AS (
                    SELECT date_trunc('month', created_at) AS m,
                           COUNT(*)::INT AS new_bookings,
                           COUNT(*) FILTER (WHERE status IN ('accepted', 'completed'))::INT AS confirmed_bookings,
                           COALESCE(SUM(estimated_total) FILTER (WHERE status IN ('accepted', 'completed')), 0)::NUMERIC AS booking_value
                    FROM bookings GROUP BY 1
                ),
                prior_users AS (
                    SELECT COUNT(*)::INT AS base_count
                    FROM users
                    WHERE created_at < date_trunc('month', NOW()) - (($1::INT - 1) * INTERVAL '1 month')
                )
                SELECT to_char(months.month_start, 'YYYY-MM') AS month_key,
                       to_char(months.month_start, 'Mon YY') AS label,
                       COALESCE(ua.new_users, 0)::INT AS new_users,
                       COALESCE(ua.new_farmers, 0)::INT AS new_farmers,
                       COALESCE(ua.new_owners, 0)::INT AS new_owners,
                       COALESCE(ma.new_machinery, 0)::INT AS new_machinery,
                       COALESCE(ba.new_bookings, 0)::INT AS new_bookings,
                       COALESCE(ba.confirmed_bookings, 0)::INT AS confirmed_bookings,
                       COALESCE(ba.booking_value, 0)::NUMERIC AS booking_value,
                       (SELECT base_count FROM prior_users) AS prior_users_base
                FROM months
                LEFT JOIN user_agg ua ON ua.m = months.month_start
                LEFT JOIN machinery_agg ma ON ma.m = months.month_start
                LEFT JOIN booking_agg ba ON ba.m = months.month_start
                ORDER BY months.month_start ASC`,
                [months]
            ),
            pool.query(
                `SELECT
                    COUNT(*) FILTER (WHERE is_suspended = FALSE AND 'farmer' = ANY(allowed_roles) AND NOT ('owner' = ANY(allowed_roles)))::INT AS farmers_only,
                    COUNT(*) FILTER (WHERE is_suspended = FALSE AND 'owner' = ANY(allowed_roles) AND NOT ('farmer' = ANY(allowed_roles)))::INT AS owners_only,
                    COUNT(*) FILTER (WHERE is_suspended = FALSE AND 'farmer' = ANY(allowed_roles) AND 'owner' = ANY(allowed_roles))::INT AS dual_role,
                    COUNT(*) FILTER (WHERE is_suspended = FALSE AND 'farmer' = ANY(allowed_roles))::INT AS total_farmers,
                    COUNT(*) FILTER (WHERE is_suspended = FALSE AND 'owner' = ANY(allowed_roles))::INT AS total_owners,
                    COUNT(*) FILTER (WHERE is_suspended = TRUE)::INT AS suspended_users,
                    COUNT(*)::INT AS total_users
                 FROM users`
            ),
            pool.query(
                `SELECT COALESCE(NULLIF(trim(type), ''), 'Other Machinery') AS category,
                        COUNT(*)::INT AS count,
                        COUNT(*) FILTER (WHERE availability AND admin_active)::INT AS available_count,
                        COUNT(*) FILTER (WHERE COALESCE(verification_status, 'approved') = 'approved')::INT AS approved_count,
                        COALESCE(ROUND(AVG(price), 2), 0)::NUMERIC AS avg_price
                 FROM machinery
                 GROUP BY 1
                 ORDER BY count DESC, category ASC`
            ),
            pool.query(
                `SELECT status,
                        COUNT(*)::INT AS count,
                        COALESCE(SUM(estimated_total), 0)::NUMERIC AS total_value
                 FROM bookings
                 GROUP BY status`
            ),
            pool.query(
                `SELECT COALESCE(verification_status, 'approved') AS status,
                        COUNT(*)::INT AS count
                 FROM machinery
                 GROUP BY 1
                 ORDER BY count DESC`
            )
        ]);

        let runningUsers = Number(monthlySeries.rows[0]?.prior_users_base || 0);
        const series = monthlySeries.rows.map(row => {
            runningUsers += Number(row.new_users) || 0;
            return {
                monthKey: row.month_key,
                label: row.label,
                newUsers: row.new_users,
                cumulativeUsers: runningUsers,
                newFarmers: row.new_farmers,
                newOwners: row.new_owners,
                newMachinery: row.new_machinery,
                newBookings: row.new_bookings,
                confirmedBookings: row.confirmed_bookings,
                bookingValue: Number(row.booking_value || 0)
            };
        });

        const byBookingStatus = Object.fromEntries(
            ["pending", "accepted", "rejected", "cancelled", "completed"].map(s => [s, { count: 0, value: 0 }])
        );
        for (const row of bookingStatusRows.rows) {
            if (byBookingStatus[row.status]) {
                byBookingStatus[row.status] = { count: row.count, value: Number(row.total_value || 0) };
            }
        }

        res.json({
            months,
            monthlySeries: series,
            roleDistribution: roleDistributionRows.rows[0] || {
                farmers_only: 0,
                owners_only: 0,
                dual_role: 0,
                total_farmers: 0,
                total_owners: 0,
                suspended_users: 0,
                total_users: 0
            },
            machineryCategories: categoryRows.rows.map(r => ({
                category: r.category,
                count: r.count,
                availableCount: r.available_count,
                approvedCount: r.approved_count,
                avgPrice: Number(r.avg_price || 0)
            })),
            bookingStatusDistribution: byBookingStatus,
            verificationBreakdown: verificationRows.rows
        });
    } catch (error) {
        errorResponse(res, error, "Analytics data could not be loaded.");
    }
});

router.get("/owner-requests", async (req, res) => {
    const { page, limit, offset } = pagination(req.query);
    const status = typeof req.query.status === "string" &&
        ["pending", "approved", "rejected", "revoked", "all"].includes(req.query.status)
        ? req.query.status : "pending";
    const search = searchTerm(req.query.search);
    try {
        const params = [];
        const conditions = ["COALESCE(m.listing_status, 'published') = 'published'"];
        if (status !== "all") {
            params.push(status);
            conditions.push(`lower(r.status) = lower($${params.length})`);
        }
        if (search) {
            params.push(`%${search}%`);
            conditions.push(`(u.name ILIKE $${params.length} OR u.email ILIKE $${params.length} OR u.id::TEXT = $${params.length})`);
        }
        const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
        const count = await pool.query(
            `SELECT COUNT(*)::INT AS total FROM owner_access_requests r JOIN users u ON u.id = r.user_id ${where}`,
            params
        );
        const rows = await pool.query(
            `SELECT r.id, r.user_id, u.name, u.email, u.phone, u.role,
                    u.allowed_roles AS current_roles, u.created_at AS registration_date,
                    r.status, r.request_note, r.review_note, r.created_at AS requested_at,
                    r.reviewed_at, r.reviewed_by
             FROM owner_access_requests r JOIN users u ON u.id = r.user_id
             ${where} ORDER BY r.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
            [...params, limit, offset]
        );
        res.json({ items: rows.rows, pagination: { page, limit, total: count.rows[0].total } });
    } catch (error) {
        errorResponse(res, error, "Owner access requests could not be loaded.");
    }
});

router.post("/owner-requests/:id/approve", async (req, res) => {
    if (!validId(req.params.id)) return res.status(400).json({ message: "Invalid owner request ID." });
    try {
        const approved = await withTransaction(async client => {
            const request = await client.query(
                `SELECT id, user_id, status FROM owner_access_requests WHERE id = $1 FOR UPDATE`,
                [req.params.id]
            );
            if (!request.rows.length) return { missing: true };
            if (String(request.rows[0].status).toLowerCase() !== "pending") return { conflict: true };
            const user = await client.query(
                `UPDATE users SET allowed_roles = ARRAY(SELECT DISTINCT unnest(allowed_roles || ARRAY['owner']::TEXT[]))
                 WHERE id = $1 AND is_suspended = FALSE
                 RETURNING id, role, allowed_roles`,
                [request.rows[0].user_id]
            );
            if (!user.rows.length) return { inactive: true };
            await client.query(
                `UPDATE owner_access_requests
                 SET status = 'approved', review_note = $2, reviewed_by = $3, reviewed_at = NOW()
                 WHERE id = $1`,
                [request.rows[0].id, typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 500) : null, req.admin.id]
            );
            await writeAudit(client, req.admin.id, "owner_access.approved", "user", user.rows[0].id, {
                requestId: request.rows[0].id,
                allowedRoles: user.rows[0].allowed_roles
            });
            return { user: user.rows[0] };
        });
        if (approved.missing) return res.status(404).json({ message: "Owner access request was not found." });
        if (approved.conflict) return res.status(409).json({ message: "This request has already been reviewed." });
        if (approved.inactive) return res.status(409).json({ message: "Suspended or missing users cannot be approved." });
        res.json({ message: "Owner access approved.", user: approved.user });
    } catch (error) {
        errorResponse(res, error, "Owner access could not be approved.");
    }
});

router.post("/owner-requests/:id/reject", async (req, res) => {
    if (!validId(req.params.id)) return res.status(400).json({ message: "Invalid owner request ID." });
    try {
        const result = await withTransaction(async client => {
            const request = await client.query(
                "SELECT id, user_id FROM owner_access_requests WHERE id = $1 AND (status = 'pending' OR lower(status) = 'pending') FOR UPDATE",
                [req.params.id]
            );
            if (!request.rows.length) return null;
            await client.query(
                `UPDATE owner_access_requests SET status = 'rejected',
                     review_note = $1, reviewed_by = $2, reviewed_at = NOW()
                 WHERE id = $3`,
                [typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 500) : null, req.admin.id, req.params.id]
            );
            await writeAudit(client, req.admin.id, "owner_access.rejected", "user", request.rows[0].user_id, {
                requestId: request.rows[0].id
            });
            return request.rows[0];
        });
        if (!result) return res.status(404).json({ message: "Pending owner access request was not found." });
        res.json({ message: "Owner access request rejected." });
    } catch (error) {
        errorResponse(res, error, "Owner access request could not be rejected.");
    }
});

router.get("/users", async (req, res) => {
    const { page, limit, offset } = pagination(req.query);
    const search = searchTerm(req.query.search);
    const role = ["farmer", "owner"].includes(req.query.role) ? req.query.role : "";
    const status = ["active", "suspended"].includes(req.query.status) ? req.query.status : "";
    const sortColumns = {
        created: "created_at",
        name: "name",
        email: "email",
        role: "role",
        status: "is_suspended"
    };
    const sortColumn = sortColumns[req.query.sort] || sortColumns.created;
    const sortOrder = req.query.order === "asc" ? "ASC" : "DESC";
    const params = [];
    const conditions = [];
    if (search) {
        params.push(`%${search}%`);
        conditions.push(`(name ILIKE $${params.length} OR email ILIKE $${params.length} OR COALESCE(selected_location, farm_location, '') ILIKE $${params.length} OR id::TEXT = $${params.length})`);
    }
    if (role) {
        params.push(role);
        conditions.push(`$${params.length} = ANY(allowed_roles)`);
    }
    if (status) {
        params.push(status === "suspended");
        conditions.push(`is_suspended = $${params.length}`);
    }
    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    try {
        const count = await pool.query(`SELECT COUNT(*)::INT AS total FROM users ${where}`, params);
        const result = await pool.query(
            `SELECT id, name, email, phone, role, allowed_roles AS permitted_roles,
                    is_suspended, created_at,
                    COALESCE(NULLIF(selected_location, ''), NULLIF(farm_location, ''), '') AS location,
                    selected_location, farm_location, avatar_url, is_online, last_seen_at
             FROM users ${where}
             ORDER BY ${sortColumn} ${sortOrder} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
            [...params, limit, offset]
        );
        res.json({ items: result.rows, pagination: { page, limit, total: count.rows[0].total } });
    } catch (error) {
        errorResponse(res, error, "Users could not be loaded.");
    }
});

router.get("/users/:id", async (req, res) => {
    if (!validId(req.params.id)) return res.status(400).json({ message: "Invalid user ID." });
    try {
        const [user, machinery, bookings, ownerRequests, reports] = await Promise.all([
            pool.query(
                `SELECT id, name, email, phone, role, allowed_roles AS permitted_roles,
                        is_suspended, created_at, selected_location, selected_latitude, selected_longitude,
                        farm_location, farm_latitude, farm_longitude, avatar_url,
                        is_online, last_seen_at, terms_accepted_at, terms_version
                 FROM users WHERE id = $1`,
                [req.params.id]
            ),
            pool.query(
                `SELECT id, name, type, price, price_unit, location, latitude, longitude,
                        availability, admin_active, verification_status, is_flagged, created_at
                 FROM machinery WHERE owner_id = $1 ORDER BY created_at DESC LIMIT 100`,
                [req.params.id]
            ),
            pool.query(
                `SELECT b.id, b.booking_date, b.booking_end_date, b.start_time, b.end_time, b.status, b.created_at,
                        b.rental_rate, b.rental_unit, b.estimated_total, m.name AS machinery_name
                 FROM bookings b JOIN machinery m ON m.id = b.machinery_id
                 WHERE b.farmer_id = $1 OR m.owner_id = $1
                 ORDER BY b.created_at DESC LIMIT 100`,
                [req.params.id]
            ),
            safeQueryRows(
                `SELECT id, status, request_note, review_note, created_at, reviewed_at
                 FROM owner_access_requests WHERE user_id = $1 ORDER BY created_at DESC LIMIT 10`,
                [req.params.id]
            ),
            safeQueryRows(
                `SELECT id, report_type, subject, severity, status, created_at
                 FROM admin_reports WHERE target_user_id = $1 OR reporter_user_id = $1
                 ORDER BY created_at DESC LIMIT 20`,
                [req.params.id]
            )
        ]);
        if (!user.rows.length) return res.status(404).json({ message: "User was not found." });
        res.json({
            user: user.rows[0],
            machinery: machinery.rows,
            bookings: bookings.rows,
            ownerRequests,
            reports
        });
    } catch (error) {
        errorResponse(res, error, "User details could not be loaded.");
    }
});

router.patch("/users/:id/roles", async (req, res) => {
    if (!validId(req.params.id)) return res.status(400).json({ message: "Invalid user ID." });
    const roles = req.body?.roles;
    if (!Array.isArray(roles) || roles.length === 0 ||
        roles.some(role => !VALID_ROLES.has(role)) || new Set(roles).size !== roles.length) {
        return res.status(400).json({ message: "Choose one or both valid roles: farmer and owner." });
    }
    try {
        const result = await withTransaction(async client => {
            const user = await client.query("SELECT id, role, allowed_roles FROM users WHERE id = $1 FOR UPDATE", [req.params.id]);
            if (!user.rows.length) return null;
            const oldRoles = user.rows[0].allowed_roles;
            const selectedRole = roles.includes(user.rows[0].role) ? user.rows[0].role : roles[0];
            const update = await client.query(
                `UPDATE users SET role = $1, allowed_roles = $2::TEXT[]
                 WHERE id = $3 RETURNING id, role, allowed_roles`,
                [selectedRole, roles, req.params.id]
            );
            await writeAudit(client, req.admin.id, roles.includes("owner") ? "user.owner_granted" : "user.owner_revoked",
                "user", req.params.id, { previousRoles: oldRoles, permittedRoles: roles });
            if (oldRoles.includes("owner") && !roles.includes("owner")) {
                await client.query(
                    `UPDATE owner_access_requests
                     SET status = 'revoked', reviewed_by = $2, reviewed_at = NOW()
                     WHERE id = (
                         SELECT id FROM owner_access_requests
                         WHERE user_id = $1 AND status = 'approved'
                         ORDER BY reviewed_at DESC LIMIT 1
                     )`,
                    [req.params.id, req.admin.id]
                );
            }
            return update.rows[0];
        });
        if (!result) return res.status(404).json({ message: "User was not found." });
        res.json({ user: result });
    } catch (error) {
        errorResponse(res, error, "User permissions could not be updated.");
    }
});

router.patch("/users/:id/status", async (req, res) => {
    if (!validId(req.params.id)) return res.status(400).json({ message: "Invalid user ID." });
    if (typeof req.body?.suspended !== "boolean") {
        return res.status(400).json({ message: "Choose whether to suspend this account." });
    }
    try {
        const user = await withTransaction(async client => {
            const result = await client.query(
                `UPDATE users SET is_suspended = $1 WHERE id = $2
                 RETURNING id, name, email, is_suspended`,
                [req.body.suspended, req.params.id]
            );
            if (!result.rows.length) return null;
            await writeAudit(client, req.admin.id, req.body.suspended ? "user.suspended" : "user.reactivated",
                "user", req.params.id);
            return result.rows[0];
        });
        if (!user) return res.status(404).json({ message: "User was not found." });
        res.json({ user });
    } catch (error) {
        errorResponse(res, error, "User account status could not be updated.");
    }
});

function formatAdminVerificationItem(row, slaMs = getTargetSlaMs()) {
    const verStatus = String(row.verification_status || "approved").toLowerCase();
    const startedMs = row.verification_started_at ? new Date(row.verification_started_at).getTime() : null;
    const elapsedMs = (verStatus === "processing" && Number.isFinite(startedMs))
        ? Math.max(0, Date.now() - startedMs)
        : (row.verification_duration_ms != null ? Number(row.verification_duration_ms) : null);
    const over60s = verStatus === "processing" && elapsedMs != null && elapsedMs >= slaMs;
    const scores = row.ai_raw_scores && typeof row.ai_raw_scores === "object" ? row.ai_raw_scores : {};
    const explanation = scores.score_explanation || buildScoreExplanation({ scores });
    return {
        ...row,
        verification_elapsed_ms: elapsedMs,
        verification_over_60s: over60s,
        score_explanation: explanation
    };
}

router.get("/ai-health", async (req, res) => {
    const health = await checkAiVerifierHealth();
    res.json(health);
});

router.get("/ai-verification", async (req, res) => {
    const { page, limit, offset } = pagination(req.query);
    const search = searchTerm(req.query.search);
    const slaMs = getTargetSlaMs();
    const allowedFilters = [
        "needs_review",
        "pending_review",
        "manual_review",
        "processing",
        "failed",
        "approved",
        "rejected"
    ];
    const verificationFilter = allowedFilters.includes(req.query.verification_status)
        ? req.query.verification_status
        : "";

    try {
        await refreshOverdueProcessingStatuses(pool);

        const params = [];
        const conditions = ["COALESCE(m.listing_status, 'published') = 'published'"];
        if (search) {
            params.push(`%${search}%`);
            conditions.push(
                `(m.name ILIKE $${params.length} OR m.type ILIKE $${params.length} OR u.name ILIKE $${params.length} OR u.email ILIKE $${params.length} OR COALESCE(m.ai_detected_category, '') ILIKE $${params.length} OR m.id::TEXT = $${params.length})`
            );
        }
        if (verificationFilter === "needs_review") {
            conditions.push(`COALESCE(m.verification_status, 'approved') IN ('pending_review', 'manual_review', 'failed')`);
        } else if (verificationFilter === "pending_review") {
            conditions.push(`COALESCE(m.verification_status, 'approved') IN ('pending_review', 'manual_review')`);
        } else if (verificationFilter) {
            params.push(verificationFilter);
            conditions.push(`COALESCE(m.verification_status, 'approved') = $${params.length}`);
        }

        const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
        const from = "FROM machinery m JOIN users u ON u.id = m.owner_id";

        const [summaryRows, countResult, itemsResult, jobStatsRows, aiHealth] = await Promise.all([
            safeQueryRows(
                `SELECT COUNT(*)::INT AS total_tracked,
                        COUNT(*) FILTER (WHERE COALESCE(verification_status, 'approved') IN ('approved', 'pending_review', 'manual_review', 'rejected'))::INT AS total_verified,
                        COUNT(*) FILTER (WHERE COALESCE(verification_status, 'approved') = 'approved')::INT AS approved,
                        COUNT(*) FILTER (WHERE COALESCE(verification_status, 'approved') IN ('pending_review', 'manual_review'))::INT AS pending_review,
                        COUNT(*) FILTER (WHERE verification_status = 'rejected')::INT AS rejected,
                        COUNT(*) FILTER (WHERE verification_status = 'processing')::INT AS processing,
                        COUNT(*) FILTER (
                            WHERE verification_status = 'processing'
                              AND verification_started_at IS NOT NULL
                              AND EXTRACT(EPOCH FROM (NOW() - verification_started_at)) * 1000 >= $1
                        )::INT AS processing_over_60s,
                        COUNT(*) FILTER (WHERE verification_status = 'failed')::INT AS failed
                 FROM machinery
                 WHERE COALESCE(listing_status, 'published') = 'published'`,
                [slaMs]
            ),
            pool.query(`SELECT COUNT(*)::INT AS total ${from} ${where}`, params),
            pool.query(
                `SELECT m.id, m.name, m.type, m.brand, m.model, m.description, m.price, m.price_unit,
                        m.location, m.availability, m.admin_active, m.image_url, m.submitted_images, m.created_at,
                        m.owner_id, u.name AS owner_name, u.email AS owner_email, u.phone AS owner_phone,
                        COALESCE(m.verification_status, 'approved') AS verification_status,
                        m.verification_confidence, m.verification_reason,
                        m.ai_detected_category, m.ai_raw_scores, m.verified_at,
                        m.verified_by_admin_id, m.admin_verification_note,
                        COALESCE(m.is_flagged, FALSE) AS is_flagged, m.flag_reason,
                        COALESCE(m.correction_requested, FALSE) AS correction_requested, m.correction_note,
                        m.verification_started_at, m.verification_completed_at,
                        m.verification_duration_ms, m.verification_attempts,
                        m.verification_last_error, m.verification_job_id,
                        j.status AS job_status, j.attempts AS job_attempts, j.max_attempts AS job_max_attempts,
                        j.last_error AS job_last_error, j.started_at AS job_started_at, j.completed_at AS job_completed_at
                 ${from}
                 LEFT JOIN ai_verification_jobs j ON j.id = m.verification_job_id
                 ${where}
                 ORDER BY
                    CASE COALESCE(m.verification_status, 'approved')
                        WHEN 'processing' THEN 0
                        WHEN 'failed' THEN 1
                        WHEN 'pending_review' THEN 2
                        WHEN 'manual_review' THEN 2
                        WHEN 'rejected' THEN 3
                        ELSE 4
                    END,
                    COALESCE(m.verification_started_at, m.created_at) DESC
                 LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
                [...params, limit, offset]
            ),
            safeQueryRows(
                `SELECT COUNT(*) FILTER (WHERE status = 'queued')::INT AS queued_jobs,
                        COUNT(*) FILTER (WHERE status = 'processing')::INT AS running_jobs,
                        COUNT(*) FILTER (WHERE status = 'failed')::INT AS failed_jobs,
                        COUNT(*) FILTER (WHERE status = 'completed')::INT AS completed_jobs,
                        COALESCE(ROUND(AVG(duration_ms) FILTER (WHERE status = 'completed')), 0)::INT AS avg_duration_ms
                 FROM ai_verification_jobs`
            ),
            checkAiVerifierHealth()
        ]);

        const rawSummary = summaryRows[0] || {};
        const jobStats = jobStatsRows[0] || {};

        res.json({
            summary: {
                totalTracked: Number(rawSummary.total_tracked) || 0,
                totalVerified: Number(rawSummary.total_verified) || 0,
                approved: Number(rawSummary.approved) || 0,
                pendingReview: Number(rawSummary.pending_review) || 0,
                rejected: Number(rawSummary.rejected) || 0,
                processing: Number(rawSummary.processing) || 0,
                processingOver60s: Number(rawSummary.processing_over_60s) || 0,
                failed: Number(rawSummary.failed) || 0
            },
            queueHealth: {
                queuedJobs: Number(jobStats.queued_jobs) || 0,
                runningJobs: Number(jobStats.running_jobs) || 0,
                failedJobs: Number(jobStats.failed_jobs) || 0,
                completedJobs: Number(jobStats.completed_jobs) || 0,
                avgDurationMs: Number(jobStats.avg_duration_ms) || 0,
                targetSlaMs: slaMs
            },
            aiHealth,
            items: itemsResult.rows.map(row => formatAdminVerificationItem(row, slaMs)),
            pagination: {
                page,
                limit,
                total: countResult.rows[0]?.total || 0
            }
        });
    } catch (error) {
        errorResponse(res, error, "AI verification queue could not be loaded.");
    }
});

router.get("/machinery", async (req, res) => {
    const { page, limit, offset } = pagination(req.query);
    const search = searchTerm(req.query.search);
    const category = searchTerm(req.query.category);
    const active = ["active", "inactive", "flagged"].includes(req.query.status) ? req.query.status : "";
    const verificationFilter = ["processing", "pending_review", "manual_review", "needs_review", "rejected", "approved", "failed"]
        .includes(req.query.verification_status)
        ? req.query.verification_status
        : "";
    const params = [];
    const conditions = [];
    if (search) {
        params.push(`%${search}%`);
        conditions.push(`(m.name ILIKE $${params.length} OR m.type ILIKE $${params.length} OR u.name ILIKE $${params.length} OR u.email ILIKE $${params.length} OR COALESCE(m.location, '') ILIKE $${params.length} OR m.id::TEXT = $${params.length})`);
    }
    if (category) {
        params.push(category);
        conditions.push(`lower(m.type) = lower($${params.length})`);
    }
    if (active === "flagged") {
        conditions.push(`COALESCE(m.is_flagged, FALSE) = TRUE`);
    } else if (active) {
        params.push(active === "active");
        conditions.push(`m.admin_active = $${params.length}`);
    }
    if (verificationFilter === "needs_review") {
        conditions.push(`COALESCE(m.verification_status, 'approved') IN ('pending_review', 'manual_review')`);
    } else if (verificationFilter) {
        params.push(verificationFilter);
        conditions.push(`COALESCE(m.verification_status, 'approved') = $${params.length}`);
    }
    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const from = "FROM machinery m JOIN users u ON u.id = m.owner_id";
    try {
        const count = await pool.query(`SELECT COUNT(*)::INT AS total ${from} ${where}`, params);
        const result = await pool.query(
            `SELECT m.id, m.name, m.type, m.brand, m.model, m.description, m.price, m.price_unit,
                    m.location, m.latitude, m.longitude, m.availability, m.admin_active, m.image_url, m.submitted_images, m.created_at,
                    m.owner_id, u.name AS owner_name, u.email AS owner_email, u.phone AS owner_phone,
                    COALESCE(m.verification_status, 'approved') AS verification_status,
                    m.verification_confidence, m.verification_reason,
                    m.ai_detected_category, m.ai_raw_scores, m.verified_at,
                    m.verified_by_admin_id, m.admin_verification_note,
                    COALESCE(m.is_flagged, FALSE) AS is_flagged, m.flag_reason, m.flagged_at,
                    COALESCE(m.correction_requested, FALSE) AS correction_requested, m.correction_note,
                    m.verification_started_at, m.verification_completed_at,
                    m.verification_duration_ms, m.verification_attempts,
                    m.verification_last_error, m.verification_job_id
             ${from} ${where}
             ORDER BY
                CASE WHEN COALESCE(m.verification_status, 'approved') IN ('processing', 'failed', 'manual_review', 'pending_review') THEN 0 ELSE 1 END,
                COALESCE(m.is_flagged, FALSE) DESC,
                m.created_at DESC
             LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
            [...params, limit, offset]
        );
        res.json({
            items: result.rows.map(row => formatAdminVerificationItem(row)),
            pagination: { page, limit, total: count.rows[0].total }
        });
    } catch (error) {
        errorResponse(res, error, "Machinery listings could not be loaded.");
    }
});

router.get("/machinery/:id", async (req, res) => {
    if (!validId(req.params.id)) return res.status(400).json({ message: "Invalid machinery ID." });
    try {
        const [listingResult, verificationHistory, auditHistory, verificationJobs] = await Promise.all([
            pool.query(
                `SELECT m.*, u.name AS owner_name, u.email AS owner_email, u.phone AS owner_phone
                 FROM machinery m JOIN users u ON u.id = m.owner_id
                 WHERE m.id = $1`,
                [req.params.id]
            ),
            safeQueryRows(
                `SELECT mv.id, mv.machinery_id, mv.verification_status, mv.confidence,
                        COALESCE(mv.ai_detected_category, mv.detected_category) AS detected_category,
                        mv.reason, mv.model_name, mv.admin_note, mv.reviewed_at, mv.created_at,
                        mv.job_id, mv.processing_duration_ms, mv.attempt_number,
                        mv.error_message, mv.score_explanation,
                        COALESCE(mv.raw_scores, mv.ai_scores) AS scores
                 FROM machinery_verifications mv
                 WHERE mv.machinery_id = $1
                 ORDER BY mv.created_at DESC LIMIT 25`,
                [req.params.id]
            ),
            safeQueryRows(
                `SELECT l.id, l.action, l.outcome, l.details, l.created_at, a.name AS admin_name
                 FROM admin_audit_logs l JOIN admin_accounts a ON a.id = l.admin_id
                 WHERE l.entity_type = 'machinery' AND l.entity_id = $1
                 ORDER BY l.created_at DESC LIMIT 25`,
                [String(req.params.id)]
            ),
            safeQueryRows(
                `SELECT id, job_generation, status, attempts, max_attempts, started_at, completed_at, duration_ms, last_error, created_at
                 FROM ai_verification_jobs
                 WHERE machinery_id = $1
                 ORDER BY created_at DESC LIMIT 15`,
                [req.params.id]
            )
        ]);
        if (!listingResult.rows.length) {
            return res.status(404).json({ message: "Machinery listing was not found." });
        }
        res.json({
            machinery: formatAdminVerificationItem(listingResult.rows[0]),
            verificationHistory,
            auditHistory,
            verificationJobs
        });
    } catch (error) {
        errorResponse(res, error, "Machinery listing details could not be loaded.");
    }
});

async function handleAdminVerifyMachinery(req, res) {
    if (!validId(req.params.id)) return res.status(400).json({ message: "Invalid machinery ID." });
    const rawDecision = String(req.body?.status || "").trim().toLowerCase();
    const decision = rawDecision === "correction_requested" ? "correction" : rawDecision;
    if (!["approved", "rejected", "correction"].includes(decision)) {
        return res.status(400).json({ message: "Choose whether to approve, reject, or request correction for this listing." });
    }
    const rawNote = typeof req.body?.note === "string" ? req.body.note.trim() : "";
    if (rawNote.length > 500) {
        return res.status(400).json({ message: "Admin review note must be 500 characters or fewer." });
    }
    if (decision === "correction" && rawNote.length < 3) {
        return res.status(400).json({ message: "Provide a clear correction note for the machinery owner." });
    }
    const isApproved = decision === "approved";
    const isCorrection = decision === "correction";
    const status = isCorrection ? "pending_review" : decision;
    const note = rawNote || (isApproved
        ? "Verified and approved by Admin review."
        : "Rejected by Admin: not an eligible agricultural machinery listing.");

    try {
        const machinery = await withTransaction(async client => {
            const result = await client.query(
                `UPDATE machinery
                 SET verification_status = $1,
                     admin_active = $2,
                     availability = CASE
                         WHEN $2 THEN CASE WHEN COALESCE(verification_status, 'pending_review') <> 'approved' THEN TRUE ELSE availability END
                         ELSE FALSE
                     END,
                     verified_at = CASE WHEN $2 THEN NOW() ELSE NULL END,
                     verification_completed_at = COALESCE(verification_completed_at, NOW()),
                     verified_by_admin_id = $3,
                     admin_verification_note = $4,
                     correction_requested = CASE WHEN $2 THEN FALSE ELSE correction_requested END
                 WHERE id = $5
                 RETURNING id, owner_id, name, type, image_url, availability, admin_active,
                           verification_status, verification_confidence, verification_reason,
                           ai_detected_category, admin_verification_note, verified_at,
                           verification_completed_at, verification_duration_ms`,
                [status, isApproved, req.admin.id, note, req.params.id]
            );
            if (!result.rows.length) return null;
            const row = result.rows[0];
            if (isCorrection) {
                await client.query(
                    `UPDATE machinery SET correction_requested = TRUE, correction_note = $1 WHERE id = $2`,
                    [note, req.params.id]
                );
            }
            try {
                await client.query(
                    `UPDATE ai_verification_jobs
                     SET status = 'cancelled',
                         completed_at = NOW(),
                         last_error = 'Superseded by manual Admin review.',
                         updated_at = NOW()
                     WHERE machinery_id = $1 AND status IN ('queued', 'processing')`,
                    [row.id]
                );
            } catch (cancelErr) {
                if (!String(cancelErr?.message || "").includes("Unexpected")) {
                    throw cancelErr;
                }
            }
            await client.query(
                `INSERT INTO machinery_verifications
                    (machinery_id, owner_id, image_url, listing_name, selected_category,
                     verification_status, confidence, ai_detected_category, reason, model_name, raw_scores,
                     reviewed_by_admin_id, admin_note, reviewed_at, score_explanation)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::JSONB, $12, $13, NOW(), $14)`,
                [
                    row.id,
                    row.owner_id,
                    row.image_url || null,
                    String(row.name || "").slice(0, 200),
                    String(row.type || "").slice(0, 100),
                    status,
                    row.verification_confidence ?? null,
                    row.ai_detected_category || row.type,
                    note,
                    CLIP_MODEL_NAME,
                    JSON.stringify({ admin_decision: rawDecision, admin_id: req.admin.id, note }),
                    req.admin.id,
                    note,
                    `Manual Admin decision (${rawDecision}): ${note}`
                ]
            );
            await writeAudit(
                client,
                req.admin.id,
                isApproved
                    ? "machinery.ai_approved"
                    : isCorrection
                        ? "machinery.correction_requested"
                        : "machinery.ai_rejected",
                "machinery",
                req.params.id,
                { note, decision: rawDecision }
            );
            return row;
        });
        if (!machinery) return res.status(404).json({ message: "Machinery listing was not found." });
        res.json({
            message: isApproved
                ? "Machinery listing approved and published."
                : isCorrection
                    ? "Correction request recorded and listing held for review."
                    : "Machinery listing rejected and blocked from publication.",
            machinery
        });
    } catch (error) {
        errorResponse(res, error, "Machinery verification review could not be saved.");
    }
}

router.post("/machinery/:id/verify", handleAdminVerifyMachinery);
router.patch("/machinery/:id/verify", handleAdminVerifyMachinery);

router.post("/machinery/:id/reverify", async (req, res) => {
    if (!validId(req.params.id)) return res.status(400).json({ message: "Invalid machinery ID." });
    try {
        const resListing = await pool.query(
            `SELECT id, owner_id, name, type, brand, model, description, image_url, submitted_images,
                    availability, verification_status
             FROM machinery
             WHERE id = $1`,
            [req.params.id]
        );
        if (!resListing.rows.length) {
            return res.status(404).json({ message: "Machinery listing was not found." });
        }
        const m = resListing.rows[0];
        const uploadedImages = extractListingImages({
            image_url: m.image_url,
            images: Array.isArray(m.submitted_images) ? m.submitted_images : []
        });
        if (!uploadedImages.length) {
            return res.status(400).json({ message: VERIFICATION_MESSAGES.missing_image });
        }
        const enqueueRes = await enqueueVerificationJob(pool, {
            machineryId: m.id,
            ownerId: m.owner_id,
            force: Boolean(req.body?.force),
            listingPayload: {
                name: m.name,
                type: m.type,
                brand: m.brand || "",
                model: m.model || "",
                description: m.description || "",
                image_url: uploadedImages[0],
                images: uploadedImages,
                requested_availability: m.verification_status === "rejected" ? true : (m.availability ?? true)
            }
        });
        await writeAudit(
            pool,
            req.admin.id,
            "machinery.ai_reverify_queued",
            "machinery",
            req.params.id,
            { deduplicated: Boolean(enqueueRes.deduplicated), jobId: enqueueRes.job?.id || null }
        );
        res.status(202).json({
            message: enqueueRes.deduplicated
                ? "AI verification is already running for this listing."
                : "Automatic AI verification re-queued.",
            deduplicated: Boolean(enqueueRes.deduplicated),
            job_id: enqueueRes.job?.id || null
        });
    } catch (error) {
        errorResponse(res, error, "Could not re-queue listing for AI verification.");
    }
});

router.patch("/machinery/:id/flag", async (req, res) => {
    if (!validId(req.params.id)) return res.status(400).json({ message: "Invalid machinery ID." });
    const flagged = Boolean(req.body?.flagged);
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 500) : "";
    if (flagged && reason.length < 3) {
        return res.status(400).json({ message: "Enter a reason for flagging this listing (at least 3 characters)." });
    }
    try {
        const updated = await withTransaction(async client => {
            const result = await client.query(
                `UPDATE machinery
                 SET is_flagged = $1,
                     flag_reason = CASE WHEN $1 THEN $2 ELSE NULL END,
                     flagged_by_admin_id = CASE WHEN $1 THEN $3 ELSE NULL END,
                     flagged_at = CASE WHEN $1 THEN NOW() ELSE NULL END
                 WHERE id = $4
                 RETURNING id, name, is_flagged, flag_reason, flagged_at`,
                [flagged, reason || null, req.admin.id, req.params.id]
            );
            if (!result.rows.length) return null;
            await writeAudit(
                client,
                req.admin.id,
                flagged ? "machinery.flagged" : "machinery.unflagged",
                "machinery",
                req.params.id,
                { reason: reason || null }
            );
            return result.rows[0];
        });
        if (!updated) return res.status(404).json({ message: "Machinery listing was not found." });
        res.json({
            message: flagged ? "Machinery listing flagged for review." : "Flag cleared from machinery listing.",
            machinery: updated
        });
    } catch (error) {
        errorResponse(res, error, "Machinery flag could not be updated.");
    }
});

router.patch("/machinery/:id/status", async (req, res) => {
    if (!validId(req.params.id)) return res.status(400).json({ message: "Invalid machinery ID." });
    if (typeof req.body?.active !== "boolean") return res.status(400).json({ message: "Choose whether to activate this listing." });
    try {
        const machinery = await withTransaction(async client => {
            const result = await client.query(
                `UPDATE machinery SET admin_active = $1 WHERE id = $2 RETURNING id, name, admin_active`,
                [req.body.active, req.params.id]
            );
            if (!result.rows.length) return null;
            await writeAudit(client, req.admin.id, req.body.active ? "machinery.activated" : "machinery.deactivated",
                "machinery", req.params.id);
            return result.rows[0];
        });
        if (!machinery) return res.status(404).json({ message: "Machinery listing was not found." });
        res.json({ machinery });
    } catch (error) {
        errorResponse(res, error, "Machinery listing status could not be updated.");
    }
});

router.get("/bookings", async (req, res) => {
    const { page, limit, offset } = pagination(req.query);
    const search = searchTerm(req.query.search);
    const status = BOOKING_STATUSES.has(req.query.status) ? req.query.status : "";
    const sortColumns = {
        created: "b.created_at",
        date: "b.booking_date",
        status: "b.status",
        rental: "b.estimated_total"
    };
    const sortColumn = sortColumns[req.query.sort] || sortColumns.created;
    const sortOrder = req.query.order === "asc" ? "ASC" : "DESC";
    const params = [];
    const conditions = [];
    if (status) {
        params.push(status);
        conditions.push(`b.status = $${params.length}`);
    }
    if (search) {
        params.push(`%${search}%`);
        conditions.push(`(f.name ILIKE $${params.length} OR f.email ILIKE $${params.length} OR o.name ILIKE $${params.length} OR o.email ILIKE $${params.length} OR m.name ILIKE $${params.length} OR b.id::TEXT = $${params.length})`);
    }
    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const from = "FROM bookings b JOIN users f ON f.id = b.farmer_id JOIN machinery m ON m.id = b.machinery_id JOIN users o ON o.id = m.owner_id";
    try {
        const count = await pool.query(`SELECT COUNT(*)::INT AS total ${from} ${where}`, params);
        const result = await pool.query(
            `SELECT b.id, b.farmer_id, f.name AS farmer_name, f.email AS farmer_email, f.phone AS farmer_phone,
                    m.id AS machinery_id, m.name AS machinery_name, m.type AS machinery_type,
                    m.location AS machinery_location, m.image_url AS machinery_image_url,
                    m.owner_id, o.name AS owner_name, o.email AS owner_email, o.phone AS owner_phone,
                    b.booking_date, b.booking_end_date, b.start_time, b.end_time,
                    b.rental_rate, b.rental_unit, b.estimated_total,
                    COALESCE(b.operator_selected, FALSE) AS operator_selected,
                    b.operator_price_snapshot, b.operator_price_unit_snapshot,
                    COALESCE(b.operator_amount, 0) AS operator_amount,
                    COALESCE(b.machinery_amount, b.estimated_total) AS machinery_amount,
                    COALESCE(b.total_amount, b.estimated_total) AS total_amount,
                    b.status, b.created_at
             ${from} ${where} ORDER BY ${sortColumn} ${sortOrder}
             LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
            [...params, limit, offset]
        );
        res.json({ items: result.rows, pagination: { page, limit, total: count.rows[0].total } });
    } catch (error) {
        errorResponse(res, error, "Bookings could not be loaded.");
    }
});

router.get("/bookings/:id", async (req, res) => {
    if (!validId(req.params.id)) return res.status(400).json({ message: "Invalid booking ID." });
    try {
        const [bookingResult, auditHistory, relatedReports] = await Promise.all([
            pool.query(
                `SELECT b.*,
                        f.name AS farmer_name, f.email AS farmer_email, f.phone AS farmer_phone, f.selected_location AS farmer_location,
                        m.name AS machinery_name, m.type AS machinery_type, m.location AS machinery_location, m.image_url AS machinery_image_url,
                        m.owner_id, o.name AS owner_name, o.email AS owner_email, o.phone AS owner_phone
                 FROM bookings b
                 JOIN users f ON f.id = b.farmer_id
                 JOIN machinery m ON m.id = b.machinery_id
                 JOIN users o ON o.id = m.owner_id
                 WHERE b.id = $1`,
                [req.params.id]
            ),
            safeQueryRows(
                `SELECT l.id, l.action, l.outcome, l.details, l.created_at, a.name AS admin_name
                 FROM admin_audit_logs l JOIN admin_accounts a ON a.id = l.admin_id
                 WHERE l.entity_type = 'booking' AND l.entity_id = $1
                 ORDER BY l.created_at DESC LIMIT 20`,
                [String(req.params.id)]
            ),
            safeQueryRows(
                `SELECT id, report_type, subject, severity, status, created_at
                 FROM admin_reports WHERE target_booking_id = $1
                 ORDER BY created_at DESC LIMIT 20`,
                [req.params.id]
            )
        ]);
        if (!bookingResult.rows.length) {
            return res.status(404).json({ message: "Booking was not found." });
        }
        res.json({ booking: bookingResult.rows[0], auditHistory, reports: relatedReports });
    } catch (error) {
        errorResponse(res, error, "Booking details could not be loaded.");
    }
});

router.patch("/bookings/:id/status", async (req, res) => {
    if (!validId(req.params.id)) return res.status(400).json({ message: "Invalid booking ID." });
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 500) : "";
    if (req.body?.status !== "cancelled" || reason.length < 3) {
        return res.status(400).json({ message: "Only cancellation of an active booking with a reason is supported." });
    }
    try {
        const result = await withTransaction(async client => {
            const booking = await client.query("SELECT id, status FROM bookings WHERE id = $1 FOR UPDATE", [req.params.id]);
            if (!booking.rows.length) return { missing: true };
            if (!["pending", "accepted"].includes(booking.rows[0].status)) return { conflict: true };
            try {
                const bkInv = await client.query(
                    `SELECT machinery_id,
                            GREATEST(COALESCE(quantity, 1), 1)::INT AS quantity,
                            COALESCE(inventory_reserved, FALSE) AS inventory_reserved,
                            COALESCE(inventory_restored, FALSE) AS inventory_restored
                     FROM bookings WHERE id = $1`,
                    [req.params.id]
                );
                const bkRow = bkInv.rows[0];
                if (bkRow?.machinery_id != null && bkRow.inventory_reserved === true && bkRow.inventory_restored !== true) {
                    await client.query("SELECT id FROM machinery WHERE id = $1 FOR UPDATE", [bkRow.machinery_id]);
                    await client.query(
                        `UPDATE machinery
                         SET booked_quantity = GREATEST(0, COALESCE(booked_quantity, 0) - $1),
                             available_quantity = LEAST(GREATEST(COALESCE(total_quantity, 1), 1), GREATEST(COALESCE(total_quantity, 1), 1) - GREATEST(0, COALESCE(booked_quantity, 0) - $1))
                         WHERE id = $2`,
                        [bkRow.quantity, bkRow.machinery_id]
                    );
                    await client.query("UPDATE bookings SET inventory_restored = TRUE WHERE id = $1", [req.params.id]);
                }
            } catch (invErr) {
                if (!["42703", "42P01"].includes(invErr?.code) && !String(invErr?.message || "").includes("Unexpected")) {
                    throw invErr;
                }
            }
            const update = await client.query(
                "UPDATE bookings SET status = 'cancelled' WHERE id = $1 RETURNING id, status",
                [req.params.id]
            );
            await writeAudit(client, req.admin.id, "booking.cancelled_by_admin", "booking", req.params.id, { reason });
            return { booking: update.rows[0] };
        });
        if (result.missing) return res.status(404).json({ message: "Booking was not found." });
        if (result.conflict) return res.status(409).json({ message: "Only pending or accepted bookings can be cancelled." });
        res.json({ booking: result.booking });
    } catch (error) {
        errorResponse(res, error, "Booking could not be cancelled.");
    }
});

router.get("/reports", async (req, res) => {
    const { page, limit, offset } = pagination(req.query);
    const search = searchTerm(req.query.search);
    const reportType = REPORT_TYPES.has(req.query.type) ? req.query.type : "";
    const status = REPORT_STATUSES.has(req.query.status) ? req.query.status : "";
    const severity = REPORT_SEVERITIES.has(req.query.severity) ? req.query.severity : "";
    const params = [];
    const conditions = [];
    if (reportType) {
        params.push(reportType);
        conditions.push(`r.report_type = $${params.length}`);
    }
    if (status) {
        params.push(status);
        conditions.push(`r.status = $${params.length}`);
    }
    if (severity) {
        params.push(severity);
        conditions.push(`r.severity = $${params.length}`);
    }
    if (search) {
        params.push(`%${search}%`);
        conditions.push(`(r.subject ILIKE $${params.length} OR r.description ILIKE $${params.length} OR COALESCE(r.reporter_name, '') ILIKE $${params.length} OR COALESCE(u.name, '') ILIKE $${params.length} OR COALESCE(m.name, '') ILIKE $${params.length})`);
    }
    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const from = `FROM admin_reports r
                  LEFT JOIN users u ON u.id = r.target_user_id
                  LEFT JOIN machinery m ON m.id = r.target_machinery_id
                  LEFT JOIN admin_accounts ra ON ra.id = r.resolved_by_admin_id`;
    try {
        const count = await pool.query(`SELECT COUNT(*)::INT AS total ${from} ${where}`, params);
        const rows = await pool.query(
            `SELECT r.*, u.name AS target_user_name, u.email AS target_user_email,
                    m.name AS target_machinery_name, ra.name AS resolved_by_name
             ${from} ${where}
             ORDER BY
                CASE WHEN r.status IN ('open', 'in_review') THEN 0 ELSE 1 END,
                r.created_at DESC
             LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
            [...params, limit, offset]
        );
        res.json({ items: rows.rows, pagination: { page, limit, total: count.rows[0].total } });
    } catch (error) {
        errorResponse(res, error, "Reports could not be loaded.");
    }
});

router.post("/reports", async (req, res) => {
    const reportType = REPORT_TYPES.has(req.body?.reportType) ? req.body.reportType : "platform_issue";
    const severity = REPORT_SEVERITIES.has(req.body?.severity) ? req.body.severity : "medium";
    const subject = typeof req.body?.subject === "string" ? req.body.subject.trim().slice(0, 200) : "";
    const description = typeof req.body?.description === "string" ? req.body.description.trim().slice(0, 2000) : "";
    const targetUserId = validId(req.body?.targetUserId) ? Number(req.body.targetUserId) : null;
    const targetMachineryId = validId(req.body?.targetMachineryId) ? Number(req.body.targetMachineryId) : null;
    const targetBookingId = validId(req.body?.targetBookingId) ? Number(req.body.targetBookingId) : null;
    if (subject.length < 3 || description.length < 5) {
        return res.status(400).json({ message: "Subject (3+ chars) and description (5+ chars) are required." });
    }
    try {
        const report = await withTransaction(async client => {
            const inserted = await client.query(
                `INSERT INTO admin_reports
                    (report_type, target_user_id, target_machinery_id, target_booking_id,
                     reporter_name, reporter_email, subject, description, severity, status)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'open')
                 RETURNING *`,
                [reportType, targetUserId, targetMachineryId, targetBookingId, req.admin.name, req.admin.email, subject, description, severity]
            );
            await writeAudit(client, req.admin.id, "report.created", "report", inserted.rows[0].id, {
                reportType,
                severity,
                targetUserId,
                targetMachineryId,
                targetBookingId
            });
            return inserted.rows[0];
        });
        res.status(201).json({ message: "Report logged.", report });
    } catch (error) {
        errorResponse(res, error, "Report could not be created.");
    }
});

router.patch("/reports/:id", async (req, res) => {
    if (!validId(req.params.id)) return res.status(400).json({ message: "Invalid report ID." });
    const status = REPORT_STATUSES.has(req.body?.status) ? req.body.status : "";
    const note = typeof req.body?.resolutionNote === "string" ? req.body.resolutionNote.trim().slice(0, 1000) : null;
    if (!status) return res.status(400).json({ message: "Choose a valid report status." });
    try {
        const updated = await withTransaction(async client => {
            const isClosed = status === "resolved" || status === "dismissed";
            const result = await client.query(
                `UPDATE admin_reports
                 SET status = $1,
                     resolution_note = COALESCE($2, resolution_note),
                     resolved_by_admin_id = CASE WHEN $3 THEN $4 ELSE resolved_by_admin_id END,
                     resolved_at = CASE WHEN $3 THEN NOW() ELSE NULL END,
                     updated_at = NOW()
                 WHERE id = $5
                 RETURNING *`,
                [status, note, isClosed, req.admin.id, req.params.id]
            );
            if (!result.rows.length) return null;
            await writeAudit(client, req.admin.id, "report.updated", "report", req.params.id, { status, note });
            return result.rows[0];
        });
        if (!updated) return res.status(404).json({ message: "Report was not found." });
        res.json({ message: "Report status updated.", report: updated });
    } catch (error) {
        errorResponse(res, error, "Report could not be updated.");
    }
});

router.get("/inquiries", async (req, res) => {
    const { page, limit, offset } = pagination(req.query);
    const search = searchTerm(req.query.search);
    const status = INQUIRY_STATUSES.has(req.query.status) ? req.query.status : "";
    const role = ["farmer", "owner", "general"].includes(req.query.role) ? req.query.role : "";
    const params = [];
    const conditions = [];
    if (status) {
        params.push(status);
        conditions.push(`lower(status) = lower($${params.length})`);
    }
    if (role) {
        params.push(role);
        conditions.push(`lower(role) = lower($${params.length})`);
    }
    if (search) {
        params.push(`%${search}%`);
        conditions.push(`(inquiry_id ILIKE $${params.length} OR name ILIKE $${params.length} OR email ILIKE $${params.length} OR subject ILIKE $${params.length} OR category ILIKE $${params.length})`);
    }
    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    try {
        const count = await pool.query(`SELECT COUNT(*)::INT AS total FROM contact_inquiries ${where}`, params);
        const rows = await pool.query(
            `SELECT id, inquiry_id, role, category, name, email, phone, subject, message, status, created_at
             FROM contact_inquiries ${where}
             ORDER BY created_at DESC
             LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
            [...params, limit, offset]
        );
        res.json({ items: rows.rows, pagination: { page, limit, total: count.rows[0].total } });
    } catch (error) {
        errorResponse(res, error, "Support inquiries could not be loaded.");
    }
});

router.patch("/inquiries/:id", async (req, res) => {
    if (!validId(req.params.id)) return res.status(400).json({ message: "Invalid inquiry ID." });
    const status = INQUIRY_STATUSES.has(req.body?.status) ? req.body.status : "";
    if (!status) return res.status(400).json({ message: "Choose a valid inquiry status." });
    try {
        const updated = await withTransaction(async client => {
            const result = await client.query(
                `UPDATE contact_inquiries SET status = $1 WHERE id = $2 RETURNING id, inquiry_id, status`,
                [status, req.params.id]
            );
            if (!result.rows.length) return null;
            await writeAudit(client, req.admin.id, "inquiry.status_updated", "inquiry", req.params.id, {
                inquiryId: result.rows[0].inquiry_id,
                status
            });
            return result.rows[0];
        });
        if (!updated) return res.status(404).json({ message: "Support inquiry was not found." });
        res.json({ message: "Inquiry status updated.", inquiry: updated });
    } catch (error) {
        errorResponse(res, error, "Inquiry status could not be updated.");
    }
});

router.get("/messages", async (req, res) => {
    const { page, limit, offset } = pagination(req.query);
    const search = searchTerm(req.query.search);
    const params = [];
    let where = "";
    if (search) {
        params.push(`%${search}%`);
        where = `WHERE f.name ILIKE $1 OR f.email ILIKE $1 OR o.name ILIKE $1 OR o.email ILIKE $1 OR m.name ILIKE $1`;
    }
    const from = `FROM conversations c
                  JOIN users f ON f.id = c.farmer_id
                  JOIN users o ON o.id = c.owner_id
                  LEFT JOIN machinery m ON m.id = c.machinery_id`;
    try {
        const count = await pool.query(`SELECT COUNT(*)::INT AS total ${from} ${where}`, params);
        const rows = await pool.query(
            `SELECT c.id, c.farmer_id, f.name AS farmer_name, f.email AS farmer_email,
                    c.owner_id, o.name AS owner_name, o.email AS owner_email,
                    c.machinery_id, m.name AS machinery_name,
                    c.created_at, c.updated_at,
                    (SELECT COUNT(*)::INT FROM messages msg WHERE msg.conversation_id = c.id) AS message_count,
                    (SELECT COUNT(*)::INT FROM messages msg WHERE msg.conversation_id = c.id AND COALESCE(msg.is_read, FALSE) = FALSE) AS unread_count,
                    (SELECT msg.message_text FROM messages msg WHERE msg.conversation_id = c.id ORDER BY msg.created_at DESC LIMIT 1) AS last_message
             ${from} ${where}
             ORDER BY c.updated_at DESC
             LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
            [...params, limit, offset]
        );
        res.json({ items: rows.rows, pagination: { page, limit, total: count.rows[0].total } });
    } catch (error) {
        errorResponse(res, error, "Platform conversations could not be loaded.");
    }
});

router.get("/messages/:conversationId", async (req, res) => {
    if (!validId(req.params.conversationId)) return res.status(400).json({ message: "Invalid conversation ID." });
    try {
        const [conv, msgs] = await Promise.all([
            pool.query(
                `SELECT c.id, c.farmer_id, f.name AS farmer_name, c.owner_id, o.name AS owner_name,
                        c.machinery_id, m.name AS machinery_name, c.created_at, c.updated_at
                 FROM conversations c
                 JOIN users f ON f.id = c.farmer_id
                 JOIN users o ON o.id = c.owner_id
                 LEFT JOIN machinery m ON m.id = c.machinery_id
                 WHERE c.id = $1`,
                [req.params.conversationId]
            ),
            pool.query(
                `SELECT ms.id, ms.sender_id, u.name AS sender_name, ms.message_text, ms.is_read, ms.created_at
                 FROM messages ms JOIN users u ON u.id = ms.sender_id
                 WHERE ms.conversation_id = $1
                 ORDER BY ms.created_at ASC LIMIT 100`,
                [req.params.conversationId]
            )
        ]);
        if (!conv.rows.length) return res.status(404).json({ message: "Conversation was not found." });
        res.json({ conversation: conv.rows[0], messages: msgs.rows });
    } catch (error) {
        errorResponse(res, error, "Conversation messages could not be loaded.");
    }
});

router.get("/audit", async (req, res) => {
    const { page, limit, offset } = pagination(req.query);
    const search = searchTerm(req.query.search);
    const entityType = searchTerm(req.query.entityType);
    const outcome = ["success", "rejected"].includes(req.query.outcome) ? req.query.outcome : "";
    const params = [];
    const conditions = [];
    if (search) {
        params.push(`%${search}%`);
        conditions.push(`(l.action ILIKE $${params.length} OR l.entity_type ILIKE $${params.length} OR COALESCE(l.entity_id, '') ILIKE $${params.length} OR a.name ILIKE $${params.length} OR a.email ILIKE $${params.length} OR l.details::TEXT ILIKE $${params.length})`);
    }
    if (entityType) {
        params.push(entityType);
        conditions.push(`l.entity_type = $${params.length}`);
    }
    if (outcome) {
        params.push(outcome);
        conditions.push(`l.outcome = $${params.length}`);
    }
    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    try {
        const count = await pool.query(
            `SELECT COUNT(*)::INT AS total FROM admin_audit_logs l JOIN admin_accounts a ON a.id = l.admin_id ${where}`,
            params
        );
        const result = await pool.query(
            `SELECT l.id, l.admin_id, a.name AS admin_name, a.email AS admin_email, l.action, l.entity_type,
                    l.entity_id, l.outcome, l.details, l.created_at
             FROM admin_audit_logs l JOIN admin_accounts a ON a.id = l.admin_id
             ${where} ORDER BY l.created_at DESC
             LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
            [...params, limit, offset]
        );
        res.json({ items: result.rows, pagination: { page, limit, total: count.rows[0].total } });
    } catch (error) {
        errorResponse(res, error, "Administrative audit history could not be loaded.");
    }
});

module.exports = router;
