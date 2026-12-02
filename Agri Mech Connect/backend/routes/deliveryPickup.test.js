"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const vm = require("node:vm");
const express = require("express");
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-delivery-pickup-secret-key";

const pool = require("../config/db");
const { SULLIA_CENTER } = require("../config/location");
const { addDays, getIndiaToday } = require("../utils/dateAvailability");
const { stopVerificationWorker } = require("../utils/aiVerificationQueue");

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

function createDeliveryMockHarness() {
    const today = getIndiaToday();
    const state = {
        nextListingId: 201,
        nextBookingId: 601,
        nextAiJobId: 1,
        users: new Map([
            [10, { id: 10, role: "owner", allowed_roles: ["owner"], name: "Harish Gowda", phone: "9845098450", is_suspended: false }],
            [20, { id: 20, role: "farmer", allowed_roles: ["farmer"], name: "Prakash Farmer", phone: "9900112233", is_suspended: false, selected_location: "Bellare, Sullia", selected_latitude: 12.605, selected_longitude: 75.387 }]
        ]),
        machinery: new Map(),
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
                operator_experience: values[30],
                delivery_available: Boolean(values[31]),
                delivery_price: values[32],
                delivery_service_area: values[33],
                delivery_max_distance_km: values[34],
                pickup_location: values[35],
                delivery_instructions: values[36]
            };
            state.machinery.set(id, row);
            return { rows: [row] };
        }
        if (sql.includes("SELECT id, owner_id, name, type, brand") && sql.includes("FROM machinery")) {
            return {
                rows: Array.from(state.machinery.values()).filter(m => Number(m.owner_id) === Number(values[0]))
            };
        }
        if (sql.includes("UPDATE machinery") && sql.includes("SET name = COALESCE($1, name)")) {
            const m = state.machinery.get(Number(values[21]));
            if (!m || Number(m.owner_id) !== Number(values[22])) return { rows: [] };
            if (values[26]) m.operator_available = Boolean(values[27]);
            if (values[28]) m.operator_price = values[29];
            if (values[30]) m.operator_price_unit = values[31];
            if (values[32]) m.operator_description = values[33];
            if (values[34]) m.operator_experience = values[35];
            if (values[36]) m.delivery_available = Boolean(values[37]);
            if (values[38]) m.delivery_price = values[39];
            if (values[40]) m.delivery_service_area = values[41];
            if (values[42]) m.delivery_max_distance_km = values[43];
            if (values[44]) m.pickup_location = values[45];
            if (values[46]) m.delivery_instructions = values[47];
            return { rows: [m] };
        }
        if (sql.includes("FROM machinery m") && sql.includes("JOIN users u ON u.id = m.owner_id") && sql.includes("WHERE m.id = $1")) {
            const m = state.machinery.get(Number(values[0]));
            if (!m || !m.availability || !m.admin_active) return { rows: [] };
            const owner = state.users.get(Number(m.owner_id));
            return {
                rows: [{
                    ...m,
                    owner_name: owner?.name,
                    completed_rentals_count: 1,
                    accepted_bookings: [],
                    operator_schedules: [],
                    operator_active_bookings: [],
                    distance_km: 2.0
                }]
            };
        }
        if (sql.includes("SELECT id, availability, admin_active") && sql.includes("FOR UPDATE")) {
            const m = state.machinery.get(Number(values[0]));
            return { rows: m ? [m] : [] };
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
                delivery_method: values[16],
                delivery_address: values[17],
                delivery_latitude: values[18],
                delivery_longitude: values[19],
                delivery_charge_snapshot: values[20],
                delivery_status: values[21],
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
                            machinery_name: m?.name,
                            machinery_type: m?.type,
                            location: m?.location,
                            pickup_location: m?.pickup_location || m?.location,
                            delivery_instructions: m?.delivery_instructions,
                            owner_name: owner?.name,
                            owner_phone: b.status === "accepted" ? owner?.phone : null
                        };
                    })
            };
        }
        if (sql.includes("FROM bookings b") && sql.includes("WHERE m.owner_id = $1")) {
            const oId = Number(values[0]);
            return {
                rows: Array.from(state.bookings.values())
                    .filter(b => Number(state.machinery.get(b.machinery_id)?.owner_id) === oId)
                    .map(b => {
                        const m = state.machinery.get(b.machinery_id);
                        const f = state.users.get(b.farmer_id);
                        return {
                            ...b,
                            machinery_name: m?.name,
                            machinery_type: m?.type,
                            location: m?.location,
                            pickup_location: m?.pickup_location || m?.location,
                            farmer_name: f?.name,
                            farmer_phone: f?.phone,
                            farmer_location: f?.selected_location
                        };
                    })
            };
        }
        if (sql.includes("INSERT INTO ai_verification_jobs")) {
            return { rows: [{ id: state.nextAiJobId++, status: "completed", started_at: new Date().toISOString() }] };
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

test("Delivery & Self-Pickup End-to-End API Flows (Scenarios 1-10)", async () => {
    const harness = createDeliveryMockHarness();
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
    const farmerToken = jwt.sign({ id: 20, role: "farmer", locationConfirmed: true }, process.env.JWT_SECRET);

    const d2 = addDays(harness.today, 2);
    const d3 = addDays(harness.today, 3);
    const d4 = addDays(harness.today, 4);
    const d5 = addDays(harness.today, 5);
    const d10 = addDays(harness.today, 10);

    try {
        // 1. Owner lists machinery WITH delivery + operator (1500 machinery, 500 operator, 300 delivery, max 10 km)
        const withDelivRes = await fetch(`${baseUrl}/api/machinery-owner`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
            body: JSON.stringify({
                name: "Mahindra 575 With Delivery",
                type: "Tractor",
                price: 1500,
                price_unit: "day",
                location: "Sullia Main Road",
                pickup_location: "Main Agri Yard, Sullia",
                latitude: SULLIA_CENTER.latitude,
                longitude: SULLIA_CENTER.longitude,
                availability: true,
                availability_start_date: d2,
                availability_end_date: d10,
                operator_available: true,
                operator_price: 500,
                operator_price_unit: "day",
                delivery_available: true,
                delivery_price: 300,
                delivery_max_distance_km: 10,
                delivery_service_area: "Within 10 km of Sullia Town",
                delivery_instructions: "Flatbed delivery between 7 AM and 9 AM.",
                image_url: ONE_PIXEL_PNG
            })
        });
        assert.equal(withDelivRes.status, 202);
        const delivMachine = (await withDelivRes.json()).machinery;
        assert.equal(delivMachine.delivery_available, true);
        assert.equal(Number(delivMachine.delivery_price), 300);
        assert.equal(Number(delivMachine.delivery_max_distance_km), 10);
        assert.equal(delivMachine.pickup_location, "Main Agri Yard, Sullia");

        // 2. Owner lists machinery WITHOUT delivery (Self-Pickup Only)
        const noDelivRes = await fetch(`${baseUrl}/api/machinery-owner`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
            body: JSON.stringify({
                name: "Rotavator Pickup Only",
                type: "Tiller / Rotavator",
                price: 1500,
                price_unit: "day",
                location: "Bellare Cross",
                pickup_location: "Bellare Farm Shed",
                latitude: SULLIA_CENTER.latitude,
                longitude: SULLIA_CENTER.longitude,
                availability: true,
                availability_start_date: d2,
                availability_end_date: d10,
                delivery_available: false,
                delivery_instructions: "Bring trailer hitch for collection.",
                image_url: ONE_PIXEL_PNG
            })
        });
        assert.equal(noDelivRes.status, 202);
        const pickupMachine = (await noDelivRes.json()).machinery;
        assert.equal(pickupMachine.delivery_available, false);
        assert.equal(pickupMachine.delivery_price, null);

        // Public detail redacts PII phone & exposes delivery options + pickup location
        const pubDetail = await (await fetch(`${baseUrl}/api/machinery/public/${delivMachine.id}`)).json();
        assert.equal(pubDetail.owner_phone, undefined);
        assert.equal(pubDetail.delivery_available, true);
        assert.equal(Number(pubDetail.delivery_price), 300);
        assert.equal(pubDetail.pickup_location, "Main Agri Yard, Sullia");

        // 3 & 7. Farmer chooses delivery (within 10 km) -> 1500 + 300 = 1800 (tampered client amount ignored)
        const delivBookRes = await fetch(`${baseUrl}/api/bookings`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
            body: JSON.stringify({
                machinery_id: delivMachine.id,
                booking_date: d2,
                booking_end_date: d2,
                start_time: "08:00",
                end_time: "17:00",
                operator_selected: false,
                delivery_method: "delivery",
                delivery_address: "Jalsoor Paddy Farm, Sullia",
                delivery_latitude: 12.60, // ~4.3 km from SULLIA_CENTER
                delivery_longitude: 75.387,
                delivery_charge_snapshot: 0,
                total_amount: 10
            })
        });
        assert.equal(delivBookRes.status, 201);
        const bkDelivery = (await delivBookRes.json()).booking;
        assert.equal(bkDelivery.delivery_method, "delivery");
        assert.equal(bkDelivery.delivery_address, "Jalsoor Paddy Farm, Sullia");
        assert.equal(Number(bkDelivery.machinery_amount), 1500);
        assert.equal(Number(bkDelivery.operator_amount), 0);
        assert.equal(Number(bkDelivery.delivery_charge_snapshot), 300);
        assert.equal(Number(bkDelivery.total_amount), 1800);
        assert.equal(bkDelivery.delivery_status, "pending");

        // 4. Farmer chooses self-pickup -> 1500 + 0 = 1500
        const selfPickupBookRes = await fetch(`${baseUrl}/api/bookings`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
            body: JSON.stringify({
                machinery_id: delivMachine.id,
                booking_date: d3,
                booking_end_date: d3,
                start_time: "08:00",
                end_time: "17:00",
                operator_selected: false,
                delivery_method: "self_pickup"
            })
        });
        assert.equal(selfPickupBookRes.status, 201);
        const bkSelf = (await selfPickupBookRes.json()).booking;
        assert.equal(bkSelf.delivery_method, "self_pickup");
        assert.equal(Number(bkSelf.delivery_charge_snapshot), 0);
        assert.equal(Number(bkSelf.total_amount), 1500);
        assert.equal(bkSelf.delivery_status, "self_pickup");

        // 5. Farmer CANNOT choose unavailable delivery
        const unavailDelivRes = await fetch(`${baseUrl}/api/bookings`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
            body: JSON.stringify({
                machinery_id: pickupMachine.id,
                booking_date: d2,
                booking_end_date: d2,
                start_time: "08:00",
                end_time: "17:00",
                delivery_method: "delivery",
                delivery_address: "Bellare, Sullia"
            })
        });
        assert.equal(unavailDelivRes.status, 400);
        assert.match((await unavailDelivRes.json()).message, /not available/i);

        // 6. Delivery outside owner's service distance (> 10 km) AND outside Sullia 25 km radius rejected
        const beyondOwnerDistRes = await fetch(`${baseUrl}/api/bookings`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
            body: JSON.stringify({
                machinery_id: delivMachine.id,
                booking_date: d4,
                booking_end_date: d4,
                start_time: "08:00",
                end_time: "17:00",
                delivery_method: "delivery",
                delivery_address: "Subrahmanya Border Farm",
                delivery_latitude: 12.66,
                delivery_longitude: 75.52 // ~18 km away within 25 km Sullia zone, but > 10 km owner limit
            })
        });
        assert.equal(beyondOwnerDistRes.status, 400);
        assert.match((await beyondOwnerDistRes.json()).message, /outside the owner's maximum delivery distance/i);

        const beyondSulliaRes = await fetch(`${baseUrl}/api/bookings`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
            body: JSON.stringify({
                machinery_id: delivMachine.id,
                booking_date: d4,
                booking_end_date: d4,
                start_time: "08:00",
                end_time: "17:00",
                delivery_method: "delivery",
                delivery_address: "Mangalore City",
                delivery_latitude: 12.914,
                delivery_longitude: 74.856 // > 25 km outside Sullia
            })
        });
        assert.equal(beyondSulliaRes.status, 400);
        assert.match((await beyondSulliaRes.json()).message, /25 km Sullia/i);

        // 8. Operator + Delivery + Machinery calculation: 1500 + 500 + 300 = 2300
        const combinedBookRes = await fetch(`${baseUrl}/api/bookings`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
            body: JSON.stringify({
                machinery_id: delivMachine.id,
                booking_date: d5,
                booking_end_date: d5,
                start_time: "08:00",
                end_time: "17:00",
                operator_selected: true,
                delivery_method: "delivery",
                delivery_address: "Kurunjibag Farm Gate, Sullia",
                delivery_latitude: 12.575,
                delivery_longitude: 75.39
            })
        });
        assert.equal(combinedBookRes.status, 201);
        const bkCombo = (await combinedBookRes.json()).booking;
        assert.equal(Number(bkCombo.machinery_amount), 1500);
        assert.equal(Number(bkCombo.operator_amount), 500);
        assert.equal(Number(bkCombo.delivery_charge_snapshot), 300);
        assert.equal(Number(bkCombo.total_amount), 2300);

        // 9. Owner updates delivery charge -> existing booking snapshots retain 300 / 2300 untouched!
        const updatePriceRes = await fetch(`${baseUrl}/api/machinery-owner/${delivMachine.id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
            body: JSON.stringify({ delivery_available: true, delivery_price: 750 })
        });
        assert.equal(updatePriceRes.status, 200);

        const farmerHistory = await (await fetch(`${baseUrl}/api/bookings/farmer`, {
            headers: { Authorization: `Bearer ${farmerToken}` }
        })).json();
        const savedCombo = farmerHistory.find(b => b.id === bkCombo.id);
        assert.equal(Number(savedCombo.delivery_charge_snapshot), 300);
        assert.equal(Number(savedCombo.total_amount), 2300);
        assert.equal(savedCombo.delivery_method, "delivery");
        assert.equal(savedCombo.delivery_address, "Kurunjibag Farm Gate, Sullia");

        // 10. Owner booking requests view includes delivery_method, delivery_address, delivery_charge_snapshot, operator_selected, total_amount
        const ownerRequests = await (await fetch(`${baseUrl}/api/bookings/owner`, {
            headers: { Authorization: `Bearer ${ownerToken}` }
        })).json();
        const reqDeliv = ownerRequests.find(b => b.id === bkDelivery.id);
        const reqSelf = ownerRequests.find(b => b.id === bkSelf.id);
        assert.equal(reqDeliv.delivery_method, "delivery");
        assert.equal(reqDeliv.delivery_address, "Jalsoor Paddy Farm, Sullia");
        assert.equal(Number(reqDeliv.delivery_charge_snapshot), 300);
        assert.equal(reqSelf.delivery_method, "self_pickup");
        assert.equal(Number(reqSelf.delivery_charge_snapshot), 0);
    } finally {
        stopVerificationWorker();
        pool.query = origQuery;
        pool.connect = origConnect;
        await new Promise(resolve => server.close(resolve));
    }
});

test("Frontend UI Markup & Owner Booking Requests Card Delivery Rendering", () => {
    const frontendDir = path.join(__dirname, "..", "..", "frontend");
    const addMachHtml = fs.readFileSync(path.join(frontendDir, "add-machinery.html"), "utf8");
    const ownerDashHtml = fs.readFileSync(path.join(frontendDir, "owner-dashboard.html"), "utf8");
    const farmerDashHtml = fs.readFileSync(path.join(frontendDir, "farmer-dashboard.html"), "utf8");
    const bookingRequestsJs = fs.readFileSync(path.join(frontendDir, "booking-requests.js"), "utf8");
    const myBookingsJs = fs.readFileSync(path.join(frontendDir, "my-bookings.js"), "utf8");

    assert.match(addMachHtml, /Delivery and Pickup Options/);
    assert.match(addMachHtml, /id="deliveryAvailable"/);
    assert.match(addMachHtml, /id="deliveryPrice"/);
    assert.match(addMachHtml, /id="deliveryMaxDistanceKm"/);
    assert.match(addMachHtml, /id="pickupLocation"/);

    assert.match(ownerDashHtml, /Delivery and Pickup Options/);
    assert.match(ownerDashHtml, /id="deliveryAvailable"/);
    assert.match(farmerDashHtml, /How would you like to receive the machinery\?/);
    assert.match(farmerDashHtml, /id="bookingDelivSelfPickup"/);
    assert.match(farmerDashHtml, /id="bookingDelivOwner"/);
    assert.match(farmerDashHtml, /id="bookingDeliverySubtotalVal"/);
    assert.match(myBookingsJs, /Owner Delivery/);

    // Verify Owner Booking Requests card renders Owner Delivery + Delivery Address + Delivery Charge
    const createEl = (tag) => ({
        tagName: tag.toUpperCase(),
        className: "",
        children: [],
        dataset: {},
        innerHTML: "",
        textContent: "",
        append(...items) { this.children.push(...items); },
        setAttribute() {},
        addEventListener() {},
        querySelector() { return null; }
    });
    const brCtx = vm.createContext({
        window: null,
        document: {
            hidden: false,
            getElementById: () => null,
            querySelector: () => null,
            createElement: tag => createEl(tag),
            addEventListener: () => {}
        },
        localStorage: { getItem: () => null },
        setInterval: () => 1, clearInterval: () => {}, setTimeout: () => 1, clearTimeout: () => {},
        addEventListener: () => {},
        matchMedia: () => ({ matches: true }),
        console: { log: () => {}, warn: () => {}, error: () => {}, debug: () => {} },
        AgriMachApi: { request: async () => [] }
    });
    brCtx.window = brCtx;
    vm.runInContext(bookingRequestsJs, brCtx, { filename: "booking-requests.js" });

    const card = brCtx.createBookingCard({
        id: 901,
        farmer_id: 20,
        farmer_name: "Prakash Farmer",
        machinery_id: 201,
        machinery_name: "Mahindra 575 With Delivery",
        machinery_type: "Tractor",
        booking_date: getIndiaToday(),
        booking_end_date: getIndiaToday(),
        start_time: "08:00:00",
        end_time: "17:00:00",
        rental_rate: 1500,
        rental_unit: "day",
        machinery_amount: 1500,
        operator_selected: true,
        operator_price_snapshot: 500,
        operator_price_unit_snapshot: "day",
        operator_amount: 500,
        delivery_method: "delivery",
        delivery_address: "Kurunjibag Farm Gate, Sullia",
        delivery_charge_snapshot: 300,
        total_amount: 2300,
        status: "pending",
        location: "Main Agri Yard, Sullia",
        pickup_location: "Main Agri Yard, Sullia"
    });
    assert.match(card.innerHTML + JSON.stringify(card.children), /Owner Delivery/);
    assert.match(card.innerHTML + JSON.stringify(card.children), /Kurunjibag Farm Gate, Sullia/);
    assert.match(card.innerHTML + JSON.stringify(card.children), /300/);
    assert.match(card.innerHTML + JSON.stringify(card.children), /2,300/);
});

test("Live PostgreSQL Delivery & Pickup Schema, Constraints, and Snapshot Isolation", async () => {
    const client = await pool.connect();
    try {
        const schemaCheck = await client.query(`
            SELECT
                EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='machinery' AND column_name='delivery_available') AS has_delivery_available,
                EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='machinery' AND column_name='delivery_price') AS has_delivery_price,
                EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='machinery' AND column_name='delivery_max_distance_km') AS has_delivery_dist,
                EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='machinery' AND column_name='pickup_location') AS has_pickup_location,
                EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='bookings' AND column_name='delivery_method') AS has_delivery_method,
                EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='bookings' AND column_name='delivery_address') AS has_delivery_address,
                EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='bookings' AND column_name='delivery_charge_snapshot') AS has_delivery_charge,
                EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='bookings' AND column_name='delivery_status') AS has_delivery_status
        `);
        assert.deepEqual(schemaCheck.rows[0], {
            has_delivery_available: true,
            has_delivery_price: true,
            has_delivery_dist: true,
            has_pickup_location: true,
            has_delivery_method: true,
            has_delivery_address: true,
            has_delivery_charge: true,
            has_delivery_status: true
        });

        await client.query("BEGIN");
        const ownerRes = await client.query(`SELECT id FROM users WHERE role = 'owner' LIMIT 1`);
        const farmerRes = await client.query(`SELECT id FROM users WHERE role = 'farmer' LIMIT 1`);
        assert.ok(ownerRes.rows[0]?.id && farmerRes.rows[0]?.id);

        const today = getIndiaToday();
        const mRes = await client.query(
            `INSERT INTO machinery
                (owner_id, name, type, price, price_unit, location, pickup_location, latitude, longitude,
                 availability, availability_start_date, availability_end_date, admin_active, verification_status,
                 delivery_available, delivery_price, delivery_max_distance_km)
             VALUES ($1, 'PG Delivery Test Tractor', 'Tractor', 1500, 'day', 'Sullia', 'PG Yard', $2, $3,
                     TRUE, $4::DATE, $5::DATE, TRUE, 'approved', TRUE, 300, 15)
             RETURNING id`,
            [ownerRes.rows[0].id, SULLIA_CENTER.latitude, SULLIA_CENTER.longitude, addDays(today, 1), addDays(today, 5)]
        );

        await client.query("SAVEPOINT sp_dist");
        await assert.rejects(
            () => client.query(
                `INSERT INTO machinery (owner_id, name, type, price, location, latitude, longitude, delivery_available, delivery_max_distance_km)
                 VALUES ($1, 'Invalid KM', 'Tractor', 1000, 'Sullia', $2, $3, TRUE, 30)`,
                [ownerRes.rows[0].id, SULLIA_CENTER.latitude, SULLIA_CENTER.longitude]
            ),
            /machinery_delivery_distance_check/
        );
        await client.query("ROLLBACK TO SAVEPOINT sp_dist");

        await client.query("SAVEPOINT sp_deliv_method");
        await assert.rejects(
            () => client.query(
                `INSERT INTO bookings (farmer_id, machinery_id, booking_date, start_time, end_time, rental_rate, rental_unit, estimated_total, delivery_method)
                 VALUES ($1, $2, $3::DATE, '09:00', '12:00', 1500, 'day', 1500, 'drone_drop')`,
                [farmerRes.rows[0].id, mRes.rows[0].id, addDays(today, 2)]
            ),
            /bookings_delivery_method_check/
        );
        await client.query("ROLLBACK TO SAVEPOINT sp_deliv_method");
    } finally {
        await client.query("ROLLBACK");
        client.release();
    }
});

test.after(async () => {
    stopVerificationWorker();
    await pool.end().catch(() => {});
});
