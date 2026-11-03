"use strict";

const assert = require("assert");
const { daysBetweenInclusive, dateRangesOverlap } = require("../backend/utils/dateAvailability");

console.log("=== RUNNING ROUTE DATE VALIDATION SUITE ===");

// 1. Rental calculation logic matching bookingRoutes.js
function rentalEstimate(startTime, endTime, rate, unit, startDateStr = null, endDateStr = null) {
    const [startHour, startMinute] = startTime.split(":").map(Number);
    const [endHour, endMinute] = endTime.split(":").map(Number);
    const durationHours = ((endHour * 60 + endMinute) - (startHour * 60 + startMinute)) / 60;
    const days = (startDateStr && endDateStr) ? Math.max(1, daysBetweenInclusive(startDateStr, endDateStr)) : 1;
    const units = unit === "hour" ? (durationHours * days) : days;
    return Math.round(Number(rate) * units * 100) / 100;
}

// Daily rate: 12 to 15 Nov = 4 days
const dailyTotal = rentalEstimate("08:00", "17:00", 2000, "day", "2026-11-12", "2026-11-15");
console.log(`Daily Total for 4 days at 2000/day: ₹${dailyTotal}`);
assert.strictEqual(dailyTotal, 8000, "4 days * 2000 = 8000");

// Hourly rate: 9 hours/day * 4 days = 36 hours at 500/hr = 18000
const hourlyTotal = rentalEstimate("08:00", "17:00", 500, "hour", "2026-11-12", "2026-11-15");
console.log(`Hourly Total for 4 days (9 hrs/day) at 500/hr: ₹${hourlyTotal}`);
assert.strictEqual(hourlyTotal, 18000, "36 hours * 500 = 18000");

// Single-day fallback:
const singleDayTotal = rentalEstimate("08:00", "17:00", 2500, "day", "2026-11-12", "2026-11-12");
console.log(`Single-day Total: ₹${singleDayTotal}`);
assert.strictEqual(singleDayTotal, 2500, "1 day * 2500 = 2500");

// 2. SQL Overlap Query condition equivalence:
// booking_date <= $3::DATE AND COALESCE(booking_end_date, booking_date) >= $2::DATE
function sqlOverlap(existingStart, existingEnd, newStart, newEnd) {
    const bDate = existingStart;
    const bEndDate = existingEnd || existingStart;
    return bDate <= newEnd && bEndDate >= newStart;
}

assert.strictEqual(sqlOverlap("2026-11-12", "2026-11-15", "2026-11-15", "2026-11-20"), true, "Overlap on 15 Nov");
assert.strictEqual(sqlOverlap("2026-11-12", "2026-11-15", "2026-11-16", "2026-11-20"), false, "16-20 does not overlap 12-15");
assert.strictEqual(sqlOverlap("2026-11-12", "2026-11-15", "2026-11-10", "2026-11-12"), true, "Overlap on 12 Nov");
assert.strictEqual(sqlOverlap("2026-11-12", "2026-11-15", "2026-11-05", "2026-11-11"), false, "5-11 does not overlap 12-15");
assert.strictEqual(sqlOverlap("2026-11-12", "2026-11-15", "2026-11-13", "2026-11-14"), true, "Enclosed 13-14 overlaps");

console.log("\n=== ALL ROUTE DATE VALIDATION TESTS PASSED 100% ===");
