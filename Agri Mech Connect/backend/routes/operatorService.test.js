const assert = require("node:assert/strict");
const Module = require("node:module");
const fs = require("node:fs");
const path = require("node:path");
const { after, before, test } = require("node:test");
const express = require("express");
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = process.env.JWT_SECRET || "operator-service-test-secret";

const pricingCalculator = require("../utils/pricingCalculator");

const repoRoot = path.resolve(__dirname, "../..");
const frontendDir = path.join(repoRoot, "frontend");

const users = new Map();
const machineryListings = new Map();
const aiJobs = new Map();
const bookings = new Map();
let nextMachineryId = 100;
let nextBookingId = 500;
let nextAiJobId = 1;

function offsetIsoDate(daysAhead) {
    const d = new Date(Date.now() + daysAhead * 86400000);
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);
}

const D_START = offsetIsoDate(3);
const D_DAY2 = offsetIsoDate(4);
const D_WEEK_END = offsetIsoDate(9); // D_START..D_WEEK_END = 7 days inclusive
const D_TWO_WEEK_END = offsetIsoDate(16); // D_START..D_TWO_WEEK_END = 14 days inclusive
const D_THREE_DAY_END = offsetIsoDate(5); // D_START..D_THREE_DAY_END = 3 days inclusive
const D_LATER_START = offsetIsoDate(20);
const D_LATER_END = offsetIsoDate(21);

function normalizeSql(sql) {
    return sql.replace(/\s+/g, " ").trim();
}

const databaseModulePath = require.resolve("../config/db");
const origDbCache = require.cache[databaseModulePath];
const aiVerifierModulePath = require.resolve("../utils/aiVerifier");
const origAiCache = require.cache[aiVerifierModulePath];

