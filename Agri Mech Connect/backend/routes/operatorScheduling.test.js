"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const vm = require("node:vm");
const express = require("express");
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-operator-scheduling-secret-key";

const pool = require("../config/db");
const { SULLIA_CENTER } = require("../config/location");
const { addDays, getIndiaToday } = require("../utils/dateAvailability");
const {
    enqueueVerificationJob,
    stopVerificationWorker
} = require("../utils/aiVerificationQueue");
const {
    validateAndNormalizeOperatorSchedules,
    evaluateOperatorAvailability,
    buildBookingOperatorScheduleSnapshot
} = require("../utils/operatorScheduler");

const ONE_PIXEL_PNG =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

function startTestApp(app) {
    return new Promise((resolve, reject) => {
        const server = http.createServer(app);
        server.on("error", reject);
        server.listen(0, "127.0.0.1", () => {
            const addr = server.address();
            resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
        });
    });
}

function createSchedulingMockHarness() {
    const today = getIndiaToday();
    const state = {
        nextListingId: 101,
        nextBookingId: 501,
        nextScheduleId: 1,
        nextAiJobId: 1,
        aiJobs: new Map(),
        users: new Map([
            [10, { id: 10, role: "owner", allowed_roles: ["owner"], name: "Suresh Gowda", phone: "9845098450", is_suspended: false }],
            [20, { id: 20, role: "farmer", allowed_roles: ["farmer"], name: "Ramesh Farmer", phone: "9900112233", is_suspended: false, selected_location: "Sullia", selected_latitude: SULLIA_CENTER.latitude, selected_longitude: SULLIA_CENTER.longitude }],
            [21, { id: 21, role: "farmer", allowed_roles: ["farmer"], name: "Kiran Farmer", phone: "9900445566", is_suspended: false, selected_location: "Bellare", selected_latitude: SULLIA_CENTER.latitude, selected_longitude: SULLIA_CENTER.longitude }]
        ]),
        machinery: new Map(),
        operatorSchedules: new Map(), // key `${machineryId}:${date}` -> row
        bookings: new Map()
    };

    const runQuery = async (sql, values = []) => {
        if (["BEGIN", "COMMIT", "ROLLBACK"].includes(sql)) return { rows: [] };

        if (sql.includes("SELECT role, allowed_roles, is_suspended FROM users WHERE id = $1")) {
            const u = state.users.get(Number(values[0]));
            return { rows: u ? [{ role: u.role, allowed_roles: u.allowed_roles, is_suspended: u.is_suspended }] : [] };
        }
        if (sql.includes("SELECT selected_latitude, selected_longitude") && sql.includes("FROM users")) {
            const u = state.users.get(Number(values[0]));
            return { rows: u ? [{ selected_latitude: u.selected_latitude, selected_longitude: u.selected_longitude }] : [] };
        }
        if (sql.includes("INSERT INTO machinery")) {
            const id = state.nextListingId++;
            const row = {
                id,
                owner_id: values[0],
                name: values[1],
                type: values[2],
                brand: values[3],
                model: values[4],
                description: values[5],
                price: values[6],
                price_unit: values[7],
                specifications: JSON.parse(values[8] || "{}"),
                location: values[9],
                latitude: values[10],
                longitude: values[11],
                image_url: values[12],
                submitted_images: JSON.parse(values[13] || "[]"),
                availability: values[14],
                availability_start_date: values[15],
                availability_end_date: values[16],
                availability_start_time: values[17],
                availability_end_time: values[18],
                admin_active: true,
                verification_status: "approved",
                verification_confidence: 0.98,
                verification_reason: values[22],
                ai_detected_category: values[23],
                ai_raw_scores: {},
                verified_at: new Date().toISOString(),
                verification_started_at: new Date().toISOString(),
                operator_available: Boolean(values[26]),
                operator_price: values[27],
                operator_price_unit: values[28],
                operator_description: values[29],
                operator_experience: values[30]
            };
            state.machinery.set(id, row);
            return { rows: [row] };
        }
        if (sql.includes("SELECT id, owner_id, name, type, brand") && sql.includes("FROM machinery")) {
            return {
                rows: Array.from(state.machinery.values()).filter(m => Number(m.owner_id) === Number(values[0]))
            };
        }
        if (sql.includes("SELECT id, owner_id, name,") && sql.includes("FROM machinery") && sql.includes("WHERE id = $1 AND owner_id = $2")) {
            const m = state.machinery.get(Number(values[0]));
            if (!m || Number(m.owner_id) !== Number(values[1])) return { rows: [] };
            return { rows: [m] };
        }
        if (sql.includes("SELECT id, owner_id,") && sql.includes("FROM machinery") && sql.includes("WHERE id = $1 AND owner_id = $2")) {
            const m = state.machinery.get(Number(values[0]));
            if (!m || Number(m.owner_id) !== Number(values[1])) return { rows: [] };
            return { rows: [m] };
        }
        if (sql.includes("UPDATE machinery") && sql.includes("SET name = COALESCE($1, name)")) {
            const m = state.machinery.get(Number(values[21]));
            if (!m || Number(m.owner_id) !== Number(values[22])) return { rows: [] };
            if (values[0] != null) m.name = values[0];
            if (values[5] != null) m.price = values[5];
            if (values[6] != null) m.price_unit = values[6];
            if (values[13]) m.availability_start_date = values[14];
            if (values[15]) m.availability_end_date = values[16];
            if (values[26]) m.operator_available = Boolean(values[27]);
            if (values[28]) m.operator_price = values[29];
            if (values[30]) m.operator_price_unit = values[31];
            if (values[32]) m.operator_description = values[33];
            if (values[34]) m.operator_experience = values[35];
            return { rows: [m] };
        }
        if (sql.includes("DELETE FROM operator_schedules WHERE machinery_id = $1 AND owner_id = $2") && !sql.includes("available_date <")) {
            const mId = Number(values[0]);
            for (const [key, item] of state.operatorSchedules.entries()) {
                if (item.machinery_id === mId && item.owner_id === Number(values[1])) {
                    state.operatorSchedules.delete(key);
                }
            }
            return { rows: [] };
        }
        if (sql.includes("DELETE FROM operator_schedules") && sql.includes("available_date <")) {
            const mId = Number(values[0]);
            const sBound = values[2];
            const eBound = values[3];
            for (const [key, item] of state.operatorSchedules.entries()) {
                if (item.machinery_id === mId && ((sBound && item.available_date < sBound) || (eBound && item.available_date > eBound))) {
                    state.operatorSchedules.delete(key);
                }
            }
            return { rows: [] };
        }
        if (sql.includes("INSERT INTO operator_schedules") && sql.includes("jsonb_to_recordset")) {
            const mId = Number(values[0]);
            const oId = Number(values[1]);
            const list = JSON.parse(values[2] || "[]");
            const inserted = [];
            for (const x of list) {
                const row = {
                    id: state.nextScheduleId++,
                    machinery_id: mId,
                    owner_id: oId,
                    available_date: x.available_date,
                    start_time: x.start_time || "08:00",
                    end_time: x.end_time || "18:00",
                    breaks: x.breaks || [],
                    blocked_slots: x.blocked_slots || [],
                    is_blocked: Boolean(x.is_blocked),
                    block_reason: x.block_reason || null
                };
                state.operatorSchedules.set(`${mId}:${x.available_date}`, row);
                inserted.push(row);
            }
            return { rows: inserted };
        }
        if (sql.includes("INSERT INTO operator_schedules") && sql.includes("ON CONFLICT (machinery_id, available_date)")) {
            const [mId, oId, dateStr, startTime, endTime, brksJson, slotsJson, isBlk, reason] = values;
            const key = `${Number(mId)}:${dateStr}`;
            const existing = state.operatorSchedules.get(key);
            const row = {
                id: existing?.id || state.nextScheduleId++,
                machinery_id: Number(mId),
                owner_id: Number(oId),
                available_date: dateStr,
                start_time: startTime,
                end_time: endTime,
                breaks: JSON.parse(brksJson || "[]"),
                blocked_slots: JSON.parse(slotsJson || "[]"),
                is_blocked: Boolean(isBlk),
                block_reason: reason
            };
            state.operatorSchedules.set(key, row);
            return { rows: [row] };
        }
        if (sql.includes("UPDATE operator_schedules") && sql.includes("is_blocked = FALSE")) {
            const [mId, oId, dateStr] = values;
            const key = `${Number(mId)}:${dateStr}`;
            const row = state.operatorSchedules.get(key);
            if (!row || Number(row.owner_id) !== Number(oId)) return { rows: [] };
            row.is_blocked = false;
            row.block_reason = null;
            row.blocked_slots = [];
            return { rows: [row] };
        }
        if (sql.includes("SELECT id, machinery_id, owner_id") && sql.includes("FROM operator_schedules")) {
            if (sql.includes("available_date = $2::DATE")) {
                const row = state.operatorSchedules.get(`${Number(values[0])}:${values[1]}`);
                return { rows: row ? [row] : [] };
            }
            if (sql.includes("WHERE owner_id = $1")) {
                return {
                    rows: Array.from(state.operatorSchedules.values())
                        .filter(s => Number(s.owner_id) === Number(values[0]))
                        .sort((a, b) => a.available_date.localeCompare(b.available_date))
                };
            }
            return {
                rows: Array.from(state.operatorSchedules.values())
                    .filter(s => Number(s.machinery_id) === Number(values[0]))
                    .sort((a, b) => a.available_date.localeCompare(b.available_date))
            };
        }
        if (sql.includes("SELECT id, owner_id, name, type") && sql.includes("operator_available, FALSE) = TRUE")) {
            return {
                rows: Array.from(state.machinery.values()).filter(m => Number(m.owner_id) === Number(values[0]) && m.operator_available)
            };
        }
        if (sql.includes("SELECT COUNT(*)::INT AS count") && sql.includes("FROM bookings")) {
            const mId = Number(values[0]);
            const count = Array.from(state.bookings.values())
                .filter(b => b.machinery_id === mId && b.operator_selected && b.status === "accepted")
                .length;
            return { rows: [{ count }] };
        }
        if (sql.includes("FROM bookings b") && sql.includes("WHERE m.owner_id = $1")) {
            const oId = Number(values[0]);
            return {
                rows: Array.from(state.bookings.values())
                    .filter(b => Number(state.machinery.get(b.machinery_id)?.owner_id) === oId)
                    .map(b => {
                        const m = state.machinery.get(b.machinery_id);
                        const f = state.users.get(b.farmer_id);
                        return { ...b, machinery_name: m?.name, machinery_type: m?.type, farmer_name: f?.name, farmer_phone: f?.phone };
                    })
            };
        }
        if (sql.includes("FROM machinery m") && sql.includes("JOIN users u ON u.id = m.owner_id") && sql.includes("WHERE m.id = $1")) {
            const m = state.machinery.get(Number(values[0]));
            if (!m || !m.availability || !m.admin_active) return { rows: [] };
            const owner = state.users.get(Number(m.owner_id));
            return {
                rows: [{
                    ...m,
                    owner_name: owner?.name,
                    completed_rentals_count: 2,
                    accepted_bookings: Array.from(state.bookings.values())
                        .filter(b => b.machinery_id === m.id && b.status === "accepted"),
                    operator_schedules: Array.from(state.operatorSchedules.values())
                        .filter(s => s.machinery_id === m.id),
                    operator_active_bookings: Array.from(state.bookings.values())
                        .filter(b => b.machinery_id === m.id && b.operator_selected && ["pending", "accepted"].includes(b.status)),
                    distance_km: 1.5
                }]
            };
        }
        if (sql.includes("SELECT id, availability, admin_active") && sql.includes("FOR UPDATE")) {
            const m = state.machinery.get(Number(values[0]));
            return { rows: m ? [m] : [] };
        }
        if (sql.includes("SELECT id,") && sql.includes("FROM bookings") && sql.includes("operator_selected")) {
            const mId = Number(values[0]);
            return {
                rows: Array.from(state.bookings.values()).filter(
                    b => b.machinery_id === mId && b.operator_selected && ["pending", "accepted"].includes(b.status)
                )
            };
        }
        if (sql.includes("SELECT id, status, booking_date::TEXT") && sql.includes("FROM bookings")) {
            const [mId, bStart, bEnd, sTime, eTime] = values;
            const match = Array.from(state.bookings.values()).find(b =>
                b.machinery_id === Number(mId) &&
                b.booking_date <= bEnd &&
                b.booking_end_date >= bStart &&
                (b.status === "accepted" || (b.status === "pending" && b.start_time < eTime && b.end_time > sTime))
            );
            return { rows: match ? [match] : [] };
        }
        if (sql.includes("INSERT INTO bookings")) {
            const id = state.nextBookingId++;
            const row = {
                id,
                farmer_id: Number(values[0]),
                machinery_id: Number(values[1]),
                booking_date: values[2],
                booking_end_date: values[3],
                start_time: values[4],
                end_time: values[5],
                rental_rate: values[6],
                rental_unit: values[7],
                estimated_total: values[8],
                operator_selected: values[9],
                operator_price_snapshot: values[10],
                operator_price_unit_snapshot: values[11],
                operator_amount: values[12],
                machinery_amount: values[13],
                total_amount: values[14],
                operator_schedule_snapshot: values[15] ? JSON.parse(values[15]) : null,
                status: "pending",
                created_at: new Date().toISOString()
            };
            state.bookings.set(id, row);
            return { rows: [row] };
        }
        if (sql.includes("FROM bookings b") && sql.includes("WHERE b.farmer_id = $1")) {
            const fId = Number(values[0]);
            return {
                rows: Array.from(state.bookings.values())
                    .filter(b => b.farmer_id === fId)
                    .map(b => {
                        const m = state.machinery.get(b.machinery_id);
                        const owner = state.users.get(Number(m?.owner_id));
                        return {
                            ...b,
                            cancellation_allowed: true,
                            cancellation_deadline: new Date(Date.now() + 7200000).toISOString(),
                            machinery_name: m?.name,
                            machinery_type: m?.type,
                            owner_name: owner?.name,
                            owner_phone: b.status === "accepted" ? owner?.phone : null
                        };
                    })
            };
        }
        if (sql.includes("SELECT machinery_id") && sql.includes("FROM bookings") && sql.includes("WHERE id = $1")) {
            const b = state.bookings.get(Number(values[0]));
            return { rows: b ? [{ machinery_id: b.machinery_id }] : [] };
        }
        if (sql.includes("SELECT id") && sql.includes("FROM machinery") && sql.includes("WHERE id = $1") && sql.includes("FOR UPDATE") && !sql.includes("availability")) {
            const m = state.machinery.get(Number(values[0]));
            return { rows: m ? [{ id: m.id }] : [] };
        }
        if (sql.includes("FROM bookings b") && sql.includes("WHERE b.id = $1")) {
            const b = state.bookings.get(Number(values[0]));
            if (!b) return { rows: [] };
            const m = state.machinery.get(b.machinery_id);
            return {
                rows: [{
                    ...b,
                    owner_id: m?.owner_id,
                    availability: m?.availability ?? true,
                    availability_start_date: m?.availability_start_date,
                    availability_end_date: m?.availability_end_date,
                    availability_start_time: m?.availability_start_time,
                    availability_end_time: m?.availability_end_time,
                    cancellation_allowed: true
                }]
            };
        }
        if (sql.includes("SELECT id, booking_date::TEXT") && sql.includes("status = 'accepted'")) {
            const [mId, selfId, bStart, bEnd] = values;
            const hit = Array.from(state.bookings.values()).find(b =>
                b.machinery_id === Number(mId) &&
                b.id !== Number(selfId) &&
                b.booking_date <= bEnd &&
                b.booking_end_date >= bStart &&
                b.status === "accepted"
            );
            return { rows: hit ? [hit] : [] };
        }
        if (sql.includes("UPDATE bookings") && sql.includes("SET status = $1")) {
            const [newStatus, bId] = values;
            const b = state.bookings.get(Number(bId));
            if (!b) return { rows: [] };
            b.status = newStatus;
            return { rows: [b] };
        }
        if (sql.includes("UPDATE machinery") && sql.includes("verification_status")) {
            return { rows: [] };
        }
        if (sql.includes("INSERT INTO ai_verification_jobs")) {
            const job = {
                id: state.nextAiJobId++,
                machinery_id: Number(values[0]),
                owner_id: Number(values[1]),
                job_generation: Number(values[2] || 1),
                status: "completed",
                started_at: new Date().toISOString()
            };
            state.aiJobs.set(job.id, job);
            return { rows: [job] };
        }
        if (sql.includes("WITH next_job AS") || sql.includes("ai_verification_jobs")) {
            return { rows: [] };
        }
        return { rows: [] };
    };

    return {
        today,
        state,
        query: runQuery,
        connect: async () => ({
            query: runQuery,
            release() {}
        })
    };
}

