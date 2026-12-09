"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const express = require("express");
const jwt = require("jsonwebtoken");
const Module = require("node:module");

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-smart-operator-quantity-secret-123456";
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const pool = require("../config/db");

const ONE_PIXEL_PNG =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

function nextIsoWeekday(targetUtcDay, weeksAhead = 2) {
    const now = new Date();
    const base = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 7 * weeksAhead));
    const delta = (targetUtcDay - base.getUTCDay() + 7) % 7;
    base.setUTCDate(base.getUTCDate() + delta);
    return base.toISOString().slice(0, 10);
}

function addDaysUtc(iso, delta) {
    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + delta));
    return dt.toISOString().slice(0, 10);
}

function createUnifiedHarness() {
    const state = {
        nextMachineryId: 500,
        nextBookingId: 900,
        nextSchedId: 1,
        nextAiJobId: 1,
        users: new Map([
            [1, { id: 1, name: "Owner Kumar", role: "owner", allowed_roles: ["owner"], is_suspended: false, phone: "9448001122", selected_location: "Sullia Town", selected_latitude: 12.561, selected_longitude: 75.387 }],
            [2, { id: 2, name: "Farmer Asha", role: "farmer", allowed_roles: ["farmer"], is_suspended: false, phone: "9448003344", selected_location: "Bellare, Sullia", selected_latitude: 12.562, selected_longitude: 75.388 }],
            [3, { id: 3, name: "Farmer Ravi", role: "farmer", allowed_roles: ["farmer"], is_suspended: false, phone: "9448005566", selected_location: "Jalsoor, Sullia", selected_latitude: 12.563, selected_longitude: 75.389 }]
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
        if (s.includes("SELECT selected_latitude, selected_longitude") && s.includes("FROM users")) {
            const u = state.users.get(Number(values[0]));
            return { rows: u ? [u] : [] };
        }
        if (s.includes("SELECT COUNT(*)::INT AS count FROM machinery")) {
            return { rows: [{ count: state.machinery.size }] };
        }
        if (s.includes("SELECT m.id, m.owner_id, m.name, m.type, m.brand, m.model") && !s.includes("WITH nearby")) {
            const oId = Number(values[0]);
            return {
                rows: Array.from(state.machinery.values())
                    .filter(m => m.owner_id === oId)
                    .map(m => ({
                        ...m,
                        operator_schedules: Array.from(state.schedules.values()).filter(sc => sc.machinery_id === m.id),
                        active_bookings: Array.from(state.bookings.values())
                            .filter(b => b.machinery_id === m.id && ["pending", "accepted"].includes(b.status))
                    }))
            };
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
                delivery_max_distance_km: values[34],
                pickup_location: values[35],
                delivery_instructions: values[36],
                total_quantity: Number(values[37] ?? 1),
                available_quantity: Number(values[38] ?? 1),
                booked_quantity: Number(values[39] ?? 0),
                is_paused: Boolean(values[40]),
                operator_weekly_schedule: values[41] ? JSON.parse(values[41]) : null,
                created_at: new Date().toISOString()
            };
            state.machinery.set(id, row);
            return { rows: [{ ...row }] };
        }
        if (s.includes("UPDATE machinery SET is_paused = $1, availability = $2")) {
            const [paused, avail, mId, oId] = values;
            const m = state.machinery.get(Number(mId));
            if (!m || m.owner_id !== Number(oId)) return { rows: [] };
            m.is_paused = Boolean(paused);
            m.availability = Boolean(avail);
            return { rows: [{ ...m }] };
        }
        if (s.includes("SELECT id, verification_status, admin_active, COALESCE(is_paused, FALSE)")) {
            const m = state.machinery.get(Number(values[0]));
            return { rows: m && m.owner_id === Number(values[1]) ? [m] : [] };
        }
        if (s.includes("SELECT id, owner_id, name, type, brand, model") && s.includes("FROM machinery")) {
            const oId = Number(values[0]);
            return { rows: Array.from(state.machinery.values()).filter(m => m.owner_id === oId).map(m => ({ ...m })) };
        }
        if (s.includes("UPDATE machinery") && s.includes("SET name = COALESCE($1, name)")) {
            const mId = Number(values[21]);
            const oId = Number(values[22]);
            const m = state.machinery.get(mId);
            if (!m || m.owner_id !== oId) return { rows: [] };
            if (values[0] != null) m.name = values[0];
            if (values[5] != null) m.price = Number(values[5]);
            if (values[6] != null) m.price_unit = values[6];
            if (values[26]) m.operator_available = Boolean(values[27]);
            if (values[28]) m.operator_price = values[29] != null ? Number(values[29]) : null;
            if (values[30]) m.operator_price_unit = values[31];
            if (values[48] != null) m.total_quantity = Number(values[48]);
            if (values[49] != null) m.available_quantity = Number(values[49]);
            if (values[50] != null) m.is_paused = Boolean(values[50]);
            if (values[51]) m.operator_weekly_schedule = values[52] ? JSON.parse(values[52]) : null;
            return { rows: [{ ...m }] };
        }
        if (s.includes("UPDATE machinery SET operator_weekly_schedule = $1::JSONB")) {
            const m = state.machinery.get(Number(values[1]));
            if (!m || m.owner_id !== Number(values[2])) return { rows: [] };
            m.operator_weekly_schedule = values[0] ? JSON.parse(values[0]) : null;
            return { rows: [{ operator_weekly_schedule: m.operator_weekly_schedule }] };
        }
        if (s.includes("DELETE FROM operator_schedules WHERE machinery_id = $1 AND owner_id = $2") && !s.includes("available_date <")) {
            for (const [k, sc] of state.schedules.entries()) {
                if (sc.machinery_id === Number(values[0])) state.schedules.delete(k);
            }
            return { rows: [] };
        }
        if (s.includes("INSERT INTO operator_schedules") && s.includes("jsonb_to_recordset")) {
            const [mId, oId, jsonRaw] = values;
            const list = JSON.parse(jsonRaw || "[]");
            const inserted = list.map(item => {
                const key = `${mId}:${item.available_date}`;
                const row = {
                    id: state.nextSchedId++,
                    machinery_id: Number(mId),
                    owner_id: Number(oId),
                    available_date: item.available_date,
                    start_time: item.start_time || "08:00",
                    end_time: item.end_time || "18:00",
                    breaks: item.breaks || [],
                    blocked_slots: item.blocked_slots || [],
                    is_blocked: Boolean(item.is_blocked),
                    block_reason: item.block_reason || null,
                    exception_type: item.exception_type || (item.is_blocked ? "blocked" : "available")
                };
                state.schedules.set(key, row);
                return { ...row };
            });
            return { rows: inserted };
        }
        if (s.includes("INSERT INTO operator_schedules") && s.includes("ON CONFLICT (machinery_id, available_date)")) {
            const [mId, oId, dateStr, baseStart, baseEnd, breaksRaw, slotsRaw, isBlocked, reason, exType] = values;
            const key = `${mId}:${dateStr}`;
            const row = {
                id: state.nextSchedId++,
                machinery_id: Number(mId),
                owner_id: Number(oId),
                available_date: dateStr,
                start_time: baseStart,
                end_time: baseEnd,
                breaks: JSON.parse(breaksRaw || "[]"),
                blocked_slots: JSON.parse(slotsRaw || "[]"),
                is_blocked: Boolean(isBlocked),
                block_reason: reason,
                exception_type: exType
            };
            state.schedules.set(key, row);
            return { rows: [{ ...row }] };
        }
        if (s.includes("DELETE FROM operator_schedules") || (s.includes("UPDATE operator_schedules SET is_blocked = FALSE"))) {
            const mId = Number(values[0]);
            const dStr = values[2];
            const key = `${mId}:${dStr}`;
            const row = state.schedules.get(key);
            if (!row) return { rows: [] };
            row.is_blocked = false;
            row.block_reason = null;
            row.blocked_slots = [];
            return { rows: [{ ...row }] };
        }
        if (s.includes("FROM operator_schedules WHERE machinery_id = $1 AND available_date = $2::DATE")) {
            const key = `${values[0]}:${values[1]}`;
            const sc = state.schedules.get(key);
            return { rows: sc ? [{ ...sc }] : [] };
        }
        if (s.includes("FROM operator_schedules WHERE machinery_id = $1")) {
            const mId = Number(values[0]);
            return { rows: Array.from(state.schedules.values()).filter(sc => sc.machinery_id === mId) };
        }
        if (s.includes("SELECT id, owner_id") && s.includes("FROM machinery WHERE id = $1 AND owner_id = $2")) {
            const m = state.machinery.get(Number(values[0]));
            return { rows: m && m.owner_id === Number(values[1]) ? [{ ...m }] : [] };
        }
        if (s.includes("FROM machinery m JOIN users u ON u.id = m.owner_id WHERE m.id = $1")) {
            const m = state.machinery.get(Number(values[0]));
            if (!m || !m.availability || m.is_paused || !m.admin_active) return { rows: [] };
            return { rows: [{ ...m }] };
        }
        if (s.includes("WITH nearby_public AS") || s.includes("WITH nearby AS")) {
            const radiusKm = Number(values[2] ?? 25);
            const matchingTypes = values[4] || null;
            const reqQty = Number(values[23] ?? 1);
            const brandFilter = values[20] ? String(values[20]).toLowerCase() : null;
            const modelFilter = values[24] ? String(values[24]).toLowerCase() : null;
            const rows = [];
            for (const m of state.machinery.values()) {
                if (!m.availability || m.is_paused || !m.admin_active || m.verification_status !== "approved") continue;
                if (Number(m.available_quantity ?? 1) < reqQty) continue;
                if (matchingTypes && !matchingTypes.includes(String(m.type || "").toLowerCase())) continue;
                if (brandFilter && !String(m.brand || "").toLowerCase().includes(brandFilter)) continue;
                if (modelFilter && !String(m.model || "").toLowerCase().includes(modelFilter)) continue;
                rows.push({
                    ...m,
                    owner_name: state.users.get(m.owner_id)?.name || "Owner",
                    distance_km: Math.min(radiusKm, 2.0),
                    accepted_bookings: Array.from(state.bookings.values()).filter(b => b.machinery_id === m.id && b.status === "accepted"),
                    operator_schedules: Array.from(state.schedules.values()).filter(sc => sc.machinery_id === m.id),
                    operator_active_bookings: Array.from(state.bookings.values()).filter(b => b.machinery_id === m.id && b.operator_selected && ["pending", "accepted"].includes(b.status))
                });
            }
            return { rows };
        }
        if (s.includes("SELECT id, availability, admin_active") && s.includes("FOR UPDATE")) {
            const m = state.machinery.get(Number(values[0]));
            return { rows: m ? [{ ...m }] : [] };
        }
        if (s.includes("SELECT id, status, GREATEST(COALESCE(quantity, 1), 1)::INT AS quantity") && s.includes("FROM bookings")) {
            const [mId, bStart, bEnd, sTime, eTime] = values;
            const hits = Array.from(state.bookings.values()).filter(b =>
                b.machinery_id === Number(mId) &&
                b.booking_date <= bEnd &&
                b.booking_end_date >= bStart &&
                (b.status === "accepted" || (b.status === "pending" && b.start_time < eTime && b.end_time > sTime))
            );
            return { rows: hits };
        }
        if (s.includes("COALESCE(operator_selected, FALSE) = TRUE") && s.includes("FROM bookings")) {
            const mId = Number(values[0]);
            const excludeId = values.length > 1 ? Number(values[1]) : null;
            const acceptOnly = s.includes("status = 'accepted'");
            return {
                rows: Array.from(state.bookings.values()).filter(b =>
                    b.machinery_id === mId &&
                    b.operator_selected &&
                    (excludeId == null || b.id !== excludeId) &&
                    (acceptOnly ? b.status === "accepted" : ["pending", "accepted"].includes(b.status))
                )
            };
        }
        if (s.includes("INSERT INTO bookings")) {
            const id = state.nextBookingId++;
            const row = {
                id,
                farmer_id: Number(values[0]),
                machinery_id: Number(values[1]),
                booking_date: values[2],
                booking_end_date: values[3],
                start_time: values[4],
                end_time: values[5],
                rental_rate: Number(values[6]),
                rental_unit: values[7],
                estimated_total: Number(values[8]),
                operator_selected: Boolean(values[9]),
                operator_price_snapshot: values[10] != null ? Number(values[10]) : null,
                operator_price_unit_snapshot: values[11],
                operator_amount: Number(values[12] ?? 0),
                machinery_amount: Number(values[13] ?? 0),
                total_amount: Number(values[14] ?? 0),
                operator_schedule_snapshot: values[15] ? JSON.parse(values[15]) : null,
                delivery_method: values[16],
                delivery_address: values[17],
                delivery_latitude: values[18],
                delivery_longitude: values[19],
                delivery_charge_snapshot: Number(values[20] ?? 0),
                delivery_status: values[21],
                quantity: Number(values[22] ?? 1),
                unit_price_snapshot: Number(values[23] ?? values[6]),
                brand_snapshot: values[24],
                model_snapshot: values[25],
                inventory_reserved: Boolean(values[26]),
                inventory_restored: Boolean(values[27]),
                status: "pending",
                created_at: new Date().toISOString()
            };
            state.bookings.set(id, row);
            return { rows: [{ ...row }] };
        }
        if (s.includes("FROM bookings b") && s.includes("WHERE b.farmer_id = $1")) {
            const fId = Number(values[0]);
            return {
                rows: Array.from(state.bookings.values())
                    .filter(b => b.farmer_id === fId)
                    .map(b => {
                        const m = state.machinery.get(b.machinery_id);
                        return {
                            ...b,
                            brand: b.brand_snapshot || m?.brand,
                            model: b.model_snapshot || m?.model,
                            machinery_name: m?.name,
                            machinery_type: m?.type,
                            total_quantity: m?.total_quantity,
                            available_quantity: m?.available_quantity,
                            owner_name: state.users.get(m?.owner_id)?.name,
                            cancellation_allowed: true
                        };
                    })
            };
        }
        if (s.includes("SELECT machinery_id FROM bookings WHERE id = $1")) {
            const b = state.bookings.get(Number(values[0]));
            return { rows: b ? [{ machinery_id: b.machinery_id }] : [] };
        }
        if (s.includes("FROM machinery WHERE id = $1 FOR UPDATE")) {
            const m = state.machinery.get(Number(values[0]));
            return { rows: m ? [{ ...m }] : [] };
        }
        if (s.includes("FROM bookings b JOIN machinery m") && s.includes("WHERE b.id = $1")) {
            const b = state.bookings.get(Number(values[0]));
            if (!b) return { rows: [] };
            const m = state.machinery.get(b.machinery_id);
            return {
                rows: [{
                    ...b,
                    owner_id: m?.owner_id,
                    availability: m?.availability,
                    operator_available: m?.operator_available,
                    operator_price: m?.operator_price,
                    operator_price_unit: m?.operator_price_unit,
                    operator_weekly_schedule: m?.operator_weekly_schedule,
                    availability_start_date: m?.availability_start_date,
                    availability_end_date: m?.availability_end_date,
                    availability_start_time: m?.availability_start_time,
                    availability_end_time: m?.availability_end_time,
                    cancellation_allowed: true
                }]
            };
        }
        if (s.includes("FROM bookings WHERE machinery_id = $1") && s.includes("id <> $2") && s.includes("status = 'accepted'")) {
            const [mId, selfId, bStart, bEnd] = values;
            return {
                rows: Array.from(state.bookings.values()).filter(b =>
                    b.machinery_id === Number(mId) &&
                    b.id !== Number(selfId) &&
                    b.booking_date <= bEnd &&
                    b.booking_end_date >= bStart &&
                    b.status === "accepted"
                )
            };
        }
        if (s.includes("UPDATE bookings SET status = $1 WHERE id = $2")) {
            const b = state.bookings.get(Number(values[1]));
            if (!b) return { rows: [] };
            b.status = values[0];
            return { rows: [{ ...b }] };
        }
        if (s.includes("UPDATE machinery SET booked_quantity = LEAST")) {
            const [qty, mId] = values;
            const m = state.machinery.get(Number(mId));
            m.booked_quantity = Math.min(m.total_quantity, m.booked_quantity + Number(qty));
            m.available_quantity = Math.max(0, m.total_quantity - m.booked_quantity);
            return { rows: [{ ...m }] };
        }
        if (s.includes("UPDATE machinery SET booked_quantity = GREATEST")) {
            const [qty, mId] = values;
            const m = state.machinery.get(Number(mId));
            m.booked_quantity = Math.max(0, m.booked_quantity - Number(qty));
            m.available_quantity = Math.min(m.total_quantity, m.total_quantity - m.booked_quantity);
            return { rows: [{ ...m }] };
        }
        if (s.includes("UPDATE bookings SET inventory_reserved = TRUE")) {
            const b = state.bookings.get(Number(values[0]));
            b.inventory_reserved = true;
            b.inventory_restored = false;
            return { rows: [{ ...b }] };
        }
        if (s.includes("UPDATE bookings SET inventory_restored = TRUE")) {
            const b = state.bookings.get(Number(values[0]));
            b.inventory_restored = true;
            return { rows: [{ ...b }] };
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

test("Smart Operator Weekly Schedule, Unlimited Listings & Quantity Booking End-to-End Suite (Scenarios 1-17)", async (t) => {
    const mockDb = createUnifiedHarness();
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
    app.use(express.json());
    app.use("/api/machinery-owner", ownerRoutes);
    app.use("/api/machinery", publicRoutes);
    app.use("/api/bookings", bookingRoutes);

    const server = await new Promise(resolve => {
        const s = http.createServer(app);
        s.listen(0, "127.0.0.1", () => resolve(s));
    });
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    t.after(() => {
        server.close();
        if (savedDbCache) require.cache[dbPath] = savedDbCache;
        if (savedQueueCache) require.cache[aiQueuePath] = savedQueueCache;
    });

    const ownerToken = jwt.sign({ id: 1, role: "owner", email: "owner@example.com", locationConfirmed: true }, process.env.JWT_SECRET);
    const farmerAToken = jwt.sign({ id: 2, role: "farmer", email: "asha@example.com", locationConfirmed: true }, process.env.JWT_SECRET);
    const farmerBToken = jwt.sign({ id: 3, role: "farmer", email: "ravi@example.com", locationConfirmed: true }, process.env.JWT_SECRET);

    // 1. Unlimited Listings (> 5 diverse categories + separate brands/models + machinery-only without operator)
    const diverseCatalog = [
        { name: "John Deere 5050D", type: "Tractor", brand: "John Deere", model: "5050D", price: 1200 },
        { name: "Kubota Mini L3408", type: "Mini Tractor", brand: "Kubota", model: "L3408", price: 950 },
        { name: "Honda Brush Pro", type: "Grass Cutter", brand: "Honda", model: "UMK435", price: 450 },
        { name: "Kirloskar Diesel Pump", type: "Water Pump", brand: "Kirloskar", model: "KV4", price: 350 },
        { name: "Aspee Power Sprayer", type: "Power Sprayer", brand: "Aspee", model: "HTP30", price: 600 },
        { name: "Shaktiman Rotavator", type: "Rotavator", brand: "Shaktiman", model: "SR48", price: 800 },
        { name: "Yanmar Rice Harvester", type: "Rice Harvester", brand: "Yanmar", model: "AW70", price: 2400 }
    ];

    for (const item of diverseCatalog) {
        const res = await fetch(`${baseUrl}/api/machinery-owner`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
            body: JSON.stringify({
                ...item,
                price_unit: "day",
                location: "Sullia Town",
                latitude: 12.561,
                longitude: 75.387,
                operator_available: false,
                image_url: ONE_PIXEL_PNG
            })
        });
        assert.equal(res.status, 202, `Expected ${item.type} to publish without 5-listing limit`);
    }
    const ownerAll = await (await fetch(`${baseUrl}/api/machinery-owner`, { headers: { Authorization: `Bearer ${ownerToken}` } })).json();
    assert.equal(ownerAll.length, 7, "Owner must store unlimited (>5) listings across all categories");

    // 2. Fleet listing with total_quantity = 5, Weekly Schedule (Mon, Tue, Thu, Fri 09:00-17:00 w/ 13:00-14:00 break, Wed & Sun OFF, Sat 09:00-13:00)
    // AND Hourly Operator (300/hr) + Daily Machinery (500/day)
    const nextMon = nextIsoWeekday(1, 2); // Monday
    const nextTue = addDaysUtc(nextMon, 1);
    const nextWed = addDaysUtc(nextMon, 2);
    const nextThu = addDaysUtc(nextMon, 3);
    const nextFri = addDaysUtc(nextMon, 4);
    const nextSat = addDaysUtc(nextMon, 5);

    const fleetRes = await fetch(`${baseUrl}/api/machinery-owner`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({
            name: "Mahindra 575 DI Fleet",
            type: "Tractor",
            brand: "Mahindra",
            model: "575 DI XP",
            price: 500,
            price_unit: "day",
            total_quantity: 5,
            location: "Sullia",
            latitude: 12.561,
            longitude: 75.387,
            availability_start_date: nextMon,
            availability_end_date: addDaysUtc(nextMon, 14),
            operator_available: true,
            operator_price: 300,
            operator_price_unit: "hour",
            operator_experience: "7 years tractor operations",
            operator_weekly_schedule: {
                monday: { enabled: true, start_time: "09:00", end_time: "17:00", break_start: "13:00", break_end: "14:00" },
                tuesday: { enabled: true, start_time: "09:00", end_time: "17:00", break_start: "13:00", break_end: "14:00" },
                wednesday: { enabled: false, start_time: "09:00", end_time: "17:00" },
                thursday: { enabled: true, start_time: "07:00", end_time: "17:00", break_start: "13:00", break_end: "14:00" },
                friday: { enabled: true, start_time: "07:00", end_time: "17:00", break_start: "13:00", break_end: "14:00" },
                saturday: { enabled: true, start_time: "09:00", end_time: "13:00" },
                sunday: { enabled: false, start_time: "09:00", end_time: "17:00" }
            },
            image_url: ONE_PIXEL_PNG
        })
    });
    assert.equal(fleetRes.status, 202);
    const fleetMachine = (await fleetRes.json()).machinery;
    assert.equal(fleetMachine.total_quantity, 5);
    assert.equal(fleetMachine.available_quantity, 5);

    // Search filter by brand & model finds Mahindra 575 DI XP
    const searchBrand = await (await fetch(`${baseUrl}/api/machinery/public?brand=Mahindra&model=575`)).json();
    assert.ok(searchBrand.some(m => m.id === fleetMachine.id && m.available_quantity === 5));

    // Weekly check: Wednesday OFF -> operator unavailable
    const wedEval = await (await fetch(`${baseUrl}/api/machinery/public/${fleetMachine.id}/operator-availability?booking_date=${nextWed}&booking_end_date=${nextWed}&start_time=09:00&end_time=12:00`)).json();
    assert.equal(wedEval.available, false);
    assert.match(wedEval.reason, /wednesday/i);

    // Saturday hours check (14:00-16:00 outside Saturday 09:00-13:00) -> operator unavailable
    const satAfterHours = await (await fetch(`${baseUrl}/api/machinery/public/${fleetMachine.id}/operator-availability?booking_date=${nextSat}&booking_end_date=${nextSat}&start_time=14:00&end_time=16:00`)).json();
    assert.equal(satAfterHours.available, false);

    // Break time check: Mon 12:00-14:30 overlaps 13:00-14:00 break -> operator unavailable!
    const monBreak = await (await fetch(`${baseUrl}/api/machinery/public/${fleetMachine.id}/operator-availability?booking_date=${nextMon}&booking_end_date=${nextMon}&start_time=12:00&end_time=14:30`)).json();
    assert.equal(monBreak.available, false);
    assert.match(monBreak.reason, /break/i);

    // Multi-day spanning Wednesday off-day (Tue..Thu) -> operator unavailable!
    const tueThuSpan = await (await fetch(`${baseUrl}/api/machinery/public/${fleetMachine.id}/operator-availability?booking_date=${nextTue}&booking_end_date=${nextThu}&start_time=09:00&end_time=12:00`)).json();
    assert.equal(tueThuSpan.available, false);

    // Exact Pricing Scenario (Section 7): 2 days (Thu-Fri), 6 billable hrs/day (07:00-13:00 before 13:00 break) + quantity 1 -> Machinery 1000, Operator 3600, Total 4600!
    const bookWithOpRes = await fetch(`${baseUrl}/api/bookings`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerAToken}` },
        body: JSON.stringify({
            machinery_id: fleetMachine.id,
            booking_date: nextThu,
            booking_end_date: nextFri,
            start_time: "07:00",
            end_time: "13:00",
            quantity: 1,
            operator_selected: true
        })
    });
    assert.equal(bookWithOpRes.status, 201);
    const bookingWithOp = (await bookWithOpRes.json()).booking;
    assert.equal(Number(bookingWithOp.machinery_amount), 1000);
    assert.equal(Number(bookingWithOp.operator_amount), 3600);
    assert.equal(Number(bookingWithOp.total_amount), 4600);

    // Independent Quantity & Operator Check:
    // Same Thu-Fri 09:00-11:00 -> WITH operator blocked (409 OPERATOR_UNAVAILABLE), WITHOUT operator + quantity=3 SUCCEEDS (201)!
    const overlapWithOp = await fetch(`${baseUrl}/api/bookings`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerBToken}` },
        body: JSON.stringify({
            machinery_id: fleetMachine.id,
            booking_date: nextThu,
            booking_end_date: nextFri,
            start_time: "09:00",
            end_time: "11:00",
            quantity: 3,
            operator_selected: true
        })
    });
    assert.equal(overlapWithOp.status, 409);

    const overlapWithoutOpRes = await fetch(`${baseUrl}/api/bookings`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerBToken}` },
        body: JSON.stringify({
            machinery_id: fleetMachine.id,
            booking_date: nextThu,
            booking_end_date: nextFri,
            start_time: "09:00",
            end_time: "11:00",
            quantity: 3,
            operator_selected: false
        })
    });
    assert.equal(overlapWithoutOpRes.status, 201);
    const qty3Booking = (await overlapWithoutOpRes.json()).booking;
    assert.equal(qty3Booking.quantity, 3);
    assert.equal(Number(qty3Booking.machinery_amount), 3000); // 500/day * 2 days * 3 units

    // Owner accepts both bookings -> total booked = 1 + 3 = 4, remaining available = 1!
    assert.equal((await fetch(`${baseUrl}/api/bookings/${bookingWithOp.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({ status: "accepted" })
    })).status, 200);
    assert.equal((await fetch(`${baseUrl}/api/bookings/${qty3Booking.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({ status: "accepted" })
    })).status, 200);
    assert.equal(mockDb.state.machinery.get(fleetMachine.id).booked_quantity, 4);
    assert.equal(mockDb.state.machinery.get(fleetMachine.id).available_quantity, 1);

    // Overbooking check: cannot book quantity = 2 when only 1 unit remains!
    const overbookRes = await fetch(`${baseUrl}/api/bookings`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerAToken}` },
        body: JSON.stringify({
            machinery_id: fleetMachine.id,
            booking_date: nextMon,
            booking_end_date: nextMon,
            start_time: "09:00",
            end_time: "12:00",
            quantity: 2,
            operator_selected: false
        })
    });
    assert.equal(overbookRes.status, 409);

    // Owner cannot reduce total_quantity below currently booked (4) -> 400!
    const reduceFail = await fetch(`${baseUrl}/api/machinery-owner/${fleetMachine.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({ total_quantity: 2 })
    });
    assert.equal(reduceFail.status, 400);

    // Owner cannot block a date occupied by confirmed operator booking (Thu) -> 409!
    const blockConfirmedRes = await fetch(`${baseUrl}/api/machinery-owner/${fleetMachine.id}/operator-schedule/block`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({ date: nextThu, is_blocked: true, block_reason: "Holiday" })
    });
    assert.equal(blockConfirmedRes.status, 409);

    // Owner CAN block an unbooked date (Mon), then cancel qty3 booking -> restores 3 units ONCE (no double restore)
    assert.equal((await fetch(`${baseUrl}/api/machinery-owner/${fleetMachine.id}/operator-schedule/block`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({ date: nextMon, is_blocked: true, exception_type: "holiday", block_reason: "Temple festival" })
    })).status, 200);
    const monBlockedCheck = await (await fetch(`${baseUrl}/api/machinery/public/${fleetMachine.id}/operator-availability?booking_date=${nextMon}&booking_end_date=${nextMon}&start_time=09:00&end_time=12:00`)).json();
    assert.equal(monBlockedCheck.available, false);

    // Cancel qty3Booking (Farmer B) -> restores 3 units (booked 4 -> 1, avail 1 -> 4)
    assert.equal((await fetch(`${baseUrl}/api/bookings/${qty3Booking.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerBToken}` },
        body: JSON.stringify({ status: "cancelled" })
    })).status, 200);
    assert.equal(mockDb.state.machinery.get(fleetMachine.id).booked_quantity, 1);
    assert.equal(mockDb.state.machinery.get(fleetMachine.id).available_quantity, 4);

    // Second cancel rejected 409, no double restoration
    assert.equal((await fetch(`${baseUrl}/api/bookings/${qty3Booking.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerBToken}` },
        body: JSON.stringify({ status: "cancelled" })
    })).status, 409);
    assert.equal(mockDb.state.machinery.get(fleetMachine.id).available_quantity, 4);

    // Owner pauses listing -> hidden from /public; unpauses -> visible again
    assert.equal((await fetch(`${baseUrl}/api/machinery-owner/${fleetMachine.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({ is_paused: true })
    })).status, 200);
    const pausedPublic = await (await fetch(`${baseUrl}/api/machinery/public`)).json();
    assert.ok(!pausedPublic.some(m => m.id === fleetMachine.id));
    assert.equal((await fetch(`${baseUrl}/api/machinery-owner/${fleetMachine.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({ is_paused: false })
    })).status, 200);

    // Owner updates operator price & disables operator service -> existing confirmed booking preserves snapshots!
    assert.equal((await fetch(`${baseUrl}/api/machinery-owner/${fleetMachine.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({ operator_available: false })
    })).status, 200);
    const farmerHistory = await (await fetch(`${baseUrl}/api/bookings/farmer`, { headers: { Authorization: `Bearer ${farmerAToken}` } })).json();
    const preserved = farmerHistory.find(b => b.id === bookingWithOp.id);
    assert.equal(preserved.operator_selected, true);
    assert.equal(Number(preserved.operator_price_snapshot), 300);
    assert.equal(Number(preserved.operator_amount), 3600);
    assert.equal(Number(preserved.total_amount), 4600);
});

