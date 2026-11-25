const assert = require("node:assert/strict");
const Module = require("node:module");
const { after, before, test } = require("node:test");
const express = require("express");
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = "date-flow-test-jwt-secret";

const users = new Map();
const machineryListings = new Map();
const bookings = new Map();
let nextMachineryId = 1;
let nextBookingId = 1;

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
        if (s.includes("INSERT INTO machinery_verifications") || s.includes("FROM machinery_verifications")) {
            return { rows: [] };
        }
        if (s.includes("INSERT INTO machinery (")) {
            const [
                ownerId, name, type, brand, model, description, price,
                priceUnit, specifications, location, latitude, longitude,
                imageUrl, availability, availabilityStartDate, availabilityEndDate,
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
                availability,
                admin_active: true,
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
            const [farmerId, machineryId, bookingDate, startTime, endTime, rentalRate, rentalUnit, estimatedTotal] = values;
            const newId = nextBookingId++;
            const booking = {
                id: newId,
                farmer_id: farmerId,
                machinery_id: machineryId,
                booking_date: bookingDate,
                start_time: startTime,
                end_time: endTime,
                rental_rate: rentalRate,
                rental_unit: rentalUnit,
                estimated_total: estimatedTotal,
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
        if (server) await new Promise(resolve => server.close(resolve));
        delete require.cache[databaseModulePath];
        delete require.cache[aiVerifierModulePath];
    });

    test("Availability Date Flow Suite", async t => {
        let machine1Id;
        let machine2Id;

        await t.test("Case 1: Owner publishes listing 1 (31 Oct - 1 Nov 2026)", async () => {
            const response = await fetch(`${baseUrl}/api/machinery-owner`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${ownerToken}`
                },
                body: JSON.stringify({
                    name: "John Deere 31Oct-1Nov",
                    type: "Tractor",
                    brand: "John Deere",
                    model: "5050D",
                    description: "Available end of Oct to start of Nov",
                    price: 1500,
                    price_unit: "day",
                    image_url: "data:image/png;base64,iVBORw0KGgo=",
                    location: "Sullia Town",
                    latitude: 12.561,
                    longitude: 75.387,
                    availability: true,
                    availability_start_date: "2026-11-10",
                    availability_end_date: "2026-11-12",
                    availability_start_time: "08:00",
                    availability_end_time: "18:00"
                })
            });
            assert.equal(response.status, 201);
            const data = await response.json();
            machine1Id = data.machinery.id;
            assert.equal(data.machinery.availability_start_date, "2026-11-10");
            assert.equal(data.machinery.availability_end_date, "2026-11-12");
        });

        await t.test("Case 2: Owner publishes listing 2 (1 Nov - 5 Nov 2026)", async () => {
            const response = await fetch(`${baseUrl}/api/machinery-owner`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${ownerToken}`
                },
                body: JSON.stringify({
                    name: "Mahindra 1Nov-5Nov",
                    type: "Tractor",
                    brand: "Mahindra",
                    model: "Yuvo 575",
                    description: "Available first week of November",
                    price: 1800,
                    price_unit: "day",
                    image_url: "data:image/png;base64,iVBORw0KGgo=",
                    location: "Sullia Town",
                    latitude: 12.561,
                    longitude: 75.387,
                    availability: true,
                    availability_start_date: "2026-11-12",
                    availability_end_date: "2026-11-16",
                    availability_start_time: "07:00",
                    availability_end_time: "19:00"
                })
            });
            assert.equal(response.status, 201);
            const data = await response.json();
            machine2Id = data.machinery.id;
            assert.equal(data.machinery.availability_start_date, "2026-11-12");
            assert.equal(data.machinery.availability_end_date, "2026-11-16");
        });

        await t.test("Case 3: Farmer searches on 31 October 2026 - Listing 1 returned, Listing 2 NOT returned", async () => {
            const response = await fetch(`${baseUrl}/api/machinery?radius=25&booking_date=2026-11-10`, {
                headers: { Authorization: `Bearer ${farmerToken}` }
            });
            assert.equal(response.status, 200);
            const results = await response.json();
            const ids = results.map(r => r.id);
            assert.ok(ids.includes(machine1Id), "Listing 1 (31 Oct-1 Nov) MUST be available on 31 Oct");
            assert.ok(!ids.includes(machine2Id), "Listing 2 (1-5 Nov) must NOT be available on 31 Oct");
        });

        await t.test("Case 4: Farmer searches on 1 November 2026 - Both listings returned", async () => {
            const response = await fetch(`${baseUrl}/api/machinery?radius=25&booking_date=2026-11-12`, {
                headers: { Authorization: `Bearer ${farmerToken}` }
            });
            assert.equal(response.status, 200);
            const results = await response.json();
            const ids = results.map(r => r.id);
            assert.ok(ids.includes(machine1Id), "Listing 1 (31 Oct-1 Nov) MUST be available on 1 Nov");
            assert.ok(ids.includes(machine2Id), "Listing 2 (1-5 Nov) MUST be available on 1 Nov");
        });

        await t.test("Case 5: Farmer searches on 2 November 2026 - Listing 1 NOT returned, Listing 2 returned", async () => {
            const response = await fetch(`${baseUrl}/api/machinery?radius=25&booking_date=2026-11-13`, {
                headers: { Authorization: `Bearer ${farmerToken}` }
            });
            assert.equal(response.status, 200);
            const results = await response.json();
            const ids = results.map(r => r.id);
            assert.ok(!ids.includes(machine1Id), "Listing 1 (31 Oct-1 Nov) MUST NOT be available on 2 Nov");
            assert.ok(ids.includes(machine2Id), "Listing 2 (1-5 Nov) MUST be available on 2 Nov");
        });

        await t.test("Case 6: Farmer searches on 5 November 2026 - Listing 2 returned", async () => {
            const response = await fetch(`${baseUrl}/api/machinery?radius=25&booking_date=2026-11-16`, {
                headers: { Authorization: `Bearer ${farmerToken}` }
            });
            assert.equal(response.status, 200);
            const results = await response.json();
            const ids = results.map(r => r.id);
            assert.ok(ids.includes(machine2Id), "Listing 2 (1-5 Nov) MUST be available on 5 Nov (inclusive end date)");
        });

        await t.test("Case 7: Farmer searches on 6 November 2026 - Neither listing returned", async () => {
            const response = await fetch(`${baseUrl}/api/machinery?radius=25&booking_date=2026-11-17`, {
                headers: { Authorization: `Bearer ${farmerToken}` }
            });
            assert.equal(response.status, 200);
            const results = await response.json();
            const ids = results.map(r => r.id);
            assert.ok(!ids.includes(machine1Id), "Listing 1 must not be available on 6 Nov");
            assert.ok(!ids.includes(machine2Id), "Listing 2 must not be available on 6 Nov");
        });

        await t.test("Case 8: Booking outside availability (2 Nov for Listing 1) is rejected", async () => {
            const response = await fetch(`${baseUrl}/api/bookings`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${farmerToken}`
                },
                body: JSON.stringify({
                    machinery_id: machine1Id,
                    booking_date: "2026-11-13",
                    start_time: "09:00",
                    end_time: "17:00"
                })
            });
            assert.equal(response.status, 409);
            const body = await response.json();
            assert.ok(body.message.includes("outside the owner's listed availability"));
        });

        await t.test("Case 9: Booking within availability (1 Nov for Listing 1) succeeds", async () => {
            const response = await fetch(`${baseUrl}/api/bookings`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${farmerToken}`
                },
                body: JSON.stringify({
                    machinery_id: machine1Id,
                    booking_date: "2026-11-12",
                    start_time: "09:00",
                    end_time: "17:00"
                })
            });
            assert.equal(response.status, 201);
            const body = await response.json();
            assert.equal(body.booking.status, "pending");
            assert.equal(body.booking.booking_date, "2026-11-12");
        });
    });
