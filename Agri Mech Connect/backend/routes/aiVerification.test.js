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

const { SULLIA_CENTER } = require("../config/location");

// Sample valid 64x64 non-blank PNG encoded as base64 for HTTP transport verification
function makeValidPngDataUrl() {
    // Use compressed workspace JPEG machinery asset (< 300 KB) for realistic base64 transport
    const imgPath = path.resolve(__dirname, "../../frontend/images/Walk-Behind-Power-Tiller.jpg");
    const buf = fs.readFileSync(imgPath);
    return `data:image/jpeg;base64,${buf.toString("base64")}`;
}

function makeSprayerDataUrl() {
    const imgPath = path.resolve(__dirname, "../../frontend/images/Tractor-Mounted-Rotavator.jpg");
    const buf = fs.readFileSync(imgPath);
    return `data:image/jpeg;base64,${buf.toString("base64")}`;
}

// Local mock AI FastAPI server to test Node <-> FastAPI contract, timeouts, and decisions deterministically
let mockAiMode = "auto";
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
const verificationAuditLogs = [];
const adminAuditLogs = [];
const bookings = new Map();
let nextMachineryId = 1;
let nextBookingId = 1;

const databaseModulePath = require.resolve("../config/db");
const mockedDatabaseModule = new Module(databaseModulePath);
mockedDatabaseModule.filename = databaseModulePath;
mockedDatabaseModule.loaded = true;
mockedDatabaseModule.exports = {
    async query(sql, values = []) {
        if (sql.includes("SELECT role, allowed_roles, is_suspended FROM users WHERE id = $1")) {
            const u = users.get(Number(values[0]));
            return { rows: u ? [{ role: u.role, allowed_roles: u.allowed_roles, is_suspended: u.is_suspended }] : [] };
        }
        if (sql.includes("SELECT selected_latitude, selected_longitude")) {
            const u = users.get(Number(values[0]));
            return { rows: u ? [{ selected_latitude: u.selected_latitude, selected_longitude: u.selected_longitude }] : [] };
        }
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
        if (sql.includes("INSERT INTO machinery_verifications")) {
            const [
                machineryId, ownerId, imageUrl, listingName, selectedCategory,
                verificationStatus, confidence, aiDetectedCategory, reason,
                modelName, rawScores, imageSha, imageDhash
            ] = values;
            const entry = {
                id: verificationAuditLogs.length + 1,
                machinery_id: machineryId,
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
                created_at: new Date().toISOString()
            };
            verificationAuditLogs.push(entry);
            return { rows: [entry] };
        }
        if (sql.includes("INSERT INTO machinery") && !sql.includes("machinery_verifications")) {
            const [
                ownerId, name, type, brand, model, description, price, priceUnit,
                specifications, location, latitude, longitude, imageUrl, availability,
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
                availability,
                admin_active: adminActive,
                verification_status: verificationStatus,
                verification_confidence: verificationConfidence,
                verification_reason: verificationReason,
                ai_detected_category: aiDetectedCategory,
                ai_raw_scores: typeof aiRawScores === "string" ? JSON.parse(aiRawScores) : aiRawScores,
                verified_at: verifiedAt,
                created_at: new Date().toISOString(),
                availability_start_date: availStartDate,
                availability_end_date: availEndDate,
                availability_start_time: availStartTime,
                availability_end_time: availEndTime
            };
            machineryListings.set(row.id, row);
            return { rows: [{ ...row }] };
        }
        if ((sql.includes("SELECT id, owner_id, name, type, brand, model") || sql.includes("SELECT id, owner_id, admin_active, verification_status")) && sql.includes("FROM machinery")) {
            return { rows: Array.from(machineryListings.values()).filter(r => r.owner_id === Number(values[0])) };
        }
        if (sql.includes("SELECT m.id, m.owner_id, m.name") && sql.includes("WHERE m.owner_id = $1")) {
            return { rows: Array.from(machineryListings.values()).filter(r => r.owner_id === Number(values[0])) };
        }
        if (sql.includes("FROM machinery m JOIN users u ON u.id = m.owner_id") && sql.includes("LIMIT")) {
            let rows = Array.from(machineryListings.values()).map(m => ({
                ...m,
                owner_name: users.get(m.owner_id)?.name,
                owner_email: users.get(m.owner_id)?.email
            }));
            if (sql.includes("IN ('pending_review', 'manual_review')")) {
                rows = rows.filter(r => ["pending_review", "manual_review"].includes(r.verification_status));
            }
            return { rows };
        }
        if (sql.includes("SELECT COUNT(*)::INT AS total FROM machinery m JOIN users u")) {
            let rows = Array.from(machineryListings.values());
            if (sql.includes("IN ('pending_review', 'manual_review')")) {
                rows = rows.filter(r => ["pending_review", "manual_review"].includes(r.verification_status));
            }
            return { rows: [{ total: rows.length }] };
        }
        if (sql.includes("COUNT(*) FILTER (WHERE COALESCE(m.verification_status") || sql.includes("total_count")) {
            return { rows: [{ total_count: machineryListings.size, published_count: 0, published_available_count: 0 }] };
        }
        if (sql.includes("FROM machinery m") && sql.includes("ORDER BY m.created_at DESC")) {
            return { rows: [] };
        }
        if (sql.includes("WITH nearby AS")) {
            // Strictly enforce BOTH admin_active and verification_status === 'approved' just like PostgreSQL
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
        if (sql.includes("SELECT id, name, email, role, is_active, token_version FROM admin_accounts")) {
            return { rows: [{ id: 1, name: "Root Admin", email: "admin@agrimach.local", role: "admin", is_active: true, token_version: 1 }] };
        }
        throw new Error(`Unexpected test query: ${sql}`);
    },
    async connect() {
        return {
            async query(sql, values = []) {
                if (["BEGIN", "COMMIT", "ROLLBACK"].includes(sql)) return { rows: [] };
                if (sql.includes("SELECT id, availability, admin_active, verification_status")) {
                    const row = machineryListings.get(Number(values[0]));
                    return { rows: row ? [{ ...row }] : [] };
                }
                if (sql.includes("UPDATE machinery") && sql.includes("SET verification_status = $1")) {
                    const [status, isApproved, adminId, note, id] = values;
                    const row = machineryListings.get(Number(id));
                    if (!row) return { rows: [] };
                    row.verification_status = status;
                    row.admin_active = isApproved;
                    if (!isApproved) row.availability = false;
                    row.verified_by_admin_id = adminId;
                    row.admin_verification_note = note;
                    row.verified_at = isApproved ? new Date().toISOString() : null;
                    return { rows: [{ ...row }] };
                }
                if (sql.includes("INSERT INTO machinery_verifications")) {
                    return mockedDatabaseModule.exports.query(sql, values);
                }
                if (sql.includes("INSERT INTO admin_audit_logs")) {
                    adminAuditLogs.push({ sql, values });
                    return { rows: [] };
                }
                throw new Error(`Unexpected tx query: ${sql}`);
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
            let raw = "";
            req.on("data", chunk => { raw += chunk; });
            req.on("end", () => {
                if (mockAiMode === "down") {
                    res.statusCode = 503;
                    res.end(JSON.stringify({ detail: "Model not ready" }));
                    return;
                }
                if (mockAiMode === "timeout") {
                    setTimeout(() => {
                        if (!res.writableEnded) {
                            res.setHeader("Content-Type", "application/json");
                            res.end(JSON.stringify({ status: "approved", confidence: 0.9 }));
                        }
                    }, 3500);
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
                        inference_ms: 120,
                        image_hashes: [{ sha256: `sha-${lowerTitle.slice(0, 12)}`, dhash: "0123456789abcdef" }],
                        duplicate_within_upload: false,
                        scores: { agricultural_probability: 0.04, unrelated_probability: 0.96 }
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
                        inference_ms: 140,
                        image_hashes: [{ sha256: "sha-uncertain-1", dhash: "fedcba9876543210" }],
                        duplicate_within_upload: false,
                        scores: { agricultural_probability: 0.56 }
                    }));
                    return;
                }
                res.end(JSON.stringify({
                    status: "approved",
                    confidence: 0.97,
                    detected_category: body.selected_category || "Tractor",
                    reason: `Verified genuine agricultural machinery (${body.selected_category}).`,
                    model: "openai/clip-vit-large-patch14",
                    inference_ms: 130,
                    image_hashes: [{ sha256: `sha-ok-${body.title.length}`, dhash: "1111222233334444" }],
                    duplicate_within_upload: false,
                    scores: { agricultural_probability: 0.97 }
                }));
            });
            return;
        }
        res.statusCode = 404;
        res.end();
    });

    await new Promise(resolve => mockAiServer.listen(0, "127.0.0.1", resolve));
    mockAiUrl = `http://127.0.0.1:${mockAiServer.address().port}`;
    process.env.AI_VERIFIER_URL = mockAiUrl;
    process.env.AI_VERIFIER_TIMEOUT_MS = "2000";

    savedDbCache = require.cache[databaseModulePath];
    require.cache[databaseModulePath] = mockedDatabaseModule;
    delete require.cache[require.resolve("../utils/aiVerifier")];
    delete require.cache[require.resolve("./machineryOwnerRoutes")];
    delete require.cache[require.resolve("./machineryRoutes")];
    delete require.cache[require.resolve("./bookingRoutes")];
    delete require.cache[require.resolve("./adminRoutes")];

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
    if (appServer) await new Promise(resolve => appServer.close(resolve));
    if (mockAiServer) await new Promise(resolve => mockAiServer.close(resolve));
    if (savedDbCache) require.cache[databaseModulePath] = savedDbCache;
    else delete require.cache[databaseModulePath];
});

