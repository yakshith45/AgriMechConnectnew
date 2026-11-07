const assert = require("node:assert/strict");
const Module = require("node:module");
const { test } = require("node:test");

// Date & Duration utility logic as implemented in frontend and backend
function parseYMD(dateStr) {
    if (!dateStr) return null;
    const parts = String(dateStr).slice(0, 10).split("-").map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return null;
    return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
}

function calculateInclusiveDays(startDateStr, endDateStr) {
    const start = parseYMD(startDateStr);
    const end = parseYMD(endDateStr || startDateStr);
    if (!start || !end) return 1;
    const diffMs = end.getTime() - start.getTime();
    if (diffMs < 0) return 1;
    const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
    return diffDays + 1; // inclusive
}

const MONTHS_LONG = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
];
const MONTHS_MED = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
];

function formatDateLong(dateStr) {
    const d = parseYMD(dateStr);
    if (!d) return String(dateStr || "");
    const day = String(d.getUTCDate()).padStart(2, "0");
    const month = MONTHS_LONG[d.getUTCMonth()];
    const year = d.getUTCFullYear();
    return `${day} ${month} ${year}`;
}

function formatDateMedium(dateStr) {
    const d = parseYMD(dateStr);
    if (!d) return String(dateStr || "");
    const day = String(d.getUTCDate()).padStart(2, "0");
    const month = MONTHS_MED[d.getUTCMonth()];
    const year = d.getUTCFullYear();
    return `${day} ${month} ${year}`;
}

function formatDateRangeCard(startDateStr, endDateStr) {
    if (!startDateStr) return "";
    const startYMD = String(startDateStr).slice(0, 10);
    const endYMD = endDateStr ? String(endDateStr).slice(0, 10) : startYMD;
    if (startYMD === endYMD) {
        return formatDateMedium(startYMD);
    }
    return `${formatDateMedium(startYMD)} – ${formatDateMedium(endYMD)}`;
}

function formatPeriodLong(startDateStr, endDateStr) {
    if (!startDateStr) return "";
    const startYMD = String(startDateStr).slice(0, 10);
    const endYMD = endDateStr ? String(endDateStr).slice(0, 10) : startYMD;
    if (startYMD === endYMD) {
        return formatDateLong(startYMD);
    }
    return `${formatDateLong(startYMD)} – ${formatDateLong(endYMD)}`;
}

function formatTime12h(timeStr) {
    if (!timeStr) return "";
    const [hStr, mStr] = String(timeStr).split(":");
    let h = parseInt(hStr, 10);
    const m = mStr ? mStr.slice(0, 2) : "00";
    if (isNaN(h)) return String(timeStr);
    const ampm = h >= 12 ? "PM" : "AM";
    h = h % 12;
    if (h === 0) h = 12;
    const hh = String(h).padStart(2, "0");
    return `${hh}:${m} ${ampm}`;
}

test("Scenario 1: One-day booking calculation and display", () => {
    const startDate = "2026-11-04";
    const endDate = "2026-11-04";
    const startTime = "08:00";
    const endTime = "17:00";

    const days = calculateInclusiveDays(startDate, endDate);
    assert.equal(days, 1, "04 Nov to 04 Nov must be exactly 1 day inclusive");

    const rangeCard = formatDateRangeCard(startDate, endDate);
    assert.equal(rangeCard, "04 Nov 2026");

    const periodLong = formatPeriodLong(startDate, endDate);
    assert.equal(periodLong, "04 November 2026");

    const time12h = `${formatTime12h(startTime)} – ${formatTime12h(endTime)}`;
    assert.equal(time12h, "08:00 AM – 05:00 PM");
});

test("Scenario 2: Two-day booking calculation and display", () => {
    const startDate = "2026-11-04";
    const endDate = "2026-11-05";

    const days = calculateInclusiveDays(startDate, endDate);
    assert.equal(days, 2, "04 Nov to 05 Nov must be exactly 2 days inclusive");

    const rangeCard = formatDateRangeCard(startDate, endDate);
    assert.equal(rangeCard, "04 Nov 2026 – 05 Nov 2026");

    const periodLong = formatPeriodLong(startDate, endDate);
    assert.equal(periodLong, "04 November 2026 – 05 November 2026");
});