function handleQuery(sql, values = []) {
    const s = normalizeSql(sql);

    if (s.includes("SELECT role, allowed_roles, is_suspended FROM users WHERE id = $1")) {
        const user = users.get(Number(values[0]));
        return {
            rows: user ? [{ role: user.role, allowed_roles: user.allowed_roles, is_suspended: user.is_suspended }] : []
        };
    }
    if (s.includes("FROM users") && s.includes("selected_latitude")) {
        const user = users.get(Number(values[0]));
        return {
            rows: user ? [{ selected_latitude: user.selected_latitude, selected_longitude: user.selected_longitude }] : []
        };
    }
    if (s.includes("COUNT(*)::INT AS total_count")) {
        return { rows: [{ total_count: machineryListings.size, published_count: machineryListings.size, published_available_count: machineryListings.size }] };
    }
    if (s.includes("FROM machinery m") && s.includes("ORDER BY m.created_at DESC LIMIT 100")) {
        return { rows: [] };
    }
    if (s.includes("FROM machinery m") && s.includes("LEFT JOIN ai_verification_jobs j")) {
        const [id, ownerId] = values;
        const m = machineryListings.get(Number(id));
        if (!m || Number(m.owner_id) !== Number(ownerId)) return { rows: [] };
        return { rows: [{ ...m }] };
    }
    if (s.includes("SELECT * FROM ai_verification_jobs")) {
        const mId = Number(values[0]);
        return { rows: Array.from(aiJobs.values()).filter(j => j.machinery_id === mId && ["queued", "processing"].includes(j.status)).slice(0, 1) };
    }
    if (s.includes("SELECT COALESCE(MAX(job_generation)")) {
        return { rows: [{ max_gen: aiJobs.size }] };
    }
    if (s.includes("UPDATE ai_verification_jobs SET status = 'cancelled'")) {
        return { rows: [] };
    }
    if (s.includes("INSERT INTO ai_verification_jobs")) {
        const [machineryId, ownerId, gen, payloadStr, maxAttempts] = values;
        const job = {
            id: nextAiJobId++,
            machinery_id: Number(machineryId),
            owner_id: Number(ownerId),
            job_generation: Number(gen),
            status: "queued",
            payload: typeof payloadStr === "string" ? JSON.parse(payloadStr) : payloadStr,
            attempts: 0,
            max_attempts: Number(maxAttempts),
            started_at: new Date().toISOString()
        };
        aiJobs.set(job.id, job);
        return { rows: [{ ...job }] };
    }
    if (s.includes("UPDATE machinery SET verification_status = 'processing'")) {
        const [machineryId, reason, jobId, startedAt] = values;
        const m = machineryListings.get(Number(machineryId));
        if (m) {
            m.verification_status = "processing";
            m.verification_reason = reason;
            m.verification_job_id = jobId;
            m.verification_started_at = startedAt;
        }
        return { rows: [] };
    }
    if (s.includes("WITH next_job AS")) {
        const q = Array.from(aiJobs.values()).find(j => j.status === "queued");
        if (!q) return { rows: [] };
        q.status = "processing";
        q.attempts += 1;
        return { rows: [{ ...q }] };
    }
    if (s.includes("SELECT id, status, job_generation FROM ai_verification_jobs")) {
        const j = aiJobs.get(Number(values[0]));
        return { rows: j ? [{ id: j.id, status: j.status, job_generation: j.job_generation }] : [] };
    }
    if (s.includes("UPDATE ai_verification_jobs SET status = 'completed'")) {
        const j = aiJobs.get(Number(values[0]));
        if (j) j.status = "completed";
        return { rows: [] };
    }
    if (s.includes("UPDATE machinery SET verification_status = $2")) {
        const [machineryId, st, isApproved, effAvail, conf, reason, detCat] = values;
        const m = machineryListings.get(Number(machineryId));
        if (m) {
            m.verification_status = st;
            m.admin_active = isApproved;
            m.availability = effAvail;
            m.verification_confidence = conf;
            m.verification_reason = reason;
            m.ai_detected_category = detCat;
        }
        return { rows: [] };
    }
    if (s.includes("INSERT INTO machinery_verifications") || s.includes("FROM machinery_verifications")) {
        return { rows: [] };
    }
    if (s.includes("INSERT INTO machinery (")) {
        const [
            ownerId, name, type, brand, model, description, price,
            priceUnit, specifications, location, latitude, longitude,
            imageUrl, submittedImages, availability, availabilityStartDate, availabilityEndDate,
            availabilityStartTime, availabilityEndTime, adminActive, verificationStatus,
            verificationConfidence, verificationReason, aiDetectedCategory, aiRawScores, verifiedAt,
            operatorAvailable, operatorPrice, operatorPriceUnit, operatorDescription
        ] = values;
        const newId = nextMachineryId++;
        const listing = {
            id: newId,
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
            submitted_images: typeof submittedImages === "string" ? JSON.parse(submittedImages) : (submittedImages || []),
            availability,
            admin_active: Boolean(adminActive),
            verification_status: verificationStatus,
            availability_start_date: availabilityStartDate,
            availability_end_date: availabilityEndDate,
            availability_start_time: availabilityStartTime,
            availability_end_time: availabilityEndTime,
            operator_available: Boolean(operatorAvailable),
            operator_price: operatorPrice ?? null,
            operator_price_unit: operatorPriceUnit ?? null,
            operator_description: operatorDescription ?? null,
            created_at: new Date().toISOString()
        };
        machineryListings.set(newId, listing);
        return { rows: [{ ...listing }] };
    }
    if (s.includes("FROM machinery WHERE owner_id = $1")) {
        return { rows: Array.from(machineryListings.values()).filter(m => Number(m.owner_id) === Number(values[0])).map(m => ({ ...m })) };
    }
    if (s.includes("UPDATE machinery SET name = COALESCE($1")) {
        const [
            name, type, brand, model, description, price, priceUnit, specifications,
            location, latitude, longitude, imageUrl, availability,
            hasSD, sd, hasED, ed, hasST, st, hasET, et, id, ownerId,
            shouldReverify, mergedImagesJson, procReason,
            hasOpAvail, opAvail, hasOpPrice, opPrice, hasOpUnit, opUnit, hasOpDesc, opDesc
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
        if (hasOpAvail) m.operator_available = Boolean(opAvail);
        if (hasOpPrice) m.operator_price = opPrice;
        if (hasOpUnit) m.operator_price_unit = opUnit;
        if (hasOpDesc) m.operator_description = opDesc;
        if (shouldReverify) {
            m.submitted_images = JSON.parse(mergedImagesJson);
            m.admin_active = false;
            m.verification_status = "processing";
            m.verification_reason = procReason;
        }
        return { rows: [{ ...m }] };
    }
    if (s.includes("SELECT m.id, m.owner_id, m.name") && s.includes("WHERE m.owner_id = $1")) {
        return {
            rows: Array.from(machineryListings.values())
                .filter(m => Number(m.owner_id) === Number(values[0]))
                .map(m => ({ ...m, active_bookings: [] }))
        };
    }
    if (s.includes("WITH nearby AS") || s.includes("FROM nearby_public")) {
        const rows = Array.from(machineryListings.values())
            .filter(m => m.availability && m.admin_active && m.verification_status === "approved")
            .map(m => ({
                ...m,
                owner_name: users.get(Number(m.owner_id))?.name || "Owner",
                completed_rentals_count: 1,
                accepted_bookings: [],
                distance_km: 3.1
            }));
        return { rows };
    }
    if (s.includes("WHERE m.id = $1 AND m.availability = TRUE")) {
        const m = machineryListings.get(Number(values[0]));
        if (!m || !m.availability || !m.admin_active || m.verification_status !== "approved") return { rows: [] };
        return {
            rows: [{
                ...m,
                owner_name: users.get(Number(m.owner_id))?.name || "Owner",
                completed_rentals_count: 1,
                accepted_bookings: [],
                distance_km: 3.1
            }]
        };
    }
    if (s.includes("FROM machinery WHERE id = $1 FOR UPDATE")) {
        const m = machineryListings.get(Number(values[0]));
        return { rows: m ? [{ ...m }] : [] };
    }
    if (s.includes("FROM bookings WHERE machinery_id = $1") && s.includes("status = 'accepted'")) {
        return { rows: [] };
    }
    if (s.includes("INSERT INTO bookings")) {
        const [
            farmerId, machineryId, bookingDate, bookingEndDate, startTime, endTime,
            rentalRate, rentalUnit, estimatedTotal,
            operatorSelected, operatorPriceSnapshot, operatorPriceUnitSnapshot,
            operatorAmount, machineryAmount, totalAmount
        ] = values;
        const newId = nextBookingId++;
        const row = {
            id: newId,
            farmer_id: farmerId,
            machinery_id: Number(machineryId),
            booking_date: bookingDate,
            booking_end_date: bookingEndDate || bookingDate,
            start_time: startTime,
            end_time: endTime,
            rental_rate: rentalRate,
            rental_unit: rentalUnit,
            estimated_total: estimatedTotal,
            operator_selected: Boolean(operatorSelected),
            operator_price_snapshot: operatorPriceSnapshot ?? null,
            operator_price_unit_snapshot: operatorPriceUnitSnapshot ?? null,
            operator_amount: operatorAmount ?? 0,
            machinery_amount: machineryAmount ?? estimatedTotal,
            total_amount: totalAmount ?? estimatedTotal,
            status: "pending",
            created_at: new Date().toISOString()
        };
        bookings.set(newId, row);
        return { rows: [{ ...row }] };
    }
    if (s.includes("FROM bookings b") && s.includes("WHERE b.farmer_id = $1")) {
        return {
            rows: Array.from(bookings.values())
                .filter(b => Number(b.farmer_id) === Number(values[0]))
                .map(b => {
                    const m = machineryListings.get(Number(b.machinery_id)) || {};
                    const owner = users.get(Number(m.owner_id)) || {};
                    return {
                        ...b,
                        estimated_total: b.total_amount ?? b.estimated_total,
                        machinery_amount: b.machinery_amount ?? b.estimated_total,
                        total_amount: b.total_amount ?? b.estimated_total,
                        operator_amount: b.operator_amount ?? 0,
                        operator_selected: Boolean(b.operator_selected),
                        cancellation_deadline: new Date(Date.parse(b.created_at) + 7200000).toISOString(),
                        cancellation_allowed: true,
                        machinery_name: m.name,
                        machinery_type: m.type,
                        location: m.location,
                        pickup_location: m.location,
                        price: m.price,
                        price_unit: m.price_unit,
                        operator_available: Boolean(m.operator_available),
                        operator_price: m.operator_price ?? null,
                        operator_price_unit: m.operator_price_unit ?? null,
                        owner_name: owner.name || "Owner",
                        owner_phone: b.status === "accepted" ? owner.phone : null
                    };
                })
        };
    }
    if (s.includes("FROM bookings b") && s.includes("WHERE m.owner_id = $1")) {
        return {
            rows: Array.from(bookings.values())
                .filter(b => Number(machineryListings.get(Number(b.machinery_id))?.owner_id) === Number(values[0]))
                .map(b => {
                    const m = machineryListings.get(Number(b.machinery_id)) || {};
                    const farmer = users.get(Number(b.farmer_id)) || {};
                    return {
                        ...b,
                        estimated_total: b.total_amount ?? b.estimated_total,
                        machinery_amount: b.machinery_amount ?? b.estimated_total,
                        total_amount: b.total_amount ?? b.estimated_total,
                        operator_amount: b.operator_amount ?? 0,
                        operator_selected: Boolean(b.operator_selected),
                        machinery_name: m.name,
                        machinery_type: m.type,
                        location: m.location,
                        pickup_location: m.location,
                        price: m.price,
                        price_unit: m.price_unit,
                        operator_available: Boolean(m.operator_available),
                        operator_price: m.operator_price ?? null,
                        operator_price_unit: m.operator_price_unit ?? null,
                        farmer_name: farmer.name || "Farmer",
                        farmer_phone: farmer.phone || null,
                        farmer_email: farmer.email || null
                    };
                })
        };
    }
    return { rows: [] };
}

const mockedDatabaseModule = new Module(databaseModulePath);
mockedDatabaseModule.filename = databaseModulePath;
mockedDatabaseModule.loaded = true;
mockedDatabaseModule.exports = {
    async query(sql, values) {
        return handleQuery(sql, values);
    },
    async connect() {
        return {
            async query(sql, values) {
                if (["BEGIN", "COMMIT", "ROLLBACK"].includes(normalizeSql(sql))) return { rows: [] };
                return handleQuery(sql, values);
            },
            release() {}
        };
    },
    on() {}
};
require.cache[databaseModulePath] = mockedDatabaseModule;

const realAiVerifier = require("../utils/aiVerifier");
const mockedAiVerifierModule = new Module(aiVerifierModulePath);
mockedAiVerifierModule.filename = aiVerifierModulePath;
mockedAiVerifierModule.loaded = true;
mockedAiVerifierModule.exports = {
    ...realAiVerifier,
    async verifyListingWithAI(pool, payload) {
        return {
            status: "approved",
            adminActive: true,
            confidence: 0.98,
            detectedCategory: payload.type || "Tractor",
            reason: "Unit test verified agricultural machinery",
            userMessage: realAiVerifier.VERIFICATION_MESSAGES.approved,
            model: realAiVerifier.CLIP_MODEL_NAME,
            inferenceMs: 5,
            scores: {},
            imageHashes: [],
            serviceAvailable: true
        };
    },
    async recordVerificationAudit() {}
};
require.cache[aiVerifierModulePath] = mockedAiVerifierModule;
delete require.cache[require.resolve("../utils/aiVerificationQueue")];
const aiQueueMod = require("../utils/aiVerificationQueue");

const machineryOwnerRoutes = require("./machineryOwnerRoutes");
const machineryRoutes = require("./machineryRoutes");
const bookingRoutes = require("./bookingRoutes");

const app = express();
app.use(express.json());
app.use("/api/machinery-owner", machineryOwnerRoutes);
app.use("/api/machinery", machineryRoutes);
app.use("/api/bookings", bookingRoutes);

let server;
let baseUrl;
let ownerToken;
let farmerToken;

async function waitForApproved(machineryId) {
    const deadline = Date.now() + 2000;
    while (Date.now() < deadline) {
        const res = await fetch(`${baseUrl}/api/machinery-owner/${machineryId}/verification-status`, {
            headers: { Authorization: `Bearer ${ownerToken}` }
        });
        if (res.ok) {
            const data = await res.json();
            if (data.verification_status !== "processing") return data;
        }
        await new Promise(resolve => setTimeout(resolve, 10));
    }
    throw new Error(`Timed out waiting for AI verification on machinery #${machineryId}`);
}

before(async () => {
    users.set(1, {
        id: 1,
        name: "Ramesh Farmer",
        email: "ramesh@test.invalid",
        phone: "9900011111",
        role: "farmer",
        allowed_roles: ["farmer"],
        selected_latitude: 12.561,
        selected_longitude: 75.387,
        is_suspended: false
    });
    users.set(2, {
        id: 2,
        name: "Suresh Owner",
        email: "suresh@test.invalid",
        phone: "9900022222",
        role: "owner",
        allowed_roles: ["owner"],
        selected_latitude: 12.562,
        selected_longitude: 75.388,
        is_suspended: false
    });

    // Legacy machinery listing & booking (#1 and #101) seeded prior to operator feature
    machineryListings.set(1, {
        id: 1,
        owner_id: 2,
        name: "Legacy Power Tiller",
        type: "Power Tiller",
        price: 900,
        price_unit: "day",
        location: "Sullia",
        latitude: 12.562,
        longitude: 75.388,
        availability: true,
        admin_active: true,
        verification_status: "approved",
        operator_available: false,
        operator_price: null,
        operator_price_unit: null,
        operator_description: null
    });
    bookings.set(101, {
        id: 101,
        farmer_id: 1,
        machinery_id: 1,
        booking_date: D_LATER_START,
        booking_end_date: D_LATER_END,
        start_time: "08:00",
        end_time: "17:00",
        rental_rate: 900,
        rental_unit: "day",
        estimated_total: 1800,
        operator_selected: false,
        operator_price_snapshot: null,
        operator_price_unit_snapshot: null,
        operator_amount: 0,
        machinery_amount: 1800,
        total_amount: 1800,
        status: "accepted",
        created_at: new Date().toISOString()
    });

    ownerToken = jwt.sign({ id: 2, role: "owner", name: "Suresh Owner", locationConfirmed: true }, process.env.JWT_SECRET);
    farmerToken = jwt.sign({ id: 1, role: "farmer", name: "Ramesh Farmer", locationConfirmed: true }, process.env.JWT_SECRET);

    await new Promise(resolve => {
        server = app.listen(0, "127.0.0.1", () => {
            baseUrl = `http://127.0.0.1:${server.address().port}`;
            resolve();
        });
    });
});

after(async () => {
    aiQueueMod.stopVerificationWorker();
    if (server) await new Promise(resolve => server.close(resolve));
    delete require.cache[require.resolve("../utils/aiVerificationQueue")];
    if (origDbCache) require.cache[databaseModulePath] = origDbCache;
    else delete require.cache[databaseModulePath];
    if (origAiCache) require.cache[aiVerifierModulePath] = origAiCache;
    else delete require.cache[aiVerifierModulePath];
});

test("Pricing Calculator Engine supports hour, day, and explicit 7-day week calculations", () => {
    // Daily prompt example: Machinery 1500/day, Operator 500/day, 2 days
    const dailyWithout = pricingCalculator.calculateBookingPricing({
        listing: { price: 1500, price_unit: "day", operator_available: true, operator_price: 500, operator_price_unit: "day" },
        bookingDate: D_START,
        bookingEndDate: D_DAY2,
        startTime: "08:00",
        endTime: "17:00",
        operatorSelected: false
    });
    assert.equal(dailyWithout.machineryAmount, 3000);
    assert.equal(dailyWithout.operatorAmount, 0);
    assert.equal(dailyWithout.totalAmount, 3000);

    const dailyWith = pricingCalculator.calculateBookingPricing({
        listing: { price: 1500, price_unit: "day", operator_available: true, operator_price: 500, operator_price_unit: "day" },
        bookingDate: D_START,
        bookingEndDate: D_DAY2,
        startTime: "08:00",
        endTime: "17:00",
        operatorSelected: true
    });
    assert.equal(dailyWith.machineryAmount, 3000);
    assert.equal(dailyWith.operatorAmount, 1000);
    assert.equal(dailyWith.totalAmount, 4000);

    // Hourly: 2 days x 4.5 hrs/day = 9 hrs x Rs 120 = Rs 1080
    const hourly = pricingCalculator.calculateBookingPricing({
        listing: { price: 1500, price_unit: "day", operator_available: true, operator_price: 120, operator_price_unit: "hour" },
        bookingDate: D_START,
        bookingEndDate: D_DAY2,
        startTime: "08:00",
        endTime: "12:30",
        operatorSelected: true
    });
    assert.equal(hourly.duration.totalHours, 9);
    assert.equal(hourly.machineryAmount, 3000);
    assert.equal(hourly.operatorAmount, 1080);
    assert.equal(hourly.totalAmount, 4080);

    // Weekly (7-day period): 7 days = 1 week; 14 days = 2 weeks; 3 days = 3/7 week
    const weekly7 = pricingCalculator.calculateBookingPricing({
        listing: { price: 1000, price_unit: "day", operator_available: true, operator_price: 3500, operator_price_unit: "week" },
        bookingDate: D_START,
        bookingEndDate: D_WEEK_END,
        startTime: "08:00",
        endTime: "17:00",
        operatorSelected: true
    });
    assert.equal(weekly7.duration.days, 7);
    assert.equal(weekly7.duration.weeks, 1);
    assert.equal(weekly7.machineryAmount, 7000);
    assert.equal(weekly7.operatorAmount, 3500);
    assert.equal(weekly7.totalAmount, 10500);

    const weekly14 = pricingCalculator.calculateBookingPricing({
        listing: { price: 7000, price_unit: "week", operator_available: true, operator_price: 3500, operator_price_unit: "week" },
        bookingDate: D_START,
        bookingEndDate: D_TWO_WEEK_END,
        startTime: "08:00",
        endTime: "17:00",
        operatorSelected: true
    });
    assert.equal(weekly14.duration.days, 14);
    assert.equal(weekly14.machineryAmount, 14000);
    assert.equal(weekly14.operatorAmount, 7000);
    assert.equal(weekly14.totalAmount, 21000);

    const weekly3 = pricingCalculator.calculateBookingPricing({
        listing: { price: 1000, price_unit: "day", operator_available: true, operator_price: 3500, operator_price_unit: "week" },
        bookingDate: D_START,
        bookingEndDate: D_THREE_DAY_END,
        startTime: "08:00",
        endTime: "17:00",
        operatorSelected: true
    });
    assert.equal(weekly3.duration.days, 3);
    assert.equal(weekly3.operatorAmount, 1500); // 3/7 * 3500 = 1500
    assert.equal(weekly3.totalAmount, 4500);
});

test("Cases 1-10: End-to-End Optional Operator API Flow, Validation, Tampering Defense, and Snapshots", async () => {
    const basePayload = {
        type: "Tractor",
        brand: "Mahindra",
        model: "575 DI",
        description: "Heavy duty field tractor",
        price: 1500,
        price_unit: "day",
        location: "Sullia Town",
        latitude: 12.562,
        longitude: 75.388,
        image_url: "data:image/png;base64,iVBORw0KGgo=",
        availability: true
    };

    // Validation checks: reject invalid unit & negative/missing price
    const badUnitRes = await fetch(`${baseUrl}/api/machinery-owner`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({ ...basePayload, name: "Invalid Op Unit", operator_available: true, operator_price: 500, operator_price_unit: "month" })
    });
    assert.equal(badUnitRes.status, 400);

    const badPriceRes = await fetch(`${baseUrl}/api/machinery-owner`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({ ...basePayload, name: "Invalid Op Price", operator_available: true, operator_price: -50, operator_price_unit: "day" })
    });
    assert.equal(badPriceRes.status, 400);

    // Case 1: Owner creates machinery WITHOUT operator
    const noOpRes = await fetch(`${baseUrl}/api/machinery-owner`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({ ...basePayload, name: "Tractor No Operator", operator_available: false })
    });
    assert.equal(noOpRes.status, 202);
    const noOpMachineId = (await noOpRes.json()).machinery.id;
    await waitForApproved(noOpMachineId);

    // Case 2: Owner creates machinery WITH HOURLY operator pricing
    const hourOpRes = await fetch(`${baseUrl}/api/machinery-owner`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({
            ...basePayload,
            name: "Tractor Hourly Op",
            operator_available: true,
            operator_price: 150,
            operator_price_unit: "hour",
            operator_description: "Skilled paddy field operator"
        })
    });
    assert.equal(hourOpRes.status, 202);
    const hourMachineId = (await hourOpRes.json()).machinery.id;
    await waitForApproved(hourMachineId);

    // Case 3: Owner creates machinery WITH DAILY operator pricing
    const dayOpRes = await fetch(`${baseUrl}/api/machinery-owner`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({
            ...basePayload,
            name: "Tractor Daily Op",
            operator_available: true,
            operator_price: 500,
            operator_price_unit: "day",
            operator_description: "Experienced daytime driver"
        })
    });
    assert.equal(dayOpRes.status, 202);
    const dayMachineId = (await dayOpRes.json()).machinery.id;
    await waitForApproved(dayMachineId);

    // Case 4: Owner creates machinery WITH WEEKLY operator pricing
    const weekOpRes = await fetch(`${baseUrl}/api/machinery-owner`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({
            ...basePayload,
            name: "Tractor Weekly Op",
            operator_available: true,
            operator_price: 3500,
            operator_price_unit: "week",
            operator_description: "Full week operator service"
        })
    });
    assert.equal(weekOpRes.status, 202);
    const weekMachineId = (await weekOpRes.json()).machinery.id;
    await waitForApproved(weekMachineId);

    // Farmer search & public details expose operator availability accurately without PII
    const catalogRes = await fetch(`${baseUrl}/api/machinery?radius=25`, {
        headers: { Authorization: `Bearer ${farmerToken}` }
    });
    assert.equal(catalogRes.status, 200);
    const catalog = await catalogRes.json();
    const dayListed = catalog.find(item => item.id === dayMachineId);
    const noOpListed = catalog.find(item => item.id === noOpMachineId);
    assert.equal(dayListed.operator_available, true);
    assert.equal(dayListed.operator_price, 500);
    assert.equal(dayListed.operator_price_unit, "day");
    assert.equal(noOpListed.operator_available, false);
    assert.equal(noOpListed.operator_price, null);

    // Case 7: Farmer CANNOT request an unavailable operator
    const forbiddenOpBooking = await fetch(`${baseUrl}/api/bookings`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
        body: JSON.stringify({
            machinery_id: noOpMachineId,
            booking_date: D_START,
            booking_end_date: D_DAY2,
            start_time: "08:00",
            end_time: "17:00",
            operator_selected: true
        })
    });
    assert.equal(forbiddenOpBooking.status, 400);

    // Case 5: Farmer books WITHOUT operator (2 days @ Rs 1,500/day -> Machinery 3000, Op 0, Total 3000)
    const bookWithoutRes = await fetch(`${baseUrl}/api/bookings`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
        body: JSON.stringify({
            machinery_id: noOpMachineId,
            booking_date: D_START,
            booking_end_date: D_DAY2,
            start_time: "08:00",
            end_time: "17:00",
            operator_selected: false,
            total_amount: 1 // tampered total ignored
        })
    });
    assert.equal(bookWithoutRes.status, 201);
    const bookWithout = (await bookWithoutRes.json()).booking;
    assert.equal(bookWithout.operator_selected, false);
    assert.equal(bookWithout.machinery_amount, 3000);
    assert.equal(bookWithout.operator_amount, 0);
    assert.equal(bookWithout.total_amount, 3000);
    assert.equal(bookWithout.estimated_total, 3000);

    // Case 6 & Case 8 (Daily): Farmer books WITH daily operator (client tampered total_amount/operator_amount ignored!)
    const bookDailyWithRes = await fetch(`${baseUrl}/api/bookings`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
        body: JSON.stringify({
            machinery_id: dayMachineId,
            booking_date: D_START,
            booking_end_date: D_DAY2,
            start_time: "08:00",
            end_time: "17:00",
            operator_selected: true,
            machinery_amount: 1,
            operator_amount: 0,
            total_amount: 1
        })
    });
    assert.equal(bookDailyWithRes.status, 201);
    const bookDailyWith = (await bookDailyWithRes.json()).booking;
    assert.equal(bookDailyWith.operator_selected, true);
    assert.equal(bookDailyWith.operator_price_snapshot, 500);
    assert.equal(bookDailyWith.operator_price_unit_snapshot, "day");
    assert.equal(bookDailyWith.machinery_amount, 3000);
    assert.equal(bookDailyWith.operator_amount, 1000);
    assert.equal(bookDailyWith.total_amount, 4000);

    // Case 8 (Hourly): 2 days x (08:00..12:00 = 4 hrs/day) = 8 hrs x 150/hr = 1200 + Machinery 3000 = 4200
    const bookHourlyRes = await fetch(`${baseUrl}/api/bookings`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
        body: JSON.stringify({
            machinery_id: hourMachineId,
            booking_date: D_START,
            booking_end_date: D_DAY2,
            start_time: "08:00",
            end_time: "12:00",
            operator_selected: true
        })
    });
    assert.equal(bookHourlyRes.status, 201);
    const bookHourly = (await bookHourlyRes.json()).booking;
    assert.equal(bookHourly.operator_price_snapshot, 150);
    assert.equal(bookHourly.operator_price_unit_snapshot, "hour");
    assert.equal(bookHourly.machinery_amount, 3000);
    assert.equal(bookHourly.operator_amount, 1200);
    assert.equal(bookHourly.total_amount, 4200);

    // Case 8 (Weekly 7-day period): 7 days x 1500/day = 10500 + 1 week x 3500 = 14000
    const bookWeeklyRes = await fetch(`${baseUrl}/api/bookings`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
        body: JSON.stringify({
            machinery_id: weekMachineId,
            booking_date: D_START,
            booking_end_date: D_WEEK_END,
            start_time: "08:00",
            end_time: "17:00",
            operator_selected: true
        })
    });
    assert.equal(bookWeeklyRes.status, 201);
    const bookWeekly = (await bookWeeklyRes.json()).booking;
    assert.equal(bookWeekly.operator_price_snapshot, 3500);
    assert.equal(bookWeekly.operator_price_unit_snapshot, "week");
    assert.equal(bookWeekly.machinery_amount, 10500);
    assert.equal(bookWeekly.operator_amount, 3500);
    assert.equal(bookWeekly.total_amount, 14000);

    // Case 9: Owner edits operator price & unit later — existing booking snapshot & amounts STAY UNCHANGED
    const editPriceRes = await fetch(`${baseUrl}/api/machinery-owner/${dayMachineId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({
            operator_available: true,
            operator_price: 900,
            operator_price_unit: "hour"
        })
    });
    assert.equal(editPriceRes.status, 200);
    const updatedDayMachine = (await editPriceRes.json()).machinery;
    assert.equal(updatedDayMachine.operator_price, 900);
    assert.equal(updatedDayMachine.operator_price_unit, "hour");

    const farmerBookingsRes = await fetch(`${baseUrl}/api/bookings/farmer`, {
        headers: { Authorization: `Bearer ${farmerToken}` }
    });
    assert.equal(farmerBookingsRes.status, 200);
    const farmerBookingsList = await farmerBookingsRes.json();

    const preservedDailyBooking = farmerBookingsList.find(b => b.id === bookDailyWith.id);
    assert.equal(preservedDailyBooking.operator_selected, true);
    assert.equal(preservedDailyBooking.operator_price_snapshot, 500);
    assert.equal(preservedDailyBooking.operator_price_unit_snapshot, "day");
    assert.equal(preservedDailyBooking.machinery_amount, 3000);
    assert.equal(preservedDailyBooking.operator_amount, 1000);
    assert.equal(preservedDailyBooking.total_amount, 4000);

    // Owner then disables operator availability; existing booking stays unchanged, new operator request fails
    const disableOpRes = await fetch(`${baseUrl}/api/machinery-owner/${dayMachineId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({ operator_available: false })
    });
    assert.equal(disableOpRes.status, 200);
    const disabledMachine = (await disableOpRes.json()).machinery;
    assert.equal(disabledMachine.operator_available, false);
    assert.equal(disabledMachine.operator_price, null);

    const rejectedAfterDisable = await fetch(`${baseUrl}/api/bookings`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
        body: JSON.stringify({
            machinery_id: dayMachineId,
            booking_date: D_LATER_START,
            booking_end_date: D_LATER_END,
            start_time: "08:00",
            end_time: "17:00",
            operator_selected: true
        })
    });
    assert.equal(rejectedAfterDisable.status, 400);

    const farmerBookingsAfterDisable = await (await fetch(`${baseUrl}/api/bookings/farmer`, {
        headers: { Authorization: `Bearer ${farmerToken}` }
    })).json();
    const stillPreservedBooking = farmerBookingsAfterDisable.find(b => b.id === bookDailyWith.id);
    assert.equal(stillPreservedBooking.operator_selected, true);
    assert.equal(stillPreservedBooking.operator_price_snapshot, 500);
    assert.equal(stillPreservedBooking.operator_amount, 1000);
    assert.equal(stillPreservedBooking.total_amount, 4000);

    // Case 10: Legacy booking (#101) & legacy machinery (#1) continue working unchanged
    const legacyBooking = farmerBookingsList.find(b => b.id === 101);
    assert.ok(legacyBooking);
    assert.equal(legacyBooking.operator_selected, false);
    assert.equal(legacyBooking.operator_amount, 0);
    assert.equal(legacyBooking.machinery_amount, 1800);
    assert.equal(legacyBooking.total_amount, 1800);

    // Owner booking requests endpoint returns all required operator & subtotal fields
    const ownerBookingsRes = await fetch(`${baseUrl}/api/bookings/owner`, {
        headers: { Authorization: `Bearer ${ownerToken}` }
    });
    assert.equal(ownerBookingsRes.status, 200);
    const ownerBookingsList = await ownerBookingsRes.json();
    const ownerDailyBooking = ownerBookingsList.find(b => b.id === bookDailyWith.id);
    assert.equal(ownerDailyBooking.farmer_name, "Ramesh Farmer");
    assert.equal(ownerDailyBooking.machinery_name, "Tractor Daily Op");
    assert.equal(ownerDailyBooking.operator_selected, true);
    assert.equal(ownerDailyBooking.operator_price_snapshot, 500);
    assert.equal(ownerDailyBooking.machinery_amount, 3000);
    assert.equal(ownerDailyBooking.operator_amount, 1000);
    assert.equal(ownerDailyBooking.total_amount, 4000);
});

