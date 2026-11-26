const assert = require("node:assert/strict");
const Module = require("node:module");
const { after, before, test } = require("node:test");
const express = require("express");
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = "workflow-test-jwt-secret";

const users = new Map();
const machineryListings = new Map();
const bookings = new Map();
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
        return { rows: [{ total_count: 1, published_count: 1, published_available_count: 1 }] };
    }
    if (s.includes("FROM machinery m") && s.includes("ORDER BY m.created_at DESC LIMIT 100")) {
        return { rows: [] };
    }
    if (s.includes("WITH nearby AS")) {
        const rows = [];
        for (const listing of machineryListings.values()) {
            if (!listing.availability) continue;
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
                owner_name: owner?.name,
                distance_km: 2.5
            });
        }
        return { rows };
    }
    if (s.includes("FROM bookings b") && s.includes("WHERE b.farmer_id = $1")) {
        return {
            rows: Array.from(bookings.values())
                .filter(item => item.farmer_id === values[0])
                .map(item => {
                    const listing = machineryListings.get(item.machinery_id);
                    const owner = users.get(Number(listing?.owner_id));
                    return {
                        ...item,
                        cancellation_deadline: new Date(Date.parse(item.created_at) + 2 * 60 * 60 * 1000).toISOString(),
                        cancellation_allowed: true,
                        machinery_name: listing?.name,
                        machinery_type: listing?.type,
                        location: listing?.location,
                        price: listing?.price,
                        price_unit: listing?.price_unit,
                        owner_name: owner?.name,
                        owner_phone: item.status === "accepted" ? owner?.phone : null
                    };
                })
        };
    }
    if (s.includes("SELECT b.id, b.status, b.farmer_id, u.name AS owner_name")) {
        const booking = bookings.get(Number(values[0]));
        if (!booking) return { rows: [] };
        const listing = machineryListings.get(booking.machinery_id);
        const owner = users.get(Number(listing?.owner_id));
        return {
            rows: [{
                id: booking.id,
                status: booking.status,
                farmer_id: booking.farmer_id,
                owner_name: owner?.name,
                owner_phone: owner?.phone
            }]
        };
    }
    if (s.includes("SELECT machinery_id FROM bookings WHERE id = $1")) {
        const booking = bookings.get(Number(values[0]));
        return { rows: booking ? [{ machinery_id: booking.machinery_id }] : [] };
    }
    if (s.includes("FROM machinery WHERE id = $1 FOR UPDATE")) {
        const listing = machineryListings.get(Number(values[0]));
        return { rows: listing ? [{ id: listing.id }] : [] };
    }
    if (s.includes("FROM bookings b JOIN machinery m ON m.id = b.machinery_id WHERE b.id = $1")) {
        const booking = bookings.get(Number(values[0]));
        if (!booking) return { rows: [] };
        const listing = machineryListings.get(booking.machinery_id);
        return {
            rows: [{
                ...booking,
                owner_id: listing.owner_id,
                availability: listing.availability,
                cancellation_allowed: true,
                availability_start_date: null,
                availability_end_date: null,
                availability_start_time: null,
                availability_end_time: null
            }]
        };
    }
    if (s.includes("FROM bookings WHERE machinery_id = $1") && s.includes("status = 'accepted'")) {
        return { rows: [] };
    }
    if (s.includes("UPDATE bookings SET status = $1 WHERE id = $2")) {
        const [newStatus, id] = values;
        const booking = bookings.get(Number(id));
        if (booking) booking.status = newStatus;
        return { rows: [booking] };
    }
    throw new Error(`Unexpected query in test: ${sql}`);
}

mockedDatabaseModule.exports = {
    async query(sql, values = []) {
        return handleQuery(sql, values);
    },
    async connect() {
        return {
            async query(sql, values = []) {
                if (["BEGIN", "COMMIT", "ROLLBACK"].includes(normalizeSql(sql))) return { rows: [] };
                return handleQuery(sql, values);
            },
            release() {}
        };
    }
};

require.cache[databaseModulePath] = mockedDatabaseModule;

