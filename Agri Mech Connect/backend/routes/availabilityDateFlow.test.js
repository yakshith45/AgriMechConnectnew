const assert = require("node:assert/strict");
const Module = require("node:module");
const { after, before, test } = require("node:test");
const express = require("express");
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = "date-flow-test-jwt-secret";

const users = new Map();
const machineryListings = new Map();
const aiJobs = new Map();
const bookings = new Map();
let nextMachineryId = 1;
let nextBookingId = 1;
let nextAiJobId = 1;

function offsetIsoDate(daysAhead) {
    const d = new Date(Date.now() + daysAhead * 86400000);
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);
}
const D_START_1 = offsetIsoDate(5);
const D_MID = offsetIsoDate(7);
const D_OUT = offsetIsoDate(8);
const D_END_2 = offsetIsoDate(11);
const D_AFTER = offsetIsoDate(12);

const databaseModulePath = require.resolve("../config/db");
const mockedDatabaseModule = new Module(databaseModulePath);
mockedDatabaseModule.filename = databaseModulePath;
mockedDatabaseModule.loaded = true;

function normalizeSql(sql) {
    return sql.replace(/\s+/g, " ").trim();
}

function handleQuery(sql, values = []) {
    const s = normalizeSql(sql);

    if (s.includes("FROM users") && s.includes("selected_latitude")) {
        const user = users.get(Number(values[0]));
        return {
            rows: user ? [{ selected_latitude: user.selected_latitude, selected_longitude: user.selected_longitude }] : []
        };
    }
    if (s.includes("SELECT role, allowed_roles, is_suspended FROM users WHERE id = $1")) {
        const user = users.get(Number(values[0]));
        return {
            rows: user ? [{ role: user.role, allowed_roles: user.allowed_roles, is_suspended: user.is_suspended }] : []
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
            const j = aiJobs.get(Number(values[0]));
            if (j) j.status = "cancelled";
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
                availabilityStartTime, availabilityEndTime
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
                admin_active: false,
                verification_status: "processing",
                availability_start_date: availabilityStartDate,
                availability_end_date: availabilityEndDate,
                availability_start_time: availabilityStartTime,
                availability_end_time: availabilityEndTime,
                created_at: new Date().toISOString()
            };
            machineryListings.set(newId, listing);
            return { rows: [{ ...listing }] };
        }
        if (s.includes("WITH nearby AS")) {
            // Values: [latitude, longitude, radius, category, matchingTypes, minPrice, maxPrice, bookingDate, startTime, endTime, tankCapacity, bookingDate, startTime, endTime, horsepowerRange, minHp, maxHp, approvedTypes, noRestrictions]
            const bookingDate = values[7];
            const rows = [];
            for (const listing of machineryListings.values()) {
                if (!listing.availability) continue;
                // Check availability dates against bookingDate
                if (bookingDate) {
                    if (listing.availability_start_date && bookingDate < listing.availability_start_date) continue;
                    if (listing.availability_end_date && bookingDate > listing.availability_end_date) continue;
                }
                const owner = users.get(Number(listing.owner_id));
                rows.push({
                    id: listing.id,
                    owner_id: listing.owner_id,
                    name: listing.name,
                    type: listing.type,
                    brand: listing.brand,
                    model: listing.model,
                    description: listing.description,
                    price: listing.price,
                    price_unit: listing.price_unit,
                    specifications: listing.specifications,
                    location: listing.location,
                    latitude: listing.latitude,
                    longitude: listing.longitude,
                    image_url: listing.image_url,
                    availability: listing.availability,
                    availability_start_date: listing.availability_start_date,
                    availability_end_date: listing.availability_end_date,
                    availability_start_time: listing.availability_start_time,
                    availability_end_time: listing.availability_end_time,
                    owner_name: owner?.name || "Owner",
                    distance_km: 2.5,
                    accepted_bookings: []
                });
            }
            return { rows };
        }
        if (s.includes("SELECT") && s.includes("FROM machinery") && s.includes("WHERE id = $1") && s.includes("FOR UPDATE")) {
            const listing = machineryListings.get(Number(values[0]));
            return {
                rows: listing ? [{
                    id: listing.id,
                    availability: listing.availability,
                    admin_active: listing.admin_active,
                    price: listing.price,
                    price_unit: listing.price_unit,
                    availability_start_date: listing.availability_start_date,
                    availability_end_date: listing.availability_end_date,
                    availability_start_time: listing.availability_start_time,
                    availability_end_time: listing.availability_end_time
                }] : []
            };
        }
        if (s.includes("SELECT id FROM bookings") && s.includes("WHERE machinery_id = $1")) {
            return { rows: [] };
        }
        if (s.includes("INSERT INTO bookings")) {
            const [
                farmerId, machineryId, bookingDate, bookingEndDate, startTime, endTime,
                rentalRate, rentalUnit, estimatedTotal,
                operatorSelected, operatorPriceSnapshot, operatorPriceUnitSnapshot,
                operatorAmount, machineryAmount, totalAmount
            ] = values.length >= 9 ? values : [values[0], values[1], values[2], values[2], values[3], values[4], values[5], values[6], values[7]];
            const newId = nextBookingId++;
            const booking = {
                id: newId,
                farmer_id: farmerId,
                machinery_id: machineryId,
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
            bookings.set(newId, booking);
            return { rows: [{ ...booking }] };
        }

        return { rows: [] };
    }

    const mockPool = {
        query: async (sql, values) => handleQuery(sql, values),
        connect: async () => ({
            query: async (sql, values) => {
                if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") return { rows: [] };
                return handleQuery(sql, values);
            },
            release: () => { }
        }),
        on: () => { }
    };

    mockedDatabaseModule.exports = mockPool;
    require.cache[databaseModulePath] = mockedDatabaseModule;

    const NodeModule = require("node:module");
    const realAiVerifier = require("../utils/aiVerifier");
    const aiVerifierModulePath = require.resolve("../utils/aiVerifier");
    const mockedAiVerifierModule = new NodeModule(aiVerifierModulePath);
    mockedAiVerifierModule.filename = aiVerifierModulePath;
    mockedAiVerifierModule.loaded = true;
    mockedAiVerifierModule.exports = {
        ...realAiVerifier,
        async verifyListingWithAI(pool, payload) {
            const imgs = realAiVerifier.extractListingImages(payload);
            if (!imgs.length) {
                return {
                    status: "missing_image",
                    adminActive: false,
                    confidence: 0,
                    detectedCategory: "missing image",
                    reason: realAiVerifier.VERIFICATION_MESSAGES.missing_image,
                    userMessage: realAiVerifier.VERIFICATION_MESSAGES.missing_image,
                    model: realAiVerifier.CLIP_MODEL_NAME,
                    inferenceMs: 1,
                    scores: {},
                    imageHashes: [],
                    serviceAvailable: true
                };
            }
            return {
                status: "approved",
                adminActive: true,
                confidence: 0.96,
                detectedCategory: payload.type || "Tractor",
                reason: "Unit test mocked CLIP approval",
                userMessage: realAiVerifier.VERIFICATION_MESSAGES.approved,
                model: realAiVerifier.CLIP_MODEL_NAME,
                inferenceMs: 5,
                scores: {},
                imageHashes: [],
                serviceAvailable: true
            };
        },
        async recordVerificationAudit() { }
    };
    require.cache[aiVerifierModulePath] = mockedAiVerifierModule;
    delete require.cache[require.resolve("../utils/aiVerificationQueue")];
    const aiQueueMod = require("../utils/aiVerificationQueue");

    const machineryRoutes = require("./machineryRoutes");
    const machineryOwnerRoutes = require("./machineryOwnerRoutes");
    const bookingRoutes = require("./bookingRoutes");

    const app = express();
    app.use(express.json());
    app.use("/api/machinery", machineryRoutes);
    app.use("/api/machinery-owner", machineryOwnerRoutes);
    app.use("/api/bookings", bookingRoutes);

    let server;
    let baseUrl;
    let farmerToken;
    let ownerToken;

    async function waitForFlowVerified(machineryId) {
        const deadline = Date.now() + 2000;
        while (Date.now() < deadline) {
            const r = await fetch(`${baseUrl}/api/machinery-owner/${machineryId}/verification-status`, {
                headers: { Authorization: `Bearer ${ownerToken}` }
            });
            if (r.ok) {
                const body = await r.json();
                if (body.verification_status !== "processing") return body;
            }
            await new Promise(resolve => setTimeout(resolve, 10));
        }
        throw new Error(`Timed out waiting for machinery #${machineryId}`);
    }

    before(async () => {
        users.set(1, {
            id: 1,
            name: "Test Farmer",
            role: "farmer",
            allowed_roles: ["farmer"],
            is_suspended: false,
            selected_latitude: 12.561,
            selected_longitude: 75.387
        });
        users.set(2, {
            id: 2,
            name: "Test Owner",
            role: "owner",
            allowed_roles: ["owner"],
            is_suspended: false,
            selected_latitude: 12.561,
            selected_longitude: 75.387
        });

        farmerToken = jwt.sign(
            { id: 1, email: "farmer@test.invalid", role: "farmer", locationConfirmed: true },
            process.env.JWT_SECRET
        );
        ownerToken = jwt.sign(
            { id: 2, email: "owner@test.invalid", role: "owner", locationConfirmed: true },
            process.env.JWT_SECRET
        );

        await new Promise(resolve => {
            server = app.listen(0, () => {
                const port = server.address().port;
                baseUrl = `http://127.0.0.1:${port}`;
                resolve();
            });
        });
    });

    after(async () => {
        aiQueueMod.stopVerificationWorker();
        if (server) await new Promise(resolve => server.close(resolve));
        delete require.cache[databaseModulePath];
        delete require.cache[aiVerifierModulePath];
        delete require.cache[require.resolve("../utils/aiVerificationQueue")];
    });

    test("Availability Date Flow Suite", async t => {
        let machine1Id;
        let machine2Id;

        await t.test("Case 1: Owner publishes listing 1 (day+5 to day+7)", async () => {
            const response = await fetch(`${baseUrl}/api/machinery-owner`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${ownerToken}`
                },
                body: JSON.stringify({
                    name: "John Deere Day5-Day7",
                    type: "Tractor",
                    brand: "John Deere",
                    model: "5050D",
                    description: "Available day+5 to day+7",
                    price: 1500,
                    price_unit: "day",
                    image_url: "data:image/png;base64,iVBORw0KGgo=",
                    location: "Sullia Town",
                    latitude: 12.561,
                    longitude: 75.387,
                    availability: true,
                    availability_start_date: D_START_1,
                    availability_end_date: D_MID,
                    availability_start_time: "08:00",
                    availability_end_time: "18:00"
                })
            });
            assert.equal(response.status, 202);
            const data = await response.json();
            machine1Id = data.machinery.id;
            await waitForFlowVerified(machine1Id);
            assert.equal(data.machinery.availability_start_date, D_START_1);
            assert.equal(data.machinery.availability_end_date, D_MID);
        });

        await t.test("Case 2: Owner publishes listing 2 (day+7 to day+11)", async () => {
            const response = await fetch(`${baseUrl}/api/machinery-owner`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${ownerToken}`
                },
                body: JSON.stringify({
                    name: "Mahindra Day7-Day11",
                    type: "Tractor",
                    brand: "Mahindra",
                    model: "Yuvo 575",
                    description: "Available day+7 to day+11",
                    price: 1800,
                    price_unit: "day",
                    image_url: "data:image/png;base64,iVBORw0KGgo=",
                    location: "Sullia Town",
                    latitude: 12.561,
                    longitude: 75.387,
                    availability: true,
                    availability_start_date: D_MID,
                    availability_end_date: D_END_2,
                    availability_start_time: "07:00",
                    availability_end_time: "19:00"
                })
            });
            assert.equal(response.status, 202);
            const data = await response.json();
            machine2Id = data.machinery.id;
            await waitForFlowVerified(machine2Id);
            assert.equal(data.machinery.availability_start_date, D_MID);
            assert.equal(data.machinery.availability_end_date, D_END_2);
        });

        await t.test("Case 3: Farmer searches on day+5 - Listing 1 returned, Listing 2 NOT returned", async () => {
            const response = await fetch(`${baseUrl}/api/machinery?radius=25&booking_date=${D_START_1}`, {
                headers: { Authorization: `Bearer ${farmerToken}` }
            });
            assert.equal(response.status, 200);
            const results = await response.json();
            const ids = results.map(r => r.id);
            assert.ok(ids.includes(machine1Id), "Listing 1 (D_START_1..D_MID) MUST be available on D_START_1");
            assert.ok(!ids.includes(machine2Id), "Listing 2 (D_MID..D_END_2) must NOT be available on D_START_1");
        });

        await t.test("Case 4: Farmer searches on day+7 - Both listings returned", async () => {
            const response = await fetch(`${baseUrl}/api/machinery?radius=25&booking_date=${D_MID}`, {
                headers: { Authorization: `Bearer ${farmerToken}` }
            });
            assert.equal(response.status, 200);
            const results = await response.json();
            const ids = results.map(r => r.id);
            assert.ok(ids.includes(machine1Id), "Listing 1 MUST be available on boundary day");
            assert.ok(ids.includes(machine2Id), "Listing 2 MUST be available on boundary day");
        });

        await t.test("Case 5: Farmer searches on day+8 - Listing 1 NOT returned, Listing 2 returned", async () => {
            const response = await fetch(`${baseUrl}/api/machinery?radius=25&booking_date=${D_OUT}`, {
                headers: { Authorization: `Bearer ${farmerToken}` }
            });
            assert.equal(response.status, 200);
            const results = await response.json();
            const ids = results.map(r => r.id);
            assert.ok(!ids.includes(machine1Id), "Listing 1 MUST NOT be available on day+8");
            assert.ok(ids.includes(machine2Id), "Listing 2 MUST be available on day+8");
        });

        await t.test("Case 6: Farmer searches on day+11 - Listing 2 returned", async () => {
            const response = await fetch(`${baseUrl}/api/machinery?radius=25&booking_date=${D_END_2}`, {
                headers: { Authorization: `Bearer ${farmerToken}` }
            });
            assert.equal(response.status, 200);
            const results = await response.json();
            const ids = results.map(r => r.id);
            assert.ok(ids.includes(machine2Id), "Listing 2 MUST be available on inclusive end date");
        });

        await t.test("Case 7: Farmer searches on day+12 - Neither listing returned", async () => {
            const response = await fetch(`${baseUrl}/api/machinery?radius=25&booking_date=${D_AFTER}`, {
                headers: { Authorization: `Bearer ${farmerToken}` }
            });
            assert.equal(response.status, 200);
            const results = await response.json();
            const ids = results.map(r => r.id);
            assert.ok(!ids.includes(machine1Id), "Listing 1 must not be available after end date");
            assert.ok(!ids.includes(machine2Id), "Listing 2 must not be available after end date");
        });

        await t.test("Case 8: Booking outside availability (day+8 for Listing 1) is rejected", async () => {
            const response = await fetch(`${baseUrl}/api/bookings`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${farmerToken}`
                },
                body: JSON.stringify({
                    machinery_id: machine1Id,
                    booking_date: D_OUT,
                    start_time: "09:00",
                    end_time: "17:00"
                })
            });
            assert.equal(response.status, 409);
            const body = await response.json();
            assert.ok(body.message.includes("outside the owner's listed availability"));
        });

        await t.test("Case 9: Booking within availability (day+7 for Listing 1) succeeds", async () => {
            const response = await fetch(`${baseUrl}/api/bookings`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${farmerToken}`
                },
                body: JSON.stringify({
                    machinery_id: machine1Id,
                    booking_date: D_MID,
                    start_time: "09:00",
                    end_time: "17:00"
                })
            });
            assert.equal(response.status, 201);
            const body = await response.json();
            assert.equal(body.booking.status, "pending");
            assert.equal(body.booking.booking_date, D_MID);
        });
    });
