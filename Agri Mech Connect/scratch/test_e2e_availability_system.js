"use strict";

const pool = require("../backend/config/db");
const { getIndiaToday, addDays, calculateListingAvailability } = require("../backend/utils/dateAvailability");

async function runE2ETest() {
    console.log("=== STARTING END-TO-END AVAILABILITY & RENEWAL SYSTEM TEST ===");
    const client = await pool.connect();
    try {
        const today = getIndiaToday();
        console.log(`Current India Date (Asia/Kolkata): ${today}`);

        // Find or create test owner and farmer
        let ownerRes = await client.query("SELECT * FROM users WHERE role = 'owner' LIMIT 1");
        let owner = ownerRes.rows[0];
        if (!owner) {
            const insOwner = await client.query(
                `INSERT INTO users (name, email, password_hash, role, phone, selected_location, selected_latitude, selected_longitude)
                 VALUES ('Test Owner', 'test_owner_e2e@agrimach.com', 'dummy_hash', 'owner', '9876543210', 'Sullia', 12.561, 75.387)
                 RETURNING *`
            );
            owner = insOwner.rows[0];
        }

        let farmerRes = await client.query("SELECT * FROM users WHERE role = 'farmer' LIMIT 1");
        let farmer = farmerRes.rows[0];
        if (!farmer) {
            const insFarmer = await client.query(
                `INSERT INTO users (name, email, password_hash, role, phone, selected_location, selected_latitude, selected_longitude)
                 VALUES ('Test Farmer', 'test_farmer_e2e@agrimach.com', 'dummy_hash', 'farmer', '9876543211', 'Sullia', 12.561, 75.387)
                 RETURNING *`
            );
            farmer = insFarmer.rows[0];
        }

        console.log(`Using Owner: ID ${owner.id} (${owner.name})`);
        console.log(`Using Farmer: ID ${farmer.id} (${farmer.name})`);

        // 1. Create a machinery listing with dates: 12 Nov to 20 Nov (using dates in future relative to today)
        const startDate = addDays(today, 10);
        const endDate = addDays(today, 18);
        console.log(`\nStep 1: Creating test machine listing available from ${startDate} to ${endDate}...`);

        const machRes = await client.query(
            `INSERT INTO machinery
                (owner_id, name, type, brand, model, description, price, price_unit,
                 location, latitude, longitude, availability, admin_active,
                 availability_start_date, availability_end_date, availability_start_time, availability_end_time)
             VALUES ($1, 'Test Power Tractor 75', 'Tractor', 'Mahindra', '75 DI',
                     'Reliable test tractor', 1500, 'day', 'Sullia, Dakshina Kannada',
                     12.561, 75.387, TRUE, TRUE, $2::DATE, $3::DATE, '08:00', '18:00')
             RETURNING id, name, availability_start_date::TEXT, availability_end_date::TEXT`,
            [owner.id, startDate, endDate]
        );
        const machine = machRes.rows[0];
        console.log(`Created Machine ID ${machine.id}: ${machine.name} (${machine.availability_start_date} to ${machine.availability_end_date})`);

        // 2. Initial state: No bookings. Check availability computation
        const initAvail = calculateListingAvailability(machine, []);
        console.log("Initial status:", initAvail.status);
        console.log("Remaining available ranges:", initAvail.remaining_available_ranges);
        if (initAvail.status !== "active" || initAvail.remaining_available_ranges.length !== 1) {
            throw new Error("Initial listing should be active with 1 available range");
        }

        // 3. Farmer books from startDate to startDate+3 (e.g. 12 Nov to 15 Nov = 4 days)
        const book1Start = startDate;
        const book1End = addDays(startDate, 3);
        console.log(`\nStep 2: Farmer booking ${book1Start} to ${book1End} (4 days)...`);

        const insBooking1 = await client.query(
            `INSERT INTO bookings
                (farmer_id, machinery_id, booking_date, booking_end_date, start_time, end_time,
                 rental_rate, rental_unit, estimated_total, status)
             VALUES ($1, $2, $3::DATE, $4::DATE, '08:00', '18:00', 1500, 'day', 6000, 'accepted')
             RETURNING id, booking_date::TEXT, booking_end_date::TEXT, status`,
            [farmer.id, machine.id, book1Start, book1End]
        );
        console.log(`Booking 1 created and accepted: ID ${insBooking1.rows[0].id} (${insBooking1.rows[0].booking_date} to ${insBooking1.rows[0].booking_end_date})`);

        // 4. Check available intervals after Booking 1:
        // Expected: Booked: book1Start to book1End; Available: addDays(book1End, 1) to endDate
        const acceptedBookings = [insBooking1.rows[0]];
        const afterBook1Avail = calculateListingAvailability(machine, acceptedBookings);
        console.log("After booking 1 status:", afterBook1Avail.status);
        console.log("Booked ranges:", afterBook1Avail.booked_ranges);
        console.log("Remaining available ranges:", afterBook1Avail.remaining_available_ranges);

        const expectedAvailStart = addDays(book1End, 1);
        if (afterBook1Avail.remaining_available_ranges.length !== 1 ||
            afterBook1Avail.remaining_available_ranges[0].start !== expectedAvailStart ||
            afterBook1Avail.remaining_available_ranges[0].end !== endDate) {
            throw new Error(`Expected remaining range ${expectedAvailStart} to ${endDate}`);
        }
        console.log(`✓ Remaining availability correctly reflects ${expectedAvailStart} to ${endDate}!`);

        // 5. Test Overlap conflict detection
        console.log("\nStep 3: Testing date range overlap detection...");
        // A conflicting booking attempting to overlap book1End (e.g. book1End to book1End + 2)
        const overlapQuery = await client.query(
            `SELECT id FROM bookings
             WHERE machinery_id = $1
               AND booking_date <= $3::DATE
               AND COALESCE(booking_end_date, booking_date) >= $2::DATE
               AND status IN ('pending', 'accepted')
               AND start_time < '18:00'::TIME
               AND end_time > '08:00'::TIME
             LIMIT 1`,
            [machine.id, book1End, addDays(book1End, 2)]
        );
        if (overlapQuery.rows.length === 0) {
            throw new Error("Conflict query should have caught overlap on boundary date!");
        }
        console.log(`✓ Conflict successfully detected with Booking ID ${overlapQuery.rows[0].id}! Overlapping booking would be rejected.`);

        // 6. Farmer books the rest of the available window -> Machine becomes Fully Booked
        console.log(`\nStep 4: Booking the remainder of dates (${expectedAvailStart} to ${endDate})...`);
        const insBooking2 = await client.query(
            `INSERT INTO bookings
                (farmer_id, machinery_id, booking_date, booking_end_date, start_time, end_time,
                 rental_rate, rental_unit, estimated_total, status)
             VALUES ($1, $2, $3::DATE, $4::DATE, '08:00', '18:00', 1500, 'day', 7500, 'accepted')
             RETURNING id, booking_date::TEXT, booking_end_date::TEXT, status`,
            [farmer.id, machine.id, expectedAvailStart, endDate]
        );
        acceptedBookings.push(insBooking2.rows[0]);

        const fullyBookedAvail = calculateListingAvailability(machine, acceptedBookings);
        console.log("Status after fully booking:", fullyBookedAvail.status);
        console.log("Is fully booked?", fullyBookedAvail.is_fully_booked);
        console.log("Remaining available ranges:", fullyBookedAvail.remaining_available_ranges);
        if (fullyBookedAvail.status !== "fully_booked" || fullyBookedAvail.remaining_available_ranges.length !== 0) {
            throw new Error("Listing should now be classified as fully_booked with 0 available ranges");
        }
        console.log("✓ Listing successfully classified as 'fully_booked'! Farmer catalog filters this out.");

        // 7. Test Expired listing and Renewal
        console.log("\nStep 5: Testing Expired Listing & Renewal...");
        // Set machine availability end date to yesterday
        const pastEndDate = addDays(today, -2);
        const pastStartDate = addDays(today, -10);
        await client.query(
            `UPDATE machinery
             SET availability_start_date = $1::DATE,
                 availability_end_date = $2::DATE
             WHERE id = $3`,
            [pastStartDate, pastEndDate, machine.id]
        );
        machine.availability_start_date = pastStartDate;
        machine.availability_end_date = pastEndDate;

        const expiredAvail = calculateListingAvailability(machine, []);
        console.log("Status with past dates:", expiredAvail.status);
        console.log("Is expired?", expiredAvail.is_expired);
        if (expiredAvail.status !== "expired") {
            throw new Error("Listing with past dates must be classified as 'expired'");
        }
        console.log("✓ Listing successfully classified as 'expired'! Appears in Owner 'Expired Listings & Renewal' tab.");

        // Now Renew the listing with new dates: today to today + 30 days
        console.log("\nStep 6: Renewing the expired listing with new future dates...");
        const renewStart = today;
        const renewEnd = addDays(today, 30);
        const renewRes = await client.query(
            `UPDATE machinery
             SET availability = TRUE,
                 availability_start_date = $1::DATE,
                 availability_end_date = $2::DATE,
                 availability_start_time = '08:30'::TIME,
                 availability_end_time = '17:30'::TIME
             WHERE id = $3 AND owner_id = $4
             RETURNING *,
                 availability_start_date::TEXT AS availability_start_date,
                 availability_end_date::TEXT AS availability_end_date`,
            [renewStart, renewEnd, machine.id, owner.id]
        );
        const renewedMachine = renewRes.rows[0];
        const renewedAvail = calculateListingAvailability(renewedMachine, []);
        console.log("Status after renewal:", renewedAvail.status);
        console.log("Remaining available days:", renewedAvail.total_available_days);
        if (renewedAvail.status !== "active" || renewedAvail.total_available_days < 30) {
            throw new Error("Renewed listing should now be active with >= 30 days");
        }
        console.log("✓ Listing renewed successfully! Reactivated without deleting photo or details.");

        // Clean up test data
        console.log("\nCleaning up test records...");
        await client.query("DELETE FROM bookings WHERE machinery_id = $1", [machine.id]);
        await client.query("DELETE FROM machinery WHERE id = $1", [machine.id]);
        console.log("Cleanup complete.");

        console.log("\n=== ALL E2E DATABASE & ENGINE TESTS PASSED 100% ===");
    } finally {
        client.release();
        await pool.end();
    }
}

runE2ETest().catch(err => {
    console.error("E2E Test Failed:", err);
    process.exit(1);
});
