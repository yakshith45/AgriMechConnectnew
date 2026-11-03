const assert = require("node:assert/strict");
const {
    getIndiaToday,
    addDays,
    daysBetweenInclusive,
    dateRangesOverlap,
    mergeBookedDateRanges,
    calculateListingAvailability
} = require("../backend/utils/dateAvailability");

console.log("Testing Indian Timezone Today:", getIndiaToday());

// 1. daysBetweenInclusive
assert.equal(daysBetweenInclusive("2026-11-12", "2026-11-12"), 1);
assert.equal(daysBetweenInclusive("2026-11-12", "2026-11-15"), 4);
assert.equal(daysBetweenInclusive("2026-11-16", "2026-11-20"), 5);

// 2. dateRangesOverlap
assert.equal(dateRangesOverlap("2026-11-12", "2026-11-15", "2026-11-14", "2026-11-16"), true);
assert.equal(dateRangesOverlap("2026-11-12", "2026-11-15", "2026-11-16", "2026-11-20"), false);
assert.equal(dateRangesOverlap("2026-11-12", "2026-11-15", "2026-11-10", "2026-11-12"), true);
assert.equal(dateRangesOverlap("2026-11-12", "2026-11-15", "2026-11-09", "2026-11-11"), false);
assert.equal(dateRangesOverlap("2026-11-12", "2026-11-15", "2026-11-13", "2026-11-13"), true);

// 3. User Example Scenario:
// Listing: 12-20 Nov 2026
// Booking: 12-15 Nov 2026
const listing1 = {
    availability: true,
    admin_active: true,
    availability_start_date: "2026-11-12",
    availability_end_date: "2026-11-20"
};
const bookings1 = [
    { booking_date: "2026-11-12", booking_end_date: "2026-11-15", status: "accepted" }
];

const res1 = calculateListingAvailability(listing1, bookings1, "2026-11-01");
console.log("Scenario 1 Result:", JSON.stringify(res1, null, 2));

assert.equal(res1.status, "active");
assert.equal(res1.is_expired, false);
assert.equal(res1.is_fully_booked, false);
assert.deepEqual(res1.booked_ranges, [{ start: "2026-11-12", end: "2026-11-15" }]);
assert.deepEqual(res1.remaining_available_ranges, [{ start: "2026-11-16", end: "2026-11-20" }]);
assert.equal(res1.total_available_days, 5);

// 4. Scenario: Fully booked
const bookings2 = [
    { booking_date: "2026-11-12", booking_end_date: "2026-11-15", status: "accepted" },
    { booking_date: "2026-11-16", booking_end_date: "2026-11-20", status: "accepted" }
];
const res2 = calculateListingAvailability(listing1, bookings2, "2026-11-01");
assert.equal(res2.status, "fully_booked");
assert.equal(res2.is_fully_booked, true);
assert.equal(res2.remaining_available_ranges.length, 0);

// 5. Scenario: Expired listing (today is 2026-11-22, after 2026-11-20)
const res3 = calculateListingAvailability(listing1, bookings1, "2026-11-22");
assert.equal(res3.status, "expired");
assert.equal(res3.is_expired, true);
assert.equal(res3.expired_date, "2026-11-20");

// 6. Scenario: Draft listing
const draftListing = { ...listing1, availability: false };
const res4 = calculateListingAvailability(draftListing, [], "2026-11-01");
assert.equal(res4.status, "draft");

console.log("All date availability utility tests PASSED 100%!");
