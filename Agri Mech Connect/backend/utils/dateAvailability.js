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

const VALID_BLOCK_TYPES = ["holiday", "personal", "blocked"];

function normalizeBlockedDates(raw, { listingStartDate = null, listingEndDate = null } = {}) {
    if (!raw) return [];
    let arr = raw;
    if (typeof raw === "string") {
        try {
            arr = JSON.parse(raw);
        } catch {
            return { error: "Blocked dates must be a valid JSON list." };
        }
    }
    if (!Array.isArray(arr)) {
        return { error: "Blocked dates must be an array of dates." };
    }
    if (arr.length > 366) {
        return { error: "Cannot configure more than 366 blocked dates per listing." };
    }
    const dedup = new Map();
    for (const item of arr) {
        let dateStr = "";
        let type = "blocked";
        let reason = "";
        if (typeof item === "string") {
            dateStr = item.trim().slice(0, 10);
        } else if (item && typeof item === "object") {
            dateStr = String(item.date || item.blocked_date || item.available_date || "").trim().slice(0, 10);
            const rawType = String(item.type || "blocked").trim().toLowerCase();
            type = VALID_BLOCK_TYPES.includes(rawType) ? rawType : "blocked";
            reason = String(item.reason || "").trim().slice(0, 200);
        } else {
            continue;
        }
        if (!isValidDateStr(dateStr)) {
            return { error: `Blocked date "${dateStr || "(empty)"}" is not a valid YYYY-MM-DD date.` };
        }
        if (listingStartDate && dateStr < listingStartDate) {
            return { error: `Blocked date ${dateStr} cannot be earlier than listing start date (${listingStartDate}).` };
        }
        if (listingEndDate && dateStr > listingEndDate) {
            return { error: `Blocked date ${dateStr} cannot be after listing end date (${listingEndDate}).` };
        }
        if (!reason) {
            reason = type === "holiday" ? "Holiday" : (type === "personal" ? "Personal use" : "Blocked by owner");
        }
        dedup.set(dateStr, { date: dateStr, type, reason });
    }
    return Array.from(dedup.values()).sort((a, b) => a.date.localeCompare(b.date));
}

function checkBlockedDatesOverlap(blockedDatesRaw, bookingDate, bookingEndDate) {
    const parsed = normalizeBlockedDates(blockedDatesRaw);
    if (!Array.isArray(parsed) || !parsed.length) return null;
    const s = String(bookingDate || "").slice(0, 10);
    const e = String(bookingEndDate || bookingDate || "").slice(0, 10);
    if (!s || !e) return null;
    for (const entry of parsed) {
        if (entry.date >= s && entry.date <= e) {
            return entry;
        }
    }
    return null;
}

