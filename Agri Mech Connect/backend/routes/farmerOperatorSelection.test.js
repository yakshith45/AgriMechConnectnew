"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const vm = require("node:vm");
const express = require("express");
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-farmer-operator-selection-secret";

const pool = require("../config/db");
const { SULLIA_CENTER } = require("../config/location");
const { addDays, getIndiaToday } = require("../utils/dateAvailability");
const { stopVerificationWorker } = require("../utils/aiVerificationQueue");
const machineryRoutes = require("./machineryRoutes");
const bookingRoutes = require("./bookingRoutes");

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

function nextWeekday(startDateStr, targetDow) {
    for (let offset = 0; offset < 14; offset += 1) {
        const cand = addDays(startDateStr, offset);
        const [y, m, d] = cand.split("-").map(Number);
        const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
        if (dow === targetDow) return cand;
    }
    return startDateStr;
}

function createOperatorSelectionHarness() {
    const today = getIndiaToday();
    const mon = nextWeekday(addDays(today, 2), 1);
    const tue = addDays(mon, 1);
    const wed = addDays(mon, 2);
    const thu = addDays(mon, 3);
    const sun = addDays(mon, 6);

    const state = {
        nextBookingId: 901,
        users: new Map([
            [10, { id: 10, role: "owner", allowed_roles: ["owner"], name: "Suresh Gowda", phone: "9845098450", is_suspended: false }],
            [20, { id: 20, role: "farmer", allowed_roles: ["farmer"], name: "Ramesh Farmer", phone: "9900112233", is_suspended: false, selected_location: "Sullia", selected_latitude: SULLIA_CENTER.latitude, selected_longitude: SULLIA_CENTER.longitude }],
            [21, { id: 21, role: "farmer", allowed_roles: ["farmer"], name: "Mahesh Farmer", phone: "9900445566", is_suspended: false, selected_location: "Bellare", selected_latitude: SULLIA_CENTER.latitude, selected_longitude: SULLIA_CENTER.longitude }]
        ]),
        machinery: new Map(),
        operatorSchedules: new Map(), // key `${machineryId}:${date}` -> row
        bookings: new Map()
    };

    const weeklySchedule = {
        monday: { enabled: true, start_time: "08:00", end_time: "18:00", break_start: "13:00", break_end: "14:00" },
        tuesday: { enabled: true, start_time: "08:00", end_time: "18:00", break_start: "13:00", break_end: "14:00" },
        wednesday: { enabled: true, start_time: "08:00", end_time: "18:00", break_start: null, break_end: null },
        thursday: { enabled: true, start_time: "08:00", end_time: "18:00", break_start: null, break_end: null },
        friday: { enabled: true, start_time: "08:00", end_time: "18:00", break_start: null, break_end: null },
        saturday: { enabled: true, start_time: "08:00", end_time: "16:00", break_start: null, break_end: null },
        sunday: { enabled: false, start_time: "08:00", end_time: "18:00", break_start: null, break_end: null }
    };

    state.machinery.set(501, {
        id: 501,
        owner_id: 10,
        name: "Mahindra 575 DI Tractor",
        type: "tractor",
        brand: "Mahindra",
        model: "575 DI",
        description: "Reliable 45 HP farm tractor.",
        price: 1500,
        price_unit: "day",
        total_quantity: 3,
        available_quantity: 3,
        booked_quantity: 0,
        is_paused: false,
        listing_status: "published",
        availability: true,
        admin_active: true,
        verification_status: "approved",
        location: "Sullia",
        pickup_location: "Sullia Main Depot",
        latitude: SULLIA_CENTER.latitude,
        longitude: SULLIA_CENTER.longitude,
        delivery_available: false,
        blocked_dates: [],
        operator_available: true,
        operator_price: 500,
        operator_price_unit: "day",
        operator_description: "Experienced tractor operator included on working hours.",
        operator_experience: "8 years",
        operator_weekly_schedule: weeklySchedule,
        availability_start_date: today,
        availability_end_date: addDays(today, 30),
        availability_start_time: "07:00",
        availability_end_time: "20:00"
    });

    // Block Thursday explicitly via operator_schedules exception (Holiday)
    state.operatorSchedules.set(`501:${thu}`, {
        id: 701,
        machinery_id: 501,
        owner_id: 10,
        available_date: thu,
        start_time: "08:00",
        end_time: "18:00",
        breaks: [],
        blocked_slots: [],
        is_blocked: true,
        block_reason: "Local Festival Holiday",
        exception_type: "holiday"
    });

    // Per-machinery async row lock to model PostgreSQL FOR UPDATE transaction serialization
    const lockQueues = new Map();
    const acquireLock = async (key) => {
        while (lockQueues.has(key)) {
            await lockQueues.get(key);
        }
        let releaseFn;
        const gate = new Promise(resolve => { releaseFn = resolve; });
        lockQueues.set(key, gate);
        return () => {
            if (lockQueues.get(key) === gate) {
                lockQueues.delete(key);
                releaseFn();
            }
        };
    };

    const runQuery = async (sql, values = [], heldLocks = null) => {
        const s = sql.replace(/\s+/g, " ").trim();
        if (s === "BEGIN") return { rows: [] };
        if (s === "COMMIT" || s === "ROLLBACK") {
            if (heldLocks) {
                while (heldLocks.length) {
                    const rel = heldLocks.pop();
                    rel();
                }
            }
            return { rows: [] };
        }

        if (s.includes("SELECT role, allowed_roles, is_suspended FROM users WHERE id = $1")) {
            const u = state.users.get(Number(values[0]));
            return { rows: u ? [{ role: u.role, allowed_roles: u.allowed_roles, is_suspended: u.is_suspended }] : [] };
        }
        if (s.includes("SELECT selected_latitude, selected_longitude") && s.includes("FROM users")) {
            const u = state.users.get(Number(values[0]));
            return { rows: u ? [{ selected_latitude: u.selected_latitude, selected_longitude: u.selected_longitude }] : [] };
        }
        if (s.includes("FROM machinery m JOIN users u ON u.id = m.owner_id WHERE m.id = $1")) {
            const m = state.machinery.get(Number(values[0]));
            if (!m || !m.availability || m.is_paused || !m.admin_active) return { rows: [] };
            const owner = state.users.get(Number(m.owner_id));
            return {
                rows: [{
                    ...m,
                    owner_name: owner?.name || "Owner",
                    operator_schedules: Array.from(state.operatorSchedules.values()).filter(sc => sc.machinery_id === m.id),
                    operator_active_bookings: Array.from(state.bookings.values())
                        .filter(b => b.machinery_id === m.id && b.operator_selected && ["pending", "accepted"].includes(b.status))
                }]
            };
        }
        if (s.includes("FROM machinery WHERE id = $1 FOR UPDATE") || (s.includes("FROM machinery") && s.includes("FOR UPDATE"))) {
            const mId = Number(values[0]);
            if (heldLocks) {
                const lockKey = `machinery:${mId}`;
                if (!heldLocks.some(l => l.key === lockKey)) {
                    const release = await acquireLock(lockKey);
                    release.key = lockKey;
                    heldLocks.push(release);
                }
            }
            const m = state.machinery.get(mId);
            return { rows: m ? [{ ...m }] : [] };
        }
        if (s.includes("SELECT machinery_id FROM bookings WHERE id = $1")) {
            const b = state.bookings.get(Number(values[0]));
            return { rows: b ? [{ machinery_id: b.machinery_id }] : [] };
        }
        if (s.includes("FROM bookings b JOIN machinery m ON m.id = b.machinery_id WHERE b.id = $1")) {
            const b = state.bookings.get(Number(values[0]));
            if (!b) return { rows: [] };
            const m = state.machinery.get(b.machinery_id);
            return {
                rows: [{
                    ...b,
                    owner_id: m.owner_id,
                    availability: m.availability,
                    blocked_dates: m.blocked_dates,
                    operator_available: m.operator_available,
                    operator_price: m.operator_price,
                    operator_price_unit: m.operator_price_unit,
                    operator_description: m.operator_description,
                    operator_experience: m.operator_experience,
                    operator_weekly_schedule: m.operator_weekly_schedule,
                    cancellation_allowed: true,
                    cancellation_deadline: new Date(Date.now() + 7200000).toISOString(),
                    availability_start_date: m.availability_start_date,
                    availability_end_date: m.availability_end_date,
                    availability_start_time: m.availability_start_time,
                    availability_end_time: m.availability_end_time
                }]
            };
        }
        if (s.includes("FROM bookings WHERE machinery_id = $1 AND id <> $2") && s.includes("status = 'accepted'")) {
            const [mId, exId, bStart, bEnd] = values;
            const hits = Array.from(state.bookings.values()).filter(b =>
                b.machinery_id === Number(mId) &&
                b.id !== Number(exId) &&
                b.status === "accepted" &&
                b.booking_date <= bEnd &&
                b.booking_end_date >= bStart
            );
            return { rows: hits };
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
        if (s.includes("FROM operator_schedules WHERE machinery_id = $1")) {
            const mId = Number(values[0]);
            return {
                rows: Array.from(state.operatorSchedules.values())
                    .filter(sc => sc.machinery_id === mId)
                    .sort((a, b) => a.available_date.localeCompare(b.available_date))
            };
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
            // Yield once inside transaction to allow concurrent HTTP requests to arrive during critical section
            await new Promise(resolve => setTimeout(resolve, 15));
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
        if (s.includes("UPDATE bookings SET status = $1 WHERE id = $2")) {
            const b = state.bookings.get(Number(values[1]));
            if (!b) return { rows: [] };
            b.status = values[0];
            return { rows: [{ ...b }] };
        }
        if (s.includes("UPDATE machinery SET booked_quantity =")) {
            const qty = Number(values[0]);
            const m = state.machinery.get(Number(values[1]));
            if (m) {
                m.booked_quantity = Math.min(m.total_quantity, m.booked_quantity + qty);
                m.available_quantity = Math.max(0, m.total_quantity - m.booked_quantity);
            }
            return { rows: [] };
        }
        if (s.includes("UPDATE bookings SET inventory_reserved = TRUE")) {
            const b = state.bookings.get(Number(values[0]));
            if (b) { b.inventory_reserved = true; b.inventory_restored = false; }
            return { rows: [] };
        }
        if (s.includes("FROM bookings b") && s.includes("WHERE b.farmer_id = $1")) {
            const fId = Number(values[0]);
            return {
                rows: Array.from(state.bookings.values())
                    .filter(b => b.farmer_id === fId)
                    .map(b => {
                        const m = state.machinery.get(b.machinery_id);
                        const owner = state.users.get(m?.owner_id);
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
        throw new Error(`Unhandled SQL in farmerOperatorSelection mock: ${s}`);
    };

    const makeClient = () => {
        const heldLocks = [];
        return {
            query: (sql, params) => runQuery(sql, params, heldLocks),
            release: () => {
                while (heldLocks.length) {
                    const rel = heldLocks.pop();
                    rel();
                }
            }
        };
    };

    return { state, dates: { today, mon, tue, wed, thu, sun }, runQuery, makeClient };
}

test("Backend API: multi-day operator check, break/off-day/holiday fallback, concurrent lock serialization & rental_type snapshot", async () => {
    const harness = createOperatorSelectionHarness();
    const { mon, tue, wed, thu, sun } = harness.dates;

    const origQuery = pool.query;
    const origConnect = pool.connect;
    pool.query = (sql, params) => harness.runQuery(sql, params);
    pool.connect = async () => harness.makeClient();

    const app = express();
    app.use(express.json());
    app.use("/api/machinery", machineryRoutes);
    app.use("/api/bookings", bookingRoutes);

    const { server, baseUrl } = await startTestApp(app);
    const farmerTokenA = jwt.sign({ id: 20, role: "farmer", locationConfirmed: true }, process.env.JWT_SECRET, { expiresIn: "1h" });
    const farmerTokenB = jwt.sign({ id: 21, role: "farmer", locationConfirmed: true }, process.env.JWT_SECRET, { expiresIn: "1h" });
    const ownerToken = jwt.sign({ id: 10, role: "owner", locationConfirmed: true }, process.env.JWT_SECRET, { expiresIn: "1h" });

    try {
        // 1. Multi-day available period (Mon -> Tue 08:00-12:00, cleanly outside 13:00-14:00 break)
        const availRes = await fetch(
            `${baseUrl}/api/machinery/public/501/operator-availability?booking_date=${mon}&booking_end_date=${tue}&start_time=08:00&end_time=12:00`
        );
        assert.equal(availRes.status, 200);
        const availBody = await availRes.json();
        assert.equal(availBody.available, true);

        // 2. Farmer A books With Operator across Mon -> Tue -> rental_type="with_operator", operator_price_snapshot=500, operator_amount=1000
        const createWithRes = await fetch(`${baseUrl}/api/bookings`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerTokenA}` },
            body: JSON.stringify({
                machinery_id: 501,
                booking_date: mon,
                booking_end_date: tue,
                start_time: "08:00",
                end_time: "12:00",
                quantity: 1,
                operator_selected: true,
                rental_type: "with_operator"
            })
        });
        assert.equal(createWithRes.status, 201);
        const createdWith = await createWithRes.json();
        assert.equal(createdWith.booking.operator_selected, true);
        assert.equal(createdWith.booking.rental_type, "with_operator");
        assert.equal(Number(createdWith.booking.operator_price_snapshot), 500);
        assert.equal(Number(createdWith.booking.operator_amount), 1000);
        assert.equal(Number(createdWith.booking.machinery_amount), 3000);
        assert.equal(Number(createdWith.booking.total_amount), 4000);

        // 3. Farmer B books Without Operator on same Mon -> Tue (quantity=3 permits machinery sharing without operator) -> rental_type="without_operator", ₹0 operator charge
        const createWithoutRes = await fetch(`${baseUrl}/api/bookings`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerTokenB}` },
            body: JSON.stringify({
                machinery_id: 501,
                booking_date: mon,
                booking_end_date: tue,
                start_time: "08:00",
                end_time: "12:00",
                quantity: 1,
                operator_selected: false,
                rental_type: "without_operator"
            })
        });
        assert.equal(createWithoutRes.status, 201);
        const createdWithout = await createWithoutRes.json();
        assert.equal(createdWithout.booking.operator_selected, false);
        assert.equal(createdWithout.booking.rental_type, "without_operator");
        assert.equal(createdWithout.booking.operator_price_snapshot, null);
        assert.equal(Number(createdWithout.booking.operator_amount), 0);
        assert.equal(Number(createdWithout.booking.total_amount), 3000);

        // 4. Conflicting rental_type vs operator_selected rejected cleanly (400)
        const mismatchRes = await fetch(`${baseUrl}/api/bookings`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerTokenA}` },
            body: JSON.stringify({
                machinery_id: 501,
                booking_date: wed,
                booking_end_date: wed,
                start_time: "08:00",
                end_time: "11:00",
                operator_selected: true,
                rental_type: "without_operator"
            })
        });
        assert.equal(mismatchRes.status, 400);

        // 5. Break overlap on Tuesday (12:30-15:00 overlaps Lunch 13:00-14:00): With Operator rejected 409, Without Operator allowed 201
        const breakWithRes = await fetch(`${baseUrl}/api/bookings`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerTokenA}` },
            body: JSON.stringify({
                machinery_id: 501,
                booking_date: tue,
                booking_end_date: tue,
                start_time: "12:30",
                end_time: "15:00",
                operator_selected: true,
                rental_type: "with_operator"
            })
        });
        assert.equal(breakWithRes.status, 409);
        const breakWithBody = await breakWithRes.json();
        assert.equal(breakWithBody.code, "OPERATOR_UNAVAILABLE");
        assert.match(breakWithBody.message, /Lunch|break/i);

        // 6. Multi-day spanning Thursday (blocked Holiday) & Sunday (weekly off day): both reject With Operator with clear reason
        for (const [bStart, bEnd, expectedRe] of [
            [wed, thu, /Holiday|unavailable/i],
            [sun, sun, /Sunday|weekly off/i]
        ]) {
            const unavailWith = await fetch(`${baseUrl}/api/bookings`, {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerTokenA}` },
                body: JSON.stringify({
                    machinery_id: 501,
                    booking_date: bStart,
                    booking_end_date: bEnd,
                    start_time: "08:00",
                    end_time: "12:00",
                    operator_selected: true,
                    rental_type: "with_operator"
                })
            });
            assert.equal(unavailWith.status, 409);
            const body = await unavailWith.json();
            assert.equal(body.code, "OPERATOR_UNAVAILABLE");
            assert.match(body.message, expectedRe);

            // Without Operator on same unavailable operator days MUST succeed
            const okWithout = await fetch(`${baseUrl}/api/bookings`, {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerTokenB}` },
                body: JSON.stringify({
                    machinery_id: 501,
                    booking_date: bStart,
                    booking_end_date: bEnd,
                    start_time: "08:00",
                    end_time: "12:00",
                    operator_selected: false,
                    rental_type: "without_operator"
                })
            });
            assert.equal(okWithout.status, 201);
        }

        // 7. Simultaneous concurrent Promise.all booking requests on Wednesday 09:00-13:00 With Operator -> only ONE succeeds (201), second gets 409 OPERATOR_UNAVAILABLE
        const [conc1, conc2] = await Promise.all([
            fetch(`${baseUrl}/api/bookings`, {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerTokenA}` },
                body: JSON.stringify({
                    machinery_id: 501,
                    booking_date: wed,
                    booking_end_date: wed,
                    start_time: "09:00",
                    end_time: "13:00",
                    operator_selected: true,
                    rental_type: "with_operator"
                })
            }),
            fetch(`${baseUrl}/api/bookings`, {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerTokenB}` },
                body: JSON.stringify({
                    machinery_id: 501,
                    booking_date: wed,
                    booking_end_date: wed,
                    start_time: "10:00",
                    end_time: "14:00",
                    operator_selected: true,
                    rental_type: "with_operator"
                })
            })
        ]);
        const statuses = [conc1.status, conc2.status].sort((a, b) => a - b);
        assert.deepEqual(statuses, [201, 409]);

        // 8. Owner updates future operator price -> accepting Booking A preserves its ₹500 snapshot & rental_type
        harness.state.machinery.get(501).operator_price = 900;
        const acceptRes = await fetch(`${baseUrl}/api/bookings/${createdWith.booking.id}/status`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
            body: JSON.stringify({ status: "accepted" })
        });
        assert.equal(acceptRes.status, 200);
        const acceptBody = await acceptRes.json();
        assert.equal(acceptBody.booking.status, "accepted");
        assert.equal(acceptBody.booking.rental_type, "with_operator");
        assert.equal(Number(acceptBody.booking.operator_price_snapshot), 500);
        assert.equal(Number(acceptBody.booking.operator_amount), 1000);

        const farmerBookingsRes = await fetch(`${baseUrl}/api/bookings/farmer`, {
            headers: { Authorization: `Bearer ${farmerTokenA}` }
        });
        assert.equal(farmerBookingsRes.status, 200);
        const farmerBookings = await farmerBookingsRes.json();
        const savedWith = farmerBookings.find(b => b.id === createdWith.booking.id);
        assert.equal(savedWith.rental_type, "with_operator");
        assert.equal(savedWith.operator_selected, true);
    } finally {
        stopVerificationWorker();
        pool.query = origQuery;
        pool.connect = origConnect;
        await new Promise(resolve => server.close(resolve));
    }
});

