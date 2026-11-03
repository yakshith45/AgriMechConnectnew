"use strict";

/**
 * AgriMachConnect - Date Availability & Expired Listing Management Engine
 * Handles Indian local date calculations (Asia/Kolkata), inclusive date ranges,
 * date overlap checking, remaining availability interval computation,
 * and listing status determination (Active, Fully Booked, Expired, Draft).
 */

const TIME_ZONE = "Asia/Kolkata";

/**
 * Returns current date in India (Asia/Kolkata) formatted as 'YYYY-MM-DD'
 */
function getIndiaToday() {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: TIME_ZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).format(new Date());
}

/**
 * Validates 'YYYY-MM-DD' date string
 */
function isValidDateStr(value) {
    if (!value || typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }
    const [y, m, d] = value.split("-").map(Number);
    const parsed = new Date(Date.UTC(y, m - 1, d));
    return parsed.getUTCFullYear() === y && parsed.getUTCMonth() === m - 1 && parsed.getUTCDate() === d;
}

/**
 * Adds or subtracts days to a 'YYYY-MM-DD' string
 */
function addDays(dateStr, days) {
    const [y, m, d] = dateStr.split("-").map(Number);
    const date = new Date(Date.UTC(y, m - 1, d + days));
    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, "0");
    const day = String(date.getUTCDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

/**
 * Calculates number of inclusive days between start and end dates (inclusive)
 * e.g., 2026-11-12 to 2026-11-15 = 4 days
 */
function daysBetweenInclusive(startDateStr, endDateStr) {
    const [y1, m1, d1] = startDateStr.split("-").map(Number);
    const [y2, m2, d2] = endDateStr.split("-").map(Number);
    const utc1 = Date.UTC(y1, m1 - 1, d1);
    const utc2 = Date.UTC(y2, m2 - 1, d2);
    const diffMs = utc2 - utc1;
    if (diffMs < 0) return 0;
    return Math.round(diffMs / (24 * 60 * 60 * 1000)) + 1;
}

/**
 * Checks if two inclusive date ranges [s1, e1] and [s2, e2] overlap.
 * start1 <= end2 AND end1 >= start2
 */
function dateRangesOverlap(start1, end1, start2, end2) {
    const s1 = String(start1).slice(0, 10);
    const e1 = String(end1 || start1).slice(0, 10);
    const s2 = String(start2).slice(0, 10);
    const e2 = String(end2 || start2).slice(0, 10);
    return s1 <= e2 && e1 >= s2;
}

/**
 * Merges overlapping or contiguous booked date ranges into disjoint sorted intervals
 */
function mergeBookedDateRanges(bookingsList) {
    if (!Array.isArray(bookingsList) || !bookingsList.length) return [];

    const ranges = bookingsList
        .filter(b => b && b.status === "accepted")
        .map(b => {
            const start = String(b.booking_date).slice(0, 10);
            const end = String(b.booking_end_date || b.booking_date).slice(0, 10);
            return {
                start: start <= end ? start : end,
                end: start <= end ? end : start,
                id: b.id,
                farmer_name: b.farmer_name
            };
        })
        .sort((a, b) => a.start.localeCompare(b.start));

    if (!ranges.length) return [];

    const merged = [];
    let current = { ...ranges[0] };

    for (let i = 1; i < ranges.length; i++) {
        const next = ranges[i];
        // If next starts on or before current.end or next is adjacent (addDays(current.end, 1) >= next.start)
        const nextDayAfterCurrent = addDays(current.end, 1);
        if (next.start <= nextDayAfterCurrent) {
            if (next.end > current.end) {
                current.end = next.end;
            }
        } else {
            merged.push(current);
            current = { ...next };
        }
    }
    merged.push(current);
    return merged;
}

/**
 * Computes remaining available intervals and listing status
 *
 * Statuses:
 * - 'expired': availability_end_date has passed (prior to today in Asia/Kolkata)
 * - 'draft': availability === false or admin_active === false
 * - 'fully_booked': no dates remain available within the listing period
 * - 'active': future dates are available for rent
 */
function calculateListingAvailability(listing, acceptedBookings = [], todayStr = getIndiaToday()) {
    const isExplicitlyInactive = listing.availability === false || listing.admin_active === false;
    const availStart = listing.availability_start_date ? String(listing.availability_start_date).slice(0, 10) : null;
    const availEnd = listing.availability_end_date ? String(listing.availability_end_date).slice(0, 10) : null;

    // 1. Check expired state
    const isExpired = Boolean(availEnd && availEnd < todayStr);

    if (isExpired) {
        return {
            status: "expired",
            is_expired: true,
            is_fully_booked: false,
            expired_date: availEnd,
            original_dates: { start: availStart, end: availEnd },
            remaining_available_ranges: [],
            booked_ranges: mergeBookedDateRanges(acceptedBookings).map(r => ({ start: r.start, end: r.end })),
            total_available_days: 0
        };
    }

    if (isExplicitlyInactive) {
        return {
            status: "draft",
            is_expired: false,
            is_fully_booked: false,
            expired_date: null,
            original_dates: { start: availStart, end: availEnd },
            remaining_available_ranges: [],
            booked_ranges: mergeBookedDateRanges(acceptedBookings).map(r => ({ start: r.start, end: r.end })),
            total_available_days: 0
        };
    }

    // Window start cannot be in the past
    const effectiveWindowStart = availStart ? (availStart < todayStr ? todayStr : availStart) : todayStr;
    // Window end (if null, defaults to 60 days in future for calculation purposes)
    const effectiveWindowEnd = availEnd || addDays(todayStr, 60);

    const mergedBookings = mergeBookedDateRanges(acceptedBookings);
    const availableRanges = [];
    let cursor = effectiveWindowStart;

    for (const b of mergedBookings) {
        // If booking is entirely before cursor, ignore
        if (b.end < cursor) continue;
        // If booking starts after effectiveWindowEnd, break
        if (b.start > effectiveWindowEnd) break;

        // If there is an available gap between cursor and b.start
        if (cursor < b.start) {
            const gapEnd = addDays(b.start, -1);
            if (gapEnd >= cursor) {
                availableRanges.push({
                    start: cursor,
                    end: gapEnd > effectiveWindowEnd ? effectiveWindowEnd : gapEnd
                });
            }
        }
        // Advance cursor past the end of this booking
        cursor = addDays(b.end, 1);
        if (cursor > effectiveWindowEnd) break;
    }

    // Any remaining days between cursor and effectiveWindowEnd
    if (cursor <= effectiveWindowEnd) {
        availableRanges.push({
            start: cursor,
            end: effectiveWindowEnd
        });
    }

    // Filter out invalid/empty ranges
    const validAvailableRanges = availableRanges.filter(r => r.start <= r.end);

    let totalAvailableDays = 0;
    for (const r of validAvailableRanges) {
        totalAvailableDays += daysBetweenInclusive(r.start, r.end);
    }

    const isFullyBooked = validAvailableRanges.length === 0;
    const computedStatus = isFullyBooked ? "fully_booked" : "active";

    return {
        status: computedStatus,
        is_expired: false,
        is_fully_booked: isFullyBooked,
        expired_date: null,
        original_dates: { start: availStart, end: availEnd },
        remaining_available_ranges: validAvailableRanges,
        booked_ranges: mergedBookings.map(r => ({ start: r.start, end: r.end })),
        total_available_days: totalAvailableDays
    };
}

module.exports = {
    TIME_ZONE,
    getIndiaToday,
    isValidDateStr,
    addDays,
    daysBetweenInclusive,
    dateRangesOverlap,
    mergeBookedDateRanges,
    calculateListingAvailability
};
