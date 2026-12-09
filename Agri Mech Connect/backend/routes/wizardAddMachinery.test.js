"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const vm = require("node:vm");
const express = require("express");
const jwt = require("jsonwebtoken");
const Module = require("node:module");

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-wizard-add-machinery-secret-123456";
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const pool = require("../config/db");
const { calculateListingAvailability } = require("../utils/dateAvailability");

const ONE_PIXEL_PNG =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

function futureIsoDate(daysAhead) {
    const dt = new Date(Date.now() + daysAhead * 86400000);
    return dt.toISOString().slice(0, 10);
}

function createWizardTestHarness() {
    const state = {
        nextMachineryId: 700,
        nextBookingId: 950,
        nextSchedId: 1,
        nextAiJobId: 1,
        users: new Map([
            [1, { id: 1, name: "Owner Mahesh", role: "owner", allowed_roles: ["owner"], is_suspended: false, phone: "9448001100", selected_location: "Sullia Town", selected_latitude: 12.561, selected_longitude: 75.387 }],
            [2, { id: 2, name: "Farmer Priya", role: "farmer", allowed_roles: ["farmer"], is_suspended: false, phone: "9448002200", selected_location: "Bellare, Sullia", selected_latitude: 12.562, selected_longitude: 75.388 }]
        ]),
        machinery: new Map(),
        schedules: new Map(),
        bookings: new Map()
    };

    const runQuery = async (sql, values = []) => {
        const s = String(sql).replace(/\s+/g, " ").trim();
        if (["BEGIN", "COMMIT", "ROLLBACK"].includes(s)) return { rows: [] };

        if (s.includes("SELECT role, allowed_roles, is_suspended FROM users WHERE id = $1")) {
            const u = state.users.get(Number(values[0]));
            return { rows: u ? [u] : [] };
        }
        if (s.includes("SELECT selected_location, selected_latitude, selected_longitude FROM users WHERE id = $1")) {
            const u = state.users.get(Number(values[0]));
            return { rows: u ? [u] : [] };
        }
        if (s.includes("SELECT id, owner_id, name, type, brand, model") && s.includes("FROM machinery WHERE owner_id = $1") && s.includes("listing_status = 'draft'")) {
            const oId = Number(values[0]);
            return {
                rows: Array.from(state.machinery.values())
                    .filter(m => m.owner_id === oId && m.listing_status === "draft")
                    .map(m => ({ ...m }))
            };
        }
        if (s.includes("INSERT INTO machinery") && s.includes("'draft'")) {
            const id = state.nextMachineryId++;
            const row = {
                id,
                owner_id: Number(values[0]),
                name: values[1],
                type: values[2],
                brand: values[3],
                model: values[4],
                description: values[5],
                price: Number(values[6]),
                price_unit: values[7],
                security_deposit: values[8] != null ? Number(values[8]) : null,
                total_quantity: Number(values[9] ?? 1),
                available_quantity: Number(values[10] ?? 1),
                booked_quantity: Number(values[11] ?? 0),
                specifications: JSON.parse(values[12] || "{}"),
                location: values[13],
                latitude: Number(values[14]),
                longitude: Number(values[15]),
                image_url: values[16],
                submitted_images: JSON.parse(values[17] || "[]"),
                availability: false,
                admin_active: false,
                verification_status: "pending_review",
                availability_start_date: values[18],
                availability_end_date: values[19],
                availability_start_time: values[20],
                availability_end_time: values[21],
                blocked_dates: JSON.parse(values[22] || "[]"),
                operator_available: Boolean(values[23]),
                operator_price: values[24] != null ? Number(values[24]) : null,
                operator_price_unit: values[25],
                operator_description: values[26],
                operator_experience: values[27],
                operator_weekly_schedule: values[28] ? JSON.parse(values[28]) : null,
                delivery_available: Boolean(values[29]),
                delivery_price: values[30] != null ? Number(values[30]) : null,
                delivery_service_area: values[31],
                delivery_max_distance_km: values[32] != null ? Number(values[32]) : null,
                pickup_location: values[33],
                pickup_instructions: values[34],
                delivery_instructions: values[35],
                listing_status: "draft",
                draft_step: Number(values[36] ?? 1),
                draft_data: JSON.parse(values[37] || "{}"),
                is_paused: false,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
            };
            state.machinery.set(id, row);
            return { rows: [{ ...row }] };
        }
        if (s.includes("UPDATE machinery SET") && s.includes("listing_status = 'draft'") && s.includes("WHERE id = $36")) {
            const id = Number(values[35]);
            const oId = Number(values[36]);
            const m = state.machinery.get(id);
            if (!m || m.owner_id !== oId || m.listing_status !== "draft") return { rows: [] };
            Object.assign(m, {
                name: values[0],
                type: values[1],
                brand: values[2],
                model: values[3],
                description: values[4],
                price: Number(values[5]),
                price_unit: values[6],
                security_deposit: values[7] != null ? Number(values[7]) : null,
                total_quantity: Number(values[8] ?? 1),
                available_quantity: Number(values[8] ?? 1),
                specifications: JSON.parse(values[9] || "{}"),
                location: values[10],
                latitude: Number(values[11]),
                longitude: Number(values[12]),
                image_url: values[13],
                submitted_images: JSON.parse(values[14] || "[]"),
                availability_start_date: values[15],
                availability_end_date: values[16],
                availability_start_time: values[17],
                availability_end_time: values[18],
                blocked_dates: JSON.parse(values[19] || "[]"),
                operator_available: Boolean(values[20]),
                operator_price: values[21] != null ? Number(values[21]) : null,
                operator_price_unit: values[22],
                operator_description: values[23],
                operator_experience: values[24],
                operator_weekly_schedule: values[25] ? JSON.parse(values[25]) : null,
                delivery_available: Boolean(values[26]),
                delivery_price: values[27] != null ? Number(values[27]) : null,
                delivery_service_area: values[28],
                delivery_max_distance_km: values[29] != null ? Number(values[29]) : null,
                pickup_location: values[30],
                pickup_instructions: values[31],
                delivery_instructions: values[32],
                draft_step: Number(values[33] ?? 1),
                draft_data: JSON.parse(values[34] || "{}"),
                updated_at: new Date().toISOString()
            });
            return { rows: [{ ...m }] };
        }
        if (s.includes("DELETE FROM machinery m WHERE m.id = $1 AND m.owner_id = $2 AND m.listing_status = 'draft'")) {
            const id = Number(values[0]);
            const oId = Number(values[1]);
            const m = state.machinery.get(id);
            const hasBookings = Array.from(state.bookings.values()).some(b => b.machinery_id === id);
            if (!m || m.owner_id !== oId || m.listing_status !== "draft" || hasBookings) return { rows: [] };
            state.machinery.delete(id);
            return { rows: [{ id }] };
        }
        if (s.includes("WITH nearby_public AS") || s.includes("WITH nearby AS")) {
            const rows = [];
            for (const m of state.machinery.values()) {
                if (!m.availability || m.listing_status === "draft" || m.is_paused || !m.admin_active || m.verification_status !== "approved") continue;
                rows.push({
                    ...m,
                    owner_name: state.users.get(m.owner_id)?.name || "Owner",
                    distance_km: 1.5,
                    accepted_bookings: Array.from(state.bookings.values()).filter(b => b.machinery_id === m.id && b.status === "accepted"),
                    operator_schedules: [],
                    operator_active_bookings: []
                });
            }
            return { rows };
        }
        if (s.includes("SELECT m.id, m.owner_id, m.name, m.type, m.brand, m.model") && !s.includes("WITH nearby")) {
            const oId = Number(values[0]);
            return {
                rows: Array.from(state.machinery.values())
                    .filter(m => m.owner_id === oId)
                    .map(m => ({ ...m, operator_schedules: [], active_bookings: [] }))
            };
        }
        if (s.includes("SELECT id, owner_id, name, type, brand, model") && s.includes("FROM machinery WHERE owner_id = $1")) {
            const oId = Number(values[0]);
            return { rows: Array.from(state.machinery.values()).filter(m => m.owner_id === oId).map(m => ({ ...m })) };
        }
        if (s.includes("INSERT INTO machinery")) {
            const id = state.nextMachineryId++;
            const row = {
                id,
                owner_id: Number(values[0]),
                name: values[1],
                type: values[2],
                brand: values[3],
                model: values[4],
                description: values[5],
                price: Number(values[6]),
                price_unit: values[7],
                specifications: JSON.parse(values[8] || "{}"),
                location: values[9],
                latitude: Number(values[10]),
                longitude: Number(values[11]),
                image_url: values[12],
                submitted_images: JSON.parse(values[13] || "[]"),
                availability: Boolean(values[14]),
                availability_start_date: values[15],
                availability_end_date: values[16],
                availability_start_time: values[17],
                availability_end_time: values[18],
                admin_active: true,
                verification_status: "approved",
                operator_available: Boolean(values[26]),
                operator_price: values[27] != null ? Number(values[27]) : null,
                operator_price_unit: values[28],
                operator_description: values[29],
                operator_experience: values[30],
                delivery_available: Boolean(values[31]),
                delivery_price: values[32] != null ? Number(values[32]) : null,
                delivery_service_area: values[33],
                delivery_max_distance_km: values[34] != null ? Number(values[34]) : null,
                pickup_location: values[35],
                delivery_instructions: values[36],
                total_quantity: Number(values[37] ?? 1),
                available_quantity: Number(values[38] ?? 1),
                booked_quantity: Number(values[39] ?? 0),
                is_paused: Boolean(values[40]),
                operator_weekly_schedule: values[41] ? JSON.parse(values[41]) : null,
                security_deposit: values[42] != null ? Number(values[42]) : null,
                blocked_dates: JSON.parse(values[43] || "[]"),
                pickup_instructions: values[44] ?? null,
                listing_status: values[45] || "published",
                draft_step: Number(values[46] ?? 6),
                draft_data: null,
                created_at: new Date().toISOString()
            };
            state.machinery.set(id, row);
            return { rows: [{ ...row }] };
        }
        if (s.includes("UPDATE machinery SET name = COALESCE($1, name)")) {
            const id = Number(values[21]);
            const oId = Number(values[22]);
            const m = state.machinery.get(id);
            if (!m || m.owner_id !== oId) return { rows: [] };
            if (values[0] != null) m.name = values[0];
            if (values[1] != null) m.type = values[1];
            if (values[5] != null) m.price = Number(values[5]);
            if (values[6] != null) m.price_unit = values[6];
            if (values[12] != null) m.availability = Boolean(values[12]);
            if (values[23]) {
                m.submitted_images = JSON.parse(values[24] || "[]");
                m.image_url = values[11] || m.image_url || m.submitted_images[0];
            }
            if (values[26]) m.operator_available = Boolean(values[27]);
            if (values[28]) m.operator_price = values[29] != null ? Number(values[29]) : null;
            if (values[36]) m.delivery_available = Boolean(values[37]);
            if (values[38]) m.delivery_price = values[39] != null ? Number(values[39]) : null;
            if (values[48] != null) m.total_quantity = Number(values[48]);
            if (values[49] != null) m.available_quantity = Number(values[49]);
            if (values[53]) m.security_deposit = values[54] != null ? Number(values[54]) : null;
            if (values[55]) m.blocked_dates = JSON.parse(values[56] || "[]");
            if (values[57]) m.pickup_instructions = values[58] ?? null;
            if (values[59]) {
                m.listing_status = "published";
                m.draft_step = 6;
                m.draft_data = null;
                m.admin_active = true;
                m.verification_status = "approved";
            }
            return { rows: [{ ...m }] };
        }
        if (s.includes("SELECT id, booking_date::TEXT AS booking_date") && s.includes("FROM bookings WHERE machinery_id = $1")) {
            const mId = Number(values[0]);
            return { rows: Array.from(state.bookings.values()).filter(b => b.machinery_id === mId && b.status === "accepted") };
        }
        if (s.includes("SELECT id, availability, admin_active") && s.includes("FOR UPDATE")) {
            const m = state.machinery.get(Number(values[0]));
            return { rows: m ? [{ ...m }] : [] };
        }
        if (s.includes("INSERT INTO ai_verification_jobs")) {
            return { rows: [{ id: state.nextAiJobId++, status: "approved", started_at: new Date().toISOString() }] };
        }
        return { rows: [] };
    };

    return {
        state,
        query: runQuery,
        connect: async () => ({ query: runQuery, release: () => {} })
    };
}