test("UI markup check for Simple Operator Date Calendar, Quantity Stepper, Brand/Model filters & Non-Clickable Logo", () => {
    const addHtml = fs.readFileSync(path.join(__dirname, "../../frontend/add-machinery.html"), "utf8");
    const ownerHtml = fs.readFileSync(path.join(__dirname, "../../frontend/owner-dashboard.html"), "utf8");
    const farmerHtml = fs.readFileSync(path.join(__dirname, "../../frontend/farmer-dashboard.html"), "utf8");
    const opUiJs = fs.readFileSync(path.join(__dirname, "../../frontend/operator-schedule-ui.js"), "utf8");

    assert.match(addHtml, /id="totalQuantity"/);
    assert.match(addHtml, /id="operatorScheduleCalendarHost"/);
    assert.doesNotMatch(addHtml, /id="operatorWeeklyScheduleHost"/);
    assert.match(addHtml, /Grass Cutter/);
    assert.match(ownerHtml, /id="totalQuantity"/);
    assert.match(ownerHtml, /id="ownerMetricAvailableUnits"/);
    assert.match(ownerHtml, /id="tabPaused"/);
    assert.match(ownerHtml, /id="ownerDashboardOpCalendar"/);
    assert.doesNotMatch(ownerHtml, /id="ownerDashboardOpWeeklyHost"/);
    assert.match(farmerHtml, /id="bookingQuantityInput"/);
    assert.match(farmerHtml, /id="brandFilter"/);
    assert.match(farmerHtml, /id="modelFilter"/);
    assert.match(opUiJs, /Select All/);
    assert.match(opUiJs, /Clear All/);
    assert.match(opUiJs, /op-date-checkbox/);
});