test("Frontend VM & Markup: both options toggle cleanly, async availability preserves Without Operator, and date/time changes recheck live", async () => {
    const frontendDir = path.join(__dirname, "..", "..", "frontend");
    const farmerDashHtml = fs.readFileSync(path.join(frontendDir, "farmer-dashboard.html"), "utf8");
    const marketplaceCss = fs.readFileSync(path.join(frontendDir, "css", "marketplace.css"), "utf8");
    const farmerJs = fs.readFileSync(path.join(frontendDir, "farmer.js"), "utf8");

    // Verify enhanced HTML markup & CSS responsive/accessibility rules
    assert.match(farmerDashHtml, /id="bookingOperatorChoiceSection"/);
    assert.match(farmerDashHtml, /id="bookingOpWithoutCard"/);
    assert.match(farmerDashHtml, /id="bookingOpWithout"/);
    assert.match(farmerDashHtml, /id="bookingOpWithoutBadge"[^>]*>Always Available</);
    assert.match(farmerDashHtml, /id="bookingOpWithCard"/);
    assert.match(farmerDashHtml, /id="bookingOpWith"/);
    assert.match(farmerDashHtml, /id="bookingOpWithBadge"/);
    assert.match(farmerDashHtml, /id="bookingOpWithPeriodCharge"/);
    assert.match(farmerDashHtml, /id="bookingOpUnavailableNote"[^>]*role="alert"/);

    assert.match(marketplaceCss, /\.booking-operator-option\.is-selected/);
    assert.match(marketplaceCss, /\.booking-op-card-pill\.is-available/);
    assert.match(marketplaceCss, /\.booking-op-card-pill\.is-unavailable/);
    assert.match(marketplaceCss, /\.booking-op-period-total/);
    assert.match(marketplaceCss, /@media \(max-width: 600px\)[\s\S]*\.booking-operator-options\s*\{[\s\S]*grid-template-columns:\s*1fr;/);

    // Lightweight DOM + VM harness executing farmer.js end-to-end
    const makeEl = (tag = "div", id = "") => {
        const classes = new Set();
        const listeners = {};
        const el = {
            id,
            tagName: tag.toUpperCase(),
            value: "",
            textContent: "",
            title: "",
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
            innerHTML: "",
            insertAdjacentHTML: () => {},
            insertAdjacentElement: () => {},
            remove: () => {},
            setAttribute() {},
            removeAttribute() {},
            getAttribute: () => null,
            append(...nodes) { for (const n of nodes) if (n && typeof n === "object") el.children.push(n); },
            appendChild(n) { if (n && typeof n === "object") el.children.push(n); return n; },
            replaceChildren(...nodes) { el.children = []; el.append(...nodes); },
            addEventListener(evt, fn) { (listeners[evt] ||= []).push(fn); },
            async dispatch(evt, extra = {}) {
                if (typeof el[`on${evt}`] === "function") el[`on${evt}`]({ target: el, preventDefault() {}, ...extra });
                for (const fn of listeners[evt] || []) {
                    await fn({ stopPropagation() {}, preventDefault() {}, target: el, ...extra });
                }
            },
            querySelectorAll: () => [],
            querySelector: () => makeEl("div"),
            closest: () => null,
            scrollIntoView: () => {},
            contains: () => false,
            showModal() { el.open = true; },
            close() { el.open = false; },
            focus() {}
        };
        return el;
    };

    const ids = new Map();
    const reg = (id, tag = "div") => {
        if (!ids.has(id)) ids.set(id, makeEl(tag, id));
        return ids.get(id);
    };
    reg("machineryDialog", "dialog");
    reg("confirmBookingSummary", "input").checked = true;

    const today = getIndiaToday();
    const mon = nextWeekday(addDays(today, 2), 1);
    const thu = addDays(mon, 3);
    const sun = addDays(mon, 6);

    let pendingResolve = null;
    const submittedPayloads = [];
    const farmerCtx = vm.createContext({
        window: null,
        document: {
            hidden: false,
            activeElement: null,
            getElementById: id => reg(id),
            querySelectorAll: () => [],
            querySelector: () => makeEl("div"),
            createElement: tag => makeEl(tag),
            addEventListener: () => {},
            removeEventListener: () => {}
        },
        localStorage: {
            getItem: k => k === "token"
                ? "farmer-jwt"
                : (k === "user" ? JSON.stringify({ id: 20, role: "farmer", selected_latitude: 12.56, selected_longitude: 75.38, selected_location: "Sullia" }) : null),
            setItem: () => {},
            removeItem: () => {}
        },
        navigator: { onLine: true },
        location: { search: "", pathname: "/farmer-dashboard.html", protocol: "http:", replace: () => {}, assign: () => {} },
        URLSearchParams, Promise, Set, Map, Date, Math, Number, String, Array, Object, JSON, Intl, AbortController, encodeURIComponent,
        console,
        setTimeout: () => 0,
        clearTimeout: () => {},
        setInterval: () => 1,
        clearInterval: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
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
        confirm: () => true,
        alert: () => {},
        AgriMachOffline: { extractListingImages: () => [], renderGallery: () => {} },
        AgriMachNetwork: {},
        AgriMachApi: {
            normalizeList: d => Array.isArray(d) ? d : (d?.items || []),
            request: async (endpoint, opts = {}) => {
                if (endpoint.includes("/operator-availability")) {
                    const qs = new URLSearchParams(endpoint.split("?")[1] || "");
                    const bStart = qs.get("booking_date");
                    const bEnd = qs.get("booking_end_date") || bStart;
                    const sTime = qs.get("start_time");
                    const eTime = qs.get("end_time");
                    if (pendingResolve === "defer") {
                        return new Promise(resolve => {
                            pendingResolve = () => resolve({ available: true, dailyBreakdown: [{ date: bStart, working_hours: { start_time: "08:00", end_time: "18:00" } }] });
                        });
                    }
                    if (bStart === thu || bEnd === thu) {
                        return { available: false, reason: `Operator unavailable on ${thu}: Local Festival Holiday.` };
                    }
                    if (bStart === sun) {
                        return { available: false, reason: `Operator is off on ${sun} (Sunday weekly off).` };
                    }
                    if (sTime < "14:00" && eTime > "13:00") {
                        return { available: false, reason: `Selected time overlaps Lunch break (01:00 PM – 02:00 PM) on ${bStart}.` };
                    }
                    return { available: true, dailyBreakdown: [{ date: bStart, working_hours: { start_time: "08:00", end_time: "18:00" } }] };
                }
                if (endpoint === "/bookings" && opts.method === "POST") {
                    const body = JSON.parse(opts.body);
                    submittedPayloads.push(body);
                    return {
                        message: "Booking request sent.",
                        booking: {
                            id: 999,
                            machinery_amount: 1500,
                            operator_selected: body.operator_selected,
                            rental_type: body.rental_type,
                            operator_amount: body.operator_selected ? 500 : 0,
                            delivery_method: "self_pickup",
                            delivery_charge_snapshot: 0,
                            total_amount: body.operator_selected ? 2000 : 1500
                        }
                    };
                }
                return [];
            }
        }
    });
    farmerCtx.window = farmerCtx;
    vm.runInContext(farmerJs, farmerCtx);

    const machine = {
        id: 501,
        owner_id: 10,
        owner_name: "Suresh Gowda",
        name: "Mahindra 575 DI Tractor",
        type: "tractor",
        brand: "Mahindra",
        model: "575 DI",
        price: 1500,
        price_unit: "day",
        total_quantity: 2,
        available_quantity: 2,
        availability: true,
        admin_active: true,
        location: "Sullia",
        availability_start_date: today,
        availability_end_date: addDays(today, 30),
        availability_start_time: "08:00",
        availability_end_time: "18:00",
        operator_available: true,
        operator_price: 500,
        operator_price_unit: "day",
        operator_description: "Experienced tractor operator.",
        operator_weekly_schedule: {
            monday: { enabled: true, start_time: "08:00", end_time: "18:00", break_start: "13:00", break_end: "14:00" },
            tuesday: { enabled: true, start_time: "08:00", end_time: "18:00", break_start: "13:00", break_end: "14:00" },
            wednesday: { enabled: true, start_time: "08:00", end_time: "18:00", break_start: null, break_end: null },
            thursday: { enabled: true, start_time: "08:00", end_time: "18:00", break_start: null, break_end: null },
            friday: { enabled: true, start_time: "08:00", end_time: "18:00", break_start: null, break_end: null },
            saturday: { enabled: true, start_time: "08:00", end_time: "16:00", break_start: null, break_end: null },
            sunday: { enabled: false, start_time: "08:00", end_time: "18:00", break_start: null, break_end: null }
        },
        operator_schedules: [{
            available_date: thu,
            start_time: "08:00",
            end_time: "18:00",
            breaks: [],
            blocked_slots: [],
            is_blocked: true,
            block_reason: "Local Festival Holiday",
            exception_type: "holiday"
        }],
        operator_active_bookings: []
    };

    const opWithout = reg("bookingOpWithout", "input");
    const opWith = reg("bookingOpWith", "input");
    const opWithoutCard = reg("bookingOpWithoutCard");
    const opWithCard = reg("bookingOpWithCard");
    const opWithBadge = reg("bookingOpWithBadge");
    const opWithPeriod = reg("bookingOpWithPeriodCharge");
    const opSubVal = reg("bookingOperatorSubtotalVal");
    const estVal = reg("bookingEstimate");
    const opUnavailNote = reg("bookingOpUnavailableNote");
    const bDate = reg("bookingDate", "input");
    const bEndDate = reg("bookingEndDate", "input");
    const bStart = reg("bookingStartTime", "input");
    const bEnd = reg("bookingEndTime", "input");
    const bForm = reg("bookingForm", "form");

    // Seed an available schedule window first
    pendingResolve = "defer";
    farmerCtx.openBookingDialog(machine);
    bDate.value = mon;
    bEndDate.value = mon;
    bStart.value = "08:00";
    bEnd.value = "12:00";
    await bStart.dispatch("change");

    // 1. Both options enabled on available window; farmer chooses Without Operator BEFORE deferred async check resolves!
    assert.equal(opWithout.disabled, false);
    assert.equal(opWith.disabled, false);
    assert.equal(opWithBadge.textContent, "Available");
    assert.match(opWithPeriod.textContent, /Period fee:\s*₹500/);

    opWithout.checked = true;
    opWith.checked = false;
    await opWithout.dispatch("change");
    assert.equal(opSubVal.textContent, "₹0");
    assert.equal(estVal.textContent, "₹1,500");
    assert.equal(opWithoutCard.classList.contains("is-selected"), true);
    assert.equal(opWithCard.classList.contains("is-selected"), false);

    // Resolve deferred async /operator-availability -> MUST preserve farmer's Without Operator choice AND keep With Operator enabled
    if (typeof pendingResolve === "function") pendingResolve();
    await new Promise(resolve => setTimeout(resolve, 10));
    pendingResolve = null;

    assert.equal(opWithout.checked, true, "Async availability recheck must not overwrite explicit Without Operator choice");
    assert.equal(opWith.disabled, false, "With Operator option must remain clickable");
    assert.equal(opSubVal.textContent, "₹0");

    // Switch back to With Operator -> charges ₹500
    opWith.checked = true;
    opWithout.checked = false;
    await opWith.dispatch("change");
    assert.match(opSubVal.textContent, /^₹500/);
    assert.equal(estVal.textContent, "₹2,000");
    assert.equal(opWithCard.classList.contains("is-selected"), true);

    // 2. Change start/end time onto Lunch break (12:30-15:00) -> auto-disables With Operator, selects Without Operator, shows clear break reason
    bStart.value = "12:30";
    bEnd.value = "15:00";
    await bStart.dispatch("input");
    await new Promise(resolve => setTimeout(resolve, 10));

    assert.equal(opWith.disabled, true);
    assert.equal(opWithout.checked, true);
    assert.equal(opWithCard.classList.contains("is-disabled"), true);
    assert.equal(opWithCard.classList.contains("is-selected"), false);
    assert.equal(opWithBadge.textContent, "Unavailable");
    assert.equal(opUnavailNote.hidden, false);
    assert.match(opUnavailNote.textContent, /Lunch|break/i);
    assert.equal(opSubVal.textContent, "₹0");

    // 3. Change time back to available window (08:00-12:00) -> both With Operator and Without Operator become available again!
    bStart.value = "08:00";
    bEnd.value = "12:00";
    await bStart.dispatch("change");
    await new Promise(resolve => setTimeout(resolve, 10));

    assert.equal(opWith.disabled, false);
    assert.equal(opWithout.disabled, false);
    assert.equal(opWithBadge.textContent, "Available");
    assert.equal(opUnavailNote.hidden, true);

    // 4. Switch date onto blocked holiday (Thursday) -> disables With Operator with holiday reason & preserves Without Operator for submit
    bDate.value = thu;
    bEndDate.value = thu;
    await bDate.dispatch("change");
    await new Promise(resolve => setTimeout(resolve, 10));

    assert.equal(opWith.disabled, true);
    assert.equal(opWithout.checked, true);
    assert.match(opUnavailNote.textContent, /Holiday/i);

    reg("confirmBookingSummary", "input").checked = true;
    await bForm.dispatch("submit");
    assert.equal(submittedPayloads.length, 1, `Submit failed: ${reg("bookingMessage").textContent}`);
    assert.equal(submittedPayloads[0].operator_selected, false);
    assert.equal(submittedPayloads[0].rental_type, "without_operator");

    // 5. Switch date back to Monday & choose With Operator -> submits rental_type="with_operator"
    bDate.value = mon;
    bEndDate.value = mon;
    bStart.value = "08:00";
    bEnd.value = "12:00";
    await bDate.dispatch("change");
    await new Promise(resolve => setTimeout(resolve, 10));

    opWith.checked = true;
    opWithout.checked = false;
    await opWith.dispatch("change");
    assert.equal(opWith.disabled, false);
    assert.equal(opWithCard.classList.contains("is-selected"), true);

    reg("confirmBookingSummary", "input").checked = true;
    await bForm.dispatch("submit");
    assert.equal(submittedPayloads.length, 2, `Second submit failed: ${reg("bookingMessage").textContent}`);
    assert.equal(submittedPayloads[1].operator_selected, true);
    assert.equal(submittedPayloads[1].rental_type, "with_operator");
});

test("Simplified Owner Date-Selection Calendar VM: strictly bounded dates, Select All, Clear All, single-day toggle & markup removal", async () => {
    const frontendDir = path.join(__dirname, "..", "..", "frontend");
    const addHtml = fs.readFileSync(path.join(frontendDir, "add-machinery.html"), "utf8");
    const ownerHtml = fs.readFileSync(path.join(frontendDir, "owner-dashboard.html"), "utf8");
    const opUiJs = fs.readFileSync(path.join(frontendDir, "operator-schedule-ui.js"), "utf8");
    const styleCss = fs.readFileSync(path.join(frontendDir, "css", "style.css"), "utf8");

    // Verify weekly/daily-hours/break-time UI was removed cleanly from owner Add Machinery & Dashboard forms
    assert.doesNotMatch(addHtml, /id="operatorWeeklyScheduleHost"/);
    assert.doesNotMatch(ownerHtml, /id="ownerDashboardOpWeeklyHost"/);
    assert.doesNotMatch(ownerHtml, /id="ownerQuickBlockDateBtn"/);
    assert.match(addHtml, /Operator Available/);
    assert.match(addHtml, /Operator Rental Charge Per Day/);
    assert.match(addHtml, /id="operatorPriceUnit"[^>]*value="day"/);
    assert.match(addHtml, /id="operatorScheduleCalendarHost"/);
    assert.match(styleCss, /\.op-cal-date-card/);
    assert.match(styleCss, /\.op-date-checkbox/);

    const today = getIndiaToday();
    const d1 = addDays(today, 2);
    const d2 = addDays(today, 3);
    const d3 = addDays(today, 4);
    const d4 = addDays(today, 5);
    const d5 = addDays(today, 6);

    const makeNode = (tag = "div", id = "") => {
        const classes = new Set();
        const listeners = {};
        const node = {
            id,
            tagName: tag.toUpperCase(),
            type: "",
            value: "",
            checked: false,
            disabled: false,
            hidden: false,
            textContent: "",
            children: [],
            dataset: {},
            style: {},
            classList: {
                add: (...c) => c.forEach(x => classes.add(x)),
                remove: (...c) => c.forEach(x => classes.delete(x)),
                contains: c => classes.has(c)
            },
            set className(v) {
                classes.clear();
                String(v || "").split(/\s+/).filter(Boolean).forEach(x => classes.add(x));
            },
            get className() { return Array.from(classes).join(" "); },
            innerHTML: "",
            setAttribute() {},
            append(...nodes) { for (const n of nodes) if (n && typeof n === "object") node.children.push(n); },
            replaceChildren(...nodes) { node.children = []; node.append(...nodes); },
            addEventListener(evt, fn) { (listeners[evt] ||= []).push(fn); },
            dispatch(evt) {
                if (typeof node[`on${evt}`] === "function") node[`on${evt}`]({ target: node });
                for (const fn of listeners[evt] || []) fn({ target: node });
            },
            querySelector: sel => sel === "#ownerOperatorSchedulePanel .owner-op-management-bar" ? null : null
        };
        return node;
    };

    const findNodes = (root, pred, acc = []) => {
        if (!root) return acc;
        if (pred(root)) acc.push(root);
        for (const ch of root.children || []) findNodes(ch, pred, acc);
        return acc;
    };

    const domMap = new Map();
    const getNode = (id, tag = "div") => {
        if (!domMap.has(id)) domMap.set(id, makeNode(tag, id));
        return domMap.get(id);
    };
    getNode("availabilityStartDate", "input");
    getNode("availabilityEndDate", "input");
    getNode("operatorAvailable", "input");
    const calHost = getNode("operatorScheduleCalendarHost", "div");
    const docListeners = {};

    const ctx = vm.createContext({
        window: null,
        document: {
            getElementById: id => domMap.get(id) || null,
            querySelector: () => null,
            createElement: tag => makeNode(tag),
            addEventListener: (evt, fn) => { (docListeners[evt] ||= []).push(fn); }
        },
        Intl, Date, Math, Number, String, Array, Object, Set, Map, JSON, Event: class { constructor(t) { this.type = t; } },
        addEventListener: () => {},
        removeEventListener: () => {},
        localStorage: { getItem: () => null }
    });
    ctx.window = ctx;
    vm.runInContext(opUiJs, ctx);
    for (const fn of docListeners.DOMContentLoaded || []) fn();

    // 1. Before listing dates are entered, no dates are generated outside listing period
    domMap.get("operatorAvailable").checked = true;
    domMap.get("operatorAvailable").dispatch("change");
    assert.equal(ctx.getOperatorAvailableDatesPayload().length, 0);

    // 2. Enter listing start=d1 and end=d5 -> automatically generates strictly those 5 dates inside period
    domMap.get("availabilityStartDate").value = d1;
    domMap.get("availabilityEndDate").value = d5;
    domMap.get("availabilityEndDate").dispatch("change");

    assert.deepEqual([...ctx.getOperatorAvailableDatesPayload()], [d1, d2, d3, d4, d5]);
    const dayCards = findNodes(calHost, n => n.className.includes("op-cal-date-card"));
    assert.equal(dayCards.length, 5);
    assert.deepEqual(dayCards.map(c => c.dataset.date), [d1, d2, d3, d4, d5]);

    // 3. Deselect single date d3 using its checkbox -> updates immediately to [d1, d2, d4, d5]
    const cbD3 = findNodes(calHost, n => n.className.includes("op-date-checkbox") && n.dataset.date === d3)[0];
    assert.ok(cbD3);
    cbD3.checked = false;
    cbD3.dispatch("change");
    assert.deepEqual([...ctx.getOperatorAvailableDatesPayload()], [d1, d2, d4, d5]);

    // 4. Clear All & Select All buttons work cleanly
    const clearBtn = domMap.get("opCalClearAllBtn") || findNodes(calHost, n => n.id === "opCalClearAllBtn")[0];
    const selectAllBtn = domMap.get("opCalSelectAllBtn") || findNodes(calHost, n => n.id === "opCalSelectAllBtn")[0];
    assert.ok(clearBtn && selectAllBtn);
    clearBtn.dispatch("click");
    assert.deepEqual([...ctx.getOperatorAvailableDatesPayload()], []);
    selectAllBtn.dispatch("click");
    assert.deepEqual([...ctx.getOperatorAvailableDatesPayload()], [d1, d2, d3, d4, d5]);

    // 5. Shrinking listing window [d1..d3] automatically drops d4 & d5 from calendar & payload
    domMap.get("availabilityEndDate").value = d3;
    domMap.get("availabilityEndDate").dispatch("change");
    assert.deepEqual([...ctx.getOperatorAvailableDatesPayload()], [d1, d2, d3]);
});

test("Simplified Backend Flow & Multi-Date Explanation: operator_available_dates API, arbitrary full-day bookings, multi-date missing list & protected confirmations", async () => {
    const { buildSchedulesFromAvailableDates, evaluateOperatorAvailability } = require("../utils/operatorScheduler");
    const today = getIndiaToday();
    const d1 = addDays(today, 2);
    const d2 = addDays(today, 3);
    const d3 = addDays(today, 4);
    const d4 = addDays(today, 5);
    const d5 = addDays(today, 6);
    const outsideDate = addDays(today, 8);

    // Out-of-bounds operator date rejected cleanly
    const outErr = buildSchedulesFromAvailableDates([d1, outsideDate], {
        listingStartDate: d1,
        listingEndDate: d5
    });
    assert.ok(outErr.error);
    assert.match(outErr.error, /within the machinery listing dates/);

    // Owner selects only d1, d2, d4 as operator-available (d3 & d5 left unavailable)
    const built = buildSchedulesFromAvailableDates([d1, d2, d4], {
        listingStartDate: d1,
        listingEndDate: d5
    });
    assert.equal(built.schedules.length, 5);

    const listing = {
        id: 777,
        operator_available: true,
        operator_price: 500,
        operator_price_unit: "day",
        operator_weekly_schedule: null,
        availability_start_date: d1,
        availability_end_date: d5
    };

    // 1. Booking covering d1..d2 works even at early morning/evening (06:00-20:00 full day)
    const okEval = evaluateOperatorAvailability({
        listing,
        bookingDate: d1,
        bookingEndDate: d2,
        startTime: "06:00",
        endTime: "20:00",
        schedules: built.schedules,
        activeOperatorBookings: []
    });
    assert.equal(okEval.available, true);
    assert.deepEqual(okEval.availableDates, [d1, d2]);
    assert.deepEqual(okEval.unavailableDates, []);

    // 2. Booking spanning d2..d5 has two unavailable dates [d3, d5] -> disabled With Operator & BOTH missing dates explained clearly
    const missingEval = evaluateOperatorAvailability({
        listing,
        bookingDate: d2,
        bookingEndDate: d5,
        startTime: "08:00",
        endTime: "18:00",
        schedules: built.schedules,
        activeOperatorBookings: []
    });
    assert.equal(missingEval.available, false);
    assert.equal(missingEval.autoSelectWithOperator, false);
    assert.deepEqual(missingEval.availableDates, [d2, d4]);
    assert.deepEqual(missingEval.unavailableDates, [d3, d5]);
    assert.ok(missingEval.reason.includes(d3) && missingEval.reason.includes(d5));
});

test.after(async () => {
    stopVerificationWorker();
    await pool.end().catch(() => {});
});