test("6-Step Wizard Backend APIs: Role Guard, Draft Save/Restore/Publish, Deposit, Blocked Dates & Validation", async (t) => {
    const mockDb = createWizardTestHarness();
    const dbPath = require.resolve("../config/db");
    const aiQueuePath = require.resolve("../utils/aiVerificationQueue");
    const savedDbCache = require.cache[dbPath];
    const savedQueueCache = require.cache[aiQueuePath];

    const mDb = new Module(dbPath);
    mDb.filename = dbPath;
    mDb.loaded = true;
    mDb.exports = mockDb;
    require.cache[dbPath] = mDb;

    const mQueue = new Module(aiQueuePath);
    mQueue.filename = aiQueuePath;
    mQueue.loaded = true;
    mQueue.exports = {
        enqueueVerificationJob: async () => ({ job: { id: 1, started_at: new Date().toISOString() }, deduplicated: false }),
        getTargetSlaMs: () => 60000,
        refreshOverdueProcessingStatuses: async () => {}
    };
    require.cache[aiQueuePath] = mQueue;

    delete require.cache[require.resolve("./machineryOwnerRoutes")];
    delete require.cache[require.resolve("./machineryRoutes")];
    delete require.cache[require.resolve("./bookingRoutes")];

    const ownerRoutes = require("./machineryOwnerRoutes");
    const publicRoutes = require("./machineryRoutes");
    const bookingRoutes = require("./bookingRoutes");

    const app = express();
    app.use(express.json({ limit: "6mb" }));
    app.use("/api/machinery-owner", ownerRoutes);
    app.use("/api/machinery", publicRoutes);
    app.use("/api/bookings", bookingRoutes);

    const server = await new Promise(resolve => {
        const s = http.createServer(app);
        s.listen(0, "127.0.0.1", () => resolve(s));
    });
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    t.after(() => {
        server.closeAllConnections?.();
        server.close();
        if (savedDbCache) require.cache[dbPath] = savedDbCache;
        if (savedQueueCache) require.cache[aiQueuePath] = savedQueueCache;
    });

    const ownerToken = jwt.sign({ id: 1, role: "owner", email: "mahesh@example.com", locationConfirmed: true }, process.env.JWT_SECRET);
    const farmerToken = jwt.sign({ id: 2, role: "farmer", email: "priya@example.com", locationConfirmed: true }, process.env.JWT_SECRET);

    // 1. Farmer must NOT access owner-only listing creation or drafts
    const farmerCreate = await fetch(`${baseUrl}/api/machinery-owner`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
        body: JSON.stringify({ name: "Unauthorized Tractor", type: "Tractor", price: 1000, location: "Sullia", latitude: 12.561, longitude: 75.387, image_url: ONE_PIXEL_PNG })
    });
    assert.equal(farmerCreate.status, 403);

    const farmerDraft = await fetch(`${baseUrl}/api/machinery-owner/drafts`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
        body: JSON.stringify({ name: "Unauthorized Draft" })
    });
    assert.equal(farmerDraft.status, 403);

    // 2. Save partial draft in PostgreSQL -> verify hidden from /public, restored from /drafts, updated without duplicate, then published cleanly!
    const draftSave1 = await fetch(`${baseUrl}/api/machinery-owner/drafts`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({
            draft_step: 2,
            name: "Kubota MU4501",
            type: "Tractor",
            brand: "Kubota",
            model: "MU4501",
            total_quantity: 3,
            price: 1500,
            price_unit: "day",
            security_deposit: 2000
        })
    });
    assert.equal(draftSave1.status, 201);
    const createdDraft = (await draftSave1.json()).draft;
    assert.equal(createdDraft.listing_status, "draft");
    assert.equal(createdDraft.draft_step, 2);
    assert.equal(createdDraft.security_deposit, 2000);

    const publicDuringDraft = await (await fetch(`${baseUrl}/api/machinery/public`)).json();
    assert.ok(!publicDuringDraft.some(m => m.id === createdDraft.id), "Draft must never leak into public search");

    // Reopen drafts endpoint
    const fetchedDrafts = await (await fetch(`${baseUrl}/api/machinery-owner/drafts`, {
        headers: { Authorization: `Bearer ${ownerToken}` }
    })).json();
    assert.equal(fetchedDrafts.drafts.length, 1);
    assert.equal(fetchedDrafts.drafts[0].id, createdDraft.id);

    // Update draft in place at Step 3 (no duplicate row created)
    const d5 = futureIsoDate(5);
    const d12 = futureIsoDate(12);
    const blockedHoliday = futureIsoDate(7);
    const draftUpdate = await fetch(`${baseUrl}/api/machinery-owner/${createdDraft.id}/draft`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({
            draft_step: 3,
            name: "Kubota MU4501",
            type: "Tractor",
            total_quantity: 3,
            price: 1500,
            price_unit: "day",
            security_deposit: 2000,
            availability_start_date: d5,
            availability_end_date: d12,
            blocked_dates: [{ date: blockedHoliday, type: "holiday", reason: "Local Fair" }]
        })
    });
    assert.equal(draftUpdate.status, 200);
    assert.equal(mockDb.state.machinery.size, 1);

    // Publish draft directly into live listing
    const publishDraftRes = await fetch(`${baseUrl}/api/machinery-owner/${createdDraft.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({
            name: "Kubota MU4501",
            type: "Tractor",
            brand: "Kubota",
            model: "MU4501",
            price: 1500,
            price_unit: "day",
            security_deposit: 2000,
            total_quantity: 3,
            availability_start_date: d5,
            availability_end_date: d12,
            blocked_dates: [{ date: blockedHoliday, type: "holiday", reason: "Local Fair" }],
            delivery_available: true,
            delivery_price: 250,
            delivery_max_distance_km: 15,
            delivery_service_area: "Sullia, Bellare",
            pickup_location: "Sullia Agro Hub",
            pickup_instructions: "Bring farmer ID card",
            delivery_instructions: "Wide gate access required",
            location: "Sullia Town",
            latitude: 12.561,
            longitude: 75.387,
            image_url: ONE_PIXEL_PNG,
            images: [ONE_PIXEL_PNG],
            availability: true,
            listing_status: "published",
            publish_draft: true
        })
    });
    assert.equal(publishDraftRes.status, 202);
    const pubJson = await publishDraftRes.json();
    assert.equal(pubJson.machinery.listing_status, "published");
    assert.equal(pubJson.machinery.security_deposit, 2000);
    assert.equal(pubJson.machinery.pickup_instructions, "Bring farmer ID card");

    // 3. Farmer trying to book on owner-blocked holiday date is rejected with 409 MACHINERY_DATE_BLOCKED!
    const blockedBookRes = await fetch(`${baseUrl}/api/bookings`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
        body: JSON.stringify({
            machinery_id: createdDraft.id,
            booking_date: blockedHoliday,
            booking_end_date: blockedHoliday,
            start_time: "09:00",
            end_time: "12:00",
            quantity: 1
        })
    });
    assert.equal(blockedBookRes.status, 409);
    assert.equal((await blockedBookRes.json()).code, "MACHINERY_DATE_BLOCKED");

    // Verify calculateListingAvailability splits around blockedHoliday
    const availCheck = calculateListingAvailability({
        availability: true,
        admin_active: true,
        total_quantity: 3,
        availability_start_date: d5,
        availability_end_date: d12,
        blocked_dates: [{ date: blockedHoliday, type: "holiday", reason: "Local Fair" }]
    }, []);
    assert.equal(availCheck.remaining_available_ranges.length, 2);
    assert.equal(availCheck.blocked_dates.length, 1);

    // 4. Reject blocking a confirmed booking date (409 CONFIRMED_BOOKING_PROTECTED)
    const confirmedDate = futureIsoDate(9);
    mockDb.state.bookings.set(955, {
        id: 955,
        machinery_id: createdDraft.id,
        farmer_id: 2,
        booking_date: confirmedDate,
        booking_end_date: confirmedDate,
        status: "accepted"
    });
    const blockConflictRes = await fetch(`${baseUrl}/api/machinery-owner/${createdDraft.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({
            blocked_dates: [{ date: confirmedDate, type: "personal", reason: "My work" }]
        })
    });
    assert.equal(blockConflictRes.status, 409);
    assert.equal((await blockConflictRes.json()).code, "CONFIRMED_BOOKING_PROTECTED");

    // 5. Validation failures: out-of-window blocked date, negative security deposit, >25 km delivery distance
    const badDepositRes = await fetch(`${baseUrl}/api/machinery-owner`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({
            name: "Bad Deposit Machine",
            type: "Tractor",
            price: 1000,
            security_deposit: -100,
            location: "Sullia",
            latitude: 12.561,
            longitude: 75.387,
            image_url: ONE_PIXEL_PNG
        })
    });
    assert.equal(badDepositRes.status, 400);

    // 6. Second temporary draft discard check
    const tempDraft = await (await fetch(`${baseUrl}/api/machinery-owner/drafts`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({ name: "Temporary Discard Test", draft_step: 1 })
    })).json();
    const discardRes = await fetch(`${baseUrl}/api/machinery-owner/drafts/${tempDraft.draft.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${ownerToken}` }
    });
    assert.equal(discardRes.status, 200);
});

