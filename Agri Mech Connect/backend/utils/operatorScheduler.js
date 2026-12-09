"use strict";

const { addDays, daysBetweenInclusive } = require("./dateAvailability");

const DEFAULT_OPERATOR_START_TIME = "00:00";
const DEFAULT_OPERATOR_END_TIME = "23:59";
const MAX_SCHEDULE_SPAN_DAYS = 366;
const WEEKDAY_KEYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const ORDERED_WEEKDAY_KEYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const WEEKDAY_LABELS = {
    monday: "Mon",
    tuesday: "Tue",
    wednesday: "Wed",
    thursday: "Thu",
    friday: "Fri",
    saturday: "Sat",
    sunday: "Sun"
};
const EXCEPTION_TYPES = ["available", "blocked", "holiday", "personal_work"];

function getWeekdayKey(dateStr) {
    const norm = normalizeDateString(dateStr);
    if (!norm) return null;
    const [y, m, d] = norm.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return WEEKDAY_KEYS[dt.getUTCDay()];
}

function parseWeeklyScheduleObject(rawWeekly) {
    if (!rawWeekly) return null;
    let obj = rawWeekly;
    if (typeof rawWeekly === "string") {
        try {
            obj = JSON.parse(rawWeekly);
        } catch {
            return null;
        }
    }
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
    const normalized = {};
    let hasAnyDay = false;
    for (const dayKey of ORDERED_WEEKDAY_KEYS) {
        const shortKey = dayKey.slice(0, 3);
        const rawDay = obj[dayKey] ?? obj[shortKey] ?? obj[dayKey.toUpperCase()];
        if (!rawDay || typeof rawDay !== "object") continue;
        hasAnyDay = true;
        const enabled = rawDay.enabled !== false && rawDay.available !== false && rawDay.is_blocked !== true;
        const startTime = normalizeTimeHHMM(rawDay.start_time || rawDay.startTime, "09:00");
        const endTime = normalizeTimeHHMM(rawDay.end_time || rawDay.endTime, "17:00");
        const breakStart = normalizeTimeHHMM(rawDay.break_start || rawDay.breakStart || rawDay.break_start_time, null);
        const breakEnd = normalizeTimeHHMM(rawDay.break_end || rawDay.breakEnd || rawDay.break_end_time, null);
        normalized[dayKey] = {
            enabled,
            start_time: startTime,
            end_time: endTime,
            break_start: breakStart && breakEnd && breakEnd > breakStart ? breakStart : null,
            break_end: breakStart && breakEnd && breakEnd > breakStart ? breakEnd : null
        };
    }
    return hasAnyDay ? normalized : null;
}