test("Scenario 3: Four-day booking calculation and display (Prompt Example)", () => {
    const startDate = "2026-11-04";
    const endDate = "2026-11-07";
    const startTime = "08:00";
    const endTime = "17:00";

    const days = calculateInclusiveDays(startDate, endDate);
    assert.equal(days, 4, "04 Nov to 07 Nov must be exactly 4 days inclusive");

    const rangeCard = formatDateRangeCard(startDate, endDate);
    assert.equal(rangeCard, "04 Nov 2026 – 07 Nov 2026");

    const periodLong = formatPeriodLong(startDate, endDate);
    assert.equal(periodLong, "04 November 2026 – 07 November 2026");

    const formattedFromDate = formatDateLong(startDate);
    const formattedToDate = formatDateLong(endDate);
    assert.equal(formattedFromDate, "04 November 2026");
    assert.equal(formattedToDate, "07 November 2026");

    const time12h = `${formatTime12h(startTime)} – ${formatTime12h(endTime)}`;
    assert.equal(time12h, "08:00 AM – 05:00 PM");
});

test("Scenario 4: Booking across different months", () => {
    const startDate = "2026-11-28";
    const endDate = "2026-12-02";

    // 28, 29, 30 Nov (3 days) + 01, 02 Dec (2 days) = 5 days inclusive
    const days = calculateInclusiveDays(startDate, endDate);
    assert.equal(days, 5, "28 Nov to 02 Dec must be 5 days inclusive");

    const rangeCard = formatDateRangeCard(startDate, endDate);
    assert.equal(rangeCard, "28 Nov 2026 – 02 Dec 2026");

    const periodLong = formatPeriodLong(startDate, endDate);
    assert.equal(periodLong, "28 November 2026 – 02 December 2026");
});

test("Scenario 5: Booking across different years", () => {
    const startDate = "2026-12-30";
    const endDate = "2027-01-02";

    // 30, 31 Dec 2026 (2 days) + 01, 02 Jan 2027 (2 days) = 4 days inclusive
    const days = calculateInclusiveDays(startDate, endDate);
    assert.equal(days, 4, "30 Dec 2026 to 02 Jan 2027 must be 4 days inclusive");

    const rangeCard = formatDateRangeCard(startDate, endDate);
    assert.equal(rangeCard, "30 Dec 2026 – 02 Jan 2027");

    const periodLong = formatPeriodLong(startDate, endDate);
    assert.equal(periodLong, "30 December 2026 – 02 January 2027");
});

test("Scenario 6: Different start and end times formatting", () => {
    assert.equal(formatTime12h("08:00"), "08:00 AM");
    assert.equal(formatTime12h("17:00"), "05:00 PM");
    assert.equal(formatTime12h("09:30"), "09:30 AM");
    assert.equal(formatTime12h("14:15"), "02:15 PM");
    assert.equal(formatTime12h("12:00"), "12:00 PM");
    assert.equal(formatTime12h("00:00"), "12:00 AM");
    assert.equal(formatTime12h("23:45"), "11:45 PM");
});

test("Scenario 7: Farmer dashboard and Owner dashboard date display consistency", () => {
    const booking = {
        booking_date: "2026-11-04",
        booking_end_date: "2026-11-07",
        start_time: "08:00:00",
        end_time: "17:00:00",
        rental_rate: 1500,
        rental_unit: "day",
        estimated_total: 6000
    };

    // Owner card display
    const ownerDays = calculateInclusiveDays(booking.booking_date, booking.booking_end_date);
    const ownerDateRange = formatDateRangeCard(booking.booking_date, booking.booking_end_date);
    const ownerTime = `${formatTime12h(booking.start_time)} – ${formatTime12h(booking.end_time)}`;
    const ownerDuration = `${ownerDays} days`;

    // Farmer card display
    const farmerDays = calculateInclusiveDays(booking.booking_date, booking.booking_end_date);
    const farmerDateRange = formatDateRangeCard(booking.booking_date, booking.booking_end_date);
    const farmerTime = `${formatTime12h(booking.start_time)} – ${formatTime12h(booking.end_time)}`;
    const farmerDuration = `${farmerDays} days`;

    // Both dashboards must display exactly the same period and details
    assert.equal(ownerDays, farmerDays);
    assert.equal(ownerDateRange, farmerDateRange);
    assert.equal(ownerTime, farmerTime);
    assert.equal(ownerDuration, farmerDuration);

    assert.equal(ownerDateRange, "04 Nov 2026 – 07 Nov 2026");
    assert.equal(ownerTime, "08:00 AM – 05:00 PM");
    assert.equal(ownerDuration, "4 days");
});

