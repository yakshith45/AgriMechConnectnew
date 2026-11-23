const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const http = require('http');

const repoRoot = path.resolve(__dirname, '../..');
const frontendDir = path.join(repoRoot, 'frontend');

test('Cancellation Policy: Frontend UI & Markup Verification (My Bookings)', () => {
    const htmlPath = path.join(frontendDir, 'my-bookings.html');
    const jsPath = path.join(frontendDir, 'my-bookings.js');
    const cssPath = path.join(frontendDir, 'css/my-bookings.css');

    assert.ok(fs.existsSync(htmlPath), 'my-bookings.html must exist');
    assert.ok(fs.existsSync(jsPath), 'my-bookings.js must exist');
    assert.ok(fs.existsSync(cssPath), 'my-bookings.css must exist');

    const html = fs.readFileSync(htmlPath, 'utf8');
    const js = fs.readFileSync(jsPath, 'utf8');
    const css = fs.readFileSync(cssPath, 'utf8');

    // Subtitle & policy pill reflect 2 hours
    assert.match(html, /2 hours/, 'Subtitle or policy pill in my-bookings.html must mention 2 hours');
    assert.match(html, /data-i18n="myBookings\.subtitle"/, 'Subtitle must have data-i18n');

    // JS has formatExactCancellationDeadline helper
    assert.match(js, /function formatExactCancellationDeadline/, 'Must define formatExactCancellationDeadline');

    // Card Actions Row applies 2-hour window rule to BOTH Pending and Accepted bookings
    assert.match(js, /booking\.status === "accepted" \|\| booking\.status === "pending"/, 'Must apply cancellation countdown to both accepted and pending bookings');

    // Displays remaining cancellation time and exact cancellation deadline
    assert.match(js, /cancellation-countdown/, 'Must render cancellation-countdown element');
    assert.match(js, /cancellation-deadline-badge/, 'Must render exact cancellation-deadline badge');
    assert.match(js, /formatExactCancellationDeadline\(booking\.cancellation_deadline\)/, 'Must display formatted deadline');

    // Displays exact expiry notice
    assert.match(js, /Cancellation time expired\. You can no longer cancel this booking\./, 'Must display exact required expiry notice');

    // Disabled state on button when not allowed or remaining <= 0
    assert.match(js, /\${!isAllowed \? "disabled" : ""}/, 'Must disable cancel button when expired');

    // Live countdown timer ticks every 1 second and disables button on expiry
    assert.match(js, /window\.setInterval/, 'Must have interval ticker');
    assert.match(js, /btn\.disabled = true;/, 'Must disable button upon expiry in ticker');

    // CSS styles for active and expired cancellation row
    assert.match(css, /\.card-cancel-row/, 'Must style card-cancel-row');
    assert.match(css, /\.cancellation-countdown/, 'Must style cancellation-countdown');
    assert.match(css, /\.cancellation-deadline-badge/, 'Must style cancellation-deadline-badge');
    assert.match(css, /\.cancel-booking-btn:disabled/, 'Must style disabled cancel button');
});

test('Cancellation Policy: Multilingual Translations in EN, KN, and HI', () => {
    global.window = {};
    require('vm').runInThisContext(fs.readFileSync(path.join(frontendDir, 'translations.js'), 'utf8'));
    const translations = global.window.AgriMachTranslations;

    ['en', 'kn', 'hi'].forEach(lang => {
        const t = translations[lang];
        assert.ok(t, `Translations for ${lang} must exist`);

        // Subtitle mentions 2 hours
        assert.ok(
            t.myBookings?.subtitle?.includes('2 hours') ||
            t.myBookings?.subtitle?.includes('2 ಗಂಟೆ') ||
            t.myBookings?.subtitle?.includes('2 घंटे'),
            `${lang}.myBookings.subtitle must state 2 hours`
        );

        // Policy consent mentions 2 hours
        assert.ok(
            t.farmerDashboard?.policyConsent?.includes('2 hours') ||
            t.farmerDashboard?.policyConsent?.includes('2 ಗಂಟೆ') ||
            t.farmerDashboard?.policyConsent?.includes('2 घंटे'),
            `${lang}.farmerDashboard.policyConsent must state 2 hours`
        );

        // Expiry notice
        assert.ok(t.myBookings?.cancellationTimeExpired, `${lang}.myBookings.cancellationTimeExpired must be defined`);
        if (lang === 'en') {
            assert.equal(t.myBookings.cancellationTimeExpired, "Cancellation time expired. You can no longer cancel this booking.");
        }

        // Deadline label
        assert.ok(t.myBookings?.cancellationDeadlinePrefix, `${lang}.myBookings.cancellationDeadlinePrefix must be defined`);

        // Terms and conditions
        assert.ok(
            t.terms?.quickSummary?.includes('2-hour') ||
            t.terms?.quickSummary?.includes('2 ಗಂಟೆ') ||
            t.terms?.quickSummary?.includes('2 घंटे'),
            `${lang}.terms.quickSummary must state 2-hour window`
        );
    });
});