test("Frontend Markup, CSS Balance, Owner Booking Requests & Farmer Booking History Operator UI", () => {
    const addHtml = fs.readFileSync(path.join(frontendDir, "add-machinery.html"), "utf8");
    const ownerDashHtml = fs.readFileSync(path.join(frontendDir, "owner-dashboard.html"), "utf8");
    const farmerHtml = fs.readFileSync(path.join(frontendDir, "farmer-dashboard.html"), "utf8");
    const farmerJs = fs.readFileSync(path.join(frontendDir, "farmer.js"), "utf8");
    const ownerJs = fs.readFileSync(path.join(frontendDir, "owner.js"), "utf8");
    const bookingReqJs = fs.readFileSync(path.join(frontendDir, "booking-requests.js"), "utf8");
    const myBookingsJs = fs.readFileSync(path.join(frontendDir, "my-bookings.js"), "utf8");

    // Requirement A: Add Machinery Operator Service section + zero emojis rule check
    assert.match(addHtml, /id="operatorServiceHeading"[^>]*>Operator Service<\/h3>/);
    assert.match(addHtml, /id="operatorAvailable"/);
    assert.match(addHtml, /id="operatorPrice"/);
    assert.match(addHtml, /id="operatorPriceUnit"[^>]*value="day"/);
    assert.match(addHtml, /id="operatorDescription"/);
    assert.match(addHtml, /id="operatorScheduleCalendarHost"/);
    assert.doesNotMatch(addHtml, /id="operatorWeeklyScheduleHost"/);
    assert.match(ownerDashHtml, /id="operatorAvailable"/);
    assert.doesNotMatch(addHtml, /📝|🚜|⚙️|🏷️|🔢|🛡️|✨|📸|⏱️|💡|📍|🎯|📌|📅|💾|👁️/);

    // Requirement B & C: Farmer Details & Booking Form operator controls + 6 cost breakdown rows
    assert.match(farmerHtml, /id="bookingOperatorChoiceSection"/);
    assert.match(farmerHtml, /id="bookingOpWithout"/);
    assert.match(farmerHtml, /id="bookingOpWith"/);
    assert.match(farmerHtml, /id="bookingMachineryRateVal"/);
    assert.match(farmerHtml, /id="bookingOperatorRateVal"/);
    assert.match(farmerHtml, /id="bookingDurationVal"/);
    assert.match(farmerHtml, /id="bookingMachinerySubtotalVal"/);
    assert.match(farmerHtml, /id="bookingOperatorSubtotalVal"/);
    assert.match(farmerHtml, /id="bookingEstimate"/);

    // Requirement G & H: Owner Booking Requests & Farmer Booking History fields
    assert.match(bookingReqJs, /Operator Requested/);
    assert.match(bookingReqJs, /Machinery Rental Amount/);
    assert.match(bookingReqJs, /Operator Amount/);
    assert.match(bookingReqJs, /Total Booking Amount/);
    assert.match(farmerJs, /Operator Selected/);
    assert.match(farmerJs, /Machinery Rental Amount/);
    assert.match(farmerJs, /Operator Charge/);
    assert.match(myBookingsJs, /Operator Selected/);
    assert.match(myBookingsJs, /Machinery Rental Amount/);
    assert.match(myBookingsJs, /Operator Charge/);
    assert.match(ownerJs, /operator_available/);

    // CSS brace balance checks
    for (const cssFile of ["css/add-machinery.css", "css/owner-dashboard.css", "css/marketplace.css", "css/style.css"]) {
        const css = fs.readFileSync(path.join(frontendDir, cssFile), "utf8");
        let open = 0;
        let close = 0;
        for (const ch of css) {
            if (ch === "{") open++;
            else if (ch === "}") close++;
        }
        assert.equal(open, close, `${cssFile} braces must stay balanced`);
    }
});