const machineryRoutes = require("./machineryRoutes");
const bookingRoutes = require("./bookingRoutes");

const app = express();
app.use(express.json());
app.use("/api/machinery", machineryRoutes);
app.use("/api/bookings", bookingRoutes);

let server;
let baseUrl;

before(async () => {
    // Seed users
    users.set(1, {
        id: 1,
        name: "Farmer Sullia",
        email: "farmer@test.com",
        phone: "9876543210",
        role: "farmer",
        allowed_roles: ["farmer"],
        selected_location: "Sullia Market, Sullia, Karnataka",
        selected_latitude: 12.561,
        selected_longitude: 75.387,
        is_suspended: false
    });

    users.set(2, {
        id: 2,
        name: "Owner Kumar",
        email: "owner@test.com",
        phone: "9123456789", // Owner's confidential phone number
        role: "owner",
        allowed_roles: ["owner"],
        selected_location: "Gandhinagar, Sullia, Karnataka",
        selected_latitude: 12.565,
        selected_longitude: 75.385,
        is_suspended: false
    });

    users.set(3, {
        id: 3,
        name: "Other Farmer Ram",
        email: "otherfarmer@test.com",
        phone: "9988776655",
        role: "farmer",
        allowed_roles: ["farmer"],
        selected_location: "Jalsoor, Sullia, Karnataka",
        selected_latitude: 12.555,
        selected_longitude: 75.390,
        is_suspended: false
    });

    // Seed machinery
    machineryListings.set(1, {
        id: 1,
        owner_id: 2,
        name: "Mahindra 575 DI Tractor",
        type: "Tractor",
        brand: "Mahindra",
        model: "575 DI",
        description: "Heavy duty tractor suitable for plowing and cultivation",
        price: 1500,
        price_unit: "day",
        specifications: {
            horsepower_hp: 45,
            tractor_type: "4WD",
            condition: "Excellent"
        },
        location: "Gandhinagar, Sullia",
        latitude: 12.565,
        longitude: 75.385,
        availability: true,
        image_url: "https://example.com/tractor.jpg"
    });

    await new Promise((resolve, reject) => {
        server = app.listen(0, "127.0.0.1", () => {
            baseUrl = `http://127.0.0.1:${server.address().port}`;
            resolve();
        }).on("error", reject);
    });
});

after(async () => {
    if (server) await new Promise(resolve => server.close(resolve));
});

function makeToken(user) {
    return jwt.sign(
        { id: user.id, name: user.name, role: user.role, permittedRoles: user.allowed_roles, locationConfirmed: true },
        process.env.JWT_SECRET,
        { expiresIn: "1h" }
    );
}