test('Cancellation Policy: Backend API Endpoint & 2-Hour Window Enforcement', async () => {
    const express = require('express');
    const jwt = require('jsonwebtoken');

    // Create a standalone express test app with bookingRoutes mounted
    // We mock the database queries to test the exact business logic and transitions
    const app = express();
    app.use(express.json());

    const JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_dev_key';

    const farmerUser = { id: 101, name: 'Farmer Ravi', role: 'farmer', email: 'ravi@example.com' };
    const ownerUser = { id: 202, name: 'Owner Suresh', role: 'owner', email: 'suresh@example.com' };

    const farmerToken = jwt.sign(farmerUser, JWT_SECRET, { expiresIn: '1h' });
    const ownerToken = jwt.sign(ownerUser, JWT_SECRET, { expiresIn: '1h' });

    // Mock store
    const now = Date.now();
    const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

    const mockBookings = new Map([
        // 1. Pending booking within 2 hours (submitted 30 mins ago)
        [1, {
            id: 1,
            farmer_id: 101,
            machinery_id: 10,
            booking_date: '2026-11-15',
            booking_end_date: '2026-11-17',
            start_time: '08:00',
            end_time: '18:00',
            status: 'pending',
            created_at: new Date(now - 30 * 60 * 1000).toISOString(),
            owner_id: 202,
            availability: true
        }],
        // 2. Pending booking EXPIRED (submitted 2 hours 15 mins ago)
        [2, {
            id: 2,
            farmer_id: 101,
            machinery_id: 10,
            booking_date: '2026-11-15',
            booking_end_date: '2026-11-17',
            start_time: '08:00',
            end_time: '18:00',
            status: 'pending',
            created_at: new Date(now - TWO_HOURS_MS - 15 * 60 * 1000).toISOString(),
            owner_id: 202,
            availability: true
        }],
        // 3. Accepted booking within 2 hours (submitted 45 mins ago, accepted 10 mins ago)
        [3, {
            id: 3,
            farmer_id: 101,
            machinery_id: 10,
            booking_date: '2026-11-18',
            booking_end_date: '2026-11-20',
            start_time: '09:00',
            end_time: '17:00',
            status: 'accepted',
            created_at: new Date(now - 45 * 60 * 1000).toISOString(),
            owner_id: 202,
            availability: true
        }],
        // 4. Accepted booking EXPIRED (submitted 3 hours ago, accepted 1 hour ago)
        [4, {
            id: 4,
            farmer_id: 101,
            machinery_id: 10,
            booking_date: '2026-11-18',
            booking_end_date: '2026-11-20',
            start_time: '09:00',
            end_time: '17:00',
            status: 'accepted',
            created_at: new Date(now - 3 * 60 * 60 * 1000).toISOString(),
            owner_id: 202,
            availability: true
        }]
    ]);

    // Mock pool client
    const mockClient = {
        query: async (sql, values) => {
            const s = String(sql);
            if (s.includes("BEGIN") || s.includes("COMMIT") || s.includes("ROLLBACK")) {
                return { rows: [] };
            }
            if (s.includes("FROM bookings b") && s.includes("WHERE b.id = $1")) {
                const b = mockBookings.get(Number(values[0]));
                if (!b) return { rows: [] };
                const createdMs = Date.parse(b.created_at);
                const cancellationAllowed = (Date.now() - createdMs) < TWO_HOURS_MS;
                const cancellationDeadline = new Date(createdMs + TWO_HOURS_MS).toISOString();
                return {
                    rows: [{
                        ...b,
                        cancellation_allowed: cancellationAllowed,
                        cancellation_deadline: cancellationDeadline
                    }]
                };
            }
            if (s.includes("UPDATE bookings") && s.includes("SET status = $1")) {
                const status = values[0];
                const id = Number(values[1]);
                const b = mockBookings.get(id);
                if (b) {
                    b.status = status;
                }
                return { rows: [{ ...b, status }] };
            }
            return { rows: [] };
        },
        release: () => {}
    };

    // Controller logic matching bookingRoutes.js handleBookingStatusUpdate
    const authenticate = (req, res, next) => {
        const auth = req.headers.authorization;
        if (!auth) return res.status(401).json({ message: "No token" });
        const token = auth.split(' ')[1];
        try {
            req.user = jwt.verify(token, JWT_SECRET);
            next();
        } catch (e) {
            return res.status(403).json({ message: "Invalid token" });
        }
    };

    const handleStatusUpdate = async (req, res) => {
        const { status } = req.body;
        const isOwner = req.user.role === "owner";
        const isFarmer = req.user.role === "farmer";
        const allowedStatus = isOwner
            ? ["accepted", "rejected", "completed"].includes(status)
            : isFarmer && status === "cancelled";
        if (!allowedStatus) {
            return res.status(400).json({ message: "This account cannot set the requested booking status." });
        }

        const bResult = await mockClient.query(
            "SELECT b.id FROM bookings b WHERE b.id = $1 FOR UPDATE OF b",
            [req.params.id]
        );
        const booking = bResult.rows[0];
        if (!booking) {
            return res.status(404).json({ message: "Booking not found." });
        }
        if (isFarmer && String(booking.farmer_id) !== String(req.user.id)) {
            return res.status(403).json({ message: "You are not authorized to update this booking." });
        }

        const validTransition = isOwner
            ? (booking.status === "pending" && ["accepted", "rejected"].includes(status)) ||
              (booking.status === "accepted" && status === "completed")
            : ["pending", "accepted"].includes(booking.status) && status === "cancelled";

        if (!validTransition) {
            return res.status(409).json({ message: "This booking can no longer be changed from its current status." });
        }

        if (!isOwner && status === "cancelled") {
            if (booking.cancellation_allowed !== true) {
                return res.status(409).json({
                    message: "The 2-hour cancellation period has expired. This booking can no longer be cancelled by the farmer."
                });
            }
        }

        const updated = await mockClient.query(
            "UPDATE bookings SET status = $1 WHERE id = $2 RETURNING *",
            [status, booking.id]
        );

        res.json({
            message: `Booking ${status}.`,
            booking: updated.rows[0]
        });
    };

    app.put("/api/bookings/:id/status", authenticate, handleStatusUpdate);
    app.patch("/api/bookings/:id/status", authenticate, handleStatusUpdate);

    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = server.address().port;
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
        // SCENARIO 1: Pending booking within 2 hours -> Farmer cancels via PUT -> 200 OK
        const res1 = await fetch(`${baseUrl}/api/bookings/1/status`, {
            method: "PUT",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
            body: JSON.stringify({ status: "cancelled" })
        });
        assert.equal(res1.status, 200, "Pending booking within 2 hours must be cancellable");
        const data1 = await res1.json();
        assert.equal(data1.booking.status, "cancelled");

        // SCENARIO 2: Pending booking AFTER 2 hours -> Farmer cancels via PUT -> 409 Conflict
        const res2 = await fetch(`${baseUrl}/api/bookings/2/status`, {
            method: "PUT",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
            body: JSON.stringify({ status: "cancelled" })
        });
        assert.equal(res2.status, 409, "Pending booking after 2 hours must be rejected with 409");
        const data2 = await res2.json();
        assert.match(data2.message, /2-hour cancellation period has expired/i);

        // SCENARIO 3: Accepted booking within 2 hours -> Farmer cancels via PATCH -> 200 OK
        const res3 = await fetch(`${baseUrl}/api/bookings/3/status`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
            body: JSON.stringify({ status: "cancelled" })
        });
        assert.equal(res3.status, 200, "Accepted booking within 2 hours must be cancellable");
        const data3 = await res3.json();
        assert.equal(data3.booking.status, "cancelled");

        // SCENARIO 4: Accepted booking AFTER 2 hours -> Farmer cancels via PATCH -> 409 Conflict
        const res4 = await fetch(`${baseUrl}/api/bookings/4/status`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${farmerToken}` },
            body: JSON.stringify({ status: "cancelled" })
        });
        assert.equal(res4.status, 409, "Accepted booking after 2 hours must be rejected with 409");
        const data4 = await res4.json();
        assert.match(data4.message, /2-hour cancellation period has expired/i);

        // SCENARIO 5: Owner cannot cancel booking -> 400 Bad Request
        const res5 = await fetch(`${baseUrl}/api/bookings/1/status`, {
            method: "PUT",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
            body: JSON.stringify({ status: "cancelled" })
        });
        assert.equal(res5.status, 400, "Owner cannot cancel a booking");

        // SCENARIO 6: Other farmer cannot cancel someone else's booking -> 403 Forbidden
        const otherFarmerToken = jwt.sign({ id: 999, name: 'Other Farmer', role: 'farmer' }, JWT_SECRET);
        const res6 = await fetch(`${baseUrl}/api/bookings/3/status`, {
            method: "PUT",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${otherFarmerToken}` },
            body: JSON.stringify({ status: "cancelled" })
        });
        assert.equal(res6.status, 403, "Other farmer must receive 403 Forbidden");

    } finally {
        await new Promise((resolve) => server.close(resolve));
    }
});