function validateAndNormalizeWeeklySchedule(rawWeekly) {
    if (rawWeekly === undefined) {
        return { weeklySchedule: undefined };
    }
    if (rawWeekly === null || rawWeekly === "") {
        return { weeklySchedule: null };
    }
    let obj = rawWeekly;
    if (typeof rawWeekly === "string") {
        try {
            obj = JSON.parse(rawWeekly);
        } catch {
            return { error: "Operator weekly schedule must be valid JSON.", statusCode: 400 };
        }
    }
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
        return { error: "Operator weekly schedule must be an object keyed by day of week.", statusCode: 400 };
    }
    const keys = Object.keys(obj);
    if (!keys.length) {
        return { weeklySchedule: null };
    }

    const normalized = {};
    let anyProvided = false;
    for (const dayKey of ORDERED_WEEKDAY_KEYS) {
        const shortKey = dayKey.slice(0, 3);
        const rawDay = obj[dayKey] ?? obj[shortKey] ?? null;
        if (!rawDay) {
            normalized[dayKey] = {
                enabled: false,
                start_time: "09:00",
                end_time: "17:00",
                break_start: null,
                break_end: null
            };
            continue;
        }
        if (typeof rawDay !== "object" || Array.isArray(rawDay)) {
            return { error: `Weekly schedule for ${dayKey} must be an object.`, statusCode: 400 };
        }
        anyProvided = true;
        const enabled = rawDay.enabled !== false && rawDay.available !== false && rawDay.is_blocked !== true;
        const startTime = normalizeTimeHHMM(rawDay.start_time || rawDay.startTime, "09:00");
        const endTime = normalizeTimeHHMM(rawDay.end_time || rawDay.endTime, "17:00");
        const startMin = parseTimeToMinutes(startTime);
        const endMin = parseTimeToMinutes(endTime);
        if (enabled && (startMin === null || endMin === null || endMin <= startMin)) {
            return {
                error: `Weekly working hours for ${dayKey} must have an end time later than start time.`,
                statusCode: 400
            };
        }

        const rawBreakStart = rawDay.break_start ?? rawDay.breakStart ?? rawDay.break_start_time ?? null;
        const rawBreakEnd = rawDay.break_end ?? rawDay.breakEnd ?? rawDay.break_end_time ?? null;
        const hasBreakStart = rawBreakStart !== null && rawBreakStart !== undefined && String(rawBreakStart).trim() !== "";
        const hasBreakEnd = rawBreakEnd !== null && rawBreakEnd !== undefined && String(rawBreakEnd).trim() !== "";
        if (hasBreakStart !== hasBreakEnd) {
            return {
                error: `Both break start and break end times must be provided for ${dayKey}.`,
                statusCode: 400
            };
        }

        let breakStart = null;
        let breakEnd = null;
        if (enabled && hasBreakStart && hasBreakEnd) {
            breakStart = normalizeTimeHHMM(rawBreakStart, null);
            breakEnd = normalizeTimeHHMM(rawBreakEnd, null);
            const bStartMin = parseTimeToMinutes(breakStart);
            const bEndMin = parseTimeToMinutes(breakEnd);
            if (bStartMin === null || bEndMin === null || bEndMin <= bStartMin) {
                return {
                    error: `Break end time must be later than break start time on ${dayKey}.`,
                    statusCode: 400
                };
            }
            if (bStartMin < startMin || bEndMin > endMin) {
                return {
                    error: `Break hours on ${dayKey} (${breakStart}–${breakEnd}) must stay within working hours (${startTime}–${endTime}).`,
                    statusCode: 400
                };
            }
        }

        normalized[dayKey] = {
            enabled,
            start_time: startTime || "09:00",
            end_time: endTime || "17:00",
            break_start: breakStart,
            break_end: breakEnd
        };
    }

    return { weeklySchedule: anyProvided ? normalized : null };
}

function summarizeWeeklySchedule(rawWeekly) {
    const parsed = parseWeeklyScheduleObject(rawWeekly);
    if (!parsed) return null;
    const enabledParts = [];
    for (const dayKey of ORDERED_WEEKDAY_KEYS) {
        const d = parsed[dayKey];
        if (d?.enabled) {
            const brk = d.break_start && d.break_end
                ? ` (Break ${formatTime12h(d.break_start)}–${formatTime12h(d.break_end)})`
                : "";
            enabledParts.push(`${WEEKDAY_LABELS[dayKey]} ${formatTime12h(d.start_time)}–${formatTime12h(d.end_time)}${brk}`);
        }
    }
    return enabledParts.length ? enabledParts.join(" · ") : "No working days enabled in weekly schedule";
}

function normalizeDateString(value) {
    if (!value) return null;
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
        const y = value.getFullYear();
        const m = String(value.getMonth() + 1).padStart(2, "0");
        const d = String(value.getDate()).padStart(2, "0");
        return `${y}-${m}-${d}`;
    }
    const raw = String(value).trim();
    const match = raw.match(/^(\d{4}-\d{2}-\d{2})/);
    if (!match) return null;
    const candidate = match[1];
    const [y, m, d] = candidate.split("-").map(Number);
    const probe = new Date(Date.UTC(y, m - 1, d));
    if (
        probe.getUTCFullYear() !== y ||
        probe.getUTCMonth() + 1 !== m ||
        probe.getUTCDate() !== d
    ) {
        return null;
    }
    return candidate;
}

function parseTimeToMinutes(value) {
    if (value === undefined || value === null || value === "") return null;
    const raw = String(value).trim();
    const match = raw.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (!match) return null;
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    const seconds = Number(match[3] || 0);
    if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59 || seconds < 0 || seconds > 59) {
        return null;
    }
    return hours * 60 + minutes;
}

function normalizeTimeHHMM(value, fallback = null) {
    const mins = parseTimeToMinutes(value);
    if (mins === null) return fallback;
    const h = String(Math.floor(mins / 60)).padStart(2, "0");
    const m = String(mins % 60).padStart(2, "0");
    return `${h}:${m}`;
}