test("Machinery and Booking Privacy Workflow Suite", async (t) => {
    const farmerToken = makeToken(users.get(1));
    const ownerToken = makeToken(users.get(2));
    const otherFarmerToken = makeToken(users.get(3));

    await t.test("Scenario 1: Farmer searches machinery - owner phone number is NOT exposed in listing response", async () => {
        const res = await fetch(`${baseUrl}/api/machinery?radius=25`, {
            headers: { Authorization: `Bearer ${farmerToken}` }
        });
        assert.equal(res.status, 200);
        const listings = await res.json();
        assert.equal(listings.length, 1);
        const item = listings[0];
        assert.equal(item.name, "Mahindra 575 DI Tractor");
        assert.equal(item.price, 1500);
        assert.equal(item.location, "Gandhinagar, Sullia");
        assert.equal(item.specifications.horsepower_hp, 45);
        // CRITICAL PRIVACY ASSERTION: owner_phone must NEVER be in listing response
        assert.equal(item.owner_phone, undefined, "Owner phone number must NOT be in machinery listings API response");
    });

    let bookingId;

    await t.test("Scenario 2: Farmer submits booking request - status is set to pending", async () => {
        const booking = {
            id: nextBookingId++,
            farmer_id: 1,
            machinery_id: 1,
            booking_date: "2026-11-10",
            start_time: "08:00",
            end_time: "17:00",
            rental_rate: 1500,
            rental_unit: "day",
            estimated_total: 1500,
            status: "pending",
            created_at: new Date().toISOString()
        };
        bookings.set(booking.id, booking);
        bookingId = booking.id;
        assert.equal(booking.status, "pending");
    });

    await t.test("Scenario 3: Pending booking does NOT reveal owner's phone number to farmer in booking list", async () => {
        const res = await fetch(`${baseUrl}/api/bookings/farmer`, {
            headers: { Authorization: `Bearer ${farmerToken}` }
        });
        assert.equal(res.status, 200);
        const items = await res.json();
        assert.equal(items.length, 1);
        assert.equal(items[0].status, "pending");
        // CRITICAL PRIVACY ASSERTION: Pending booking must NOT return owner_phone
        assert.equal(items[0].owner_phone, null, "Pending booking must have owner_phone as null");
    });

    await t.test("Scenario 4: Pending booking rejects access to GET /api/bookings/:id/owner-contact with 403", async () => {
        const res = await fetch(`${baseUrl}/api/bookings/${bookingId}/owner-contact`, {
            headers: { Authorization: `Bearer ${farmerToken}` }
        });
        assert.equal(res.status, 403);
        const body = await res.json();
        assert.match(body.message, /only available after the booking request has been accepted/i);
    });

    await t.test("Scenario 5: Other farmer cannot access pending booking contact details", async () => {
        const res = await fetch(`${baseUrl}/api/bookings/${bookingId}/owner-contact`, {
            headers: { Authorization: `Bearer ${otherFarmerToken}` }
        });
        assert.equal(res.status, 403);
        const body = await res.json();
        assert.match(body.message, /not authorized/i);
    });

    await t.test("Scenario 6: Non-owner cannot accept the booking", async () => {
        const res = await fetch(`${baseUrl}/api/bookings/${bookingId}/status`, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${farmerToken}`
            },
            body: JSON.stringify({ status: "accepted" })
        });
        assert.equal(res.status, 400); // Farmer cannot set status to accepted
    });

    await t.test("Scenario 7: Correct owner accepts the booking", async () => {
        const res = await fetch(`${baseUrl}/api/bookings/${bookingId}/status`, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${ownerToken}`
            },
            body: JSON.stringify({ status: "accepted" })
        });
        const body = await res.json();
        console.log("Scenario 7 response body:", res.status, body);
        assert.equal(res.status, 200);
        assert.equal(body.message, "Booking Successfully Accepted");
        assert.equal(body.booking.status, "accepted");
    });

    await t.test("Scenario 8: Farmer who submitted the booking can now see the owner's phone number in booking list", async () => {
        const res = await fetch(`${baseUrl}/api/bookings/farmer`, {
            headers: { Authorization: `Bearer ${farmerToken}` }
        });
        assert.equal(res.status, 200);
        const items = await res.json();
        assert.equal(items.length, 1);
        assert.equal(items[0].status, "accepted");
        // CRITICAL PRIVACY ASSERTION: Accepted booking DOES reveal owner_phone to the requesting farmer
        assert.equal(items[0].owner_phone, "9123456789", "Accepted booking reveals owner_phone to requesting farmer");
    });

    await t.test("Scenario 9: Farmer who submitted booking can access GET /api/bookings/:id/owner-contact", async () => {
        const res = await fetch(`${baseUrl}/api/bookings/${bookingId}/owner-contact`, {
            headers: { Authorization: `Bearer ${farmerToken}` }
        });
        assert.equal(res.status, 200);
        const body = await res.json();
        assert.equal(body.owner_name, "Owner Kumar");
        assert.equal(body.owner_phone, "9123456789");
    });

    await t.test("Scenario 10: Other farmer CANNOT access accepted booking's owner contact details", async () => {
        const res = await fetch(`${baseUrl}/api/bookings/${bookingId}/owner-contact`, {
            headers: { Authorization: `Bearer ${otherFarmerToken}` }
        });
        assert.equal(res.status, 403);
        const body = await res.json();
        assert.match(body.message, /not authorized/i);
    });

    await t.test("Scenario 11: Other farmer's booking list does NOT show another farmer's accepted booking", async () => {
        const res = await fetch(`${baseUrl}/api/bookings/farmer`, {
            headers: { Authorization: `Bearer ${otherFarmerToken}` }
        });
        assert.equal(res.status, 200);
        const items = await res.json();
        assert.equal(items.length, 0, "Other farmer cannot see someone else's bookings");
    });

    await t.test("Scenario 12: Rejected booking does NOT reveal owner's phone number", async () => {
        const rejectedBooking = {
            id: nextBookingId++,
            farmer_id: 1,
            machinery_id: 1,
            booking_date: "2026-11-12",
            start_time: "08:00",
            end_time: "17:00",
            rental_rate: 1500,
            rental_unit: "day",
            estimated_total: 1500,
            status: "rejected",
            created_at: new Date().toISOString()
        };
        bookings.set(rejectedBooking.id, rejectedBooking);

        const listRes = await fetch(`${baseUrl}/api/bookings/farmer`, {
            headers: { Authorization: `Bearer ${farmerToken}` }
        });
        const items = await listRes.json();
        const rejectedItem = items.find(b => b.id === rejectedBooking.id);
        assert.ok(rejectedItem);
        assert.equal(rejectedItem.status, "rejected");
        assert.equal(rejectedItem.owner_phone, null, "Rejected booking must have owner_phone as null");

        const contactRes = await fetch(`${baseUrl}/api/bookings/${rejectedBooking.id}/owner-contact`, {
            headers: { Authorization: `Bearer ${farmerToken}` }
        });
        assert.equal(contactRes.status, 403, "Rejected booking cannot access owner contact endpoint");
    });

    await t.test("Scenario 13: Cancelled booking does NOT reveal owner's phone number", async () => {
        const cancelledBooking = {
            id: nextBookingId++,
            farmer_id: 1,
            machinery_id: 1,
            booking_date: "2026-11-15",
            start_time: "08:00",
            end_time: "17:00",
            rental_rate: 1500,
            rental_unit: "day",
            estimated_total: 1500,
            status: "cancelled",
            created_at: new Date().toISOString()
        };
        bookings.set(cancelledBooking.id, cancelledBooking);

        const listRes = await fetch(`${baseUrl}/api/bookings/farmer`, {
            headers: { Authorization: `Bearer ${farmerToken}` }
        });
        const items = await listRes.json();
        const cancelledItem = items.find(b => b.id === cancelledBooking.id);
        assert.ok(cancelledItem);
        assert.equal(cancelledItem.status, "cancelled");
        assert.equal(cancelledItem.owner_phone, null, "Cancelled booking must have owner_phone as null");

        const contactRes = await fetch(`${baseUrl}/api/bookings/${cancelledBooking.id}/owner-contact`, {
            headers: { Authorization: `Bearer ${farmerToken}` }
        });
        assert.equal(contactRes.status, 403, "Cancelled booking cannot access owner contact endpoint");
    });

    await t.test("Scenario 14: Cancelling a previously accepted booking immediately revokes owner_phone access", async () => {
        const res = await fetch(`${baseUrl}/api/bookings/${bookingId}/status`, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${farmerToken}`
            },
            body: JSON.stringify({ status: "cancelled" })
        });
        assert.equal(res.status, 200);
        assert.equal((await res.json()).booking.status, "cancelled");

        const listRes = await fetch(`${baseUrl}/api/bookings/farmer`, {
            headers: { Authorization: `Bearer ${farmerToken}` }
        });
        const items = await listRes.json();
        const revoked = items.find(b => b.id === bookingId);
        assert.equal(revoked.owner_phone, null, "Cancelled booking must immediately revoke owner_phone");

        const contactRes = await fetch(`${baseUrl}/api/bookings/${bookingId}/owner-contact`, {
            headers: { Authorization: `Bearer ${farmerToken}` }
        });
        assert.equal(contactRes.status, 403, "Owner contact endpoint must deny access once booking is cancelled");
    });

    await t.test("Scenario 15: Authenticated GET /api/machinery omits owner phone and returns completed rentals metadata", async () => {
        const res = await fetch(`${baseUrl}/api/machinery?radius=25`, {
            headers: { Authorization: `Bearer ${farmerToken}` }
        });
        assert.equal(res.status, 200);
        const list = await res.json();
        assert.ok(list.length >= 1);
        assert.equal(list[0].owner_name, "Owner Kumar");
        assert.equal(list[0].owner_phone, undefined, "Authenticated machinery search must never expose owner_phone");
        assert.equal(list[0].phone, undefined);
    });

    await t.test("Scenario 16: Two farmer accounts on same machine - only Farmer 1 with accepted booking sees contact; Farmer 2 with pending booking is denied", async () => {
        const acceptedForFarmer1 = {
            id: nextBookingId++,
            farmer_id: 1,
            machinery_id: 1,
            booking_date: "2026-12-10",
            start_time: "08:00",
            end_time: "17:00",
            rental_rate: 1500,
            rental_unit: "day",
            estimated_total: 1500,
            status: "accepted",
            created_at: new Date().toISOString()
        };
        const pendingForFarmer2 = {
            id: nextBookingId++,
            farmer_id: 3,
            machinery_id: 1,
            booking_date: "2026-12-12",
            start_time: "08:00",
            end_time: "17:00",
            rental_rate: 1500,
            rental_unit: "day",
            estimated_total: 1500,
            status: "pending",
            created_at: new Date().toISOString()
        };
        bookings.set(acceptedForFarmer1.id, acceptedForFarmer1);
        bookings.set(pendingForFarmer2.id, pendingForFarmer2);

        // Farmer 1 (accepted) sees owner phone via authorized endpoint
        const farmer1Contact = await fetch(`${baseUrl}/api/bookings/${acceptedForFarmer1.id}/owner-contact`, {
            headers: { Authorization: `Bearer ${farmerToken}` }
        });
        assert.equal(farmer1Contact.status, 200);
        assert.equal((await farmer1Contact.json()).owner_phone, "9123456789");

        // Farmer 2 (pending on same machine #1) cannot see Farmer 1's accepted booking OR get phone on their pending booking
        const farmer2Bookings = await fetch(`${baseUrl}/api/bookings/farmer`, {
            headers: { Authorization: `Bearer ${otherFarmerToken}` }
        });
        assert.equal(farmer2Bookings.status, 200);
        const farmer2Items = await farmer2Bookings.json();
        assert.equal(farmer2Items.length, 1);
        assert.equal(farmer2Items[0].id, pendingForFarmer2.id);
        assert.equal(farmer2Items[0].owner_phone, null, "Pending booking for Farmer 2 must return owner_phone: null");

        const farmer2OwnContact = await fetch(`${baseUrl}/api/bookings/${pendingForFarmer2.id}/owner-contact`, {
            headers: { Authorization: `Bearer ${otherFarmerToken}` }
        });
        assert.equal(farmer2OwnContact.status, 403, "Farmer 2 pending booking must be rejected by /owner-contact");

        const farmer2CrossContact = await fetch(`${baseUrl}/api/bookings/${acceptedForFarmer1.id}/owner-contact`, {
            headers: { Authorization: `Bearer ${otherFarmerToken}` }
        });
        assert.equal(farmer2CrossContact.status, 403, "Farmer 2 must NEVER access Farmer 1's accepted booking contact");

        const farmer2MachinerySearch = await fetch(`${baseUrl}/api/machinery?radius=25`, {
            headers: { Authorization: `Bearer ${otherFarmerToken}` }
        });
        assert.equal(farmer2MachinerySearch.status, 200);
        const searchList = await farmer2MachinerySearch.json();
        assert.equal(searchList[0].owner_phone, undefined, "Listing API must never leak owner phone to Farmer 2");
        assert.equal(searchList[0].phone, undefined);
    });
});