function subtractDatesFromRanges(ranges, dateStrings) {
    if (!Array.isArray(ranges) || !ranges.length || !Array.isArray(dateStrings) || !dateStrings.length) {
        return ranges;
    }
    const sortedDates = Array.from(new Set(dateStrings.filter(isValidDateStr))).sort();
    let currentRanges = ranges.map(r => ({ start: r.start, end: r.end }));
    for (const d of sortedDates) {
        const nextRanges = [];
        for (const r of currentRanges) {
            if (d < r.start || d > r.end) {
                nextRanges.push(r);
                continue;
            }
            if (r.start < d) {
                nextRanges.push({ start: r.start, end: addDays(d, -1) });
            }
            if (d < r.end) {
                nextRanges.push({ start: addDays(d, 1), end: r.end });
            }
        }
        currentRanges = nextRanges;
    }
    return currentRanges.filter(r => r.start <= r.end);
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
    const isWizardDraft = String(listing.listing_status || "published").toLowerCase() === "draft";
    const isPaused = listing.is_paused === true;
    const isExplicitlyInactive = isWizardDraft || listing.availability === false || listing.admin_active === false;
    const parsedBlockedRaw = normalizeBlockedDates(listing.blocked_dates);
    const earlyBlockedDates = Array.isArray(parsedBlockedRaw) ? parsedBlockedRaw : [];
    const totalQuantity = Math.max(1, Number.isFinite(Number(listing.total_quantity)) ? Math.floor(Number(listing.total_quantity)) : 1);
    const explicitAvailableQuantity = listing.available_quantity !== undefined && listing.available_quantity !== null && Number.isFinite(Number(listing.available_quantity))
        ? Math.max(0, Math.floor(Number(listing.available_quantity)))
        : null;
    const explicitBookedQuantity = listing.booked_quantity !== undefined && listing.booked_quantity !== null && Number.isFinite(Number(listing.booked_quantity))
        ? Math.max(0, Math.floor(Number(listing.booked_quantity)))
        : null;
    const availStart = listing.availability_start_date ? String(listing.availability_start_date).slice(0, 10) : null;
    const availEnd = listing.availability_end_date ? String(listing.availability_end_date).slice(0, 10) : null;

    if (isWizardDraft) {
        return {
            status: "draft",
            is_expired: false,
            is_paused: false,
            is_fully_booked: false,
            total_quantity: totalQuantity,
            booked_quantity: explicitBookedQuantity ?? 0,
            available_quantity: explicitAvailableQuantity ?? Math.max(0, totalQuantity - (explicitBookedQuantity ?? 0)),
            expired_date: null,
            original_dates: { start: availStart, end: availEnd },
            blocked_dates: earlyBlockedDates,
            remaining_available_ranges: [],
            booked_ranges: mergeBookedDateRanges(acceptedBookings).map(r => ({ start: r.start, end: r.end })),
            total_available_days: 0
        };
    }

    // 1. Check expired state
    const isExpired = Boolean(availEnd && availEnd < todayStr);

    if (isExpired) {
        return {
            status: "expired",
            is_expired: true,
            is_paused: isPaused,
            is_fully_booked: false,
            total_quantity: totalQuantity,
            booked_quantity: explicitBookedQuantity ?? 0,
            available_quantity: explicitAvailableQuantity ?? Math.max(0, totalQuantity - (explicitBookedQuantity ?? 0)),
            expired_date: availEnd,
            original_dates: { start: availStart, end: availEnd },
            blocked_dates: earlyBlockedDates,
            remaining_available_ranges: [],
            booked_ranges: mergeBookedDateRanges(acceptedBookings).map(r => ({ start: r.start, end: r.end })),
            total_available_days: 0
        };
    }

    if (isPaused) {
        return {
            status: "paused",
            is_expired: false,
            is_paused: true,
            is_fully_booked: false,
            total_quantity: totalQuantity,
            booked_quantity: explicitBookedQuantity ?? 0,
            available_quantity: explicitAvailableQuantity ?? Math.max(0, totalQuantity - (explicitBookedQuantity ?? 0)),
            expired_date: null,
            original_dates: { start: availStart, end: availEnd },
            blocked_dates: earlyBlockedDates,
            remaining_available_ranges: [],
            booked_ranges: mergeBookedDateRanges(acceptedBookings).map(r => ({ start: r.start, end: r.end })),
            total_available_days: 0
        };
    }

    if (isExplicitlyInactive) {
        return {
            status: "draft",
            is_expired: false,
            is_paused: false,
            is_fully_booked: false,
            total_quantity: totalQuantity,
            booked_quantity: explicitBookedQuantity ?? 0,
            available_quantity: explicitAvailableQuantity ?? Math.max(0, totalQuantity - (explicitBookedQuantity ?? 0)),
            expired_date: null,
            original_dates: { start: availStart, end: availEnd },
            blocked_dates: earlyBlockedDates,
            remaining_available_ranges: [],
            booked_ranges: mergeBookedDateRanges(acceptedBookings).map(r => ({ start: r.start, end: r.end })),
            total_available_days: 0
        };
    }

    // Window start cannot be in the past
    const effectiveWindowStart = availStart ? (availStart < todayStr ? todayStr : availStart) : todayStr;
    // Window end (if null, defaults to 60 days in future for calculation purposes)
    const effectiveWindowEnd = availEnd || addDays(todayStr, 60);

    // Quantity-aware capacity calculation: dates only become saturated when booked units >= total_quantity
    const validAccepted = (acceptedBookings || []).filter(b => {
        const s = (b.booking_date || "").slice(0, 10);
        const e = (b.booking_end_date || b.booking_date || "").slice(0, 10);
        return /^\d{4}-\d{2}-\d{2}$/.test(s) && /^\d{4}-\d{2}-\d{2}$/.test(e) && s <= e;
    });

    const saturatedBookings = [];
    if (totalQuantity <= 1) {
        for (const b of validAccepted) saturatedBookings.push(b);
    } else if (validAccepted.length > 0 && effectiveWindowStart <= effectiveWindowEnd) {
        const boundarySet = new Set([effectiveWindowStart, addDays(effectiveWindowEnd, 1)]);
        for (const b of validAccepted) {
            const s = (b.booking_date || "").slice(0, 10);
            const e = (b.booking_end_date || b.booking_date || "").slice(0, 10);
            const clampedStart = s < effectiveWindowStart ? effectiveWindowStart : s;
            const clampedEndNext = addDays(e > effectiveWindowEnd ? effectiveWindowEnd : e, 1);
            if (clampedStart <= effectiveWindowEnd) {
                boundarySet.add(clampedStart);
                boundarySet.add(clampedEndNext);
            }
        }
        const boundaries = Array.from(boundarySet).sort();
        for (let i = 0; i < boundaries.length - 1; i++) {
            const segStart = boundaries[i];
            const segEnd = addDays(boundaries[i + 1], -1);
            if (segStart > segEnd || segStart > effectiveWindowEnd || segEnd < effectiveWindowStart) continue;
            let bookedSum = 0;
            for (const b of validAccepted) {
                const s = (b.booking_date || "").slice(0, 10);
                const e = (b.booking_end_date || b.booking_date || "").slice(0, 10);
                if (s <= segStart && e >= segEnd) {
                    const qty = Math.max(1, Number.isFinite(Number(b.quantity)) ? Math.floor(Number(b.quantity)) : 1);
                    bookedSum += qty;
                }
            }
            if (bookedSum >= totalQuantity) {
                saturatedBookings.push({ booking_date: segStart, booking_end_date: segEnd });
            }
        }
    }

    const mergedBookings = mergeBookedDateRanges(totalQuantity <= 1 ? acceptedBookings : saturatedBookings);
    const availableRanges = [];
    let cursor = effectiveWindowStart;

    for (const b of mergedBookings) {
        if (b.end < cursor) continue;
        if (b.start > effectiveWindowEnd) break;

        if (cursor < b.start) {
            const gapEnd = addDays(b.start, -1);
            if (gapEnd >= cursor) {
                availableRanges.push({
                    start: cursor,
                    end: gapEnd > effectiveWindowEnd ? effectiveWindowEnd : gapEnd
                });
            }
        }
        cursor = addDays(b.end, 1);
        if (cursor > effectiveWindowEnd) break;
    }

    if (cursor <= effectiveWindowEnd) {
        availableRanges.push({
            start: cursor,
            end: effectiveWindowEnd
        });
    }

    const stockZero = explicitAvailableQuantity !== null && explicitAvailableQuantity <= 0;
    const parsedBlockedDates = normalizeBlockedDates(listing.blocked_dates);
    const blockedList = Array.isArray(parsedBlockedDates) ? parsedBlockedDates : [];
    const blockedDateStrings = blockedList.map(b => b.date);
    const validAvailableRanges = stockZero
        ? []
        : subtractDatesFromRanges(availableRanges.filter(r => r.start <= r.end), blockedDateStrings);

    let totalAvailableDays = 0;
    for (const r of validAvailableRanges) {
        totalAvailableDays += daysBetweenInclusive(r.start, r.end);
    }

    const isFullyBooked = stockZero || validAvailableRanges.length === 0;
    const computedStatus = isFullyBooked ? "fully_booked" : "active";
    const computedBookedQty = explicitBookedQuantity !== null
        ? explicitBookedQuantity
        : (isFullyBooked ? totalQuantity : 0);
    const computedAvailQty = explicitAvailableQuantity !== null
        ? explicitAvailableQuantity
        : Math.max(0, totalQuantity - computedBookedQty);

    return {
        status: computedStatus,
        is_expired: false,
        is_paused: false,
        is_fully_booked: isFullyBooked,
        total_quantity: totalQuantity,
        booked_quantity: computedBookedQty,
        available_quantity: computedAvailQty,
        expired_date: null,
        original_dates: { start: availStart, end: availEnd },
        blocked_dates: blockedList,
        remaining_available_ranges: validAvailableRanges,
        booked_ranges: mergeBookedDateRanges(acceptedBookings).map(r => ({ start: r.start, end: r.end })),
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
    normalizeBlockedDates,
    checkBlockedDatesOverlap,
    calculateListingAvailability
};