test("Strict AI Verification Security, Approval, Rejection, Manual Review & Fallback", async () => {
    const tractorImage = makeValidPngDataUrl();
    const sprayerImage = makeSprayerDataUrl();

    // 1. Missing product image is strictly blocked (never published)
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

    // 2. Approved Tractor listing (ignoring spoofed client flags when unrelated, setting approved when valid)
    const tractorRes = await fetch(`${baseUrl}/api/machinery-owner`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({
            name: "Mahindra 575 DI Tractor",
            type: "Tractor",
            description: "45 HP farm tractor",
            price: 1500,
            location: "Sullia",
            latitude: SULLIA_CENTER.latitude,
            longitude: SULLIA_CENTER.longitude,
            image_url: tractorImage
        })
    });
    assert.equal(tractorRes.status, 201);
    const tractorBody = await tractorRes.json();
    assert.equal(tractorBody.message, "Your agricultural machinery listing has been verified successfully.");
    assert.equal(tractorBody.verification_status, "approved");
    assert.equal(tractorBody.machinery.admin_active, true);

    // 3. Unrelated product (attempting to bypass via spoofed client flags & "Other Machinery") -> REJECTED (422), record preserved, NEVER published
    const rejectedRes = await fetch(`${baseUrl}/api/machinery-owner`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({
            name: "iPhone 15 Pro Max",
            type: "Other Machinery",
            description: "Brand new smartphone for sale",
            price: 1000,
            location: "Sullia",
            latitude: SULLIA_CENTER.latitude,
            longitude: SULLIA_CENTER.longitude,
            image_url: sprayerImage,
            verification_status: "approved",
            admin_active: true
        })
    });
    assert.equal(rejectedRes.status, 422);
    const rejectedBody = await rejectedRes.json();
    assert.equal(
        rejectedBody.message,
        "This product is not related to agriculture. Only agricultural machinery and farming equipment are allowed."
    );
    assert.equal(rejectedBody.verification_status, "rejected");
    assert.equal(rejectedBody.machinery.admin_active, false);
    assert.equal(rejectedBody.machinery.availability, false);
    assert.ok(rejectedBody.machinery.image_url, "Rejected image record must NEVER be deleted");

    // 4. Uncertain / mismatched product -> MANUAL REVIEW (202), blocked until Admin approves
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
            image_url: sprayerImage
        })
    });
    assert.equal(uncertainRes.status, 202);
    const uncertainBody = await uncertainRes.json();
    assert.equal(uncertainBody.message, "Your listing requires admin verification before publication.");
    assert.equal(uncertainBody.verification_status, "manual_review");
    assert.equal(uncertainBody.machinery.admin_active, false);

    // 5. Farmer search returns ONLY approved Tractor listing (never rejected or manual_review)
    const farmerSearchRes = await fetch(`${baseUrl}/api/machinery?radius=25&category=all`, {
        headers: { Authorization: `Bearer ${farmerToken}` }
    });
    assert.equal(farmerSearchRes.status, 200);
    const visibleToFarmer = await farmerSearchRes.json();
    assert.deepEqual(visibleToFarmer.map(x => x.id), [tractorBody.machinery.id]);

    // 6. Farmer booking attempt against rejected or manual_review listing is strictly blocked (404)
    const bookRejected = await fetch(`${baseUrl}/api/bookings`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
        body: JSON.stringify({
            machinery_id: rejectedBody.machinery.id,
            booking_date: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
            start_time: "09:00",
            end_time: "12:00"
        })
    });
    assert.equal(bookRejected.status, 404);

    // 7. Admin views verification queue and approves uncertain listing -> becomes visible to farmers
    const queueRes = await fetch(`${baseUrl}/api/admin/machinery?verification_status=needs_review`, {
        headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(queueRes.status, 200);
    const queueData = await queueRes.json();
    assert.equal(queueData.items.length, 1);
    assert.equal(queueData.items[0].id, uncertainBody.machinery.id);

    const adminApproveRes = await fetch(`${baseUrl}/api/admin/machinery/${uncertainBody.machinery.id}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ status: "approved", note: "Verified genuine orchard attachment by admin." })
    });
    assert.equal(adminApproveRes.status, 200);

    const farmerSearchAfterAdmin = await fetch(`${baseUrl}/api/machinery?radius=25&category=all`, {
        headers: { Authorization: `Bearer ${farmerToken}` }
    });
    const visibleAfterAdmin = await farmerSearchAfterAdmin.json();
    assert.equal(visibleAfterAdmin.length, 2);

    // 8. Owner cannot renew or toggle availability on a rejected listing
    const renewRejected = await fetch(`${baseUrl}/api/machinery-owner/${rejectedBody.machinery.id}/renew`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({
            availability_start_date: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
            availability_end_date: new Date(Date.now() + 172800000).toISOString().slice(0, 10)
        })
    });
    assert.equal(renewRejected.status, 403);

    // 9. AI Service Unavailable / Timeout resilient fallback -> saves as manual_review, never publishes, never crashes
    mockAiMode = "timeout";
    const timeoutRes = await fetch(`${baseUrl}/api/machinery-owner`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({
            name: "Timeout Backup Sprayer",
            type: "Adike (Arecanut) Sprayer",
            description: "High pressure orchard sprayer",
            price: 600,
            location: "Sullia",
            latitude: SULLIA_CENTER.latitude,
            longitude: SULLIA_CENTER.longitude,
            image_url: sprayerImage
        })
    });
    assert.equal(timeoutRes.status, 202);
    const timeoutBody = await timeoutRes.json();
    assert.equal(timeoutBody.verification_status, "manual_review");
    assert.equal(timeoutBody.verification.service_available, false);
    assert.equal(timeoutBody.machinery.admin_active, false);
    assert.equal(timeoutBody.message, "Your listing requires admin verification before publication.");
    mockAiMode = "auto";

    // 10. Audit records preserved for every submission and Admin action
    assert.ok(verificationAuditLogs.length >= 4);
    assert.ok(adminAuditLogs.some(entry => entry.values.includes("machinery.ai_approved")));
});