test("Live PostgreSQL constraint and rollback check for quantity & weekly operator schedule", async () => {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const usersRes = await client.query("SELECT id FROM users ORDER BY id LIMIT 1");
        assert.ok(usersRes.rows.length > 0);
        const ownerId = usersRes.rows[0].id;

        const mRes = await client.query(
            `INSERT INTO machinery
                (owner_id, name, type, brand, model, price, price_unit, location, latitude, longitude,
                 total_quantity, available_quantity, booked_quantity, is_paused, operator_available,
                 operator_price, operator_price_unit, operator_weekly_schedule)
             VALUES ($1, 'PG Verify Tractor', 'Tractor', 'Mahindra', 'Test575', 1000, 'day', 'Sullia', 12.561, 75.387,
                     5, 5, 0, FALSE, TRUE, 300, 'hour', $2::JSONB)
             RETURNING id, total_quantity, available_quantity, booked_quantity, operator_weekly_schedule`,
            [ownerId, JSON.stringify({ monday: { enabled: true, start_time: "09:00", end_time: "17:00" } })]
        );
        assert.equal(mRes.rows[0].total_quantity, 5);
        assert.equal(mRes.rows[0].operator_weekly_schedule.monday.enabled, true);

        await assert.rejects(async () => {
            await client.query("UPDATE machinery SET available_quantity = -1 WHERE id = $1", [mRes.rows[0].id]);
        });
        await client.query("ROLLBACK");
    } finally {
        client.release();
    }
});

test.after(async () => {
    await pool.end().catch(() => {});
});