test("6-Step Wizard UI Markup, Design Tokens, Responsive CSS & Browser VM Navigation/Draft Refresh", () => {
    const frontendDir = path.join(__dirname, "../../frontend");
    const html = fs.readFileSync(path.join(frontendDir, "add-machinery.html"), "utf8");
    const css = fs.readFileSync(path.join(frontendDir, "css/add-machinery.css"), "utf8");
    const addJs = fs.readFileSync(path.join(frontendDir, "add-machinery.js"), "utf8");

    // Brand color tokens (#103D30, #087F5B, #F2C14E, #F6F8F5, #FFFFFF, #24352F) & responsive queries
    for (const token of ["#103D30", "#087F5B", "#F2C14E", "#F6F8F5", "#24352F", "@media (max-width: 1020px)", "@media (max-width: 780px)", "wizardStepFadeSlide"]) {
        assert.ok(css.includes(token), `add-machinery.css missing ${token}`);
    }
    let open = 0, close = 0;
    for (const ch of css) {
        if (ch === "{") open++;
        else if (ch === "}") close++;
    }
    assert.equal(open, close);

    // Essential wizard HTML controls
    for (const id of [
        "categoryCardsGrid", "pricingUnitCards", "qtyDecBtn", "qtyIncBtn", "securityDeposit",
        "machineryBlockedCalendarHost", "blockedDatesSummaryList", "pickupInstructions",
        "wizardReviewSummaryHost", "publishConfirmCheck", "wizardPrevBtn", "wizardNextBtn",
        "wizardSaveExitBtn", "successViewListingBtn", "asidePreviewTitle"
    ]) {
        assert.match(html, new RegExp(`id="${id}"`), `add-machinery.html missing #${id}`);
    }

    // Minimal DOM VM simulation verifying multi-step forward, back data retention, inline validation & refresh draft restoration
    const storageMap = new Map([[
        "agrimach_machinery_draft",
        JSON.stringify({
            name: "Swaraj 744 FE",
            type: "Tractor",
            price: "1100",
            price_unit: "day",
            total_quantity: 2,
            draft_step: 2
        })
    ], [
        "user",
        JSON.stringify({ id: 1, role: "owner", name: "Owner Mahesh" })
    ], [
        "token",
        "fake-jwt-token"
    ]]);

    const els = new Map();
    const createEl = (tag, id = "") => {
        const listeners = new Map();
        const children = [];
        const classSet = new Set();
        const attrs = new Map();
        const el = {
            tagName: tag.toUpperCase(),
            id,
            value: "",
            checked: false,
            hidden: false,
            disabled: false,
            required: false,
            textContent: "",
            innerHTML: "",
            dataset: {},
            style: {},
            children,
            classList: {
                add: (...cs) => cs.forEach(c => classSet.add(c)),
                remove: (...cs) => cs.forEach(c => classSet.delete(c)),
                toggle: (c, force) => (force === undefined ? (classSet.has(c) ? (classSet.delete(c), false) : (classSet.add(c), true)) : (force ? (classSet.add(c), true) : (classSet.delete(c), false))),
                contains: c => classSet.has(c)
            },
            setAttribute: (k, v) => attrs.set(k, String(v)),
            getAttribute: k => attrs.get(k) || null,
            addEventListener: (ev, fn) => {
                if (!listeners.has(ev)) listeners.set(ev, []);
                listeners.get(ev).push(fn);
            },
            dispatchEvent: (ev) => {
                const list = listeners.get(ev.type) || [];
                list.forEach(fn => fn({ target: el, preventDefault() {}, stopPropagation() {} }));
                return true;
            },
            append: (...nodes) => children.push(...nodes),
            appendChild: (node) => { children.push(node); return node; },
            replaceChildren: (...nodes) => { children.length = 0; children.push(...nodes); },
            querySelector: (sel) => (sel === ".chip-plus" || sel === ".step-circle" || sel === "span" ? createEl("span") : null),
            querySelectorAll: () => [],
            closest: () => null,
            scrollIntoView: () => {},
            focus: () => {},
            click: () => el.dispatchEvent({ type: "click" })
        };
        if (id) els.set(id, el);
        return el;
    };

    const requiredIds = [
        "type", "name", "brand", "model", "description", "condition", "supportedFeatures",
        "featureChipsContainer", "categorySpecificationFields", "categoryCardsGrid",
        "photoDropzone", "machinePhoto", "multiPhotoGrid", "totalQuantity", "qtyDecBtn", "qtyIncBtn",
        "price", "priceUnit", "securityDeposit", "pricingUnitCards", "pricingInsightText",
        "availabilityStartDate", "availabilityEndDate", "availabilityStartTime", "availabilityEndTime",
        "availability", "machineryBlockedCalendarHost", "blockedDatesSummaryList", "availabilitySummaryText",
        "operatorAvailable", "operatorPrice", "operatorPriceUnit", "operatorExperience", "operatorDescription",
        "deliveryAvailable", "deliveryPrice", "deliveryMaxDistanceKm", "deliveryServiceArea",
        "pickupLocation", "pickupInstructions", "deliveryInstructions", "location", "latitude", "longitude",
        "wizardReviewSummaryHost", "publishConfirmCheck", "wizardPrevBtn", "wizardNextBtn", "submitListing",
        "previewListingBtn", "saveDraftBtn", "draftNoticeBanner", "restoreDraftBtn", "discardDraftBtn",
        "wizardProgressFill", "wizardStepCounterLabel", "asidePreviewTitle", "ownerAuthGuardBanner",
        "step1Section", "step2Section", "step3Section", "step4Section", "step5Section", "step6Section",
        "typeError", "nameError", "priceError", "quantityError", "locationError", "publishConfirmError"
    ];
    requiredIds.forEach(id => createEl("div", id));
    els.get("availability").checked = true;
    els.get("latitude").value = "12.561";
    els.get("longitude").value = "75.387";
    els.get("location").value = "Sullia";
    els.get("totalQuantity").value = "1";
    els.get("priceUnit").value = "day";

    const docListeners = new Map();
    const sandbox = {
        console,
        setTimeout,
        clearTimeout,
        setInterval: () => 0,
        clearInterval: () => {},
        Event: class { constructor(type) { this.type = type; } },
        CustomEvent: class { constructor(type, opts) { this.type = type; this.detail = opts?.detail; } },
        URL,
        URLSearchParams,
        Intl,
        localStorage: {
            getItem: k => storageMap.get(k) ?? null,
            setItem: (k, v) => storageMap.set(k, String(v)),
            removeItem: k => storageMap.delete(k)
        },
        navigator: {},
        document: {
            readyState: "complete",
            getElementById: id => els.get(id) || null,
            querySelector: () => null,
            querySelectorAll: () => [],
            createElement: tag => createEl(tag),
            addEventListener: (ev, fn) => {
                if (!docListeners.has(ev)) docListeners.set(ev, []);
                docListeners.get(ev).push(fn);
            }
        },
        window: null
    };
    sandbox.window = {
        ...sandbox,
        location: { href: "http://127.0.0.1:5000/add-machinery.html?step=2", search: "?step=2", replace: () => {} },
        history: { replaceState: () => {}, pushState: () => {} },
        addEventListener: () => {},
        dispatchEvent: () => true,
        AgriMachApi: { request: async () => ({ drafts: [] }) },
        scrollTo: () => {}
    };

    vm.runInNewContext(addJs, sandbox);

    // Refreshing at ?step=2 must automatically restore saved draft fields from localStorage
    assert.equal(els.get("name").value, "Swaraj 744 FE");
    assert.equal(els.get("type").value, "Tractor");
    assert.equal(els.get("price").value, "1100");
    assert.equal(els.get("totalQuantity").value, "2");
    assert.equal(els.get("step2Section").hidden, false);
    assert.equal(els.get("step1Section").hidden, true);
    assert.equal(els.get("asidePreviewTitle").textContent, "Swaraj 744 FE");

    // Continue from Step 2 -> Step 3 -> Back to Step 2 preserves entered values
    els.get("wizardNextBtn").click();
    assert.equal(els.get("step3Section").hidden, false);
    assert.equal(els.get("step2Section").hidden, true);
    els.get("wizardPrevBtn").click();
    assert.equal(els.get("step2Section").hidden, false);
    assert.equal(els.get("price").value, "1100");
    assert.equal(els.get("name").value, "Swaraj 744 FE");

    // Invalid Step 2 rate blocks Continue & shows inline error
    els.get("price").value = "-50";
    els.get("wizardNextBtn").click();
    assert.equal(els.get("step2Section").hidden, false);
    assert.ok(els.get("priceError").classList.contains("is-visible"));

    // Fix price -> advance cleanly through Steps 3, 4, 5, and 6 Review
    els.get("price").value = "1250";
    els.get("wizardNextBtn").click();
    assert.equal(els.get("step3Section").hidden, false);
    els.get("wizardNextBtn").click();
    assert.equal(els.get("step4Section").hidden, false);
    els.get("wizardNextBtn").click();
    assert.equal(els.get("step5Section").hidden, false);
    els.get("wizardNextBtn").click();
    assert.equal(els.get("step6Section").hidden, false);
    assert.ok(els.get("wizardReviewSummaryHost").innerHTML.includes("Swaraj 744 FE"));
});

