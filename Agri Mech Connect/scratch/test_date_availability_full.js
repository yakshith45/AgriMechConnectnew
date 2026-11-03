"use strict";

const assert = require("assert");
const {
    getIndiaToday,
    addDays,
    daysBetweenInclusive,
    dateRangesOverlap,
    mergeBookedDateRanges,
    calculateListingAvailability
} = require("../backend/utils/dateAvailability");

console.log("=== RUNNING FULL DATE AVAILABILITY & RENEWAL SUITE ===");

// 1. India Today in Asia/Kolkata
const today = getIndiaToday();
console.log(`India Today (Asia/Kolkata): ${today}`);
assert(/^\d{4}-\d{2}-\d{2}$/.test(today), "Today must match YYYY-MM-DD");

// 2. Prompt scenario: Available 12 Nov to 20 Nov; Confirmed booking 12-15 Nov.
// Remaining available dates must be 16-20 Nov. Booked dates must be 12-15 Nov.
const scenario1Listing = {
    id: 101,
    name: "Mahindra 575 DI",
    availability: true,
    admin_active: true,
    availability_start_date: "2026-11-12",
    availability_end_date: "2026-11-20"
};
const scenario1Bookings = [
    {
        id: 1,
        booking_date: "2026-11-12",
        booking_end_date: "2026-11-15",
        status: "accepted"
    }
];

const res1 = calculateListingAvailability(scenario1Listing, scenario1Bookings, "2026-11-10");
console.log("\nScenario 1 Result (12-20 Nov with 12-15 Nov booked):", JSON.stringify(res1, null, 2));
assert.strictEqual(res1.status, "active", "Status should be active");
assert.strictEqual(res1.is_expired, false);
assert.strictEqual(res1.is_fully_booked, false);
assert.strictEqual(res1.booked_ranges.length, 1);
assert.strictEqual(res1.booked_ranges[0].start, "2026-11-12");
assert.strictEqual(res1.booked_ranges[0].end, "2026-11-15");
assert.strictEqual(res1.remaining_available_ranges.length, 1);
assert.strictEqual(res1.remaining_available_ranges[0].start, "2026-11-16");
assert.strictEqual(res1.remaining_available_ranges[0].end, "2026-11-20");
assert.strictEqual(res1.total_available_days, 5, "16 to 20 Nov is 5 inclusive days");

// 3. Fully Booked scenario
// If a second farmer books 16-20 Nov:
const scenario2Bookings = [
    {
        id: 1,
        booking_date: "2026-11-12",
        booking_end_date: "2026-11-15",
        status: "accepted"
    },
    {
        id: 2,
        booking_date: "2026-11-16",
        booking_end_date: "2026-11-20",
        status: "accepted"
    }
];
const res2 = calculateListingAvailability(scenario1Listing, scenario2Bookings, "2026-11-10");
console.log("\nScenario 2 Result (Fully Booked 12-20 Nov):", JSON.stringify(res2, null, 2));
assert.strictEqual(res2.status, "fully_booked");
assert.strictEqual(res2.is_fully_booked, true);
assert.strictEqual(res2.remaining_available_ranges.length, 0);
assert.strictEqual(res2.total_available_days, 0);

// 4. Middle Booking creates two disjoint remaining intervals
// Available 1-30 Nov, booked 10-15 Nov
const scenario3Listing = {
    id: 102,
    availability: true,
    admin_active: true,
    availability_start_date: "2026-11-01",
    availability_end_date: "2026-11-30"
};
const scenario3Bookings = [
    {
        id: 3,
        booking_date: "2026-11-10",
        booking_end_date: "2026-11-15",
        status: "accepted"
    }
];
const res3 = calculateListingAvailability(scenario3Listing, scenario3Bookings, "2026-11-01");
console.log("\nScenario 3 Result (Middle booking 10-15 Nov):", JSON.stringify(res3.remaining_available_ranges, null, 2));
assert.strictEqual(res3.remaining_available_ranges.length, 2);
assert.strictEqual(res3.remaining_available_ranges[0].start, "2026-11-01");
assert.strictEqual(res3.remaining_available_ranges[0].end, "2026-11-09");
assert.strictEqual(res3.remaining_available_ranges[1].start, "2026-11-16");
assert.strictEqual(res3.remaining_available_ranges[1].end, "2026-11-30");

// 5. Expired scenario
const scenario4Listing = {
    id: 103,
    availability: true,
    admin_active: true,
    availability_start_date: "2026-10-01",
    availability_end_date: "2026-10-25"
};
const res4 = calculateListingAvailability(scenario4Listing, [], "2026-11-02");
console.log("\nScenario 4 Result (Expired Listing):", JSON.stringify(res4, null, 2));
assert.strictEqual(res4.status, "expired");
assert.strictEqual(res4.is_expired, true);
assert.strictEqual(res4.total_available_days, 0);

// 6. Draft scenario
const scenario5Listing = {
    id: 104,
    availability: false,
    admin_active: true,
    availability_start_date: "2026-11-10",
    availability_end_date: "2026-11-30"
};
const res5 = calculateListingAvailability(scenario5Listing, [], "2026-11-02");
console.log("\nScenario 5 Result (Draft Listing):", JSON.stringify(res5, null, 2));
assert.strictEqual(res5.status, "draft");

// 7. Date overlap checking tests
assert.strictEqual(dateRangesOverlap("2026-11-12", "2026-11-15", "2026-11-15", "2026-11-18"), true, "Boundary day 15th is an overlap");
assert.strictEqual(dateRangesOverlap("2026-11-12", "2026-11-15", "2026-11-16", "2026-11-20"), false, "16-20 does not overlap 12-15");
assert.strictEqual(dateRangesOverlap("2026-11-10", "2026-11-20", "2026-11-12", "2026-11-15"), true, "Enclosed interval is an overlap");

// 8. Renewal transformation test
// An expired listing renewed with new dates becomes active
const renewedListing = {
    ...scenario4Listing,
    availability: true,
    availability_start_date: "2026-11-05",
    availability_end_date: "2026-11-30"
};
const resRenew = calculateListingAvailability(renewedListing, [], "2026-11-02");
console.log("\nRenewal Result:", JSON.stringify(resRenew, null, 2));
assert.strictEqual(resRenew.status, "active", "Renewed listing must be active");
assert.strictEqual(resRenew.is_expired, false);
assert.strictEqual(resRenew.total_available_days > 0, true);

console.log("\n=== ALL 8 AVAILABILITY & RENEWAL TESTS PASSED 100% ===");