test("Advanced Operator Availability & Scheduling — 15 End-to-End Scenarios", async () => {
    const harness = createSchedulingMockHarness();
    const origQuery = pool.query;
    const origConnect = pool.connect;
    pool.query = harness.query;
    pool.connect = harness.connect;

    delete require.cache[require.resolve("./machineryOwnerRoutes")];
    delete require.cache[require.resolve("./machineryRoutes")];
    delete require.cache[require.resolve("./bookingRoutes")];

    const machineryOwnerRoutes = require("./machineryOwnerRoutes");
    const machineryRoutes = require("./machineryRoutes");
    const bookingRoutes = require("./bookingRoutes");

    const app = express();
    app.use(express.json());
    app.use("/api/machinery-owner", machineryOwnerRoutes);
    app.use("/api/machinery", machineryRoutes);
    app.use("/api/bookings", bookingRoutes);

    const { server, baseUrl } = await startTestApp(app);
    const ownerToken = jwt.sign({ id: 10, role: "owner", locationConfirmed: true }, process.env.JWT_SECRET);
    const farmerAToken = jwt.sign({ id: 20, role: "farmer", locationConfirmed: true }, process.env.JWT_SECRET);
    const farmerBToken = jwt.sign({ id: 21, role: "farmer", locationConfirmed: true }, process.env.JWT_SECRET);

    const d3 = addDays(harness.today, 3);
    const d4 = addDays(harness.today, 4);
    const d5 = addDays(harness.today, 5);
    const d6 = addDays(harness.today, 6);
    const d7 = addDays(harness.today, 7);
    const d8 = addDays(harness.today, 8);
    const d12 = addDays(harness.today, 12);

    try {
        // Scenario 1: Owner Disabled Operator
        const createNoOp = await fetch(`${baseUrl}/api/machinery-owner`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
            body: JSON.stringify({
                name: "Rotavator No Op",
                type: "Tiller / Rotavator",
                price: 900,
                price_unit: "day",
                location: "Sullia",
                latitude: SULLIA_CENTER.latitude,
                longitude: SULLIA_CENTER.longitude,
                availability: true,
                availability_start_date: d3,
                availability_end_date: d7,
                operator_available: false,
                image_url: ONE_PIXEL_PNG
            })
        });
        assert.equal(createNoOp.status, 202);
        const noOpListing = (await createNoOp.json()).machinery;
        assert.equal(noOpListing.operator_available, false);

        const noOpEval = await (await fetch(`${baseUrl}/api/machinery/public/${noOpListing.id}/operator-availability?booking_date=${d3}&booking_end_date=${d4}&start_time=08:00&end_time=12:00`)).json();
        assert.equal(noOpEval.available, false);
        assert.equal(noOpEval.operatorOffered, false);

        const tryBookOpOnNoOp = await fetch(`${baseUrl}/api/bookings`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerAToken}` },
            body: JSON.stringify({
                machinery_id: noOpListing.id,
                booking_date: d3,
                booking_end_date: d3,
                start_time: "09:00",
                end_time: "12:00",
                operator_selected: true
            })
        });
        assert.equal(tryBookOpOnNoOp.status, 400);

        const bookWithoutOp = await fetch(`${baseUrl}/api/bookings`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerAToken}` },
            body: JSON.stringify({
                machinery_id: noOpListing.id,
                booking_date: d3,
                booking_end_date: d3,
                start_time: "09:00",
                end_time: "12:00",
                operator_selected: false
            })
        });
        assert.equal(bookWithoutOp.status, 201);
        const bookWithoutOpJson = await bookWithoutOp.json();
        assert.equal(bookWithoutOpJson.booking.operator_selected, false);
        assert.equal(Number(bookWithoutOpJson.booking.operator_amount), 0);

        // Scenario 5: Owner Outside Listing Dates Prevention
        const invalidOutOfBounds = await fetch(`${baseUrl}/api/machinery-owner`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
            body: JSON.stringify({
                name: "Bounded Tractor",
                type: "Tractor",
                price: 1200,
                price_unit: "day",
                location: "Sullia",
                latitude: SULLIA_CENTER.latitude,
                longitude: SULLIA_CENTER.longitude,
                availability_start_date: d3,
                availability_end_date: d7,
                operator_available: true,
                operator_price: 500,
                operator_price_unit: "day",
                operator_schedules: [{ available_date: d8, start_time: "08:00", end_time: "17:00" }],
                image_url: ONE_PIXEL_PNG
            })
        });
        assert.equal(invalidOutOfBounds.status, 400);
        const invalidJson = await invalidOutOfBounds.json();
        assert.match(invalidJson.message, /strictly within machinery listing availability dates/i);

        // Scenario 2 & 3 & 4: Create Tractor with Partial Schedule (d3, d4 available, d5 blocked/holiday, d6 with break 13:00-14:00, d7 available)
        const createScheduled = await fetch(`${baseUrl}/api/machinery-owner`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
            body: JSON.stringify({
                name: "Mahindra Scheduled Tractor",
                type: "Tractor",
                price: 1000,
                price_unit: "day",
                location: "Sullia",
                latitude: SULLIA_CENTER.latitude,
                longitude: SULLIA_CENTER.longitude,
                availability: true,
                availability_start_date: d3,
                availability_end_date: d7,
                operator_available: true,
                operator_price: 500,
                operator_price_unit: "day",
                operator_experience: "8 years paddy & arecanut tillage",
                operator_description: "Skilled local operator",
                operator_schedules: [
                    { available_date: d3, start_time: "08:00", end_time: "18:00", breaks: [], is_blocked: false },
                    { available_date: d4, start_time: "08:00", end_time: "18:00", breaks: [], is_blocked: false },
                    { available_date: d5, start_time: "08:00", end_time: "18:00", is_blocked: true, block_reason: "Local festival holiday" },
                    { available_date: d6, start_time: "08:00", end_time: "17:00", breaks: [{ start_time: "13:00", end_time: "14:00", label: "Lunch Break" }], is_blocked: false },
                    { available_date: d7, start_time: "08:00", end_time: "18:00", breaks: [], is_blocked: false }
                ],
                image_url: ONE_PIXEL_PNG
            })
        });
        assert.equal(createScheduled.status, 202);
        const schedMachine = (await createScheduled.json()).machinery;
        assert.equal(schedMachine.operator_experience, "8 years paddy & arecanut tillage");
        assert.equal(schedMachine.operator_schedules.length, 5);

        // Scenario 3a: d5 blocked -> autoSelect false, booking with operator rejected 409, without operator allowed 201
        const evalD5 = await (await fetch(`${baseUrl}/api/machinery/public/${schedMachine.id}/operator-availability?booking_date=${d5}&booking_end_date=${d5}&start_time=09:00&end_time=12:00`)).json();
        assert.equal(evalD5.available, false);
        assert.equal(evalD5.autoSelectWithOperator, false);
        assert.match(evalD5.reason, /Local festival holiday/);

        const bookD5WithOp = await fetch(`${baseUrl}/api/bookings`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerAToken}` },
            body: JSON.stringify({
                machinery_id: schedMachine.id,
                booking_date: d5,
                booking_end_date: d5,
                start_time: "09:00",
                end_time: "12:00",
                operator_selected: true
            })
        });
        assert.equal(bookD5WithOp.status, 409);
        const d5Err = await bookD5WithOp.json();
        assert.equal(d5Err.code, "OPERATOR_UNAVAILABLE");

        const bookD5WithoutOp = await fetch(`${baseUrl}/api/bookings`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerAToken}` },
            body: JSON.stringify({
                machinery_id: schedMachine.id,
                booking_date: d5,
                booking_end_date: d5,
                start_time: "09:00",
                end_time: "12:00",
                operator_selected: false
            })
        });
        assert.equal(bookD5WithoutOp.status, 201);

        // Scenario 3b: Multi-day range d4..d6 spans unavailable d5 -> unavailable!
        const evalSpanD4D6 = await (await fetch(`${baseUrl}/api/machinery/public/${schedMachine.id}/operator-availability?booking_date=${d4}&booking_end_date=${d6}&start_time=09:00&end_time=12:00`)).json();
        assert.equal(evalSpanD4D6.available, false);
        assert.equal(evalSpanD4D6.autoSelectWithOperator, false);

        // Scenario 4: Working Hours & Break Conflict on d6 (08:00-17:00, break 13:00-14:00)
        const evalOutsideHours = await (await fetch(`${baseUrl}/api/machinery/public/${schedMachine.id}/operator-availability?booking_date=${d6}&booking_end_date=${d6}&start_time=07:00&end_time=11:00`)).json();
        assert.equal(evalOutsideHours.available, false);
        assert.match(evalOutsideHours.reason, /outside working hours/i);

        const evalBreakOverlap = await (await fetch(`${baseUrl}/api/machinery/public/${schedMachine.id}/operator-availability?booking_date=${d6}&booking_end_date=${d6}&start_time=12:00&end_time=14:30`)).json();
        assert.equal(evalBreakOverlap.available, false);
        assert.match(evalBreakOverlap.reason, /Lunch Break/i);

        // Scenario 6 & 7: Overlapping Pending/Accepted Operator Bookings + Concurrent Conflict
        const farmerABookD3 = await fetch(`${baseUrl}/api/bookings`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerAToken}` },
            body: JSON.stringify({
                machinery_id: schedMachine.id,
                booking_date: d3,
                booking_end_date: d3,
                start_time: "10:00",
                end_time: "12:00",
                operator_selected: true,
                total_amount: 1 // tampered price ignored by backend!
            })
        });
        assert.equal(farmerABookD3.status, 201);
        const bookingA = (await farmerABookD3.json()).booking;
        assert.equal(bookingA.operator_selected, true);
        assert.equal(Number(bookingA.machinery_amount), 1000);
        assert.equal(Number(bookingA.operator_amount), 500);
        assert.equal(Number(bookingA.total_amount), 1500);
        assert.ok(bookingA.operator_schedule_snapshot?.dates?.length === 1);

        // Farmer B overlapping pending/accepted operator request (11:00-13:00 vs 10:00-12:00)
        const farmerBCheckOverlap = await (await fetch(`${baseUrl}/api/machinery/public/${schedMachine.id}/operator-availability?booking_date=${d3}&booking_end_date=${d3}&start_time=11:00&end_time=13:00`)).json();
        assert.equal(farmerBCheckOverlap.available, false);
        assert.equal(farmerBCheckOverlap.autoSelectWithOperator, false);

        const farmerBOverlapPost = await fetch(`${baseUrl}/api/bookings`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerBToken}` },
            body: JSON.stringify({
                machinery_id: schedMachine.id,
                booking_date: d3,
                booking_end_date: d3,
                start_time: "11:00",
                end_time: "13:00",
                operator_selected: true
            })
        });
        assert.equal(farmerBOverlapPost.status, 409);

        // Concurrent double-submit on same slot d4 09:00-11:00 -> only one succeeds
        const [race1, race2] = await Promise.all([
            fetch(`${baseUrl}/api/bookings`, {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerAToken}` },
                body: JSON.stringify({ machinery_id: schedMachine.id, booking_date: d4, booking_end_date: d4, start_time: "09:00", end_time: "11:00", operator_selected: true })
            }),
            fetch(`${baseUrl}/api/bookings`, {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerBToken}` },
                body: JSON.stringify({ machinery_id: schedMachine.id, booking_date: d4, booking_end_date: d4, start_time: "10:00", end_time: "12:00", operator_selected: true })
            })
        ]);
        const raceStatuses = [race1.status, race2.status].sort((a, b) => a - b);
        assert.deepEqual(raceStatuses, [201, 409]);

        // Scenario 11: Owner accepts Booking A, then modifies future schedule / blocks date -> confirmed booking untouched!
        const acceptRes = await fetch(`${baseUrl}/api/bookings/${bookingA.id}/status`, {
            method: "PUT",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
            body: JSON.stringify({ status: "accepted" })
        });
        assert.equal(acceptRes.status, 200);

        const blockFutureRes = await fetch(`${baseUrl}/api/machinery-owner/${schedMachine.id}/operator-schedule/block`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
            body: JSON.stringify({ date: d7, is_blocked: true, block_reason: "Personal work" })
        });
        assert.equal(blockFutureRes.status, 200);
        const evalD7Blocked = await (await fetch(`${baseUrl}/api/machinery/public/${schedMachine.id}/operator-availability?booking_date=${d7}&booking_end_date=${d7}&start_time=09:00&end_time=12:00`)).json();
        assert.equal(evalD7Blocked.available, false);
        assert.match(evalD7Blocked.reason, /Personal work/);

        // Existing confirmed booking A still intact in Farmer History & Owner Overview
        const farmerAHistory = await (await fetch(`${baseUrl}/api/bookings/farmer`, { headers: { Authorization: `Bearer ${farmerAToken}` } })).json();
        const confirmedA = farmerAHistory.find(b => b.id === bookingA.id);
        assert.equal(confirmedA.status, "accepted");
        assert.equal(Number(confirmedA.total_amount), 1500);
        assert.equal(confirmedA.operator_schedule_snapshot?.dates?.[0]?.date, d3);

        // Unblock d7 restores availability
        const unblockRes = await fetch(`${baseUrl}/api/machinery-owner/${schedMachine.id}/operator-schedule/block/${d7}`, {
            method: "DELETE",
            headers: { Authorization: `Bearer ${ownerToken}` }
        });
        assert.equal(unblockRes.status, 200);
        const evalD7Restored = await (await fetch(`${baseUrl}/api/machinery/public/${schedMachine.id}/operator-availability?booking_date=${d7}&booking_end_date=${d7}&start_time=09:00&end_time=12:00`)).json();
        assert.equal(evalD7Restored.available, true);

        // Scenario 12: Cancelled Booking Slot Release
        const bookD6 = await fetch(`${baseUrl}/api/bookings`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerAToken}` },
            body: JSON.stringify({
                machinery_id: schedMachine.id,
                booking_date: d6,
                booking_end_date: d6,
                start_time: "09:00",
                end_time: "12:00",
                operator_selected: true
            })
        });
        assert.equal(bookD6.status, 201);
        const bookingD6Id = (await bookD6.json()).booking.id;

        const lockedD6 = await (await fetch(`${baseUrl}/api/machinery/public/${schedMachine.id}/operator-availability?booking_date=${d6}&booking_end_date=${d6}&start_time=10:00&end_time=12:00`)).json();
        assert.equal(lockedD6.available, false);

        const cancelD6 = await fetch(`${baseUrl}/api/bookings/${bookingD6Id}/status`, {
            method: "PUT",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerAToken}` },
            body: JSON.stringify({ status: "cancelled" })
        });
        assert.equal(cancelD6.status, 200);

        const releasedD6 = await (await fetch(`${baseUrl}/api/machinery/public/${schedMachine.id}/operator-availability?booking_date=${d6}&booking_end_date=${d6}&start_time=10:00&end_time=12:00`)).json();
        assert.equal(releasedD6.available, true);
        assert.equal(releasedD6.autoSelectWithOperator, true);

        // Scenario 9: Pricing Accuracy (Hourly & Weekly 7-Day Rule)
        const createHourly = await fetch(`${baseUrl}/api/machinery-owner`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
            body: JSON.stringify({
                name: "Hourly Drone + Weekly Op",
                type: "Agricultural Drone",
                price: 300,
                price_unit: "hour",
                location: "Sullia",
                latitude: SULLIA_CENTER.latitude,
                longitude: SULLIA_CENTER.longitude,
                availability_start_date: d3,
                availability_end_date: d12,
                operator_available: true,
                operator_price: 1400,
                operator_price_unit: "week",
                image_url: ONE_PIXEL_PNG
            })
        });
        const hourlyMachine = (await createHourly.json()).machinery;
        // Book 7 days, 2 hours/day (total 14 hrs -> 14*300 = 4200 machinery; 7 days / 7 * 1400 = 1400 operator; 5600 total)
        const weeklyBook = await fetch(`${baseUrl}/api/bookings`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerAToken}` },
            body: JSON.stringify({
                machinery_id: hourlyMachine.id,
                booking_date: d3,
                booking_end_date: addDays(d3, 6),
                start_time: "08:00",
                end_time: "10:00",
                operator_selected: true
            })
        });
        assert.equal(weeklyBook.status, 201);
        const wb = (await weeklyBook.json()).booking;
        assert.equal(Number(wb.machinery_amount), 4200);
        assert.equal(Number(wb.operator_amount), 1400);
        assert.equal(Number(wb.total_amount), 5600);

        // Scenario 13 & 14: Privacy & Owner Dashboard Overview API
        const pubDetail = await (await fetch(`${baseUrl}/api/machinery/public/${schedMachine.id}`)).json();
        assert.equal(pubDetail.owner_phone, undefined);
        assert.equal(pubDetail.phone, undefined);
        assert.equal(pubDetail.operator_experience, "8 years paddy & arecanut tillage");

        const ownerOverview = await (await fetch(`${baseUrl}/api/machinery-owner/operator-schedule/overview`, {
            headers: { Authorization: `Bearer ${ownerToken}` }
        })).json();
        assert.ok(ownerOverview.listings.length >= 2);
        assert.ok(ownerOverview.schedules.length >= 5);
        assert.ok(ownerOverview.operator_bookings.some(b => b.id === bookingA.id && b.status === "accepted"));
    } finally {
        stopVerificationWorker();
        pool.query = origQuery;
        pool.connect = origConnect;
        await new Promise(resolve => server.close(resolve));
    }
});

test.after(async () => {
    stopVerificationWorker();
    await pool.end().catch(() => {});
});

test("Scenario 8, 10, 13: Farmer VM auto-selection UI & Owner/Farmer markup verification", () => {
    const frontendDir = path.join(__dirname, "..", "..", "frontend");
    const addMachineryHtml = fs.readFileSync(path.join(frontendDir, "add-machinery.html"), "utf8");
    const ownerDashHtml = fs.readFileSync(path.join(frontendDir, "owner-dashboard.html"), "utf8");
    const farmerDashHtml = fs.readFileSync(path.join(frontendDir, "farmer-dashboard.html"), "utf8");
    const bookingRequestsJs = fs.readFileSync(path.join(frontendDir, "booking-requests.js"), "utf8");
    const myBookingsJs = fs.readFileSync(path.join(frontendDir, "my-bookings.js"), "utf8");
    const farmerJs = fs.readFileSync(path.join(frontendDir, "farmer.js"), "utf8");

    assert.match(addMachineryHtml, /id="operatorExperience"/);
    assert.match(addMachineryHtml, /id="operatorScheduleCalendarHost"/);
    assert.match(addMachineryHtml, /src="operator-schedule-ui\.js"/);

    assert.match(ownerDashHtml, /id="operatorExperience"/);
    assert.match(ownerDashHtml, /id="ownerOperatorSchedulePanel"/);
    assert.match(ownerDashHtml, /id="ownerDashboardOpCalendar"/);
    assert.match(ownerDashHtml, /id="ownerOpAssignmentsList"/);

    assert.match(farmerDashHtml, /id="bookingOwnerConfirmVal"/);
    assert.match(farmerDashHtml, /id="bookingOperatorSelectedVal"/);
    assert.match(farmerDashHtml, /id="bookingOperatorScheduleVal"/);
    assert.match(farmerDashHtml, /id="bookingConfirmSummary"|id="confirmBookingSummary"/);

    assert.match(bookingRequestsJs, /Operator Schedule/);
    assert.match(myBookingsJs, /Operator Schedule/);

    // Verify pure client evaluator inside farmer.js auto-selects when available & blocks when unavailable
    const today = getIndiaToday();
    const d3 = addDays(today, 3);
    const d4 = addDays(today, 4);
    const d5 = addDays(today, 5);

    const fnStart = farmerJs.indexOf("function parseTimeMinutesClient");
    const fnEnd = farmerJs.indexOf("function summarizeBookingOperatorSchedule");
    assert.ok(fnStart > -1 && fnEnd > fnStart);
    const snippet = farmerJs.slice(fnStart, fnEnd);
    const sandbox = {
        formatTime12h: (t) => String(t).slice(0, 5),
        resultAvailable: null,
        resultBlocked: null,
        resultBreak: null,
        resultConflict: null
    };
    vm.runInNewContext(`
        ${snippet}
        const m = {
            id: 50,
            operator_available: true,
            operator_price: 500,
            operator_price_unit: "day",
            availability_start_date: "${d3}",
            availability_end_date: "${d5}",
            operator_schedules: [
                { available_date: "${d3}", start_time: "08:00", end_time: "18:00", breaks: [{ start_time: "13:00", end_time: "14:00", label: "Lunch" }], blocked_slots: [], is_blocked: false },
                { available_date: "${d4}", start_time: "08:00", end_time: "18:00", breaks: [], blocked_slots: [], is_blocked: true, block_reason: "Holiday" },
                { available_date: "${d5}", start_time: "08:00", end_time: "18:00", breaks: [], blocked_slots: [], is_blocked: false }
            ],
            operator_active_bookings: [
                { id: 1, status: "pending", operator_selected: true, booking_date: "${d5}", booking_end_date: "${d5}", start_time: "09:00", end_time: "11:00" }
            ]
        };
        resultAvailable = evaluateOperatorWindowLocal(m, "${d3}", "${d3}", "08:00", "12:00");
        resultBreak = evaluateOperatorWindowLocal(m, "${d3}", "${d3}", "12:30", "15:00");
        resultBlocked = evaluateOperatorWindowLocal(m, "${d4}", "${d4}", "09:00", "12:00");
        resultConflict = evaluateOperatorWindowLocal(m, "${d5}", "${d5}", "10:00", "12:00");
    `, sandbox);

    assert.equal(sandbox.resultAvailable.available, true);
    assert.equal(sandbox.resultAvailable.autoSelectWithOperator, true);
    assert.equal(sandbox.resultBreak.available, false);
    assert.match(sandbox.resultBreak.reason, /Lunch/);
    assert.equal(sandbox.resultBlocked.available, false);
    assert.match(sandbox.resultBlocked.reason, /Holiday/);
    assert.equal(sandbox.resultConflict.available, false);
    assert.match(sandbox.resultConflict.reason, /pending booking/i);
});

test("Scenario 15: Live PostgreSQL operator_schedules table, constraints, and transactional safety", async () => {
    const client = await pool.connect();
    try {
        const schemaCheck = await client.query(`
            SELECT
                EXISTS (
                    SELECT 1 FROM information_schema.columns
                    WHERE table_name = 'machinery' AND column_name = 'operator_experience'
                ) AS has_operator_experience,
                EXISTS (
                    SELECT 1 FROM information_schema.tables
                    WHERE table_name = 'operator_schedules'
                ) AS has_operator_schedules,
                EXISTS (
                    SELECT 1 FROM information_schema.columns
                    WHERE table_name = 'bookings' AND column_name = 'operator_schedule_snapshot'
                ) AS has_operator_schedule_snapshot
        `);
        assert.deepEqual(schemaCheck.rows[0], {
            has_operator_experience: true,
            has_operator_schedules: true,
            has_operator_schedule_snapshot: true
        });

        await client.query("BEGIN");
        const ownerRes = await client.query(
            `SELECT id FROM users WHERE role = 'owner' LIMIT 1`
        );
        const ownerId = ownerRes.rows[0]?.id;
        assert.ok(ownerId, "Live PostgreSQL should contain at least one owner account for rollback integration test");

        const today = getIndiaToday();
        const d1 = addDays(today, 2);
        const d2 = addDays(today, 5);

        const mRes = await client.query(
            `INSERT INTO machinery
                (owner_id, name, type, price, price_unit, location, latitude, longitude,
                 availability, availability_start_date, availability_end_date,
                 admin_active, verification_status,
                 operator_available, operator_price, operator_price_unit, operator_experience)
             VALUES ($1, 'PG Operator Schedule Test Tractor', 'Tractor', 1100, 'day', 'Sullia', $2, $3,
                     TRUE, $4::DATE, $5::DATE, TRUE, 'approved', TRUE, 550, 'day', '5 years')
             RETURNING id`,
            [ownerId, SULLIA_CENTER.latitude, SULLIA_CENTER.longitude, d1, d2]
        );
        const mId = mRes.rows[0].id;

        const schedRes = await client.query(
            `INSERT INTO operator_schedules
                (machinery_id, owner_id, available_date, start_time, end_time, breaks, is_blocked)
             VALUES ($1, $2, $3::DATE, '08:00', '18:00', '[{"start_time":"13:00","end_time":"14:00","label":"Lunch"}]'::JSONB, FALSE)
             RETURNING available_date::TEXT AS available_date, start_time::TEXT AS start_time, end_time::TEXT AS end_time`,
            [mId, ownerId, d1]
        );
        assert.equal(schedRes.rows[0].available_date, d1);

        // DB constraint rejects end_time <= start_time
        await assert.rejects(
            () => client.query(
                `INSERT INTO operator_schedules (machinery_id, owner_id, available_date, start_time, end_time)
                 VALUES ($1, $2, $3::DATE, '17:00', '09:00')`,
                [mId, ownerId, d2]
            ),
            /operator_schedules_time_order_check/
        );
    } finally {
        await client.query("ROLLBACK");
        client.release();
    }
});