function formatTime12h(value) {
    const mins = typeof value === "number" ? value : parseTimeToMinutes(value);
    if (mins === null) return String(value || "");
    const h24 = Math.floor(mins / 60) % 24;
    const m = mins % 60;
    const suffix = h24 >= 12 ? "PM" : "AM";
    const h12 = h24 % 12 || 12;
    return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

function timesOverlap(startA, endA, startB, endB) {
    return startA < endB && endA > startB;
}

function enumerateDatesInclusive(startDate, endDate, maxDays = MAX_SCHEDULE_SPAN_DAYS) {
    const start = normalizeDateString(startDate);
    const end = normalizeDateString(endDate || startDate);
    if (!start || !end || end < start) return [];
    const totalDays = daysBetweenInclusive(start, end);
    if (totalDays > maxDays) return [];
    const list = [];
    for (let i = 0; i < totalDays; i += 1) {
        list.push(addDays(start, i));
    }
    return list;
}

function parseJsonIntervalArray(rawValue) {
    if (!rawValue) return [];
    if (Array.isArray(rawValue)) return rawValue;
    if (typeof rawValue === "string") {
        try {
            const parsed = JSON.parse(rawValue);
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    }
    return [];
}

function normalizeTimeWindows(entries, { labelKey = "label", defaultLabel = "" } = {}) {
    if (entries === undefined || entries === null || entries === "") {
        return { windows: [] };
    }
    const list = parseJsonIntervalArray(entries);
    if (!Array.isArray(list)) {
        return { error: "Schedule time windows must be an array." };
    }
    const normalized = [];
    for (const item of list) {
        if (!item || typeof item !== "object") {
            return { error: "Each time window entry must be an object with start_time and end_time." };
        }
        const start = normalizeTimeHHMM(item.start_time || item.startTime);
        const end = normalizeTimeHHMM(item.end_time || item.endTime);
        if (!start || !end) {
            return { error: "Each break or blocked slot requires valid HH:MM start and end times." };
        }
        if (parseTimeToMinutes(end) <= parseTimeToMinutes(start)) {
            return { error: `Time window end (${end}) must be later than start (${start}).` };
        }
        const text = String(item[labelKey] || item.reason || item.label || defaultLabel).trim().slice(0, 120);
        const out = { start_time: start, end_time: end };
        if (text) out[labelKey] = text;
        normalized.push(out);
    }
    normalized.sort((a, b) => parseTimeToMinutes(a.start_time) - parseTimeToMinutes(b.start_time));
    return { windows: normalized };
}

/**
 * Validates and normalizes an array of owner-submitted operator schedule date records
 * against the parent machinery listing availability window.
 */
function validateAndNormalizeOperatorSchedules(rawSchedules, { listingStartDate, listingEndDate } = {}) {
    if (rawSchedules === undefined) {
        return { schedules: undefined };
    }
    if (!Array.isArray(rawSchedules)) {
        return { error: "Operator schedule must be a list of date entries.", statusCode: 400 };
    }

    const boundStart = normalizeDateString(listingStartDate);
    const boundEnd = normalizeDateString(listingEndDate);
    const seenDates = new Set();
    const normalized = [];

    for (const rawEntry of rawSchedules) {
        if (!rawEntry || typeof rawEntry !== "object") {
            return { error: "Each operator schedule entry must be an object.", statusCode: 400 };
        }
        const availableDate = normalizeDateString(rawEntry.available_date || rawEntry.availableDate || rawEntry.date);
        if (!availableDate) {
            return { error: "Each operator schedule entry must include a valid YYYY-MM-DD date.", statusCode: 400 };
        }
        if (seenDates.has(availableDate)) {
            return { error: `Duplicate operator schedule date: ${availableDate}.`, statusCode: 400 };
        }
        seenDates.add(availableDate);

        if ((boundStart && availableDate < boundStart) || (boundEnd && availableDate > boundEnd)) {
            return {
                error: `Operator date ${availableDate} must stay strictly within machinery listing availability dates (${boundStart || "..."} to ${boundEnd || "..."}).`,
                statusCode: 400
            };
        }

        const isBlocked = rawEntry.is_blocked === true || rawEntry.isBlocked === true || rawEntry.available === false;
        const rawHasTimes = Boolean(rawEntry.start_time || rawEntry.startTime || rawEntry.end_time || rawEntry.endTime);
        const startTime = normalizeTimeHHMM(rawEntry.start_time || rawEntry.startTime, rawHasTimes ? "08:00" : DEFAULT_OPERATOR_START_TIME);
        const endTime = normalizeTimeHHMM(rawEntry.end_time || rawEntry.endTime, rawHasTimes ? "18:00" : DEFAULT_OPERATOR_END_TIME);
        const startMin = parseTimeToMinutes(startTime);
        const endMin = parseTimeToMinutes(endTime);

        if (startMin === null || endMin === null || endMin <= startMin) {
            return {
                error: `Operator working hours on ${availableDate} must have end time later than start time.`,
                statusCode: 400
            };
        }

        const breakResult = normalizeTimeWindows(rawEntry.breaks, {
            labelKey: "label",
            defaultLabel: "Break"
        });
        if (breakResult.error) {
            return { error: `Breaks on ${availableDate}: ${breakResult.error}`, statusCode: 400 };
        }
        for (const brk of breakResult.windows) {
            if (parseTimeToMinutes(brk.start_time) < startMin || parseTimeToMinutes(brk.end_time) > endMin) {
                return {
                    error: `Break (${brk.start_time}-${brk.end_time}) on ${availableDate} must stay within operator working hours (${startTime}-${endTime}).`,
                    statusCode: 400
                };
            }
        }

        const blockedSlotResult = normalizeTimeWindows(rawEntry.blocked_slots || rawEntry.blockedSlots, {
            labelKey: "reason",
            defaultLabel: "Blocked by owner"
        });
        if (blockedSlotResult.error) {
            return { error: `Blocked slots on ${availableDate}: ${blockedSlotResult.error}`, statusCode: 400 };
        }

        const blockReason = rawEntry.block_reason !== undefined
            ? (String(rawEntry.block_reason || "").trim().slice(0, 250) || null)
            : (String(rawEntry.blockReason || "").trim().slice(0, 250) || null);
        const rawExceptionType = String(rawEntry.exception_type || rawEntry.exceptionType || "").trim().toLowerCase();
        const exceptionType = EXCEPTION_TYPES.includes(rawExceptionType)
            ? rawExceptionType
            : (isBlocked ? "blocked" : "available");

        normalized.push({
            available_date: availableDate,
            start_time: startTime,
            end_time: endTime,
            breaks: breakResult.windows,
            blocked_slots: blockedSlotResult.windows,
            is_blocked: isBlocked,
            block_reason: isBlocked ? blockReason : null,
            exception_type: exceptionType
        });
    }

    normalized.sort((a, b) => a.available_date.localeCompare(b.available_date));
    return { schedules: normalized };
}

/**
 * Converts a simple list of selected YYYY-MM-DD operator-available dates into
 * normalized full-day schedule entries bounded by the listing availability window.
 */
function buildSchedulesFromAvailableDates(availableDates, { listingStartDate = null, listingEndDate = null } = {}) {
    if (availableDates === undefined) {
        return { schedules: undefined };
    }
    if (!Array.isArray(availableDates)) {
        return { error: "Selected operator dates must be an array of YYYY-MM-DD dates.", statusCode: 400 };
    }

    const boundStart = normalizeDateString(listingStartDate);
    const boundEnd = normalizeDateString(listingEndDate);
    const selectedSet = new Set();

    for (const rawDate of availableDates) {
        const d = normalizeDateString(rawDate);
        if (!d) {
            return { error: "Each selected operator date must be a valid YYYY-MM-DD date.", statusCode: 400 };
        }
        if ((boundStart && d < boundStart) || (boundEnd && d > boundEnd)) {
            return {
                error: `Selected operator date ${d} must be within the machinery listing dates (${boundStart || "..."} to ${boundEnd || "..."}).`,
                statusCode: 400
            };
        }
        selectedSet.add(d);
    }

    if (boundStart && boundEnd && boundEnd >= boundStart) {
        const allDates = enumerateDatesInclusive(boundStart, boundEnd);
        return {
            schedules: allDates.map(d => {
                const isAvail = selectedSet.has(d);
                return {
                    available_date: d,
                    start_time: DEFAULT_OPERATOR_START_TIME,
                    end_time: DEFAULT_OPERATOR_END_TIME,
                    breaks: [],
                    blocked_slots: [],
                    is_blocked: !isAvail,
                    block_reason: isAvail ? null : "Operator unavailable on this date",
                    exception_type: isAvail ? "available" : "blocked"
                };
            })
        };
    }

    return {
        schedules: Array.from(selectedSet)
            .sort()
            .map(d => ({
                available_date: d,
                start_time: DEFAULT_OPERATOR_START_TIME,
                end_time: DEFAULT_OPERATOR_END_TIME,
                breaks: [],
                blocked_slots: [],
                is_blocked: false,
                block_reason: null,
                exception_type: "available"
            }))
    };
}

function serializeScheduleRow(row) {
    if (!row) return null;
    const isBlocked = Boolean(row.is_blocked);
    const rawExType = String(row.exception_type || "").trim().toLowerCase();
    return {
        id: row.id !== undefined ? Number(row.id) : undefined,
        machinery_id: row.machinery_id !== undefined ? Number(row.machinery_id) : undefined,
        owner_id: row.owner_id !== undefined ? Number(row.owner_id) : undefined,
        available_date: normalizeDateString(row.available_date),
        start_time: normalizeTimeHHMM(row.start_time, DEFAULT_OPERATOR_START_TIME),
        end_time: normalizeTimeHHMM(row.end_time, DEFAULT_OPERATOR_END_TIME),
        breaks: parseJsonIntervalArray(row.breaks).map(b => ({
            start_time: normalizeTimeHHMM(b.start_time || b.startTime),
            end_time: normalizeTimeHHMM(b.end_time || b.endTime),
            label: String(b.label || b.reason || "Break").trim()
        })).filter(b => b.start_time && b.end_time),
        blocked_slots: parseJsonIntervalArray(row.blocked_slots).map(s => ({
            start_time: normalizeTimeHHMM(s.start_time || s.startTime),
            end_time: normalizeTimeHHMM(s.end_time || s.endTime),
            reason: String(s.reason || s.label || "Blocked by owner").trim()
        })).filter(s => s.start_time && s.end_time),
        is_blocked: isBlocked,
        block_reason: row.block_reason || null,
        exception_type: EXCEPTION_TYPES.includes(rawExType) ? rawExType : (isBlocked ? "blocked" : "available")
    };
}

/**
 * Evaluates whether the operator is available across an entire requested booking range
 * [bookingDate..bookingEndDate] and daily clock window [startTime..endTime].
 *
 * Returns exact per-day breakdown and automatic With/Without Operator selection guidance.
 */
function evaluateOperatorAvailability({
    listing,
    bookingDate,
    bookingEndDate,
    startTime = DEFAULT_OPERATOR_START_TIME,
    endTime = DEFAULT_OPERATOR_END_TIME,
    schedules = [],
    activeOperatorBookings = [],
    excludeBookingId = null
}) {
    const operatorOffered = Boolean(listing && listing.operator_available);
    const operatorPrice = listing && listing.operator_price !== null && listing.operator_price !== undefined
        ? Number(listing.operator_price)
        : null;
    const operatorPriceUnit = listing?.operator_price_unit || null;
    const operatorDescription = listing?.operator_description || null;
    const operatorExperience = listing?.operator_experience || null;

    if (!operatorOffered) {
        return {
            available: false,
            operatorOffered: false,
            autoSelectWithOperator: false,
            reason: "Operator is not offered for this machinery listing.",
            reasons: ["Operator is not offered for this machinery listing."],
            hasCustomSchedule: false,
            dailyBreakdown: [],
            operatorPrice,
            operatorPriceUnit,
            operatorDescription,
            operatorExperience
        };
    }

    const reqStart = normalizeDateString(bookingDate);
    const reqEnd = normalizeDateString(bookingEndDate || bookingDate);
    const reqStartMin = parseTimeToMinutes(startTime);
    const reqEndMin = parseTimeToMinutes(endTime);

    if (!reqStart || !reqEnd || reqEnd < reqStart) {
        const msg = "Select valid rental start and end dates to check operator availability.";
        return {
            available: false,
            operatorOffered: true,
            autoSelectWithOperator: false,
            reason: msg,
            reasons: [msg],
            hasCustomSchedule: schedules.length > 0,
            dailyBreakdown: [],
            operatorPrice,
            operatorPriceUnit,
            operatorDescription,
            operatorExperience
        };
    }

    if (reqStartMin === null || reqEndMin === null || reqEndMin <= reqStartMin) {
        const msg = "Select valid start and end times to check operator availability.";
        return {
            available: false,
            operatorOffered: true,
            autoSelectWithOperator: false,
            reason: msg,
            reasons: [msg],
            hasCustomSchedule: schedules.length > 0,
            dailyBreakdown: [],
            operatorPrice,
            operatorPriceUnit,
            operatorDescription,
            operatorExperience
        };
    }

    const dates = enumerateDatesInclusive(reqStart, reqEnd);
    if (!dates.length) {
        const msg = "Selected rental date range is too long or invalid.";
        return {
            available: false,
            operatorOffered: true,
            autoSelectWithOperator: false,
            reason: msg,
            reasons: [msg],
            hasCustomSchedule: schedules.length > 0,
            dailyBreakdown: [],
            operatorPrice,
            operatorPriceUnit,
            operatorDescription,
            operatorExperience
        };
    }

    const normalizedSchedules = (Array.isArray(schedules) ? schedules : [])
        .map(serializeScheduleRow)
        .filter(Boolean);
    const scheduleByDate = new Map(normalizedSchedules.map(s => [s.available_date, s]));
    const hasCustomSchedule = normalizedSchedules.length > 0;
    const weeklySchedule = parseWeeklyScheduleObject(listing?.operator_weekly_schedule);
    const hasWeeklySchedule = Boolean(weeklySchedule);

    const boundStart = normalizeDateString(listing.availability_start_date);
    const boundEnd = normalizeDateString(listing.availability_end_date);

    const parsedBookings = (Array.isArray(activeOperatorBookings) ? activeOperatorBookings : [])
        .filter(b => {
            if (!b || !b.operator_selected) return false;
            if (excludeBookingId !== null && Number(b.id) === Number(excludeBookingId)) return false;
            const st = String(b.status || "").toLowerCase();
            return st === "pending" || st === "accepted";
        })
        .map(b => ({
            id: b.id,
            status: String(b.status || "").toLowerCase(),
            booking_date: normalizeDateString(b.booking_date),
            booking_end_date: normalizeDateString(b.booking_end_date || b.booking_date),
            start_min: parseTimeToMinutes(b.start_time),
            end_min: parseTimeToMinutes(b.end_time),
            start_time: normalizeTimeHHMM(b.start_time),
            end_time: normalizeTimeHHMM(b.end_time)
        }))
        .filter(b => b.booking_date && b.booking_end_date && b.start_min !== null && b.end_min !== null);

    const reasons = [];
    const dailyBreakdown = [];
    const availableDates = [];
    const unavailableDates = [];

    for (const dateStr of dates) {
        const dayIssues = [];
        const sched = scheduleByDate.get(dateStr) || null;
        const dayKey = getWeekdayKey(dateStr);
        const weeklyDay = hasWeeklySchedule && dayKey ? (weeklySchedule[dayKey] || null) : null;
        let effectiveWorkingHours = { start_time: DEFAULT_OPERATOR_START_TIME, end_time: DEFAULT_OPERATOR_END_TIME };
        let effectiveBreaks = [];

        if ((boundStart && dateStr < boundStart) || (boundEnd && dateStr > boundEnd)) {
            dayIssues.push(`Operator unavailable on ${dateStr} (outside machinery listing dates ${boundStart || "..."} to ${boundEnd || "..."}).`);
        } else if (sched) {
            if (sched.is_blocked) {
                const typeTag = sched.exception_type === "holiday"
                    ? "Holiday"
                    : (sched.exception_type === "personal_work" ? "Personal work" : "not selected by owner");
                const customReason = sched.block_reason && sched.block_reason !== "Operator unavailable on this date"
                    ? sched.block_reason
                    : typeTag;
                dayIssues.push(`Operator unavailable on ${dateStr} (${customReason}).`);
                effectiveWorkingHours = null;
            } else {
                const isFullDaySimple = sched.start_time === "00:00" && sched.end_time === "23:59";
                effectiveWorkingHours = { start_time: sched.start_time, end_time: sched.end_time };
                effectiveBreaks = sched.breaks || [];
                const schedStartMin = parseTimeToMinutes(sched.start_time);
                const schedEndMin = parseTimeToMinutes(sched.end_time);
                if (!isFullDaySimple && (reqStartMin < schedStartMin || reqEndMin > schedEndMin)) {
                    dayIssues.push(
                        `Operator works ${formatTime12h(sched.start_time)} – ${formatTime12h(sched.end_time)} on ${dateStr}; requested ${formatTime12h(reqStartMin)} – ${formatTime12h(reqEndMin)} is outside working hours.`
                    );
                }
                for (const brk of effectiveBreaks) {
                    const bStart = parseTimeToMinutes(brk.start_time);
                    const bEnd = parseTimeToMinutes(brk.end_time);
                    if (timesOverlap(reqStartMin, reqEndMin, bStart, bEnd)) {
                        dayIssues.push(
                            `Operator is on ${brk.label || "break"} (${formatTime12h(brk.start_time)} – ${formatTime12h(brk.end_time)}) on ${dateStr}.`
                        );
                    }
                }
                for (const slot of sched.blocked_slots) {
                    const sStart = parseTimeToMinutes(slot.start_time);
                    const sEnd = parseTimeToMinutes(slot.end_time);
                    if (timesOverlap(reqStartMin, reqEndMin, sStart, sEnd)) {
                        dayIssues.push(
                            `Operator slot ${formatTime12h(slot.start_time)} – ${formatTime12h(slot.end_time)} on ${dateStr} is blocked${slot.reason ? ` (${slot.reason})` : ""}.`
                        );
                    }
                }
            }
        } else if (hasWeeklySchedule) {
            if (!weeklyDay || !weeklyDay.enabled) {
                const capDay = dayKey ? dayKey.charAt(0).toUpperCase() + dayKey.slice(1) : dateStr;
                dayIssues.push(`Operator is unavailable on ${capDay}s (${dateStr}) per weekly schedule.`);
                effectiveWorkingHours = null;
            } else {
                effectiveWorkingHours = { start_time: weeklyDay.start_time, end_time: weeklyDay.end_time };
                const wStartMin = parseTimeToMinutes(weeklyDay.start_time);
                const wEndMin = parseTimeToMinutes(weeklyDay.end_time);
                if (reqStartMin < wStartMin || reqEndMin > wEndMin) {
                    dayIssues.push(
                        `Operator works ${formatTime12h(weeklyDay.start_time)} – ${formatTime12h(weeklyDay.end_time)} on ${dateStr}; requested ${formatTime12h(reqStartMin)} – ${formatTime12h(reqEndMin)} is outside working hours.`
                    );
                }
                if (weeklyDay.break_start && weeklyDay.break_end) {
                    effectiveBreaks = [{
                        start_time: weeklyDay.break_start,
                        end_time: weeklyDay.break_end,
                        label: "Scheduled Break"
                    }];
                    const bStart = parseTimeToMinutes(weeklyDay.break_start);
                    const bEnd = parseTimeToMinutes(weeklyDay.break_end);
                    if (timesOverlap(reqStartMin, reqEndMin, bStart, bEnd)) {
                        dayIssues.push(
                            `Operator is on scheduled break (${formatTime12h(weeklyDay.break_start)} – ${formatTime12h(weeklyDay.break_end)}) on ${dateStr}.`
                        );
                    }
                }
            }
        } else if (hasCustomSchedule) {
            effectiveWorkingHours = null;
            dayIssues.push(`Operator unavailable on ${dateStr} (not selected as an available operator date).`);
        }

        const conflicts = parsedBookings.filter(b =>
            b.booking_date <= dateStr &&
            b.booking_end_date >= dateStr &&
            timesOverlap(reqStartMin, reqEndMin, b.start_min, b.end_min)
        );
        for (const conflict of conflicts) {
            dayIssues.push(
                `Operator already has a ${conflict.status} booking on ${dateStr} (${formatTime12h(conflict.start_time)} – ${formatTime12h(conflict.end_time)}).`
            );
        }

        dayIssues.forEach(msg => {
            if (!reasons.includes(msg)) reasons.push(msg);
        });
        if (dayIssues.length === 0) {
            availableDates.push(dateStr);
        } else {
            unavailableDates.push(dateStr);
        }

        dailyBreakdown.push({
            date: dateStr,
            weekday: dayKey,
            available: dayIssues.length === 0,
            reason: dayIssues[0] || "Operator available",
            working_hours: effectiveWorkingHours,
            breaks: effectiveBreaks,
            blocked_slots: sched ? sched.blocked_slots : [],
            is_blocked: Boolean((sched && sched.is_blocked) || (hasWeeklySchedule && !sched && (!weeklyDay || !weeklyDay.enabled))),
            block_reason: sched ? sched.block_reason : (hasWeeklySchedule && (!weeklyDay || !weeklyDay.enabled) ? "Weekly off-day" : null),
            exception_type: sched ? sched.exception_type : (hasWeeklySchedule && (!weeklyDay || !weeklyDay.enabled) ? "blocked" : "available"),
            conflicting_bookings: conflicts.map(c => ({
                id: c.id,
                status: c.status,
                start_time: c.start_time,
                end_time: c.end_time
            }))
        });
    }

    const available = reasons.length === 0;
    const weeklySummary = hasWeeklySchedule ? summarizeWeeklySchedule(weeklySchedule) : null;
    const allFullDaySimple = dailyBreakdown.length > 0 && dailyBreakdown.every(d =>
        d.available &&
        d.working_hours &&
        d.working_hours.start_time === "00:00" &&
        d.working_hours.end_time === "23:59" &&
        (!d.breaks || d.breaks.length === 0)
    );
    const defaultSummary = allFullDaySimple
        ? `Full day${dailyBreakdown.length === 1 ? "" : "s"} available (${dailyBreakdown.length} date${dailyBreakdown.length === 1 ? "" : "s"})`
        : weeklySummary;
    const combinedUnavailableReason = unavailableDates.length > 1
        ? `Operator unavailable on ${unavailableDates.join(", ")} (${reasons.join(" ")}).`
        : (reasons[0] || "Operator unavailable on selected dates.");

    return {
        available,
        operatorOffered: true,
        autoSelectWithOperator: available,
        reason: available
            ? (allFullDaySimple
                ? `Operator available across all ${dates.length} selected date${dates.length === 1 ? "" : "s"}.`
                : "Operator available for your selected dates and hours.")
            : combinedUnavailableReason,
        reasons,
        availableDates,
        unavailableDates,
        hasCustomSchedule,
        hasWeeklySchedule,
        weeklySchedule,
        scheduleSummary: defaultSummary,
        dailyBreakdown,
        operatorPrice,
        operatorPriceUnit,
        operatorDescription,
        operatorExperience
    };
}

/**
 * Builds an immutable JSON snapshot of the operator schedule matched at booking time
 * so future owner schedule modifications never mutate existing confirmed bookings.
 */
function buildBookingOperatorScheduleSnapshot({ evaluation, startTime, endTime, bookingDate, bookingEndDate }) {
    if (!evaluation || !evaluation.operatorOffered) return null;
    const reqStart = normalizeTimeHHMM(startTime, DEFAULT_OPERATOR_START_TIME);
    const reqEnd = normalizeTimeHHMM(endTime, DEFAULT_OPERATOR_END_TIME);
    return {
        booking_date: normalizeDateString(bookingDate),
        booking_end_date: normalizeDateString(bookingEndDate || bookingDate),
        requested_start_time: reqStart,
        requested_end_time: reqEnd,
        operator_experience: evaluation.operatorExperience || null,
        has_custom_schedule: Boolean(evaluation.hasCustomSchedule),
        dates: (evaluation.dailyBreakdown || []).map(day => ({
            date: day.date,
            working_hours: day.working_hours || { start_time: reqStart, end_time: reqEnd },
            breaks: day.breaks || []
        }))
    };
}

module.exports = {
    DEFAULT_OPERATOR_START_TIME,
    DEFAULT_OPERATOR_END_TIME,
    WEEKDAY_KEYS,
    ORDERED_WEEKDAY_KEYS,
    EXCEPTION_TYPES,
    getWeekdayKey,
    parseWeeklyScheduleObject,
    validateAndNormalizeWeeklySchedule,
    summarizeWeeklySchedule,
    normalizeDateString,
    parseTimeToMinutes,
    normalizeTimeHHMM,
    formatTime12h,
    timesOverlap,
    enumerateDatesInclusive,
    normalizeTimeWindows,
    validateAndNormalizeOperatorSchedules,
    buildSchedulesFromAvailableDates,
    serializeScheduleRow,
    evaluateOperatorAvailability,
    buildBookingOperatorScheduleSnapshot
};