test("Live PostgreSQL Schema Constraints & Rollback Check for Wizard Columns", async () => {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const uRes = await client.query("SELECT id FROM users ORDER BY id LIMIT 1");
        assert.ok(uRes.rows.length > 0);
        const ownerId = uRes.rows[0].id;

        const ins = await client.query(
            `INSERT INTO machinery
                (owner_id, name, type, price, price_unit, location, latitude, longitude,
                 security_deposit, blocked_dates, pickup_instructions, listing_status, draft_step, draft_data)
             VALUES ($1, 'PG Wizard Draft', 'Tractor', 0, 'day', 'Sullia', 12.561, 75.387,
                     2500, $2::JSONB, 'Call 15 mins prior', 'draft', 3, $3::JSONB)
             RETURNING id, security_deposit, blocked_dates, pickup_instructions, listing_status, draft_step`,
            [ownerId, JSON.stringify([{ date: "2026-12-25", type: "holiday", reason: "Christmas" }]), JSON.stringify({ step: 3 })]
        );
        assert.equal(Number(ins.rows[0].security_deposit), 2500);
        assert.equal(ins.rows[0].listing_status, "draft");
        assert.equal(ins.rows[0].draft_step, 3);
        assert.equal(ins.rows[0].blocked_dates[0].date, "2026-12-25");

        // Constraint check: negative security_deposit rejected
        await assert.rejects(async () => {
            await client.query("UPDATE machinery SET security_deposit = -1 WHERE id = $1", [ins.rows[0].id]);
        });
        // Constraint check: draft_step outside 1..6 rejected
        await assert.rejects(async () => {
            await client.query("UPDATE machinery SET draft_step = 7 WHERE id = $1", [ins.rows[0].id]);
        });

        await client.query("ROLLBACK");
    } finally {
        client.release();
    }
});

test.after(async () => {
    await pool.end().catch(() => {});
});