test("Runtime VM verification: farmer.js Details/Booking calculator and booking-requests.js operator display", async () => {
    const vm = require("node:vm");
    const farmerJs = fs.readFileSync(path.join(frontendDir, "farmer.js"), "utf8");
    const bookingReqJs = fs.readFileSync(path.join(frontendDir, "booking-requests.js"), "utf8");

    function createEl(tag = "div", id = "") {
        const classes = new Set();
        const attrs = {};
        const listeners = {};
        const el = {
            tagName: tag.toUpperCase(),
            id,
            textContent: "",
            _innerHTML: "",
            value: "",
            min: "",
            max: "",
            checked: false,
            disabled: false,
            required: false,
            hidden: false,
            open: false,
            children: [],
            dataset: {},
            style: { setProperty() {} },
            classList: {
                add: (...c) => c.forEach(x => classes.add(x)),
                remove: (...c) => c.forEach(x => classes.delete(x)),
                toggle: (c, f) => {
                    const next = f === undefined ? !classes.has(c) : Boolean(f);
                    if (next) classes.add(c); else classes.delete(c);
                    return next;
                },
                contains: c => classes.has(c)
            },
            set className(v) {
                classes.clear();
                String(v || "").split(/\s+/).filter(Boolean).forEach(x => classes.add(x));
            },
            get className() { return Array.from(classes).join(" "); },
            set innerHTML(v) { el._innerHTML = String(v ?? ""); },
            get innerHTML() { return el._innerHTML; },
            setAttribute(k, v) { attrs[k] = String(v); },
            removeAttribute(k) { delete attrs[k]; },
            getAttribute(k) { return attrs[k] ?? null; },
            append(...nodes) {
                for (const n of nodes) if (n && typeof n === "object") el.children.push(n);
            },
            appendChild(n) { if (n && typeof n === "object") el.children.push(n); return n; },
            replaceChildren(...nodes) { el.children = []; el.append(...nodes); },
            addEventListener(evt, fn) { (listeners[evt] ||= []).push(fn); },
            async dispatch(evt, extra = {}) {
                if (typeof el[`on${evt}`] === "function") el[`on${evt}`]({ target: el, ...extra });
                for (const fn of listeners[evt] || []) {
                    await fn({ stopPropagation() {}, preventDefault() {}, target: el, ...extra });
                }
            },
            querySelectorAll: () => [],
            querySelector: () => null,
            closest: () => null,
            scrollIntoView: () => {},
            contains: () => false,
            showModal() { el.open = true; },
            close() { el.open = false; },
            focus() {}
        };
        return el;
    }

    const collectText = node => {
        if (!node) return "";
        const own = [node.textContent, node._innerHTML ? node._innerHTML.replace(/<[^>]+>/g, " ") : ""].filter(Boolean).join(" ");
        const kids = Array.isArray(node.children) ? node.children.map(collectText).join(" ") : "";
        return `${own} ${kids}`.replace(/\s+/g, " ").trim();
    };
    const findById = (root, targetId) => {
        if (!root) return null;
        if (root.id === targetId) return root;
        for (const ch of root.children || []) {
            const m = findById(ch, targetId);
            if (m) return m;
        }
        return null;
    };

    const ids = new Map();
    const reg = (id, tag = "div") => {
        if (ids.has(id)) return ids.get(id);
        const el = createEl(tag, id);
        ids.set(id, el);
        return el;
    };
    const bodyEl = reg("machineryDetailsBody");
    reg("machineryDetailsModal", "dialog");
    reg("machineryDialog", "dialog");

    const farmerCtx = vm.createContext({
        window: null,
        document: {
            hidden: false,
            activeElement: null,
            getElementById: id => ids.get(id) || findById(bodyEl, id) || reg(id),
            querySelectorAll: () => [],
            querySelector: () => createEl("div"),
            createElement: tag => createEl(tag),
            addEventListener: () => {},
            removeEventListener: () => {}
        },
        localStorage: {
            getItem: k => k === "token" ? "farmer-jwt" : k === "user" ? JSON.stringify({ id: 1, role: "farmer", selected_latitude: 12.561, selected_longitude: 75.387, selected_location: "Sullia" }) : null,
            setItem: () => {},
            removeItem: () => {}
        },
        navigator: { onLine: true },
        location: { search: "", pathname: "/farmer-dashboard.html", protocol: "http:", replace: () => {}, assign: () => {} },
        URLSearchParams, Promise, Set, Map, Date, Math, Number, String, Array, Object, JSON, Intl, AbortController, encodeURIComponent,
        setInterval: () => 1, clearInterval: () => {}, setTimeout: () => 1, clearTimeout: () => {},
        addEventListener: () => {}, removeEventListener: () => {},
        matchMedia: () => ({ matches: true }),
        L: {
            map: () => ({ setView() { return this; }, fitBounds() {}, invalidateSize() {}, panTo() {}, remove() {}, on() { return this; } }),
            tileLayer: () => ({ addTo() { return this; }, on() { return this; } }),
            layerGroup: () => ({ addTo() { return this; }, clearLayers() {}, eachLayer() {} }),
            circle: () => ({ addTo() { return this; }, setLatLng() {}, setRadius() {} }),
            circleMarker: () => ({ addTo() { return this; }, bindPopup() { return this; }, setLatLng() {} }),
            marker: () => ({ addTo() { return this; }, bindPopup() { return this; }, on() { return this; }, setLatLng() {} }),
            polyline: () => ({ addTo() { return this; } }),
            latLngBounds: () => ({}),
            divIcon: () => ({})
        },
        console: { log: () => {}, warn: () => {}, error: () => {}, debug: () => {} },
        AgriMachApi: { request: async () => [] }
    });
    farmerCtx.window = farmerCtx;
    vm.runInContext(farmerJs, farmerCtx, { filename: "farmer.js" });

    const dailyOpMachine = {
        id: 701,
        name: "Kubota Daily Op",
        type: "Tractor",
        price: 1500,
        price_unit: "day",
        operator_available: true,
        operator_price: 500,
        operator_price_unit: "day",
        operator_description: "Skilled driver included",
        location: "Sullia",
        availability: true
    };
    const noOpMachine = {
        id: 702,
        name: "Sprayer Solo",
        type: "Adike (Arecanut) Sprayer",
        price: 800,
        price_unit: "day",
        operator_available: false,
        operator_price: null,
        operator_price_unit: null,
        location: "Bellare",
        availability: true
    };

    // 1. Details Modal shows Operator Available & toggles booking selection
    await farmerCtx.openMachineDetailsModal(dailyOpMachine);
    const detailsTextWith = collectText(bodyEl);
    assert.match(detailsTextWith, /Operator Available/);
    assert.match(detailsTextWith, /500/);
    assert.ok(findById(bodyEl, "detailsWithOperatorBtn"), "Details modal must render With Operator button");
    await findById(bodyEl, "detailsWithOperatorBtn").dispatch("click");

    // 2. Open Booking Form with selected operator across 2 days (Machinery 3,000 + Operator 1,000 = 4,000)
    farmerCtx.openBookingDialog(dailyOpMachine, true);
    reg("bookingDate", "input").value = D_START;
    reg("bookingEndDate", "input").value = D_DAY2;
    reg("bookingStartTime", "input").value = "08:00";
    reg("bookingEndTime", "input").value = "17:00";
    farmerCtx.updateBookingEstimate();
    assert.equal(reg("bookingOpWith").disabled, false);
    assert.equal(reg("bookingOpWithCard").hidden, false);
    assert.match(reg("bookingMachinerySubtotalVal").textContent, /3,000/);
    assert.match(reg("bookingOperatorSubtotalVal").textContent, /1,000/);
    assert.match(reg("bookingEstimate").textContent, /4,000/);

    // Switch to Without Operator -> Machinery 3,000, Operator 0, Total 3,000
    reg("bookingOpWith").checked = false;
    reg("bookingOpWithout").checked = true;
    await reg("bookingOpWithout").dispatch("change");
    assert.match(reg("bookingOperatorSubtotalVal").textContent, /₹0/);
    assert.match(reg("bookingEstimate").textContent, /3,000/);

    // 3. Machine without operator disables/hides With Operator and shows Operator Not Available
    await farmerCtx.openMachineDetailsModal(noOpMachine);
    const detailsTextNoOp = collectText(bodyEl);
    assert.match(detailsTextNoOp, /Operator Not Available/);
    assert.equal(findById(bodyEl, "detailsWithOperatorBtn"), null, "Unavailable machine must hide With Operator button");
    farmerCtx.openBookingDialog(noOpMachine);
    assert.equal(reg("bookingOpWithCard").hidden, true);
    assert.equal(reg("bookingOpWith").disabled, true);
    assert.equal(reg("bookingOperatorBadge").textContent, "Operator Not Available");

    // 4. Verify Owner Booking Requests card renders operator fields cleanly
    const brIds = new Map();
    const brReg = (id, tag = "div") => {
        const e = createEl(tag, id);
        brIds.set(id, e);
        return e;
    };
    const brCtx = vm.createContext({
        window: null,
        document: {
            hidden: false,
            getElementById: id => brIds.get(id) || brReg(id),
            querySelectorAll: () => [],
            querySelector: () => null,
            createElement: tag => createEl(tag),
            addEventListener: () => {}
        },
        localStorage: { getItem: k => k === "token" ? "owner-jwt" : k === "user" ? JSON.stringify({ id: 2, role: "owner" }) : null },
        setInterval: () => 1, clearInterval: () => {}, setTimeout: () => 1, clearTimeout: () => {},
        addEventListener: () => {},
        matchMedia: () => ({ matches: true }),
        console: { log: () => {}, warn: () => {}, error: () => {}, debug: () => {} },
        AgriMachApi: { request: async () => [] }
    });
    brCtx.window = brCtx;
    vm.runInContext(bookingReqJs, brCtx, { filename: "booking-requests.js" });

    const ownerCard = brCtx.createBookingCard({
        id: 88,
        farmer_id: 1,
        farmer_name: "Ramesh Farmer",
        machinery_id: 701,
        machinery_name: "Kubota Daily Op",
        machinery_type: "Tractor",
        booking_date: D_START,
        booking_end_date: D_DAY2,
        start_time: "08:00:00",
        end_time: "17:00:00",
        rental_rate: 1500,
        rental_unit: "day",
        machinery_amount: 3000,
        operator_selected: true,
        operator_price_snapshot: 500,
        operator_price_unit_snapshot: "day",
        operator_amount: 1000,
        total_amount: 4000,
        estimated_total: 4000,
        status: "pending",
        location: "Sullia"
    });
    const ownerCardText = collectText(ownerCard);
    assert.match(ownerCardText, /Ramesh Farmer/);
    assert.match(ownerCardText, /Kubota Daily Op/);
    assert.match(ownerCardText, /Operator Requested:\s*Yes/);
    assert.match(ownerCardText, /500\/day/);
    assert.match(ownerCardText, /3,000/);
    assert.match(ownerCardText, /1,000/);
    assert.match(ownerCardText, /4,000/);
});
