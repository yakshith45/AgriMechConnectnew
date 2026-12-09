const machineryContainer = document.getElementById("machineryList");
const bookingContainer = document.getElementById("farmerBookingList");
const farmerLocationName = document.getElementById("farmerLocationName");
const resultsSummary = document.getElementById("resultsSummary");
const errorElement = document.getElementById("machineryError");
const filterMessage = document.getElementById("filterMessage");
const searchInput = document.getElementById("machinerySearchInput");
const minPriceInput = document.getElementById("minPrice");
const maxPriceInput = document.getElementById("maxPrice");
const villageFilterInput = document.getElementById("villageFilter");
const availabilityFilterInput = document.getElementById("availabilityFilter");
const tankCapacityInput = document.getElementById("sprayerTankCapacity");
const horsepowerRangeInput = document.getElementById("tractorHorsepowerRange");
const horsepowerFilter = document.getElementById("tractorHorsepowerFilter");
const sprayerTankCapacityFilter = document.getElementById("sprayerTankCapacityFilter");
const brandFilterInput = document.getElementById("brandFilter");
const modelFilterInput = document.getElementById("modelFilter");
const conditionFilterInput = document.getElementById("conditionFilter");
if (modelFilterInput) {
    modelFilterInput.addEventListener("input", () => {
        if (typeof renderMachinery === "function") renderMachinery();
    });
}
if (brandFilterInput && brandFilterInput.type === "text") {
    brandFilterInput.addEventListener("input", () => {
        if (typeof renderMachinery === "function") renderMachinery();
    });
}
const clearKeywordSearch = document.getElementById("clearKeywordSearch");
const saveFilterPreferencesBtn = document.getElementById("saveFilterPreferencesBtn");
const filterSavedToast = document.getElementById("filterSavedToast");
const resultsCountBadge = document.getElementById("resultsCountBadge");
const activeFilterCount = document.getElementById("activeFilterCount");
const activeFilterSummary = document.getElementById("activeFilterSummary");
const activeFilterChips = document.getElementById("activeFilterChips");
const machineryFilters = document.getElementById("machineryFilters");
const openFiltersBtn = document.getElementById("openFiltersBtn");
const closeFiltersBtn = document.getElementById("closeFiltersBtn");
const dateInput = document.getElementById("availabilityDate");
const startInput = document.getElementById("availabilityStart");
const endInput = document.getElementById("availabilityEnd");
const dialog = document.getElementById("machineryDialog");
const bookingForm = document.getElementById("bookingForm");
const bookingMessage = document.getElementById("bookingMessage");
const bookingSubmit = document.getElementById("bookingSubmit");
const bookingEstimate = document.getElementById("bookingEstimate");
const dialogMachineDetails = document.getElementById("dialogMachineDetails");
const bookingSummary = document.getElementById("bookingSummary");
const mapSection = document.getElementById("machineryMapSection");
const detailsModal = document.getElementById("machineryDetailsModal");
const closeMachineryDetailsModal = document.getElementById("closeMachineryDetailsModal");
const closeDetailsButton = document.getElementById("closeDetailsButton");
const detailsChatOwnerButton = document.getElementById("detailsChatOwnerButton");
const detailsBookNowButton = document.getElementById("detailsBookNowButton");
const machineryDetailsBody = document.getElementById("machineryDetailsBody");
const authPromptModal = document.getElementById("authPromptModal");
const closeAuthPromptModal = document.getElementById("closeAuthPromptModal");
const authPromptCancelBtn = document.getElementById("authPromptCancelBtn");
const authPromptTitle = document.getElementById("authPromptTitle");
const authPromptDescription = document.getElementById("authPromptDescription");
const authPromptContext = document.getElementById("authPromptContext");
const authPromptLoginLink = document.getElementById("authPromptLoginLink");
const authPromptRegisterLink = document.getElementById("authPromptRegisterLink");
const navLoginLink = document.getElementById("navLoginLink");
const navRegisterLink = document.getElementById("navRegisterLink");
const logoutLink = document.getElementById("logoutLink");
const navMyBookingsLink = document.getElementById("navMyBookings");
const navMessagesLink = document.getElementById("navMessagesLink");

const categoryCards = Array.from(document.querySelectorAll(".market-category-card"));
const showAllCategoriesButton = document.getElementById("showAllCategories");
const radiusButtons = Array.from(document.querySelectorAll(".radius-button"));
const distanceRangeSlider = document.getElementById("distanceRangeSlider");
const distanceValueBubble = document.getElementById("distanceValueBubble");
const distanceCurrentDisplay = document.getElementById("distanceCurrentDisplay");
const priceRangeSlider = document.getElementById("priceRangeSlider");
const priceValueBubble = document.getElementById("priceValueBubble");
const priceMinLimit = document.getElementById("priceMinLimit");
const priceMaxLimit = document.getElementById("priceMaxLimit");
const priceUnitDayBtn = document.getElementById("priceUnitDayBtn");
const priceUnitHourBtn = document.getElementById("priceUnitHourBtn");
const pricePresetButtons = Array.from(document.querySelectorAll(".price-preset-pill"));
const navBookingsBadge = document.getElementById("navBookingsBadge");
const quickDistancePillBtn = document.getElementById("quickDistancePillBtn");
const quickBudgetPillBtn = document.getElementById("quickBudgetPillBtn");
const quickDistanceBadgeText = document.getElementById("quickDistanceBadgeText");
const quickBudgetBadgeText = document.getElementById("quickBudgetBadgeText");
const mapListingsCountBadge = document.getElementById("mapListingsCountBadge");
const fitMapBoundsBtn = document.getElementById("fitMapBoundsBtn");
const farmerBookingTabsEl = document.getElementById("farmerBookingTabs");

const DEFAULT_RADIUS_KM = 25;
const DEFAULT_CENTER = { latitude: 12.561, longitude: 75.387 };
const CATEGORIES = {
    all: { title: "All Machinery", icon: "✨", image: "images/All%20Machinery_%20Modern%20Farm%20Lineup.png" },
    tractor: { title: "Tractor", icon: "🚜", image: "images/Mahindra%20Tractor%20in%20Sunny%20Fields.png" },
    harvester: { title: "Harvester", icon: "🌾", image: "images/8.%20Combine%20Harvester%20Working%2C%20Uses%2C%20and%20Importance-min%20(1)_0.jpg.jpeg" },
    rotavator: { title: "Tiller / Rotavator", icon: "⚙️", image: "images/Tractor-Mounted-Rotavator.jpg" },
    "power-tiller": { title: "Power Tiller", icon: "🚜", image: "images/Walk-Behind-Power-Tiller.jpg" },
    "adike-sprayer": { title: "Adike (Arecanut) Sprayer", icon: "🌴", image: "images/Areca%20Palm%20Orchard%20Sprayer%20in%20Mist.png" },
    drone: { title: "Agricultural Drone", icon: "🛸", image: "images/Agricultural%20Drone%20Spraying%20Green%20Crops.png" },
    trailer: { title: "Trailer", icon: "🚛", image: "images/trailer.jpg" },
    other: { title: "Other Machinery", icon: "🛠️", image: "images/All%20Machinery_%20Modern%20Farm%20Lineup.png" }
};

let signedInUser = null;
let token = localStorage.getItem("token");
let farmerCoordinates = null;
let radiusKm = DEFAULT_RADIUS_KM;
let category = "all";
let machinery = [];
let farmerBookings = [];
const authorizedOwnerContacts = new Map();
const pendingOwnerContactRequests = new Map();
let selectedMachine = null;
let selectedOperatorChoice = false;
let detailsOperatorUserToggled = false;
let bookingOperatorUserToggled = false;
let bookingOperatorPreference = "auto";
let bookingDeliveryCoords = null;
let lastBookingOperatorEval = null;
let operatorAvailabilityCheckSeq = 0;
let activeDetailsRequestId = 0;

function parseTimeMinutesClient(hhmm) {
    if (!hhmm) return null;
    const m = String(hhmm).trim().match(/^(\d{1,2}):(\d{2})/);
    if (!m) return null;
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (h < 0 || h > 23 || min < 0 || min > 59) return null;
    return h * 60 + min;
}

function enumerateDateStringsClient(startIso, endIso, maxDays = 180) {
    if (!startIso || !endIso || endIso < startIso) return [];
    const list = [];
    const [sy, sm, sd] = startIso.split("-").map(Number);
    for (let i = 0; i < maxDays; i += 1) {
        const dt = new Date(Date.UTC(sy, sm - 1, sd + i));
        const iso = dt.toISOString().slice(0, 10);
        if (iso > endIso) break;
        list.push(iso);
    }
    return list;
}

function timesOverlapClient(s1, e1, s2, e2) {
    return s1 < e2 && e1 > s2;
}

const CLIENT_WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const CLIENT_WEEKDAYS_ORDERED = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const CLIENT_WEEKDAY_SHORT = { monday: "Mon", tuesday: "Tue", wednesday: "Wed", thursday: "Thu", friday: "Fri", saturday: "Sat", sunday: "Sun" };

function parseWeeklyScheduleClient(rawWeekly) {
    if (!rawWeekly) return null;
    let obj = rawWeekly;
    if (typeof rawWeekly === "string") {
        try { obj = JSON.parse(rawWeekly); } catch { return null; }
    }
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
    let hasAny = false;
    const out = {};
    for (const k of CLIENT_WEEKDAYS_ORDERED) {
        if (obj[k] && typeof obj[k] === "object") {
            hasAny = true;
            out[k] = obj[k];
        }
    }
    return hasAny ? out : null;
}

function summarizeWeeklyScheduleClient(rawWeekly) {
    const parsed = parseWeeklyScheduleClient(rawWeekly);
    if (!parsed) return "";
    const parts = [];
    for (const k of CLIENT_WEEKDAYS_ORDERED) {
        const d = parsed[k];
        if (d?.enabled) {
            const brk = d.break_start && d.break_end ? ` (Break ${formatTime12h(d.break_start)}–${formatTime12h(d.break_end)})` : "";
            parts.push(`${CLIENT_WEEKDAY_SHORT[k]} ${formatTime12h(d.start_time)}–${formatTime12h(d.end_time)}${brk}`);
        }
    }
    return parts.length ? parts.join(" · ") : "No working days configured";
}

function evaluateOperatorWindowLocal(machine, startDate, endDate, startTime, endTime) {
    const offered = Boolean(machine && machine.operator_available && Number(machine.operator_price) > 0);
    if (!offered) {
        return {
            available: false,
            operatorOffered: false,
            autoSelectWithOperator: false,
            reason: "Operator Not Available for this machinery. You can book this equipment without an operator.",
            scheduleSummary: "Not available",
            hasCustomSchedule: false
        };
    }

    const reqStart = startDate ? String(startDate).slice(0, 10) : "";
    const reqEnd = endDate ? String(endDate).slice(0, 10) : reqStart;
    const reqStartMin = parseTimeMinutesClient(startTime || "08:00");
    const reqEndMin = parseTimeMinutesClient(endTime || "17:00");
    const weeklySchedule = parseWeeklyScheduleClient(machine.operator_weekly_schedule);
    const hasWeeklySchedule = Boolean(weeklySchedule);
    const weeklySummaryStr = hasWeeklySchedule ? summarizeWeeklyScheduleClient(weeklySchedule) : "";

    if (!reqStart || !reqEnd || reqEnd < reqStart || reqStartMin === null || reqEndMin === null || reqEndMin <= reqStartMin) {
        return {
            available: false,
            operatorOffered: true,
            autoSelectWithOperator: false,
            reason: "Choose valid rental dates and an end time later than the start time to verify operator availability.",
            scheduleSummary: weeklySummaryStr || `${formatTime12h(startTime || "08:00")} – ${formatTime12h(endTime || "18:00")}`,
            hasCustomSchedule: Array.isArray(machine.operator_schedules) && machine.operator_schedules.length > 0
        };
    }

    const schedules = Array.isArray(machine.operator_schedules) ? machine.operator_schedules : [];
    const hasCustomSchedule = schedules.length > 0;
    const schedByDate = new Map(schedules.map(s => [String(s.available_date || "").slice(0, 10), s]));
    const activeOpBookings = Array.isArray(machine.operator_active_bookings) ? machine.operator_active_bookings : [];
    const dates = enumerateDateStringsClient(reqStart, reqEnd);

    const boundStart = machine.availability_start_date ? String(machine.availability_start_date).slice(0, 10) : null;
    const boundEnd = machine.availability_end_date ? String(machine.availability_end_date).slice(0, 10) : null;
    const matchedHours = [];
    const availableDates = [];
    const unavailableDates = [];
    const reasons = [];
    let allFullDaySimple = dates.length > 0 && hasCustomSchedule && !hasWeeklySchedule;

    for (const d of dates) {
        const dayIssues = [];
        if ((boundStart && d < boundStart) || (boundEnd && d > boundEnd)) {
            dayIssues.push(`Operator unavailable on ${d} (outside machinery listing dates).`);
        } else {
            const [dy, dm, dd] = d.split("-").map(Number);
            const dayKey = CLIENT_WEEKDAYS[new Date(Date.UTC(dy, dm - 1, dd)).getUTCDay()];
            const weeklyDay = hasWeeklySchedule ? weeklySchedule[dayKey] : null;
            const s = schedByDate.get(d);

            if (s) {
                if (s.is_blocked) {
                    const customReason = s.block_reason && s.block_reason !== "Operator unavailable on this date"
                        ? s.block_reason
                        : "not selected by owner";
                    dayIssues.push(`Operator unavailable on ${d} (${customReason}).`);
                    allFullDaySimple = false;
                } else {
                    const sStartShort = String(s.start_time || "08:00").slice(0, 5);
                    const sEndShort = String(s.end_time || "18:00").slice(0, 5);
                    const isFullDay = sStartShort === "00:00" && sEndShort === "23:59";
                    if (!isFullDay) allFullDaySimple = false;
                    const sStartMin = parseTimeMinutesClient(sStartShort);
                    const sEndMin = parseTimeMinutesClient(sEndShort);
                    if (!isFullDay && sStartMin !== null && sEndMin !== null && (reqStartMin < sStartMin || reqEndMin > sEndMin)) {
                        dayIssues.push(`Operator works ${formatTime12h(sStartShort)} – ${formatTime12h(sEndShort)} on ${d}; requested hours fall outside working hours.`);
                    }
                    for (const brk of (Array.isArray(s.breaks) ? s.breaks : [])) {
                        const bs = parseTimeMinutesClient(brk.start_time);
                        const be = parseTimeMinutesClient(brk.end_time);
                        if (bs !== null && be !== null && timesOverlapClient(reqStartMin, reqEndMin, bs, be)) {
                            dayIssues.push(`Operator is on ${brk.label || "break"} (${formatTime12h(brk.start_time)} – ${formatTime12h(brk.end_time)}) on ${d}.`);
                            allFullDaySimple = false;
                        }
                    }
                    for (const slot of (Array.isArray(s.blocked_slots) ? s.blocked_slots : [])) {
                        const ss = parseTimeMinutesClient(slot.start_time);
                        const se = parseTimeMinutesClient(slot.end_time);
                        if (ss !== null && se !== null && timesOverlapClient(reqStartMin, reqEndMin, ss, se)) {
                            dayIssues.push(`Operator slot ${formatTime12h(slot.start_time)} – ${formatTime12h(slot.end_time)} on ${d} is blocked${slot.reason ? ` (${slot.reason})` : ""}.`);
                            allFullDaySimple = false;
                        }
                    }
                    if (dayIssues.length === 0) {
                        matchedHours.push(isFullDay ? `${d}: Full day` : `${d}: ${formatTime12h(sStartShort)}–${formatTime12h(sEndShort)}`);
                    }
                }
            } else if (hasWeeklySchedule) {
                allFullDaySimple = false;
                if (!weeklyDay || !weeklyDay.enabled) {
                    const capDay = dayKey.charAt(0).toUpperCase() + dayKey.slice(1);
                    dayIssues.push(`Operator is unavailable on ${capDay}s (${d}) per weekly schedule.`);
                } else {
                    const wStartMin = parseTimeMinutesClient(weeklyDay.start_time);
                    const wEndMin = parseTimeMinutesClient(weeklyDay.end_time);
                    if (wStartMin !== null && wEndMin !== null && (reqStartMin < wStartMin || reqEndMin > wEndMin)) {
                        dayIssues.push(`Operator works ${formatTime12h(weeklyDay.start_time)} – ${formatTime12h(weeklyDay.end_time)} on ${d}; requested hours fall outside working hours.`);
                    }
                    if (weeklyDay.break_start && weeklyDay.break_end) {
                        const bs = parseTimeMinutesClient(weeklyDay.break_start);
                        const be = parseTimeMinutesClient(weeklyDay.break_end);
                        if (bs !== null && be !== null && timesOverlapClient(reqStartMin, reqEndMin, bs, be)) {
                            dayIssues.push(`Operator is on scheduled break (${formatTime12h(weeklyDay.break_start)} – ${formatTime12h(weeklyDay.break_end)}) on ${d}.`);
                        }
                    }
                    if (dayIssues.length === 0) {
                        matchedHours.push(`${d}: ${formatTime12h(weeklyDay.start_time)}–${formatTime12h(weeklyDay.end_time)}`);
                    }
                }
            } else if (hasCustomSchedule) {
                allFullDaySimple = false;
                dayIssues.push(`Operator unavailable on ${d} (not selected as an available date).`);
            } else {
                allFullDaySimple = false;
            }
        }

        for (const b of activeOpBookings) {
            if (!b || b.operator_selected === false) continue;
            const bStatus = String(b.status || "").toLowerCase();
            if (!["pending", "accepted"].includes(bStatus)) continue;
            const bStart = String(b.booking_date || "").slice(0, 10);
            const bEnd = String(b.booking_end_date || bStart).slice(0, 10);
            const bStartMin = parseTimeMinutesClient(b.start_time);
            const bEndMin = parseTimeMinutesClient(b.end_time);
            if (bStart <= d && bEnd >= d && bStartMin !== null && bEndMin !== null &&
                timesOverlapClient(reqStartMin, reqEndMin, bStartMin, bEndMin)) {
                dayIssues.push(`Operator already has a ${bStatus} booking on ${d} (${formatTime12h(b.start_time)} – ${formatTime12h(b.end_time)}).`);
            }
        }

        if (dayIssues.length > 0) {
            unavailableDates.push(d);
            dayIssues.forEach(msg => { if (!reasons.includes(msg)) reasons.push(msg); });
        } else {
            availableDates.push(d);
        }
    }

    if (unavailableDates.length > 0) {
        const reasonMsg = unavailableDates.length > 1
            ? `Operator unavailable on ${unavailableDates.join(", ")} (${reasons[0]}).`
            : (reasons[0] || `Operator unavailable on ${unavailableDates[0]}.`);
        return {
            available: false,
            operatorOffered: true,
            autoSelectWithOperator: false,
            reason: reasonMsg,
            reasons,
            availableDates,
            unavailableDates,
            scheduleSummary: unavailableDates.length > 1 ? `Unavailable on ${unavailableDates.join(", ")}` : "Unavailable on selected dates",
            hasCustomSchedule
        };
    }

    const summaryStr = allFullDaySimple
        ? `Full day${dates.length === 1 ? "" : "s"} covered (${dates.length} date${dates.length === 1 ? "" : "s"})`
        : (matchedHours.length
            ? (matchedHours.length <= 2 ? matchedHours.join(" · ") : `${matchedHours.length} scheduled days (${formatTime12h(startTime)} – ${formatTime12h(endTime)})`)
            : (weeklySummaryStr || `${formatTime12h(startTime || "08:00")} – ${formatTime12h(endTime || "18:00")}`));
    return {
        available: true,
        operatorOffered: true,
        autoSelectWithOperator: true,
        reason: allFullDaySimple
            ? `Operator available across all ${dates.length} requested date${dates.length === 1 ? "" : "s"}.`
            : "Operator available for your selected dates and hours.",
        reasons: [],
        availableDates,
        unavailableDates: [],
        scheduleSummary: summaryStr,
        hasCustomSchedule
    };
}

function summarizeBookingOperatorSchedule(booking) {
    const snap = booking?.operator_schedule_snapshot;
    if (!snap || typeof snap !== "object") {
        return `${formatTime12h(booking?.start_time)} – ${formatTime12h(booking?.end_time)}`;
    }
    const dates = Array.isArray(snap.dates) ? snap.dates : [];
    if (!dates.length) {
        return `${formatTime12h(snap.requested_start_time || booking.start_time)} – ${formatTime12h(snap.requested_end_time || booking.end_time)}`;
    }
    const allFull = dates.every(d => {
        const wh = d.working_hours || {};
        return String(wh.start_time || "").slice(0, 5) === "00:00" && String(wh.end_time || "").slice(0, 5) === "23:59";
    });
    if (allFull) {
        return dates.length === 1
            ? `${dates[0].date} (Full Day)`
            : `${dates.length} available dates (${dates[0].date} to ${dates[dates.length - 1].date})`;
    }
    if (dates.length === 1) {
        const d = dates[0];
        const wh = d.working_hours || {};
        return `${d.date} (${formatTime12h(wh.start_time || booking.start_time)} – ${formatTime12h(wh.end_time || booking.end_time)})`;
    }
    return `${dates.length} scheduled days (${dates[0].date} to ${dates[dates.length - 1].date})`;
}

function roundCurrencyClient(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return 0;
    return Math.round((num + Number.EPSILON) * 100) / 100;
}

function formatUnitDisplayLabel(unit) {
    const u = String(unit || "day").trim().toLowerCase();
    if (u === "hour") return "Per Hour";
    if (u === "week") return "Per Week";
    return "Per Day";
}

function calculateUnitSubtotalClient(rate, unit, days, totalHours) {
    const r = Number(rate);
    const u = String(unit || "day").trim().toLowerCase();
    if (!Number.isFinite(r) || r < 0) return 0;
    if (u === "hour") return roundCurrencyClient(r * totalHours);
    if (u === "week") return roundCurrencyClient(r * (days / 7));
    return roundCurrencyClient(r * days);
}

function formatDurationFormulaText(unit, days, hoursPerDay, totalHours) {
    const u = String(unit || "day").trim().toLowerCase();
    if (u === "hour") {
        const hrsFmt = Number.isInteger(totalHours) ? totalHours : Number(totalHours.toFixed(2));
        const perDayFmt = Number.isInteger(hoursPerDay) ? hoursPerDay : Number(hoursPerDay.toFixed(2));
        return `${hrsFmt} hr${hrsFmt === 1 ? "" : "s"} (${days}d × ${perDayFmt}h/d)`;
    }
    if (u === "week") {
        const wks = days / 7;
        const wksFmt = Number.isInteger(wks) ? wks : Number(wks.toFixed(2));
        return `${days} day${days === 1 ? "" : "s"} / 7-day wk (${wksFmt} wk)`;
    }
    return `${days} day${days === 1 ? "" : "s"}`;
}

function pruneAuthorizedOwnerContacts(bookings = farmerBookings) {
    if (!Array.isArray(bookings)) {
        authorizedOwnerContacts.clear();
        return;
    }
    const acceptedIds = new Set(
        bookings
            .filter(booking => booking && booking.id != null && String(booking.status || "").toLowerCase() === "accepted")
            .map(booking => String(booking.id))
    );
    for (const key of authorizedOwnerContacts.keys()) {
        if (!acceptedIds.has(key)) {
            authorizedOwnerContacts.delete(key);
        }
    }
}

async function fetchAuthorizedOwnerContact(bookingId) {
    if (!isAuthenticatedFarmer() || bookingId == null) return null;
    const key = String(bookingId);
    const matchingBooking = Array.isArray(farmerBookings)
        ? farmerBookings.find(booking => String(booking.id) === key && String(booking.status || "").toLowerCase() === "accepted")
        : null;
    if (!matchingBooking) {
        authorizedOwnerContacts.delete(key);
        return null;
    }
    if (pendingOwnerContactRequests.has(key)) {
        return pendingOwnerContactRequests.get(key);
    }

    const requestPromise = (async () => {
        try {
            const response = await AgriMachApi.request(
                `/bookings/${encodeURIComponent(key)}/owner-contact`,
                {
                    headers: apiHeaders(),
                    noRetry: true
                }
            );
            const verifiedPhone = typeof response?.owner_phone === "string" && response.owner_phone.trim()
                ? response.owner_phone.trim()
                : null;
            const entry = {
                authorized: true,
                owner_name: response?.owner_name || matchingBooking.owner_name || null,
                owner_phone: verifiedPhone
            };
            authorizedOwnerContacts.set(key, entry);
            return entry;
        } catch (error) {
            if (error?.status === 401 || error?.status === 403 || error?.status === 404) {
                authorizedOwnerContacts.delete(key);
                if (error?.status === 403 && Array.isArray(farmerBookings)) {
                    const stale = farmerBookings.find(b => String(b.id) === key);
                    if (stale && stale.status === "accepted") {
                        stale.status = "rejected";
                        stale.owner_phone = null;
                    }
                }
                return { authorized: false, owner_phone: null };
            }
            return null;
        } finally {
            pendingOwnerContactRequests.delete(key);
        }
    })();

    pendingOwnerContactRequests.set(key, requestPromise);
    return requestPromise;
}
let map = null;
let mapMarkers = null;
let farmerMarker = null;
let farmerRadiusCircle = null;

function isAuthenticatedFarmer() {
    const activeToken = localStorage.getItem("token") || token;
    return Boolean(activeToken && signedInUser && signedInUser.role === "farmer");
}

function buildMachineActionRedirectUrl(machine, action = "book") {
    if (!machine || machine.id == null) return "farmer-dashboard.html";
    return `farmer-dashboard.html?machineId=${encodeURIComponent(String(machine.id))}&action=${encodeURIComponent(action)}`;
}

function openAuthPromptModal({
    title = "Farmer Login Required",
    description = "You can browse available machinery freely without logging in. Sign in or create a free Farmer account to book machinery, contact owners, or view your bookings.",
    redirectUrl = "farmer-dashboard.html",
    machine = null
} = {}) {
    if (!authPromptModal) {
        window.location.assign(`login.html?redirect=${encodeURIComponent(redirectUrl)}`);
        return;
    }
    if (detailsModal?.open) {
        detailsModal.close();
    }
    if (authPromptTitle) authPromptTitle.textContent = title;
    if (authPromptDescription) authPromptDescription.textContent = description;
    if (authPromptContext) {
        if (machine) {
            authPromptContext.replaceChildren();
            const machineStrong = document.createElement("strong");
            machineStrong.textContent = machine.name || "Agricultural Machinery";
            const machineMeta = document.createElement("span");
            const locationText = machine.location ? ` · ${machine.location}` : "";
            machineMeta.textContent = `${money(machine.price)} / ${machine.price_unit || "day"}${locationText}`;
            authPromptContext.append(machineStrong, machineMeta);
            authPromptContext.hidden = false;
        } else {
            authPromptContext.hidden = true;
            authPromptContext.replaceChildren();
        }
    }
    if (authPromptLoginLink) {
        authPromptLoginLink.href = `login.html?redirect=${encodeURIComponent(redirectUrl)}`;
    }
    if (authPromptRegisterLink) {
        authPromptRegisterLink.href = `register.html?role=farmer&redirect=${encodeURIComponent(redirectUrl)}`;
    }
    if (typeof authPromptModal.showModal === "function" && !authPromptModal.open) {
        authPromptModal.showModal();
    }
}

function guardProtectedAction(options = {}) {
    if (isAuthenticatedFarmer()) {
        return true;
    }
    if (token && signedInUser?.role === "owner") {
        window.location.replace("owner-dashboard.html");
        return false;
    }
    openAuthPromptModal(options);
    return false;
}

function syncMarketplaceAuthUI() {
    const loggedInFarmer = isAuthenticatedFarmer();
    if (logoutLink) logoutLink.hidden = !loggedInFarmer;
    if (navLoginLink) navLoginLink.hidden = loggedInFarmer;
    if (navRegisterLink) navRegisterLink.hidden = loggedInFarmer;
    if (navBookingsBadge && !loggedInFarmer) navBookingsBadge.hidden = true;
    const navUnreadBadge = document.getElementById("navUnreadBadge");
    if (navUnreadBadge && !loggedInFarmer) navUnreadBadge.hidden = true;

    const locationEyebrow = document.querySelector(".farmer-location-details small");
    const changeLocationBtn = document.querySelector(".change-location-btn");
    if (!loggedInFarmer) {
        if (locationEyebrow) locationEyebrow.textContent = "PUBLIC BROWSING AREA";
        if (farmerLocationName) farmerLocationName.textContent = "Sullia Center, Karnataka (25 km radius)";
        if (changeLocationBtn) changeLocationBtn.textContent = "Set Location";
    } else if (locationEyebrow) {
        locationEyebrow.textContent = "YOUR CONFIRMED LOCATION";
    }
}

function renderGuestBookingsNotice() {
    if (!bookingContainer) return;
    bookingContainer.replaceChildren();
    const notice = document.createElement("div");
    notice.className = "farmer-guest-bookings-card";
    notice.innerHTML = `
        <div class="farmer-guest-bookings-copy">
            <h3>Sign in to Book &amp; Manage Requests</h3>
            <p>Browse machinery, rates, locations, and available dates freely. Log in or register as a Farmer to send booking requests, chat with owners, and unlock accepted owner contact numbers.</p>
        </div>
        <div class="farmer-guest-bookings-actions">
            <a href="login.html?redirect=farmer-dashboard.html" class="btn btn-accent">Log In to Book</a>
            <a href="register.html?role=farmer&redirect=farmer-dashboard.html" class="btn btn-outline">Create Farmer Account</a>
        </div>
    `;
    bookingContainer.append(notice);
}

async function handlePendingDeepLinkAction() {
    if (!isAuthenticatedFarmer()) return;
    const params = new URLSearchParams(window.location.search);
    const machineId = params.get("machineId");
    const action = params.get("action");
    if (!machineId && !action) return;

    window.history.replaceState({}, "", "farmer-dashboard.html");
    if (!machineId) return;

    let targetMachine = machinery.find(item => String(item.id) === String(machineId));
    if (!targetMachine) {
        try {
            targetMachine = await AgriMachApi.request(`/machinery/public/${encodeURIComponent(machineId)}`);
        } catch {
            return;
        }
    }
    if (!targetMachine) return;

    if (action === "chat") {
        window.location.assign(`messages.html?machinery_id=${encodeURIComponent(String(targetMachine.id))}`);
    } else if (action === "details") {
        openMachineDetailsModal(targetMachine);
    } else {
        openBookingDialog(targetMachine);
    }
}

// Timezone-Safe Date Utilities & Helpers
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
    return diffDays + 1;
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

function escapeHtml(str) {
    if (str == null) return "";
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function highlightCard(machineId) {
    const card = document.querySelector(`.nearby-machinery-card[data-machine-id="${machineId}"]`);
    if (card) {
        card.scrollIntoView({ behavior: "smooth", block: "center" });
        card.classList.add("card-map-highlight");
        setTimeout(() => card.classList.remove("card-map-highlight"), 2200);
    }
}

function focusOnMap(machine) {
    if (!machine || !machine.latitude || !machine.longitude) return;
    setResultView("map");
    if (map) {
        map.flyTo([Number(machine.latitude), Number(machine.longitude)], 14, { animate: true, duration: 0.8 });
        if (mapMarkers) {
            mapMarkers.eachLayer(layer => {
                const latLng = layer.getLatLng();
                if (Math.abs(latLng.lat - Number(machine.latitude)) < 0.0001 && Math.abs(latLng.lng - Number(machine.longitude)) < 0.0001) {
                    layer.openPopup();
                }
            });
        }
    }
}

function updateMapRadiusCircle() {
    if (!farmerRadiusCircle || !farmerCoordinates) return;
    const center = [farmerCoordinates.latitude, farmerCoordinates.longitude];
    farmerRadiusCircle.setLatLng(center);
    farmerRadiusCircle.setRadius(radiusKm * 1000);
}
let searchTerm = "";
let searchTimer = null;
let resultView = "list";
let refreshTimer = null;
let lastRenderedMachinery = [];
let activeFarmerBookingStatus = "all";
const expandedFarmerBookingIds = new Set();

function filterEntries() {
    const entries = [];
    if (radiusKm !== DEFAULT_RADIUS_KM) entries.push({ key: "radius", label: `Within ${radiusKm} km` });
    if (category !== "all") entries.push({ key: "category", label: CATEGORIES[category]?.title || category });
    if (searchInput?.value.trim()) entries.push({ key: "keyword", label: `Keyword: ${searchInput.value.trim()}` });
    if (villageFilterInput?.value.trim()) entries.push({ key: "village", label: `Pickup: ${villageFilterInput.value.trim()}` });
    if (minPriceInput?.value) entries.push({ key: "minPrice", label: `Min ${money(minPriceInput.value)}` });
    if (maxPriceInput?.value) entries.push({ key: "maxPrice", label: `Max ${money(maxPriceInput.value)}` });
    if (horsepowerRangeInput?.value) entries.push({ key: "horsepower", label: `${horsepowerRangeInput.value} HP` });
    if (tankCapacityInput?.value) entries.push({ key: "tankCapacity", label: `${tankCapacityInput.value} L tank` });
    if (brandFilterInput?.value.trim()) entries.push({ key: "brand", label: `Brand: ${brandFilterInput.value.trim()}` });
    if (conditionFilterInput?.value) entries.push({ key: "condition", label: conditionFilterInput.value });
    if (dateInput?.value) entries.push({ key: "date", label: `Date: ${readableBookingDate(dateInput.value)}` });
    if (startInput?.value) entries.push({ key: "start", label: `From ${startInput.value}` });
    if (endInput?.value) entries.push({ key: "end", label: `Until ${endInput.value}` });
    if (availabilityFilterInput?.value && availabilityFilterInput.value !== "any") {
        entries.push({ key: "availability", label: "No owner-set limits" });
    }
    return entries;
}

function updateQuickFilterPills() {
    if (quickDistanceBadgeText) {
        quickDistanceBadgeText.textContent = `Within ${radiusKm} km`;
    }
    if (quickDistancePillBtn) {
        quickDistancePillBtn.classList.toggle("is-filtered", radiusKm !== DEFAULT_RADIUS_KM);
    }
    const minVal = minPriceInput?.value ? Number(minPriceInput.value) : null;
    const maxVal = maxPriceInput?.value ? Number(maxPriceInput.value) : null;
    if (quickBudgetBadgeText) {
        if (Number.isFinite(minVal) && Number.isFinite(maxVal) && minVal >= 0 && maxVal > 0) {
            quickBudgetBadgeText.textContent = `${money(minVal)}–${money(maxVal)}`;
        } else if (Number.isFinite(maxVal) && maxVal > 0) {
            quickBudgetBadgeText.textContent = `Up to ${money(maxVal)}`;
        } else if (Number.isFinite(minVal) && minVal > 0) {
            quickBudgetBadgeText.textContent = `Min ${money(minVal)}`;
        } else {
            quickBudgetBadgeText.textContent = "Any Price";
        }
    }
    if (quickBudgetPillBtn) {
        quickBudgetPillBtn.classList.toggle("is-filtered", Boolean(minPriceInput?.value || maxPriceInput?.value));
    }
}

function updateFilterSummary() {
    const entries = filterEntries();
    if (activeFilterCount) {
        activeFilterCount.textContent = String(entries.length);
        activeFilterCount.hidden = entries.length === 0;
    }
    if (activeFilterSummary) {
        activeFilterSummary.textContent = entries.length
            ? `${entries.length} active filter${entries.length === 1 ? "" : "s"} selected`
            : "Showing all available machinery";
        activeFilterSummary.hidden = entries.length === 0;
    }
    updateQuickFilterPills();
    if (!activeFilterChips) return;
    activeFilterChips.replaceChildren();
    entries.forEach(entry => {
        const chip = document.createElement("span");
        chip.className = "active-filter-chip";
        chip.textContent = entry.label;
        const remove = document.createElement("button");
        remove.type = "button";
        remove.setAttribute("aria-label", `Remove ${entry.label}`);
        remove.textContent = "×";
        remove.addEventListener("click", () => removeFilter(entry.key));
        chip.append(remove);
        activeFilterChips.append(chip);
    });
}

function removeFilter(key) {
    if (key === "radius") {
        syncDistanceUI(DEFAULT_RADIUS_KM, false);
    } else if (key === "category") {
        category = "all";
        categoryCards.forEach(button => {
            const active = button.dataset.category === "all";
            button.classList.toggle("active", active);
            button.setAttribute("aria-pressed", String(active));
        });
        showAllCategoriesButton?.setAttribute("aria-pressed", "true");
        updateSpecificationFilterVisibility();
    } else if (key === "minPrice" || key === "maxPrice") {
        if (key === "minPrice" && minPriceInput) minPriceInput.value = "";
        if (key === "maxPrice" && maxPriceInput) maxPriceInput.value = "";
        syncPriceInputsToUI();
    } else {
        const controls = {
            keyword: searchInput,
            village: villageFilterInput,
            minPrice: minPriceInput,
            maxPrice: maxPriceInput,
            horsepower: horsepowerRangeInput,
            tankCapacity: tankCapacityInput,
            brand: brandFilterInput,
            condition: conditionFilterInput,
            date: dateInput,
            start: startInput,
            end: endInput
        };
        const control = controls[key];
        if (control) control.value = key === "availability" ? "any" : "";
        if (key === "availability" && availabilityFilterInput) availabilityFilterInput.value = "any";
        if (key === "keyword") {
            searchTerm = "";
            if (clearKeywordSearch) clearKeywordSearch.hidden = true;
        }
    }
    updateFilterSummary();
    if (key === "keyword" || key === "village" || key === "brand" || key === "condition") {
        renderMachinery();
    } else {
        loadMachinery();
    }
}

function setFiltersOpen(open) {
    if (!machineryFilters || !openFiltersBtn) return;
    machineryFilters.hidden = !open;
    machineryFilters.classList.toggle("is-open", open);
    machineryFilters.setAttribute("aria-hidden", String(!open));
    openFiltersBtn.setAttribute("aria-expanded", String(open));
    if (open) {
        window.setTimeout(() => closeFiltersBtn?.focus(), 0);
    } else if (machineryFilters.contains?.(document.activeElement)) {
        openFiltersBtn.focus();
    }
}

function localDateString(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function tomorrowDateString() {
    const date = new Date();
    date.setDate(date.getDate() + 1);
    return localDateString(date);
}

function apiHeaders(json = false) {
    const activeToken = localStorage.getItem("token") || token;
    return {
        ...(json ? { "Content-Type": "application/json" } : {}),
        Authorization: `Bearer ${activeToken}`
    };
}

function calculateDistanceKm(first, second) {
    const radians = value => value * Math.PI / 180;
    const latitudeDelta = radians(second.latitude - first.latitude);
    const longitudeDelta = radians(second.longitude - first.longitude);
    const angle = 2 * Math.asin(Math.sqrt(
        Math.sin(latitudeDelta / 2) ** 2 +
        Math.cos(radians(first.latitude)) *
        Math.cos(radians(second.latitude)) *
        Math.sin(longitudeDelta / 2) ** 2
    ));
    return 6371 * angle;
}

function money(value) {
    const amount = Number(value);
    return Number.isFinite(amount)
        ? new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(amount)
        : "Price not provided";
}

function readableBookingDate(value) {
    if (!value) return "Date unavailable";
    const str = String(value).slice(0, 10);
    const parts = str.split("-");
    if (parts.length === 3) {
        const year = Number(parts[0]);
        const month = Number(parts[1]) - 1;
        const day = Number(parts[2]);
        const date = new Date(year, month, day);
        if (Number.isFinite(date.getTime())) {
            return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(date);
        }
    }
    const fallback = new Date(value);
    return Number.isFinite(fallback.getTime())
        ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(fallback)
        : String(value);
}

function selectedSchedule() {
    return {
        booking_date: dateInput.value,
        start_time: startInput.value,
        end_time: endInput.value
    };
}

function validSchedule(schedule) {
    return Boolean(
        schedule.booking_date &&
        schedule.start_time &&
        schedule.end_time &&
        schedule.end_time > schedule.start_time
    );
}

function setError(text) {
    errorElement.textContent = text;
    errorElement.hidden = !text;
}

function createPhoto(machine, className) {
    const wrapper = document.createElement("div");
    wrapper.className = `${className}-wrap`;
    const categoryInfo = categoryInfoFor(machine.type);
    const imageSource = machine.image_url || categoryInfo?.image;
    if (imageSource) {
        const image = document.createElement("img");
        image.className = className;
        image.src = imageSource;
        image.alt = machine.image_url
            ? machine.name ? `${machine.name} photo` : "Machinery photo"
            : `${categoryInfo.title} category photo`;
        image.loading = "lazy";
        image.addEventListener("error", () => {
            wrapper.replaceChildren(createPhotoPlaceholder(machine.type));
        }, { once: true });
        wrapper.append(image);
    } else {
        wrapper.append(createPhotoPlaceholder(machine.type));
    }
    return wrapper;
}

function createPhotoPlaceholder(type) {
    const placeholder = document.createElement("div");
    placeholder.className = "machinery-photo-placeholder";
    const categoryInfo = categoryInfoFor(type) || { key: "legacy", icon: "🧰", title: "Legacy machinery" };
    placeholder.dataset.category = categoryInfo.key;
    const icon = document.createElement("span");
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = categoryInfo.icon;
    const label = document.createElement("small");
    label.textContent = "Owner photo not provided";
    const title = document.createElement("strong");
    title.textContent = categoryInfo.title;
    placeholder.append(icon, title, label);
    return placeholder;
}

function categoryInfoFor(type) {
    const normalized = String(type || "").toLowerCase();
    let key = null;
    if (normalized.includes("tractor")) key = "tractor";
    else if (normalized.includes("harvester") || normalized.includes("combine")) key = "harvester";
    else if (normalized.includes("power tiller") || normalized.includes("powertiller")) key = "power-tiller";
    else if (normalized.includes("tiller") || normalized.includes("rotavator") || normalized.includes("cultivator")) key = "rotavator";
    else if (normalized.includes("adike") || normalized.includes("arecanut") || normalized.includes("areca")) key = "adike-sprayer";
    else if (normalized.includes("drone")) key = "drone";
    else if (normalized.includes("trailer")) key = "trailer";
    else if (normalized) key = "other";
    if (!key) return null;
    let localizedTitle = CATEGORIES[key]?.title || type || "Machinery";
    const i18nCatKeyMap = {
        "tractor": "categories.tractor",
        "harvester": "categories.harvester",
        "rotavator": "categories.rotavator",
        "power-tiller": "categories.powerTiller",
        "adike-sprayer": "categories.adikeSprayer",
        "drone": "categories.drone",
        "trailer": "categories.trailer",
        "other": "categories.other"
    };
    if (window.AgriMachI18n && i18nCatKeyMap[key]) {
        localizedTitle = AgriMachI18n.t(i18nCatKeyMap[key], localizedTitle);
    }
    return { ...CATEGORIES[key], key, title: localizedTitle };
}

function addFact(parent, label, value) {
    if (value == null || value === "") return;
    const row = document.createElement("div");
    row.className = "machinery-fact";
    const name = document.createElement("span");
    name.textContent = label;
    const content = document.createElement("strong");
    content.textContent = String(value);
    row.append(name, content);
    parent.append(row);
}

function specificationsFor(machine) {
    if (!machine.specifications) return {};
    if (typeof machine.specifications === "object" && !Array.isArray(machine.specifications)) {
        return machine.specifications;
    }
    try {
        const parsed = JSON.parse(machine.specifications);
        return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch (error) {
        console.error("Machinery specifications could not be read:", error);
        return {};
    }
}

function distanceFromFarmer(machine) {
    return Number(machine.distance_km);
}

function matchesSearch(machine) {
    if (brandFilterInput && brandFilterInput.value.trim()) {
        const brandTerm = brandFilterInput.value.trim().toLowerCase();
        if (!String(machine.brand || "").toLowerCase().includes(brandTerm)) {
            return false;
        }
    }
    if (modelFilterInput && modelFilterInput.value.trim()) {
        const modelTerm = modelFilterInput.value.trim().toLowerCase();
        if (!String(machine.model || "").toLowerCase().includes(modelTerm)) {
            return false;
        }
    }
    if (conditionFilterInput && conditionFilterInput.value.trim()) {
        const conditionTerm = conditionFilterInput.value.trim().toLowerCase();
        const machineCondition = String(specificationsFor(machine)?.condition || "").toLowerCase();
        if (!machineCondition.includes(conditionTerm)) {
            return false;
        }
    }
    if (!searchTerm) return true;
    const specificationValues = Object.entries(specificationsFor(machine))
        .flatMap(([key, value]) => [key, ...(Array.isArray(value) ? value : [value])]);
    const searchFields = [
        machine.name,
        machine.type,
        machine.brand,
        machine.model,
        machine.location,
        machine.description,
        machine.owner_name,
        machine.price_unit,
        machine.specifications?.condition,
        ...specificationValues
    ];
    return searchFields.some(value =>
        String(value || "").toLowerCase().includes(searchTerm.toLowerCase())
    );
}

function createMachineCard(machine) {
    const card = document.createElement("article");
    card.className = "nearby-machinery-card";
    card.dataset.machineId = machine.id;

    // Machinery image with Category & Availability badges
    const photo = createPhoto(machine, "nearby-machinery-photo");
    const categoryInfo = categoryInfoFor(machine.type) || { icon: "🚜", title: machine.type || "Machinery" };
    
    const categoryBadge = document.createElement("span");
    categoryBadge.className = "nearby-category-badge";
    categoryBadge.textContent = `${categoryInfo.icon} ${machine.type}`;
    
    const activeSchedule = selectedSchedule();
    const hasDate = Boolean(activeSchedule.booking_date);
    const hasFullTime = Boolean(activeSchedule.booking_date && activeSchedule.start_time && activeSchedule.end_time);

    const t = window.AgriMachI18n ? AgriMachI18n.t : (k, fallback) => fallback;
    let availabilityBadgeText = t("status.unavailable", "Unavailable");
    let availabilityText = t("status.unavailable", "Unavailable");
    if (machine.availability) {
        if (hasFullTime) {
            availabilityBadgeText = t("farmerDashboard.availSelectedTime", "Available for selected time");
            availabilityText = t("farmerDashboard.availSelectedTime", "Available for selected time");
        } else if (hasDate) {
            availabilityBadgeText = t("status.available", "Available for selected date");
            availabilityText = t("status.available", "Available for selected date");
        } else {
            availabilityBadgeText = t("status.available", "Available");
            availabilityText = t("status.available", "Available for rent");
        }
    }

    const availabilityBadge = document.createElement("span");
    availabilityBadge.className = `nearby-availability-badge ${machine.availability ? "is-available" : "is-unavailable"}`;
    availabilityBadge.textContent = availabilityBadgeText;
    photo.append(categoryBadge, availabilityBadge);

    const content = document.createElement("div");
    content.className = "nearby-machinery-content";

    // Machinery name + brand/model + stock status
    const title = document.createElement("h3");
    title.textContent = machine.name;

    const brandModelLine = [machine.brand, machine.model].filter(Boolean).join(" · ");
    let brandModelEl = null;
    if (brandModelLine) {
        brandModelEl = document.createElement("p");
        brandModelEl.className = "nearby-card-brand-model";
        brandModelEl.textContent = brandModelLine;
    }

    const totalStock = Math.max(1, Number(machine.total_quantity ?? 1));
    const availStock = machine.available_quantity != null ? Math.max(0, Number(machine.available_quantity)) : totalStock;
    const stockPill = document.createElement("span");
    stockPill.className = `card-stock-pill${availStock <= 0 ? " is-out" : ""}`;
    stockPill.textContent = availStock <= 0
        ? "Out of Stock / Fully Booked"
        : `Available: ${availStock} of ${totalStock} unit${totalStock === 1 ? "" : "s"}`;

    // Rental price
    const price = document.createElement("div");
    price.className = "nearby-machinery-price";
    const priceAmount = document.createElement("strong");
    priceAmount.innerHTML = `<span class="currency-symbol" style="color: #EAB308; margin-right: 2px;">₹</span>${Number(machine.price).toLocaleString("en-IN")}`;
    const priceUnit = document.createElement("span");
    priceUnit.textContent = ` / ${machine.price_unit || "day"}`;
    price.append(priceAmount, priceUnit);

    // Distance, Pickup location, and Availability status
    const facts = document.createElement("div");
    facts.className = "nearby-machinery-facts";
    const dist = distanceFromFarmer(machine);
    const distLabel = t("farmerDashboard.distanceLabel", "Distance");
    const pickupLabel = t("farmerDashboard.pickupLoc", "Pickup location");
    const availLabel = t("farmerDashboard.availability", "Availability");
    const distVal = Number.isFinite(dist) ? (t("farmerDashboard.distanceKm", "~{distance} km away", { distance: dist.toFixed(1) })) : "Distance unavailable";
    addFact(facts, distLabel, distVal);
    addFact(facts, pickupLabel, machine.location);
    addFact(facts, availLabel, availabilityText);
    addFact(
        facts,
        "Operator Service",
        machine.operator_available && machine.operator_price != null
            ? `Available (${money(machine.operator_price)}/${machine.operator_price_unit || "day"})`
            : "Not available"
    );
    addFact(
        facts,
        "Delivery & Pickup",
        machine.delivery_available && machine.delivery_price != null
            ? `Delivery (+${money(machine.delivery_price)}) & Self-Pickup`
            : "Self-Pickup Only"
    );

    if (Array.isArray(machine.remaining_available_ranges) && machine.remaining_available_ranges.length > 0) {
        const rangesText = machine.remaining_available_ranges
            .map(r => r.start === r.end ? r.start : `${r.start} to ${r.end}`)
            .join(", ");
        addFact(facts, "Available Dates", rangesText);
    } else if (machine.availability_start_date && machine.availability_end_date) {
        addFact(facts, "Available Dates", `${machine.availability_start_date} to ${machine.availability_end_date}`);
    }

    if (Array.isArray(machine.booked_ranges) && machine.booked_ranges.length > 0) {
        const bookedText = machine.booked_ranges
            .map(r => r.start === r.end ? r.start : `${r.start} to ${r.end}`)
            .join(", ");
        addFact(facts, "Booked Dates", `${bookedText} (Unavailable)`);
    }

    content.append(title);
    if (brandModelEl) content.append(brandModelEl);
    content.append(stockPill, price, facts);

    // "View Details" button and "Book Now" button
    const actions = document.createElement("div");
    actions.className = "nearby-machinery-actions";
    
    const detailsButton = document.createElement("button");
    detailsButton.type = "button";
    detailsButton.className = "btn btn-outline nearby-details-button";
    const tBtn = window.AgriMachI18n ? AgriMachI18n.t : (k, fallback) => fallback;
    detailsButton.textContent = tBtn("farmerDashboard.viewDetails", "View Details");
    detailsButton.addEventListener("click", () => openMachineDetailsModal(machine));

    const bookButton = document.createElement("button");
    bookButton.type = "button";
    bookButton.className = "btn btn-accent nearby-book-button";
    bookButton.disabled = availStock <= 0;
    bookButton.textContent = availStock <= 0 ? "Fully Booked" : tBtn("machinery.bookNow", "Book Now");
    bookButton.addEventListener("click", () => openBookingDialog(machine));

    actions.append(detailsButton, bookButton);
    content.append(actions);

    card.append(photo, content);
    return card;
}

function renderMachinery() {
    const villageTerm = (villageFilterInput?.value || "").trim().toLowerCase();
    const minPriceVal = minPriceInput?.value ? Number(minPriceInput.value) : null;
    const maxPriceVal = maxPriceInput?.value ? Number(maxPriceInput.value) : null;
    const activeSchedule = selectedSchedule();
    const today = localDateString(new Date());

    const filtered = machinery.filter(machine => {
        const reasons = [];
        if (!matchesSearch(machine)) reasons.push("search");
        if (villageTerm && !String(machine.location || "").toLowerCase().includes(villageTerm)) reasons.push("pickup location");
        const machineCategory = categoryInfoFor(machine.type)?.key;
        if (!machineCategory) reasons.push("unknown category");
        if (machineCategory && category !== "all" && machineCategory !== category) reasons.push("category");

        const machinePrice = Number(machine.price);
        if (Number.isFinite(minPriceVal) && minPriceVal >= 0 && Number.isFinite(machinePrice) && machinePrice < minPriceVal) {
            reasons.push("below minimum price");
        }
        if (Number.isFinite(maxPriceVal) && maxPriceVal > 0 && Number.isFinite(machinePrice) && machinePrice > maxPriceVal) {
            reasons.push("above maximum price");
        }

        const availStartDate = machine.availability_start_date ? String(machine.availability_start_date).slice(0, 10) : null;
        const availEndDate = machine.availability_end_date ? String(machine.availability_end_date).slice(0, 10) : null;

        if (activeSchedule.booking_date) {
            if (availStartDate && activeSchedule.booking_date < availStartDate) {
                reasons.push("before owner start date");
            }
            if (availEndDate && activeSchedule.booking_date > availEndDate) {
                reasons.push("after owner end date");
            }
            if (activeSchedule.start_time && activeSchedule.end_time) {
                const availCheck = checkMachineAvailability(machine, activeSchedule.booking_date, activeSchedule.start_time, activeSchedule.end_time);
                if (!availCheck.ok) {
                    reasons.push(availCheck.message);
                }
            }
        } else {
            // When browsing without a specific date, hide listings whose availability window already expired in the past
            if (availEndDate && availEndDate < today) {
                reasons.push("listing availability ended");
            }
        }

        if (reasons.length) {
            console.debug("Farmer listing excluded by frontend filter:", {
                id: machine.id,
                name: machine.name,
                type: machine.type,
                reasons
            });
            return false;
        }
        return true;
    });
    lastRenderedMachinery = filtered;
    machineryContainer.replaceChildren();
    filtered.forEach(machine => machineryContainer.append(createMachineCard(machine)));
    let scheduleSummary = "";
    if (activeSchedule.booking_date && activeSchedule.start_time && activeSchedule.end_time) {
        scheduleSummary = ` for ${readableBookingDate(activeSchedule.booking_date)} · ${activeSchedule.start_time}–${activeSchedule.end_time}`;
    } else if (activeSchedule.booking_date) {
        scheduleSummary = ` for ${readableBookingDate(activeSchedule.booking_date)}`;
    }
    resultsSummary.textContent = `${filtered.length} ${filtered.length === 1 ? "listing" : "listings"} within ${radiusKm} km${scheduleSummary}`;
    if (resultsCountBadge) {
        resultsCountBadge.textContent = filtered.length === 1
            ? "1 machine available"
            : `${filtered.length} machines available`;
        resultsCountBadge.hidden = false;
    }
    updateFilterSummary();

    if (!filtered.length && !errorElement.hidden) {
        renderMachineryMap([]);
        return;
    }
    if (!filtered.length) {
        const empty = document.createElement("div");
        empty.className = "market-empty-state";
        const icon = document.createElement("span");
        icon.className = "market-empty-icon";
        icon.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21V9m0 4c-3-5-7-4-7-4s0 6 7 6m0-3c3-5 7-4 7-4s0 6-7 6"></path><path d="M12 9c0-4 3-7 7-7 0 4-3 7-7 7Z"></path></svg>';
        const heading = document.createElement("h3");
        heading.textContent = machinery.length
            ? "No listings match these filters"
            : "No matching owner listings yet";
        const copy = document.createElement("p");
        copy.textContent = machinery.length
            ? "Available owner listings were found, but your current filters hide them. Reset the filters or widen the distance and search criteria."
            : "No available owner listings match your distance, category, price, pickup village, specifications, availability, and booking time. Try widening your filters.";
        const resetButton = document.createElement("button");
        resetButton.type = "button";
        resetButton.className = "btn btn-outline";
        resetButton.textContent = "Reset filters";
        resetButton.addEventListener("click", resetFilters);
        empty.append(icon, heading, copy, resetButton);
        machineryContainer.append(empty);
    }
    renderMachineryMap(filtered);
}

function popupContent(machine) {
    const categoryInfo = categoryInfoFor(machine.type) || { icon: "🚜", title: machine.type || "Machinery", image: "images/Mahindra Tractor in Sunny Fields.png" };
    const imageSrc = machine.image_url || categoryInfo.image || "images/Mahindra Tractor in Sunny Fields.png";
    const dist = distanceFromFarmer(machine);
    const distText = Number.isFinite(dist) ? `${dist.toFixed(1)} km away` : "Nearby";
    const lat = Number(machine.latitude);
    const lng = Number(machine.longitude);
    const coordsText = Number.isFinite(lat) && Number.isFinite(lng)
        ? `Pickup GPS: ${lat.toFixed(4)}, ${lng.toFixed(4)}`
        : "";

    const card = document.createElement("div");
    card.className = "market-map-popup-card";

    card.innerHTML = `
        <div class="map-popup-img-wrap">
            <img src="${escapeHtml(imageSrc)}" alt="${escapeHtml(machine.name)}" class="map-popup-img" onerror="this.src='images/Mahindra Tractor in Sunny Fields.png';">
            <span class="map-popup-cat-badge">${categoryInfo.icon} ${escapeHtml(categoryInfo.title)}</span>
        </div>
        <div class="map-popup-info">
            <h4 class="map-popup-title">${escapeHtml(machine.name)}</h4>
            <div class="map-popup-price"><strong>${money(machine.price)}</strong> / ${escapeHtml(machine.price_unit || "day")}</div>
            <div class="map-popup-meta">
                <span class="map-popup-dist">📍 ${escapeHtml(distText)}</span>
                <span class="map-popup-loc">🏡 ${escapeHtml(machine.location || "Sullia")}</span>
            </div>
            ${coordsText ? `<div class="map-popup-coords">${escapeHtml(coordsText)}</div>` : ""}
            <div class="map-popup-avail ${machine.availability ? "is-available" : "is-unavailable"}">
                ${machine.availability ? "● Available for booking" : "● Currently unavailable"}
            </div>
            <div class="map-popup-actions">
                <button type="button" class="btn btn-sm btn-outline map-popup-btn-details">Details</button>
                <button type="button" class="btn btn-sm btn-accent map-popup-btn-book">Book Now</button>
            </div>
        </div>
    `;

    const detailsBtn = card.querySelector(".map-popup-btn-details");
    const bookBtn = card.querySelector(".map-popup-btn-book");

    detailsBtn.addEventListener("click", () => {
        openMachineDetailsModal(machine);
    });

    bookBtn.addEventListener("click", () => {
        openBookingDialog(machine);
    });

    return card;
}

function fitAllMapPins() {
    if (!map || !window.L) return;
    const points = [];
    if (farmerCoordinates && Number.isFinite(farmerCoordinates.latitude) && Number.isFinite(farmerCoordinates.longitude)) {
        points.push([farmerCoordinates.latitude, farmerCoordinates.longitude]);
    }
    if (mapMarkers?.eachLayer) {
        mapMarkers.eachLayer(layer => {
            const ll = layer.getLatLng?.();
            if (ll && Number.isFinite(ll.lat) && Number.isFinite(ll.lng)) {
                points.push([ll.lat, ll.lng]);
            }
        });
    }
    if (points.length > 1 && typeof window.L.latLngBounds === "function" && typeof map.fitBounds === "function") {
        map.fitBounds(window.L.latLngBounds(points), { padding: [36, 36], maxZoom: 14 });
    } else if (points.length === 1 && typeof map.setView === "function") {
        map.setView(points[0], 13);
    }
}

function renderMachineryMap(listings) {
    let plottedCount = 0;
    const validListings = Array.isArray(listings) ? listings : [];
    if (map && mapMarkers) {
        mapMarkers.clearLayers();
        updateMapRadiusCircle();
        validListings.forEach(machine => {
            const latitude = Number(machine.latitude);
            const longitude = Number(machine.longitude);
            if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;
            plottedCount++;
            const catInfo = categoryInfoFor(machine.type) || { icon: "🚜" };
            const marker = window.L.marker([latitude, longitude], {
                title: `${machine.name} (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`,
                icon: window.L.divIcon({
                    className: "machinery-map-marker-shell",
                    html: `<span class="machinery-map-marker"><span aria-hidden="true">${catInfo.icon}</span><span>${escapeHtml(money(machine.price))}</span></span>`,
                    iconSize: null,
                    iconAnchor: [38, 34]
                })
            }).bindPopup(popupContent(machine));
            marker.on("click", () => {
                highlightCard(machine.id);
            });
            marker.addTo(mapMarkers);
        });
    } else {
        plottedCount = validListings.filter(m => Number.isFinite(Number(m.latitude)) && Number.isFinite(Number(m.longitude))).length;
    }
    if (mapListingsCountBadge) {
        mapListingsCountBadge.textContent = `${plottedCount} pickup ${plottedCount === 1 ? "pin" : "pins"} shown`;
    }
}

function initializeMap() {
    if (!window.L) {
        mapSection.hidden = false;
        mapSection.insertAdjacentHTML("afterbegin", '<p class="market-error">The interactive map could not load. Refresh this page or continue using the list.</p>');
        return;
    }
    const center = [farmerCoordinates.latitude, farmerCoordinates.longitude];
    map = window.L.map("machineryMap").setView(center, 12);
    window.L.tileLayer("https://tile.openstreetmap.de/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> · Tiles by <a href="https://www.openstreetmap.de/">OpenStreetMap.de</a>'
    }).addTo(map).on("tileerror", () => {
        errorElement.textContent = "Map tiles could not load. Check your connection or use the machinery list.";
        errorElement.hidden = false;
    }).on("tileload", () => {
        if (errorElement.textContent.startsWith("Map tiles could not load")) setError("");
    });
    farmerRadiusCircle = window.L.circle(center, {
        radius: radiusKm * 1000,
        color: "#087F5B",
        weight: 2,
        fillColor: "#087F5B",
        fillOpacity: 0.12
    }).addTo(map);
    farmerMarker = window.L.circleMarker(center, {
        radius: 8,
        color: "#F2C14E",
        weight: 3,
        fillColor: "#103D30",
        fillOpacity: 1
    }).bindPopup("Your confirmed location").addTo(map);
    mapMarkers = window.L.layerGroup().addTo(map);
    renderMachineryMap(machinery);
}

function setResultView(view) {
    resultView = view;
    const listButton = document.getElementById("showListView");
    const mapButton = document.getElementById("showMapView");
    listButton.classList.toggle("active", view === "list");
    mapButton.classList.toggle("active", view === "map");
    listButton.setAttribute("aria-pressed", String(view === "list"));
    mapButton.setAttribute("aria-pressed", String(view === "map"));
    machineryContainer.hidden = view !== "list";
    mapSection.hidden = view !== "map";
    if (view === "map" && map) {
        renderMachineryMap(lastRenderedMachinery);
        window.setTimeout(() => {
            map.invalidateSize();
            map.panTo([farmerCoordinates.latitude, farmerCoordinates.longitude]);
        }, 0);
    }
}

function addDetailRow(container, label, value) {
    if (value == null || value === "") return;
    const row = document.createElement("p");
    const strong = document.createElement("strong");
    strong.textContent = `${label}: `;
    row.append(strong, document.createTextNode(String(value)));
    container.append(row);
}

function daysBetweenDates(startStr, endStr) {
    if (!startStr || !endStr) return 1;
    const [y1, m1, d1] = startStr.split("-").map(Number);
    const [y2, m2, d2] = endStr.split("-").map(Number);
    const t1 = Date.UTC(y1, m1 - 1, d1);
    const t2 = Date.UTC(y2, m2 - 1, d2);
    if (t2 < t1) return 0;
    return Math.round((t2 - t1) / (24 * 60 * 60 * 1000)) + 1;
}

function checkMachineAvailability(machine, startDate, endDateOrStartTime, startTimeOrEndTime, maybeEndTime) {
    if (!machine) return { ok: true };
    let endDate = startDate;
    let startTime = endDateOrStartTime;
    let endTime = startTimeOrEndTime;
    if (maybeEndTime !== undefined) {
        endDate = endDateOrStartTime;
        startTime = startTimeOrEndTime;
        endTime = maybeEndTime;
    }
    if (!endDate) endDate = startDate;

    const today = localDateString(new Date());
    if (startDate && startDate < today) {
        return { ok: false, message: "Booking start date cannot be in the past." };
    }
    if (endDate && endDate < startDate) {
        return { ok: false, message: "Booking end date cannot be earlier than start date." };
    }

    const availStartDate = machine.availability_start_date ? String(machine.availability_start_date).slice(0, 10) : null;
    const availEndDate = machine.availability_end_date ? String(machine.availability_end_date).slice(0, 10) : null;
    const availStartTime = machine.availability_start_time ? String(machine.availability_start_time).slice(0, 5) : null;
    const availEndTime = machine.availability_end_time ? String(machine.availability_end_time).slice(0, 5) : null;

    if (availStartDate && startDate && startDate < availStartDate) {
        return { ok: false, message: `Booking date cannot be earlier than owner's start date (${readableBookingDate(availStartDate)}).` };
    }
    if (availEndDate && endDate && endDate > availEndDate) {
        return { ok: false, message: `Booking date cannot be later than owner's end date (${readableBookingDate(availEndDate)}).` };
    }
    if (availStartTime && startTime && startTime < availStartTime) {
        return { ok: false, message: `Start time cannot be earlier than owner's listed start time (${availStartTime}).` };
    }
    if (availEndTime && endTime && endTime > availEndTime) {
        return { ok: false, message: `End time cannot be later than owner's listed end time (${availEndTime}).` };
    }

    // Requirement 5: Do not allow a booking range to overlap any confirmed booking
    const bookings = Array.isArray(machine.accepted_bookings) ? machine.accepted_bookings : [];
    for (const ab of bookings) {
        const abStart = String(ab.booking_date).slice(0, 10);
        const abEnd = String(ab.booking_end_date || ab.booking_date).slice(0, 10);

        // Date interval overlap: startDate <= abEnd && endDate >= abStart
        const dateOverlap = startDate <= abEnd && endDate >= abStart;
        if (dateOverlap) {
            const rangeLabel = abStart === abEnd ? readableBookingDate(abStart) : `${readableBookingDate(abStart)} to ${readableBookingDate(abEnd)}`;
            return {
                ok: false,
                message: `This machine is already BOOKED for ${rangeLabel}. Confirmed bookings cannot be double-booked. Please choose other available dates.`
            };
        }
    }

    const bookedRanges = Array.isArray(machine.booked_ranges) ? machine.booked_ranges : [];
    for (const br of bookedRanges) {
        const brStart = String(br.start).slice(0, 10);
        const brEnd = String(br.end || br.start).slice(0, 10);
        if (startDate <= brEnd && endDate >= brStart) {
            const rangeLabel = brStart === brEnd ? readableBookingDate(brStart) : `${readableBookingDate(brStart)} to ${readableBookingDate(brEnd)}`;
            return {
                ok: false,
                message: `This machine is already BOOKED for ${rangeLabel}. Please choose other available dates.`
            };
        }
    }

    return { ok: true };
}

const DETAILS_ICONS = {
    location: '<svg class="details-row-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"></path><circle cx="12" cy="10" r="2.5"></circle></svg>',
    distance: '<svg class="details-row-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><path d="m12 6 3 6-6 3 3-9"></path></svg>',
    status: '<svg class="details-row-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>',
    calendar: '<svg class="details-row-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>',
    clock: '<svg class="details-row-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>',
    reserved: '<svg class="details-row-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>',
    user: '<svg class="details-row-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>',
    phone: '<svg class="details-row-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>',
    description: '<svg class="details-row-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>',
    specs: '<svg class="details-row-icon" data-lucide="settings" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"></path><circle cx="12" cy="12" r="3"></circle></svg>'
};

function createSectionHeading(iconMarkup, titleText) {
    const title = document.createElement("h4");
    title.className = "details-section-title";
    const iconBox = document.createElement("span");
    iconBox.className = "details-section-icon";
    iconBox.innerHTML = iconMarkup;
    const text = document.createElement("span");
    text.textContent = titleText;
    title.append(iconBox, text);
    return title;
}

function createInfoRow(label, value, { valueClass = "", extraNode = null, iconSvg = "" } = {}) {
    const row = document.createElement("div");
    row.className = "details-info-row";
    const lbl = document.createElement("span");
    lbl.className = "details-info-label";
    if (iconSvg) {
        lbl.innerHTML = `${iconSvg}<span>${escapeHtml(label)}</span>`;
    } else {
        lbl.textContent = label;
    }
    const valWrap = document.createElement("div");
    valWrap.className = `details-info-value${valueClass ? ` ${valueClass}` : ""}`;
    if (value != null && value !== "") {
        const textNode = document.createElement("span");
        textNode.textContent = String(value);
        valWrap.append(textNode);
    }
    if (extraNode) {
        valWrap.append(extraNode);
    }
    row.append(lbl, valWrap);
    return row;
}

function createSpecCard(label, value) {
    const card = document.createElement("div");
    card.className = "details-spec-card";
    const lbl = document.createElement("span");
    lbl.className = "details-spec-label";
    lbl.textContent = label;
    const val = document.createElement("strong");
    val.className = "details-spec-value";
    val.textContent = String(value);
    card.append(lbl, val);
    return card;
}

function formatSpecCondition(val) {
    const raw = String(val || "").trim();
    if (!raw) return "";
    return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function getRelevantSpecifications(machine, specs) {
    const list = [];
    if (machine?.type) {
        list.push({ label: "Machinery Type", value: machine.type });
    }
    if (!specs || typeof specs !== "object") return list;

    // 1. Tractor horsepower, if applicable
    if (specs.horsepower_hp != null && specs.horsepower_hp !== "") {
        list.push({ label: "Tractor Horsepower", value: `${specs.horsepower_hp} HP` });
    }
    if (specs.tractor_type) {
        list.push({ label: "Tractor Type", value: specs.tractor_type });
    }

    // 2. Sprayer tank capacity, if applicable
    if (specs.tank_capacity_l != null && specs.tank_capacity_l !== "") {
        list.push({ label: "Sprayer Tank Capacity", value: `${specs.tank_capacity_l} litres` });
    }
    if (specs.sprayer_type) {
        list.push({ label: "Sprayer Type", value: specs.sprayer_type });
    }

    // 3. Payload capacity, where applicable
    if (specs.payload_capacity_kg != null && specs.payload_capacity_kg !== "") {
        list.push({ label: "Payload Capacity", value: `${specs.payload_capacity_kg} kg` });
    }

    // 4. Battery details and endurance, where applicable
    if (specs.battery_endurance_minutes != null && specs.battery_endurance_minutes !== "") {
        list.push({ label: "Battery Endurance", value: `${specs.battery_endurance_minutes} minutes` });
    }
    if (specs.battery_details) {
        list.push({ label: "Battery Details", value: specs.battery_details });
    }

    // 5. Tiller / Rotavator specific
    if (specs.working_width_cm != null && specs.working_width_cm !== "") {
        list.push({ label: "Working Width", value: `${specs.working_width_cm} cm` });
    }
    if (specs.compatible_power_hp != null && specs.compatible_power_hp !== "") {
        list.push({ label: "Compatible Power", value: `${specs.compatible_power_hp} HP` });
    }
    if (specs.engine_power_hp != null && specs.engine_power_hp !== "") {
        list.push({ label: "Engine Power", value: `${specs.engine_power_hp} HP` });
    }
    if (specs.tiller_type) {
        list.push({ label: "Tiller / Rotavator Type", value: specs.tiller_type });
    }

    // 6. Harvester specific
    if (specs.harvesting_type) {
        list.push({ label: "Harvesting Type", value: specs.harvesting_type });
    }
    if (specs.capacity) {
        list.push({ label: "Capacity", value: specs.capacity });
    }

    // 7. Trailer specific
    if (specs.trailer_type) {
        list.push({ label: "Trailer Type", value: specs.trailer_type });
    }
    if (specs.load_capacity_t != null && specs.load_capacity_t !== "") {
        list.push({ label: "Load Capacity", value: `${specs.load_capacity_t} tonnes` });
    }
    if (specs.dimensions) {
        list.push({ label: "Dimensions", value: specs.dimensions });
    }

    // 8. General specs: condition & extra features
    if (specs.condition) {
        list.push({ label: "Condition", value: formatSpecCondition(specs.condition) });
    }
    if (specs.supported_features && Array.isArray(specs.supported_features) && specs.supported_features.length) {
        list.push({ label: "Extra Features", value: specs.supported_features.join(", ") });
    }

    // Any other stored specifications not yet included
    const knownKeys = new Set([
        "horsepower_hp", "tractor_type", "tank_capacity_l", "sprayer_type",
        "payload_capacity_kg", "battery_endurance_minutes", "battery_details",
        "working_width_cm", "compatible_power_hp", "engine_power_hp", "tiller_type",
        "harvesting_type", "capacity", "trailer_type", "load_capacity_t",
        "dimensions", "condition", "supported_features",
        "images", "photos", "gallery", "image_urls"
    ]);

    Object.entries(specs).forEach(([key, val]) => {
        if (!knownKeys.has(key) && val != null && val !== "") {
            const formattedVal = Array.isArray(val) ? val.join(", ") : String(val);
            list.push({ label: specificationLabel(key), value: formattedVal });
        }
    });

    return list;
}

function extractListingImages(machine, specs) {
    const candidates = [];
    const pushUrl = item => {
        if (!item) return;
        const url = typeof item === "string"
            ? item.trim()
            : String(item.image_url || item.url || item.src || "").trim();
        if (url && !candidates.includes(url)) {
            candidates.push(url);
        }
    };

    pushUrl(machine?.image_url);
    [machine?.images, specs?.images, specs?.photos, specs?.gallery, specs?.image_urls].forEach(collection => {
        if (Array.isArray(collection)) {
            collection.forEach(pushUrl);
        } else if (typeof collection === "string") {
            pushUrl(collection);
        }
    });

    return candidates.map((src, idx) => ({
        src,
        label: idx === 0 ? `${machine?.name || "Machinery"} main photo` : `${machine?.name || "Machinery"} photo ${idx + 1}`
    }));
}

function createDetailsPhotoPlaceholder(machine, categoryInfo) {
    const placeholder = document.createElement("div");
    placeholder.className = "details-photo-placeholder";
    const icon = document.createElement("span");
    icon.className = "details-photo-placeholder-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = categoryInfo?.icon || "🚜";
    const title = document.createElement("strong");
    title.textContent = machine?.name || categoryInfo?.title || "Machinery Listing";
    const subtitle = document.createElement("small");
    subtitle.textContent = "Owner photo not provided for this listing";
    placeholder.append(icon, title, subtitle);
    return placeholder;
}

function acceptedBookingForMachine(machineId) {
    if (!isAuthenticatedFarmer() || machineId == null) return null;
    if (!Array.isArray(farmerBookings) || !farmerBookings.length) return null;
    return farmerBookings.find(booking =>
        String(booking.machinery_id) === String(machineId) &&
        String(booking.status || "").toLowerCase() === "accepted"
    ) || null;
}

function formatReservedSlotsSummary(machine) {
    const reservedItems = [];
    if (Array.isArray(machine?.accepted_bookings) && machine.accepted_bookings.length > 0) {
        machine.accepted_bookings.forEach(b => {
            const start = String(b.booking_date || "").slice(0, 10);
            const end = String(b.booking_end_date || b.booking_date || "").slice(0, 10);
            const datePart = formatDateRangeCard(start, end) || readableBookingDate(start);
            const timePart = b.start_time && b.end_time
                ? ` (${formatTime12h(b.start_time)} – ${formatTime12h(b.end_time)})`
                : "";
            reservedItems.push(`${datePart}${timePart}`);
        });
    } else if (Array.isArray(machine?.booked_ranges) && machine.booked_ranges.length > 0) {
        machine.booked_ranges.forEach(r => {
            const start = String(r.start || "").slice(0, 10);
            const end = String(r.end || r.start || "").slice(0, 10);
            reservedItems.push(formatDateRangeCard(start, end) || readableBookingDate(start));
        });
    }
    return reservedItems;
}

let detailsPickupMapInstance = null;
let detailsGalleryKeyCleanup = null;

function sanitizePublicDetailsMachine(machine) {
    if (!machine || typeof machine !== "object") return machine;
    const sanitized = { ...machine };
    ["phone", "owner_phone", "ownerPhone", "email", "owner_email", "ownerEmail"].forEach(k => {
        if (Object.prototype.hasOwnProperty.call(sanitized, k)) {
            delete sanitized[k];
        }
    });
    return sanitized;
}

function destroyDetailsPickupMap() {
    if (detailsPickupMapInstance) {
        try {
            detailsPickupMapInstance.remove?.();
        } catch (err) {
            console.debug("Details pickup map cleanup skipped:", err);
        }
        detailsPickupMapInstance = null;
    }
}

function initializeDetailsPickupMap(machine) {
    destroyDetailsPickupMap();
    if (!detailsModal?.open || !window.L || typeof window.L.map !== "function") return;
    const mapContainer = document.getElementById("detailsPickupMap");
    if (!mapContainer || typeof mapContainer.appendChild !== "function") return;
    const lat = Number(machine?.latitude);
    const lng = Number(machine?.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

    try {
        const pickupPoint = [lat, lng];
        const dMap = window.L.map(mapContainer, { scrollWheelZoom: false }).setView(pickupPoint, 13);
        detailsPickupMapInstance = dMap;

        window.L.tileLayer("https://tile.openstreetmap.de/{z}/{x}/{y}.png", {
            maxZoom: 19,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        }).addTo(dMap);

        const catInfo = categoryInfoFor(machine.type) || { icon: "🚜" };
        if (typeof window.L.marker === "function" && typeof window.L.divIcon === "function") {
            const pickupMarker = window.L.marker(pickupPoint, {
                title: machine.name || "Machinery pickup location",
                icon: window.L.divIcon({
                    className: "machinery-map-marker-shell",
                    html: `<span class="machinery-map-marker"><span aria-hidden="true">${catInfo.icon}</span><span>Pickup</span></span>`,
                    iconSize: null,
                    iconAnchor: [36, 32]
                })
            }).addTo(dMap);
            pickupMarker.bindPopup?.(
                `<strong>${escapeHtml(machine.name || "Machinery")}</strong><br>${escapeHtml(machine.location || "Confirmed pickup point")}<br><small>${lat.toFixed(4)}, ${lng.toFixed(4)}</small>`
            );
        }

        const boundsPoints = [pickupPoint];
        if (
            farmerCoordinates &&
            Number.isFinite(Number(farmerCoordinates.latitude)) &&
            Number.isFinite(Number(farmerCoordinates.longitude))
        ) {
            const farmerPoint = [Number(farmerCoordinates.latitude), Number(farmerCoordinates.longitude)];
            boundsPoints.push(farmerPoint);
            window.L.circleMarker?.(farmerPoint, {
                radius: 7,
                color: "#F2C14E",
                weight: 3,
                fillColor: "#103D30",
                fillOpacity: 1
            })?.bindPopup?.("Your location")?.addTo?.(dMap);

            if (typeof window.L.polyline === "function") {
                window.L.polyline([farmerPoint, pickupPoint], {
                    color: "#087F5B",
                    weight: 2.5,
                    dashArray: "6 6",
                    opacity: 0.78
                }).addTo(dMap);
            }
        }

        window.setTimeout(() => {
            try {
                if (!detailsPickupMapInstance || detailsPickupMapInstance !== dMap) return;
                dMap.invalidateSize?.();
                if (boundsPoints.length > 1 && typeof window.L.latLngBounds === "function" && typeof dMap.fitBounds === "function") {
                    dMap.fitBounds(window.L.latLngBounds(boundsPoints), { padding: [36, 36], maxZoom: 14 });
                } else {
                    dMap.setView?.(pickupPoint, 13);
                }
            } catch (e) {
                console.debug("Details map resize skipped:", e);
            }
        }, 80);
    } catch (err) {
        console.debug("Details map init skipped:", err);
        detailsPickupMapInstance = null;
    }
}

function buildDetailsAvailabilityCalendarSection(machine, listedDatesText, hoursLabel, reservedSlots) {
    const availSection = document.createElement("section");
    availSection.className = "details-section details-availability-section";
    availSection.append(createSectionHeading(DETAILS_ICONS.calendar, "Availability & Reserved Dates"));

    const summaryBar = document.createElement("div");
    summaryBar.className = "details-avail-summary-grid";
    summaryBar.append(
        createSpecCard("Listed Window", listedDatesText),
        createSpecCard("Daily Operating Hours", hoursLabel),
        createSpecCard(
            "Confirmed Reserved Dates",
            reservedSlots.length > 0 ? reservedSlots.join(", ") : "All listed dates currently open"
        )
    );
    availSection.append(summaryBar);

    // Compact 14-day interactive availability strip preventing confirmed-booked date selection
    const today = localDateString(new Date());
    const availStartDate = machine.availability_start_date ? String(machine.availability_start_date).slice(0, 10) : null;
    const availEndDate = machine.availability_end_date ? String(machine.availability_end_date).slice(0, 10) : null;
    const baseDateStr = availStartDate && availStartDate > today ? availStartDate : today;
    const baseDateObj = parseYMD(baseDateStr) || new Date();

    const stripHeader = document.createElement("div");
    stripHeader.className = "details-cal-strip-header";
    const stripTitle = document.createElement("span");
    stripTitle.textContent = "Upcoming 14-day schedule (click an available date to start booking)";
    const stripLegend = document.createElement("div");
    stripLegend.className = "details-cal-strip-legend";
    stripLegend.innerHTML = `
        <span><i class="cal-dot dot-available"></i> Available</span>
        <span><i class="cal-dot dot-booked"></i> Booked</span>
        <span><i class="cal-dot dot-disabled"></i> Unavailable</span>
    `;
    stripHeader.append(stripTitle, stripLegend);
    availSection.append(stripHeader);

    const stripGrid = document.createElement("div");
    stripGrid.className = "details-cal-strip-grid";

    for (let offset = 0; offset < 14; offset++) {
        const d = new Date(baseDateObj.getTime() + offset * 86400000);
        const y = d.getUTCFullYear();
        const m = String(d.getUTCMonth() + 1).padStart(2, "0");
        const day = String(d.getUTCDate()).padStart(2, "0");
        const dateStr = `${y}-${m}-${day}`;

        const isPast = dateStr < today;
        const isOutside = Boolean((availStartDate && dateStr < availStartDate) || (availEndDate && dateStr > availEndDate));
        const isBooked = isDateInAcceptedBookings(dateStr, machine);
        const isAvailable = machine.availability !== false && !isPast && !isOutside && !isBooked;

        const dayBtn = document.createElement("button");
        dayBtn.type = "button";
        dayBtn.className = `details-cal-day-pill ${isBooked ? "is-booked" : (isAvailable ? "is-available" : "is-disabled")}`;
        dayBtn.dataset.date = dateStr;
        dayBtn.disabled = !isAvailable;

        const dayNum = document.createElement("strong");
        dayNum.textContent = `${day} ${MONTHS_MED[d.getUTCMonth()]}`;
        const statusTag = document.createElement("small");
        statusTag.textContent = isBooked ? "Booked" : (isAvailable ? "Open" : "Off");
        dayBtn.append(dayNum, statusTag);

        if (isBooked) {
            dayBtn.title = `Reserved on ${readableBookingDate(dateStr)} — unavailable`;
        } else if (isAvailable) {
            dayBtn.title = `Book starting ${readableBookingDate(dateStr)}`;
            dayBtn.addEventListener("click", () => {
                closeDetailsModalWithAnimation();
                openBookingDialog(machine);
                const bookingDateInput = document.getElementById("bookingDate");
                const bookingEndDateInput = document.getElementById("bookingEndDate");
                if (bookingDateInput && bookingDateInput.min <= dateStr && (!bookingDateInput.max || bookingDateInput.max >= dateStr)) {
                    bookingDateInput.value = dateStr;
                    if (bookingEndDateInput) bookingEndDateInput.value = dateStr;
                    calendarSelectionStep = "end";
                    renderBookingCalendar(machine);
                    updateBookingEstimate();
                }
            });
        }
        stripGrid.append(dayBtn);
    }

    availSection.append(stripGrid);
    return availSection;
}

function renderDetailsModalContent(machine) {
    if (!machine || !machineryDetailsBody) return;
    const safeMachine = sanitizePublicDetailsMachine(machine);
    destroyDetailsPickupMap();
    if (detailsGalleryKeyCleanup) {
        detailsGalleryKeyCleanup();
        detailsGalleryKeyCleanup = null;
    }
    machineryDetailsBody.replaceChildren();

    const specs = specificationsFor(safeMachine);
    const categoryInfo = categoryInfoFor(safeMachine.type) || { icon: "🚜", title: safeMachine.type || "Machinery" };

    // Populate Fixed Forest-Green Header
    const headerBadge = document.getElementById("detailsCategoryBadge");
    const headerAvailBadge = document.getElementById("detailsHeaderAvailabilityBadge");
    const headerTitle = document.getElementById("detailsTitle");
    const headerSubtitle = document.getElementById("detailsSubtitle");
    if (headerBadge) {
        headerBadge.textContent = `${categoryInfo.icon} ${safeMachine.type || categoryInfo.title}`;
    }
    if (headerTitle) {
        headerTitle.textContent = safeMachine.name || "Machinery Details";
    }
    const brandModel = [safeMachine.brand, safeMachine.model].filter(Boolean).join(" · ");
    if (headerSubtitle) {
        headerSubtitle.textContent = brandModel;
        headerSubtitle.hidden = !brandModel;
    }

    // Chat shortcut appears only when farmer already has an accepted booking; NEVER renders phone
    const acceptedBooking = acceptedBookingForMachine(safeMachine.id);
    if (detailsChatOwnerButton) {
        detailsChatOwnerButton.hidden = !acceptedBooking;
        detailsChatOwnerButton.dataset.bookingId = acceptedBooking?.id ? String(acceptedBooking.id) : "";
    }

    // Availability computation from actual listing & schedule state
    const activeSchedule = selectedSchedule();
    const today = localDateString(new Date());
    const availStartDate = safeMachine.availability_start_date ? String(safeMachine.availability_start_date).slice(0, 10) : null;
    const availEndDate = safeMachine.availability_end_date ? String(safeMachine.availability_end_date).slice(0, 10) : null;
    let isAvail = safeMachine.availability === true;
    if (availEndDate && availEndDate < today) isAvail = false;
    if (activeSchedule.booking_date) {
        if (availStartDate && activeSchedule.booking_date < availStartDate) isAvail = false;
        if (availEndDate && activeSchedule.booking_date > availEndDate) isAvail = false;
    }
    const availStatusLabel = isAvail
        ? (activeSchedule.booking_date
            ? (activeSchedule.start_time && activeSchedule.end_time ? "Available for selected time" : "Available for selected date")
            : "Available for rent")
        : (availEndDate && availEndDate < today ? "Availability period ended" : "Currently Unavailable");

    if (headerAvailBadge) {
        headerAvailBadge.textContent = availStatusLabel;
        headerAvailBadge.className = `details-header-avail-badge ${isAvail ? "is-available" : "is-unavailable"}`;
    }

    const listedDatesText = availStartDate || availEndDate
        ? (availStartDate && availEndDate
            ? formatDateRangeCard(availStartDate, availEndDate)
            : (availStartDate ? `From ${readableBookingDate(availStartDate)}` : `Until ${readableBookingDate(availEndDate)}`))
        : "Open / Flexible dates";

    const reservedSlots = formatReservedSlotsSummary(safeMachine);

    // Top 2-Column Showcase: Interactive Image Gallery (Prev/Next + Thumbnails) + Highlighted Rental Card
    const topGrid = document.createElement("div");
    topGrid.className = "details-top-grid";

    const galleryWrap = document.createElement("div");
    galleryWrap.className = "details-gallery-wrap";
    const heroWrap = document.createElement("div");
    heroWrap.className = "details-hero-img-wrap";

    const imagesList = extractListingImages(safeMachine, specs);
    if (imagesList.length > 0) {
        let currentIdx = 0;
        const heroImg = document.createElement("img");
        heroImg.className = "details-hero-img";
        heroImg.src = imagesList[0].src;
        heroImg.alt = imagesList[0].label;
        heroImg.addEventListener("error", () => {
            heroWrap.replaceChildren(createDetailsPhotoPlaceholder(safeMachine, categoryInfo));
        }, { once: true });
        heroWrap.append(heroImg);

        const countBadge = document.createElement("span");
        countBadge.className = "details-photo-count";
        countBadge.textContent = `1 / ${imagesList.length}`;
        heroWrap.append(countBadge);

        const prevBtn = document.createElement("button");
        prevBtn.id = "detailsGalleryPrevBtn";
        prevBtn.type = "button";
        prevBtn.className = "details-gallery-nav-btn details-gallery-prev";
        prevBtn.setAttribute("aria-label", "Previous machinery image");
        prevBtn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"></polyline></svg>`;

        const nextBtn = document.createElement("button");
        nextBtn.id = "detailsGalleryNextBtn";
        nextBtn.type = "button";
        nextBtn.className = "details-gallery-nav-btn details-gallery-next";
        nextBtn.setAttribute("aria-label", "Next machinery image");
        nextBtn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"></polyline></svg>`;

        const hasMultiple = imagesList.length > 1;
        prevBtn.disabled = !hasMultiple;
        nextBtn.disabled = !hasMultiple;
        heroWrap.append(prevBtn, nextBtn);

        let thumbRow = null;
        if (hasMultiple) {
            thumbRow = document.createElement("div");
            thumbRow.className = "details-thumbnails-row";
        }

        const selectGalleryImage = (targetIdx, direction = "next") => {
            if (!imagesList.length) return;
            const total = imagesList.length;
            currentIdx = ((targetIdx % total) + total) % total;
            const target = imagesList[currentIdx];
            if (!heroWrap.contains(heroImg)) {
                heroWrap.replaceChildren(heroImg, countBadge, prevBtn, nextBtn);
            }
            heroImg.classList.remove("is-gallery-fade-next", "is-gallery-fade-prev");
            heroImg.src = target.src;
            heroImg.alt = target.label;
            heroImg.classList.add(direction === "prev" ? "is-gallery-fade-prev" : "is-gallery-fade-next");
            countBadge.textContent = `${currentIdx + 1} / ${total}`;
            if (thumbRow) {
                thumbRow.querySelectorAll(".details-thumb-btn").forEach((btn, idx) => {
                    const isActive = idx === currentIdx;
                    btn.classList.toggle("active", isActive);
                    btn.setAttribute("aria-pressed", String(isActive));
                });
            }
        };

        prevBtn.addEventListener("click", () => selectGalleryImage(currentIdx - 1, "prev"));
        nextBtn.addEventListener("click", () => selectGalleryImage(currentIdx + 1, "next"));

        if (hasMultiple) {
            const onGalleryKeydown = (evt) => {
                if (!detailsModal?.open) return;
                if (evt.key === "ArrowLeft") selectGalleryImage(currentIdx - 1, "prev");
                if (evt.key === "ArrowRight") selectGalleryImage(currentIdx + 1, "next");
            };
            document.addEventListener?.("keydown", onGalleryKeydown);
            detailsGalleryKeyCleanup = () => document.removeEventListener?.("keydown", onGalleryKeydown);

            imagesList.forEach((imgObj, idx) => {
                const thumbBtn = document.createElement("button");
                thumbBtn.type = "button";
                thumbBtn.className = `details-thumb-btn ${idx === 0 ? "active" : ""}`;
                thumbBtn.title = imgObj.label;
                thumbBtn.setAttribute("aria-label", `View image ${idx + 1} of ${imagesList.length}`);
                thumbBtn.setAttribute("aria-pressed", idx === 0 ? "true" : "false");
                const tImg = document.createElement("img");
                tImg.src = imgObj.src;
                tImg.alt = imgObj.label;
                tImg.addEventListener("error", () => {
                    thumbBtn.hidden = true;
                }, { once: true });
                thumbBtn.append(tImg);
                thumbBtn.addEventListener("click", () => {
                    selectGalleryImage(idx, idx < currentIdx ? "prev" : "next");
                });
                thumbRow.append(thumbBtn);
            });
            galleryWrap.append(heroWrap, thumbRow);
        } else {
            galleryWrap.append(heroWrap);
        }
    } else {
        heroWrap.append(createDetailsPhotoPlaceholder(safeMachine, categoryInfo));
        galleryWrap.append(heroWrap);
    }

    // Right Column: Highlighted Rental Information Card
    const rentalCard = document.createElement("div");
    rentalCard.className = "details-rental-card";

    const rentalTop = document.createElement("div");
    rentalTop.className = "details-rental-top";
    const rentalKicker = document.createElement("span");
    rentalKicker.className = "details-rental-kicker";
    rentalKicker.textContent = "Rental Information";
    const statusPill = document.createElement("span");
    statusPill.className = `details-avail-pill ${isAvail ? "is-available" : "is-unavailable"}`;
    statusPill.textContent = availStatusLabel;
    rentalTop.append(rentalKicker, statusPill);

    const priceHighlight = document.createElement("div");
    priceHighlight.className = "details-price-highlight";
    const priceAmountEl = document.createElement("strong");
    priceAmountEl.className = "details-price-amount";
    const rawNum = Number(safeMachine.price);
    priceAmountEl.innerHTML = Number.isFinite(rawNum)
        ? `<span class="details-currency-accent">₹</span>${rawNum.toLocaleString("en-IN")}`
        : escapeHtml(money(safeMachine.price));
    const unitNormalized = String(safeMachine.price_unit || "day").toLowerCase() === "hour" ? "Per hour" : `Per ${safeMachine.price_unit || "day"}`;
    const priceUnitEl = document.createElement("span");
    priceUnitEl.className = "details-price-unit";
    priceUnitEl.textContent = unitNormalized;
    priceHighlight.append(priceAmountEl, priceUnitEl);

    const rentalRows = document.createElement("div");
    rentalRows.className = "details-rental-rows";
    const detailsTotalQty = Math.max(1, Number(safeMachine.total_quantity ?? 1));
    const detailsAvailQty = safeMachine.available_quantity != null ? Math.max(0, Number(safeMachine.available_quantity)) : detailsTotalQty;
    rentalRows.append(createInfoRow("Availability Status", detailsAvailQty <= 0 ? "Fully Booked / Out of Stock" : availStatusLabel, { iconSvg: DETAILS_ICONS.status }));
    rentalRows.append(createInfoRow(
        "Available Quantity",
        detailsAvailQty <= 0 ? `0 of ${detailsTotalQty} units (Out of Stock)` : `${detailsAvailQty} of ${detailsTotalQty} unit${detailsTotalQty === 1 ? "" : "s"} available`,
        { iconSvg: DETAILS_ICONS.specs }
    ));
    const hasOperatorService = Boolean(safeMachine.operator_available && Number(safeMachine.operator_price) > 0);
    const opRateUnit = safeMachine.operator_price_unit || "day";
    rentalRows.append(createInfoRow(
        "Operator Service",
        hasOperatorService
            ? `Operator Available · ${money(safeMachine.operator_price)} / ${opRateUnit} (${formatUnitDisplayLabel(opRateUnit)})`
            : "Operator Not Available",
        { iconSvg: DETAILS_ICONS.user }
    ));
    const hasDeliveryService = Boolean(safeMachine.delivery_available && safeMachine.delivery_price != null && Number(safeMachine.delivery_price) >= 0);
    const delivMaxKm = safeMachine.delivery_max_distance_km != null ? ` · Up to ${safeMachine.delivery_max_distance_km} km` : "";
    rentalRows.append(createInfoRow(
        "Delivery & Pickup",
        hasDeliveryService
            ? `Owner Delivery (+${money(safeMachine.delivery_price)}${delivMaxKm}) & Self-Pickup`
            : "Self-Pickup Only (Collect from owner's location)",
        { iconSvg: DETAILS_ICONS.location }
    ));
    rentalRows.append(createInfoRow("Listed Dates", listedDatesText, { iconSvg: DETAILS_ICONS.calendar }));
    if (specs.condition) {
        rentalRows.append(createInfoRow("Condition", formatSpecCondition(specs.condition), { iconSvg: DETAILS_ICONS.specs }));
    }
    const capacityDisplay = specs.tank_capacity_l != null && specs.tank_capacity_l !== ""
        ? `${specs.tank_capacity_l} litres`
        : (specs.load_capacity_t != null && specs.load_capacity_t !== ""
            ? `${specs.load_capacity_t} tonnes`
            : (specs.payload_capacity_kg != null && specs.payload_capacity_kg !== ""
                ? `${specs.payload_capacity_kg} kg`
                : specs.capacity));
    if (capacityDisplay) {
        rentalRows.append(createInfoRow("Capacity", String(capacityDisplay), { iconSvg: DETAILS_ICONS.specs }));
    }
    const distHeader = distanceFromFarmer(safeMachine);
    if (Number.isFinite(distHeader)) {
        const originLabel = isAuthenticatedFarmer() ? "your farm" : "Sullia Center";
        rentalRows.append(createInfoRow("Distance", `${distHeader.toFixed(1)} km from ${originLabel}`, { iconSvg: DETAILS_ICONS.distance }));
    }
    if (safeMachine.location) {
        rentalRows.append(createInfoRow("Pickup Address", safeMachine.location, { iconSvg: DETAILS_ICONS.location }));
    }

    rentalCard.append(rentalTop, priceHighlight, rentalRows);
    topGrid.append(galleryWrap, rentalCard);
    machineryDetailsBody.append(topGrid);

    // Operator Service Selection Section (Requirement B & Advanced Scheduling)
    const opSection = document.createElement("section");
    opSection.id = "detailsOperatorSection";
    opSection.className = "details-section details-operator-section";
    opSection.append(createSectionHeading(DETAILS_ICONS.user, "Operator Service"));

    const defaultEvalStart = selectedSchedule()?.booking_date ||
        (safeMachine.availability_start_date ? String(safeMachine.availability_start_date).slice(0, 10) : localDateString(new Date()));
    const defaultEvalEnd = selectedSchedule()?.booking_end_date || defaultEvalStart;
    const defaultEvalStartTime = selectedSchedule()?.start_time ||
        (safeMachine.availability_start_time ? String(safeMachine.availability_start_time).slice(0, 5) : "08:00");
    const defaultEvalEndTime = selectedSchedule()?.end_time ||
        (safeMachine.availability_end_time ? String(safeMachine.availability_end_time).slice(0, 5) : "17:00");
    const detailsOpEval = hasOperatorService
        ? evaluateOperatorWindowLocal(safeMachine, defaultEvalStart, defaultEvalEnd, defaultEvalStartTime, defaultEvalEndTime)
        : { available: false, operatorOffered: false, reason: "Operator Not Available for this machinery." };

    if (hasOperatorService) {
        if (!detailsOpEval.available) {
            selectedOperatorChoice = false;
        } else if (!detailsOperatorUserToggled) {
            selectedOperatorChoice = true;
        }
    } else {
        selectedOperatorChoice = false;
    }

    const opHeader = document.createElement("div");
    opHeader.className = "details-operator-header";
    const opBadge = document.createElement("span");
    opBadge.className = `details-operator-pill ${hasOperatorService && detailsOpEval.available ? "is-available" : "is-unavailable"}`;
    opBadge.textContent = !hasOperatorService
        ? "Operator Not Available"
        : (detailsOpEval.available ? "Operator Available" : "Operator Unavailable on Selected Dates");
    opHeader.append(opBadge);

    if (hasOperatorService) {
        const opRateEl = document.createElement("span");
        opRateEl.className = "details-operator-rate";
        opRateEl.textContent = `${money(safeMachine.operator_price)} / ${opRateUnit} (${formatUnitDisplayLabel(opRateUnit)})`;
        opHeader.append(opRateEl);
    }
    opSection.append(opHeader);

    if (hasOperatorService) {
        const weeklyStr = summarizeWeeklyScheduleClient(safeMachine.operator_weekly_schedule);
        if (weeklyStr) {
            const wkLine = document.createElement("p");
            wkLine.className = "details-operator-desc";
            wkLine.textContent = `Weekly Operator Hours: ${weeklyStr}`;
            opSection.append(wkLine);
        }
        if (safeMachine.operator_experience && String(safeMachine.operator_experience).trim()) {
            const opExp = document.createElement("p");
            opExp.className = "details-operator-exp";
            opExp.textContent = `Operator Experience: ${String(safeMachine.operator_experience).trim()}`;
            opSection.append(opExp);
        }
        if (safeMachine.operator_description && String(safeMachine.operator_description).trim()) {
            const opDesc = document.createElement("p");
            opDesc.className = "details-operator-desc";
            opDesc.textContent = String(safeMachine.operator_description).trim();
            opSection.append(opDesc);
        }

        if (Array.isArray(safeMachine.operator_schedules) && safeMachine.operator_schedules.length > 0) {
            const strip = document.createElement("div");
            strip.className = "details-operator-calendar-strip";
            safeMachine.operator_schedules.slice(0, 12).forEach(s => {
                const chip = document.createElement("span");
                chip.className = `details-op-day-chip ${s.is_blocked ? "is-blocked" : "is-available"}`;
                const dShort = String(s.available_date || "").slice(5, 10);
                const sStartShort = String(s.start_time || "").slice(0, 5);
                const sEndShort = String(s.end_time || "").slice(0, 5);
                const isFullDay = sStartShort === "00:00" && sEndShort === "23:59";
                chip.textContent = s.is_blocked
                    ? `${dShort}: Unavailable`
                    : (isFullDay ? `${dShort}: Available` : `${dShort}: ${sStartShort || "08:00"}–${sEndShort || "18:00"}`);
                strip.append(chip);
            });
            opSection.append(strip);
        }

        const selectorWrap = document.createElement("div");
        selectorWrap.className = "details-operator-selector";

        const withoutBtn = document.createElement("button");
        withoutBtn.type = "button";
        withoutBtn.id = "detailsWithoutOperatorBtn";
        const withoutTitle = document.createElement("strong");
        withoutTitle.textContent = "Without Operator";
        const withoutSub = document.createElement("span");
        withoutSub.textContent = "Machinery only (₹0 operator charge)";
        withoutBtn.append(withoutTitle, withoutSub);

        const withBtn = document.createElement("button");
        withBtn.type = "button";
        withBtn.id = "detailsWithOperatorBtn";
        withBtn.disabled = !detailsOpEval.available;
        const withTitle = document.createElement("strong");
        withTitle.textContent = "With Operator";
        const withSub = document.createElement("span");
        withSub.textContent = detailsOpEval.available
            ? `+${money(safeMachine.operator_price)} / ${opRateUnit} (${formatUnitDisplayLabel(opRateUnit)})`
            : "Unavailable on selected dates";
        withBtn.append(withTitle, withSub);

        const syncDetailsOperatorChoiceUI = () => {
            withoutBtn.className = `details-operator-choice-btn${!selectedOperatorChoice ? " is-selected" : ""}`;
            withBtn.className = `details-operator-choice-btn${selectedOperatorChoice ? " is-selected" : ""}${withBtn.disabled ? " is-disabled" : ""}`;
            withoutBtn.setAttribute("aria-pressed", String(!selectedOperatorChoice));
            withBtn.setAttribute("aria-pressed", String(selectedOperatorChoice));
        };

        withoutBtn.addEventListener("click", () => {
            detailsOperatorUserToggled = true;
            selectedOperatorChoice = false;
            syncDetailsOperatorChoiceUI();
        });
        withBtn.addEventListener("click", () => {
            if (withBtn.disabled) return;
            detailsOperatorUserToggled = true;
            selectedOperatorChoice = true;
            syncDetailsOperatorChoiceUI();
        });
        syncDetailsOperatorChoiceUI();

        selectorWrap.append(withoutBtn, withBtn);
        opSection.append(selectorWrap);

        if (!detailsOpEval.available && detailsOpEval.reason) {
            const reasonNote = document.createElement("p");
            reasonNote.className = "details-operator-unavail-reason";
            reasonNote.textContent = detailsOpEval.reason;
            opSection.append(reasonNote);
        }
    } else {
        selectedOperatorChoice = false;
        const opUnavailMsg = document.createElement("p");
        opUnavailMsg.className = "details-operator-desc";
        opUnavailMsg.textContent = "The owner does not offer an operator for this machinery. You can book this equipment without an operator.";
        opSection.append(opUnavailMsg);
    }
    machineryDetailsBody.append(opSection);

    // Description & Features Card (Actual owner-provided description & features only)
    const featureList = Array.isArray(specs.supported_features) ? specs.supported_features.filter(Boolean) : [];
    if ((safeMachine.description && safeMachine.description.trim()) || featureList.length > 0) {
        const descSection = document.createElement("section");
        descSection.className = "details-section details-description-card";
        descSection.append(createSectionHeading(DETAILS_ICONS.description, "Description & Features"));
        if (safeMachine.description && safeMachine.description.trim()) {
            const descText = document.createElement("p");
            descText.className = "details-description-text";
            descText.textContent = safeMachine.description.trim();
            descSection.append(descText);
        }
        if (featureList.length > 0) {
            const featuresWrap = document.createElement("div");
            featuresWrap.className = "details-feature-pills";
            featureList.forEach(feat => {
                const badge = document.createElement("span");
                badge.className = "details-feature-pill";
                badge.textContent = `✓ ${String(feat)}`;
                featuresWrap.append(badge);
            });
            descSection.append(featuresWrap);
        }
        machineryDetailsBody.append(descSection);
    }

    // Availability & Reserved Dates Preview Section
    const hoursLabel = safeMachine.availability_start_time || safeMachine.availability_end_time
        ? [safeMachine.availability_start_time, safeMachine.availability_end_time]
            .filter(Boolean)
            .map(t => formatTime12h(String(t).slice(0, 5)) || String(t).slice(0, 5))
            .join(" – ")
        : "Flexible / Full day";
    machineryDetailsBody.append(buildDetailsAvailabilityCalendarSection(safeMachine, listedDatesText, hoursLabel, reservedSlots));

    // Pickup Address & Interactive Coordinates Map Section
    const keyInfoSection = document.createElement("section");
    keyInfoSection.className = "details-section details-map-section";
    const keyInfoTitle = createSectionHeading(DETAILS_ICONS.location, "Pickup Location & Interactive Map");
    const keyInfoList = document.createElement("div");
    keyInfoList.className = "details-info-list";

    const latNum = Number(safeMachine.latitude);
    const lngNum = Number(safeMachine.longitude);
    const hasCoords = Number.isFinite(latNum) && Number.isFinite(lngNum);

    if (safeMachine.location) {
        let mapBtn = null;
        if (hasCoords) {
            mapBtn = document.createElement("button");
            mapBtn.type = "button";
            mapBtn.className = "view-on-map-link";
            mapBtn.textContent = "📍 Open on Full Map";
            mapBtn.addEventListener("click", () => {
                closeDetailsModalWithAnimation();
                focusOnMap(safeMachine);
            });
        }
        keyInfoList.append(createInfoRow("Pickup Location", safeMachine.location, {
            extraNode: mapBtn,
            iconSvg: DETAILS_ICONS.location
        }));
    }
    if (hasCoords) {
        keyInfoList.append(createInfoRow("Pickup Coordinates", `${latNum.toFixed(4)}, ${lngNum.toFixed(4)}`, {
            iconSvg: DETAILS_ICONS.location
        }));
    }
    const dist = distanceFromFarmer(safeMachine);
    if (Number.isFinite(dist)) {
        const originLabel = isAuthenticatedFarmer() ? "your confirmed location" : "Sullia Center";
        keyInfoList.append(createInfoRow("Distance", `${dist.toFixed(1)} km from ${originLabel}`, {
            iconSvg: DETAILS_ICONS.distance
        }));
    }
    keyInfoList.append(createInfoRow(
        "Listing Start Date",
        availStartDate ? readableBookingDate(availStartDate) : "Flexible (no start restriction)",
        { iconSvg: DETAILS_ICONS.calendar }
    ));
    keyInfoList.append(createInfoRow(
        "Listing End Date",
        availEndDate ? readableBookingDate(availEndDate) : "Flexible (no end restriction)",
        { iconSvg: DETAILS_ICONS.calendar }
    ));
    keyInfoList.append(createInfoRow("Available Hours", hoursLabel, { iconSvg: DETAILS_ICONS.clock }));
    keyInfoList.append(createInfoRow(
        "Reserved Slots",
        reservedSlots.length > 0 ? reservedSlots.join(", ") : "None reserved",
        {
            valueClass: reservedSlots.length > 0 ? "is-highlight-reserved" : "",
            iconSvg: DETAILS_ICONS.reserved
        }
    ));

    keyInfoSection.append(keyInfoTitle, keyInfoList);
    if (hasCoords) {
        const mapBox = document.createElement("div");
        mapBox.id = "detailsPickupMap";
        mapBox.className = "details-pickup-map";
        mapBox.setAttribute("role", "application");
        mapBox.setAttribute("aria-label", `Interactive map showing pickup point for ${safeMachine.name || "machinery"}`);
        keyInfoSection.append(mapBox);
    }
    machineryDetailsBody.append(keyInfoSection);

    // Machinery Specifications Cards (Only existing fields from actual listing)
    const relevantSpecs = getRelevantSpecifications(safeMachine, specs);
    if (relevantSpecs.length > 0) {
        const specsSection = document.createElement("section");
        specsSection.className = "details-section";
        const specsTitle = createSectionHeading(DETAILS_ICONS.specs, "Machinery Specifications");
        const specsGrid = document.createElement("div");
        specsGrid.className = "details-specs-cards";

        relevantSpecs.forEach(({ label, value }) => {
            specsGrid.append(createSpecCard(label, value));
        });
        specsSection.append(specsTitle, specsGrid);
        machineryDetailsBody.append(specsSection);
    }

    // Owner Information Section — Strict Privacy: NO phone number exposed in Machinery View Details
    const ownerSection = document.createElement("section");
    ownerSection.className = "details-section details-owner-section";
    const ownerTitle = createSectionHeading(DETAILS_ICONS.user, "Owner Information");
    const ownerList = document.createElement("div");
    ownerList.className = "details-info-list";

    const ownerDisplayName = (typeof safeMachine.owner_name === "string" && safeMachine.owner_name.trim())
        ? safeMachine.owner_name.trim()
        : (acceptedBooking?.owner_name || "Equipment Owner");
    ownerList.append(createInfoRow(
        "Listed By",
        ownerDisplayName,
        { iconSvg: DETAILS_ICONS.user }
    ));

    const completedRentalsCount = Number.isFinite(Number(safeMachine.completed_rentals_count))
        ? Math.max(0, Math.trunc(Number(safeMachine.completed_rentals_count)))
        : 0;
    ownerList.append(createInfoRow(
        "Completed Rentals",
        String(completedRentalsCount),
        { iconSvg: DETAILS_ICONS.status }
    ));

    const privacyNote = document.createElement("span");
    privacyNote.className = "details-privacy-note";
    privacyNote.textContent = acceptedBooking
        ? "Contact details available after booking acceptance in Your Booking Requests"
        : "Contact details available after booking acceptance";
    ownerList.append(createInfoRow("Owner Contact", null, {
        extraNode: privacyNote,
        iconSvg: DETAILS_ICONS.phone
    }));

    ownerSection.append(ownerTitle, ownerList);
    machineryDetailsBody.append(ownerSection);

    if (hasCoords) {
        initializeDetailsPickupMap(safeMachine);
    }
}

function closeDetailsModalWithAnimation() {
    destroyDetailsPickupMap();
    if (detailsGalleryKeyCleanup) {
        detailsGalleryKeyCleanup();
        detailsGalleryKeyCleanup = null;
    }
    if (!detailsModal || !detailsModal.open) return;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        detailsModal.classList.remove("is-closing");
        detailsModal.close();
        return;
    }
    if (detailsModal.classList.contains("is-closing")) return;
    detailsModal.classList.add("is-closing");

    let finished = false;
    const finishClose = () => {
        if (finished) return;
        finished = true;
        detailsModal.classList.remove("is-closing");
        if (detailsModal.open) detailsModal.close();
    };
    detailsModal.addEventListener("animationend", finishClose, { once: true });
    window.setTimeout(finishClose, 220);
}

async function openMachineDetailsModal(machine) {
    if (!machine || !detailsModal) return;
    detailsModal.classList.remove("is-closing");
    const safeInitial = sanitizePublicDetailsMachine(machine);
    if (!selectedMachine || String(selectedMachine.id) !== String(safeInitial.id)) {
        selectedOperatorChoice = false;
        detailsOperatorUserToggled = false;
    }
    selectedMachine = safeInitial;
    const requestId = ++activeDetailsRequestId;

    if (!detailsModal.open) {
        detailsModal.showModal();
    }
    renderDetailsModalContent(safeInitial);
    if (machineryDetailsBody) {
        machineryDetailsBody.scrollTop = 0;
    }

    if (isAuthenticatedFarmer()) {
        void loadFarmerBookings().then(() => {
            if (requestId === activeDetailsRequestId && detailsModal.open && selectedMachine) {
                renderDetailsModalContent(selectedMachine);
            }
        });
    }

    if (machine.id == null) return;
    try {
        const freshRaw = await AgriMachApi.request(`/machinery/public/${encodeURIComponent(machine.id)}`);
        const fresh = sanitizePublicDetailsMachine(freshRaw);
        if (!fresh || requestId !== activeDetailsRequestId || !detailsModal.open) return;

        let resolvedDistance = fresh.distance_km;
        if (isAuthenticatedFarmer() && farmerCoordinates && Number.isFinite(Number(fresh.latitude)) && Number.isFinite(Number(fresh.longitude))) {
            resolvedDistance = calculateDistanceKm(farmerCoordinates, {
                latitude: Number(fresh.latitude),
                longitude: Number(fresh.longitude)
            });
        } else if (Number.isFinite(Number(safeInitial.distance_km))) {
            resolvedDistance = safeInitial.distance_km;
        }

        const merged = sanitizePublicDetailsMachine({
            ...safeInitial,
            ...fresh,
            distance_km: resolvedDistance
        });
        selectedMachine = merged;
        renderDetailsModalContent(merged);
    } catch (error) {
        console.debug("Background details refresh skipped:", error);
    }
}

// ==========================================================================
// Interactive Calendar & Booking Availability Logic
// ==========================================================================
let calendarViewYear = 2026;
let calendarViewMonth = 10; // 0-based: 10 = November
let calendarSelectionStep = "start"; // "start" or "end"

function isDateInAcceptedBookings(dateStr, machine) {
    if (!machine) return false;
    const bookings = Array.isArray(machine.accepted_bookings) ? machine.accepted_bookings : [];
    for (const ab of bookings) {
        const abStart = String(ab.booking_date).slice(0, 10);
        const abEnd = String(ab.booking_end_date || ab.booking_date).slice(0, 10);
        if (dateStr >= abStart && dateStr <= abEnd) return true;
    }
    const bookedRanges = Array.isArray(machine.booked_ranges) ? machine.booked_ranges : [];
    for (const br of bookedRanges) {
        const brStart = String(br.start).slice(0, 10);
        const brEnd = String(br.end || br.start).slice(0, 10);
        if (dateStr >= brStart && dateStr <= brEnd) return true;
    }
    return false;
}

function getConflictBookedDate(startDate, endDate, machine) {
    if (!machine || !startDate || !endDate) return null;
    const start = startDate <= endDate ? startDate : endDate;
    const end = startDate <= endDate ? endDate : startDate;
    const bookings = Array.isArray(machine.accepted_bookings) ? machine.accepted_bookings : [];
    for (const ab of bookings) {
        const abStart = String(ab.booking_date).slice(0, 10);
        const abEnd = String(ab.booking_end_date || ab.booking_date).slice(0, 10);
        if (start <= abEnd && end >= abStart) {
            return abStart === abEnd ? readableBookingDate(abStart) : `${readableBookingDate(abStart)} to ${readableBookingDate(abEnd)}`;
        }
    }
    const bookedRanges = Array.isArray(machine.booked_ranges) ? machine.booked_ranges : [];
    for (const br of bookedRanges) {
        const brStart = String(br.start).slice(0, 10);
        const brEnd = String(br.end || br.start).slice(0, 10);
        if (start <= brEnd && end >= brStart) {
            return brStart === brEnd ? readableBookingDate(brStart) : `${readableBookingDate(brStart)} to ${readableBookingDate(brEnd)}`;
        }
    }
    return null;
}

function renderBookingCalendar(machine) {
    const scheduleBox = document.getElementById("dialogAvailabilitySchedule");
    if (!scheduleBox || !machine) return;

    const bookingDateInput = document.getElementById("bookingDate");
    const bookingEndDateInput = document.getElementById("bookingEndDate");
    const currentStartDate = bookingDateInput ? bookingDateInput.value : "";
    const currentEndDate = (bookingEndDateInput && bookingEndDateInput.value) ? bookingEndDateInput.value : currentStartDate;

    const availStartDate = machine.availability_start_date ? String(machine.availability_start_date).slice(0, 10) : null;
    const availEndDate = machine.availability_end_date ? String(machine.availability_end_date).slice(0, 10) : null;
    const today = localDateString(new Date());

    scheduleBox.innerHTML = "";

    const wrapper = document.createElement("div");
    wrapper.className = "booking-calendar-wrapper";

    // 1. Status Badges Bar (Confirmed bookings override green availability state)
    const schedSummary = document.createElement("div");
    schedSummary.className = "cal-sched-summary";

    if (Array.isArray(machine.remaining_available_ranges) && machine.remaining_available_ranges.length > 0) {
        for (const r of machine.remaining_available_ranges) {
            const badge = document.createElement("span");
            badge.className = "sched-badge is-available";
            const text = r.start === r.end ? readableBookingDate(r.start) : `${readableBookingDate(r.start)} to ${readableBookingDate(r.end)}`;
            badge.innerHTML = `🟢 <strong>AVAILABLE:</strong> ${text}`;
            schedSummary.append(badge);
        }
    } else if (machine.is_fully_booked) {
        const badge = document.createElement("span");
        badge.className = "sched-badge is-booked";
        badge.innerHTML = `🔴 <strong>FULLY BOOKED:</strong> No available dates remaining`;
        schedSummary.append(badge);
    } else if ((!machine.accepted_bookings || machine.accepted_bookings.length === 0) && availStartDate && availEndDate) {
        const badge = document.createElement("span");
        badge.className = "sched-badge is-available";
        badge.innerHTML = `🟢 <strong>AVAILABLE:</strong> ${readableBookingDate(availStartDate)} to ${readableBookingDate(availEndDate)}`;
        schedSummary.append(badge);
    }

    const accepted = Array.isArray(machine.accepted_bookings) ? machine.accepted_bookings : [];
    for (const ab of accepted) {
        const abStart = String(ab.booking_date).slice(0, 10);
        const abEnd = String(ab.booking_end_date || ab.booking_date).slice(0, 10);
        const badge = document.createElement("span");
        badge.className = "sched-badge is-booked";
        const dateText = abStart === abEnd ? readableBookingDate(abStart) : `${readableBookingDate(abStart)} to ${readableBookingDate(abEnd)}`;
        badge.innerHTML = `🔴 <strong>BOOKED:</strong> ${dateText}`;
        schedSummary.append(badge);
    }
    if (schedSummary.children.length > 0) {
        wrapper.append(schedSummary);
    }

    // 2. Legend Bar
    const legend = document.createElement("div");
    legend.className = "cal-legend-bar";
    legend.innerHTML = `
        <span class="cal-legend-item"><span class="cal-dot dot-available"></span> Available</span>
        <span class="cal-legend-item"><span class="cal-dot dot-booked"></span> Booked (Disabled)</span>
        <span class="cal-legend-item"><span class="cal-dot dot-selected"></span> Selected</span>
        <span class="cal-legend-item"><span class="cal-dot dot-disabled"></span> Unavailable</span>
    `;
    wrapper.append(legend);

    // 3. Navigation Header
    const monthNames = [
        "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December"
    ];
    const navHeader = document.createElement("div");
    navHeader.className = "cal-nav-header";

    const prevBtn = document.createElement("button");
    prevBtn.type = "button";
    prevBtn.className = "cal-nav-btn";
    prevBtn.innerHTML = "‹";
    prevBtn.title = "Previous Month";
    prevBtn.addEventListener("click", () => {
        calendarViewMonth--;
        if (calendarViewMonth < 0) {
            calendarViewMonth = 11;
            calendarViewYear--;
        }
        renderBookingCalendar(machine);
    });

    const monthTitle = document.createElement("span");
    monthTitle.className = "cal-month-title";
    monthTitle.textContent = `${monthNames[calendarViewMonth]} ${calendarViewYear}`;

    const nextBtn = document.createElement("button");
    nextBtn.type = "button";
    nextBtn.className = "cal-nav-btn";
    nextBtn.innerHTML = "›";
    nextBtn.title = "Next Month";
    nextBtn.addEventListener("click", () => {
        calendarViewMonth++;
        if (calendarViewMonth > 11) {
            calendarViewMonth = 0;
            calendarViewYear++;
        }
        renderBookingCalendar(machine);
    });

    navHeader.append(prevBtn, monthTitle, nextBtn);
    wrapper.append(navHeader);

    // 4. Weekdays Row
    const weekdaysRow = document.createElement("div");
    weekdaysRow.className = "cal-weekdays-row";
    ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].forEach(dayName => {
        const span = document.createElement("span");
        span.textContent = dayName;
        weekdaysRow.append(span);
    });
    wrapper.append(weekdaysRow);

    // 5. Days Grid
    const daysGrid = document.createElement("div");
    daysGrid.className = "cal-days-grid";

    const firstDayIndex = new Date(Date.UTC(calendarViewYear, calendarViewMonth, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(calendarViewYear, calendarViewMonth + 1, 0)).getUTCDate();

    // Pad blank days before 1st
    for (let p = 0; p < firstDayIndex; p++) {
        const padCell = document.createElement("div");
        padCell.className = "cal-day-cell cal-day-disabled";
        padCell.style.visibility = "hidden";
        daysGrid.append(padCell);
    }

    for (let d = 1; d <= daysInMonth; d++) {
        const dateStr = `${calendarViewYear}-${String(calendarViewMonth + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
        const dayCell = document.createElement("button");
        dayCell.type = "button";
        dayCell.className = "cal-day-cell";
        dayCell.setAttribute("data-date", dateStr);

        const isPast = dateStr < today;
        const isOutsideListing = Boolean(
            (availStartDate && dateStr < availStartDate) ||
            (availEndDate && dateStr > availEndDate)
        );
        const isBooked = isDateInAcceptedBookings(dateStr, machine);
        const isAvailable = !isPast && !isOutsideListing && !isBooked;

        const isSelStart = Boolean(currentStartDate && currentStartDate === dateStr);
        const isSelEnd = Boolean(currentEndDate && currentEndDate === dateStr);
        const isInRange = Boolean(currentStartDate && currentEndDate && currentStartDate < dateStr && dateStr < currentEndDate);

        if (isBooked) {
            // Requirement 1 & 2: Show confirmed booked dates in RED and DISABLE them
            dayCell.classList.add("cal-day-booked");
            dayCell.disabled = true;
            dayCell.title = `Booked (${readableBookingDate(dateStr)}) - Not available`;
            dayCell.innerHTML = `<span class="cal-day-num">${d}</span><span class="cal-day-status">Booked</span>`;
        } else if (isAvailable) {
            // Requirement 3: Show genuinely available dates in GREEN
            dayCell.classList.add("cal-day-available");
            if (isSelStart) dayCell.classList.add("cal-day-selected-start");
            if (isSelEnd) dayCell.classList.add("cal-day-selected-end");
            if (isInRange) dayCell.classList.add("cal-day-in-range");

            let label = "Available";
            if (isSelStart && isSelEnd) label = "Selected";
            else if (isSelStart) label = "Start";
            else if (isSelEnd) label = "End";
            else if (isInRange) label = "In Range";

            dayCell.title = `Available: ${readableBookingDate(dateStr)} (Click to select)`;
            dayCell.innerHTML = `<span class="cal-day-num">${d}</span><span class="cal-day-status">${label}</span>`;

            // Click handling
            dayCell.addEventListener("click", () => {
                if (calendarSelectionStep === "start" || (bookingDateInput.value && bookingEndDateInput.value && bookingDateInput.value !== bookingEndDateInput.value)) {
                    // Step 1: Pick start date
                    bookingDateInput.value = dateStr;
                    bookingEndDateInput.value = dateStr;
                    calendarSelectionStep = "end";
                    bookingMessage.textContent = "";
                    bookingMessage.className = "form-feedback";
                    renderBookingCalendar(machine);
                    handleBookingDatesOrTimeChanged();
                } else {
                    // Step 2: Pick end date
                    if (dateStr < bookingDateInput.value) {
                        // Clicked earlier date -> make it new start date
                        bookingDateInput.value = dateStr;
                        bookingEndDateInput.value = dateStr;
                        calendarSelectionStep = "end";
                        bookingMessage.textContent = "";
                        bookingMessage.className = "form-feedback";
                        renderBookingCalendar(machine);
                        handleBookingDatesOrTimeChanged();
                    } else {
                        // Requirement 5: Do not allow booking range to overlap any confirmed booking
                        const conflict = getConflictBookedDate(bookingDateInput.value, dateStr, machine);
                        if (conflict) {
                            bookingMessage.textContent = `Cannot select a date range spanning across confirmed booking (${conflict}). Please select consecutive available dates.`;
                            bookingMessage.className = "form-feedback error";
                            bookingDateInput.value = dateStr;
                            bookingEndDateInput.value = dateStr;
                            calendarSelectionStep = "end";
                            renderBookingCalendar(machine);
                            handleBookingDatesOrTimeChanged();
                        } else {
                            bookingEndDateInput.value = dateStr;
                            calendarSelectionStep = "start";
                            bookingMessage.textContent = "";
                            bookingMessage.className = "form-feedback";
                            renderBookingCalendar(machine);
                            handleBookingDatesOrTimeChanged();
                        }
                    }
                }
            });
        } else {
            // Requirement 4: Keep dates outside owner's availability disabled
            dayCell.classList.add("cal-day-disabled");
            dayCell.disabled = true;
            dayCell.title = isPast ? "Past date" : "Outside owner's listed availability";
            dayCell.innerHTML = `<span class="cal-day-num">${d}</span><span class="cal-day-status">—</span>`;
        }

        daysGrid.append(dayCell);
    }

    wrapper.append(daysGrid);

    // 6. Helpful Quick Hints
    const hints = document.createElement("div");
    hints.className = "cal-quick-hints";
    hints.textContent = "💡 Click an available (green) date to choose your Start Date, then click another to choose End Date. Confirmed bookings (red) are disabled.";
    wrapper.append(hints);

    scheduleBox.append(wrapper);
}

function openBookingDialog(machine, preselectedOperator = null) {
    if (!guardProtectedAction({
        title: "Log In to Book Machinery",
        description: `Sign in or create a free Farmer account to request "${machine?.name || "this machinery"}" and choose your rental dates.`,
        redirectUrl: buildMachineActionRedirectUrl(machine, "book"),
        machine
    })) {
        return;
    }
    selectedMachine = machine;
    dialogMachineDetails.replaceChildren();

    const currentSchedule = typeof selectedSchedule === "function" ? selectedSchedule() : {};

    const summaryCard = document.createElement("div");
    summaryCard.className = "booking-dialog-summary";
    const categoryInfo = categoryInfoFor(machine.type) || { icon: "🚜", title: machine.type || "Machinery" };
    const listingImgs = typeof extractListingImages === "function"
        ? extractListingImages(machine, machine.specifications || {})
        : [];
    const thumbUrl = listingImgs[0]?.src || machine.image_url || "images/All Machinery_ Modern Farm Lineup.png";
    const thumbImg = document.createElement("img");
    thumbImg.className = "booking-summary-thumb";
    thumbImg.src = thumbUrl;
    thumbImg.alt = machine.name || "Machinery";

    const sumBody = document.createElement("div");
    sumBody.className = "booking-summary-body";
    const catSpan = document.createElement("span");
    catSpan.className = "booking-category-pill";
    catSpan.textContent = `${categoryInfo.icon} ${machine.type || "Machinery"}`;
    const sumTitle = document.createElement("h3");
    sumTitle.className = "booking-machine-title";
    sumTitle.textContent = machine.name || "Machinery";
    const sumOwner = document.createElement("p");
    sumOwner.className = "booking-summary-owner";
    sumOwner.textContent = `Owner: ${machine.owner_name || "Equipment Owner"} · Phone shared after acceptance`;
    const sumRate = document.createElement("div");
    sumRate.className = "booking-rate-display";
    const sumRateStrong = document.createElement("strong");
    sumRateStrong.textContent = money(machine.price);
    const sumRateUnit = document.createElement("span");
    sumRateUnit.textContent = ` / ${machine.price_unit || "day"}`;
    sumRate.append(sumRateStrong, sumRateUnit);
    sumBody.append(catSpan, sumTitle, sumOwner, sumRate);
    summaryCard.append(thumbImg, sumBody);
    dialogMachineDetails.append(summaryCard);

    const bookingDateInput = document.getElementById("bookingDate");
    const bookingEndDateInput = document.getElementById("bookingEndDate");
    const bookingStartTimeInput = document.getElementById("bookingStartTime");
    const bookingEndTimeInput = document.getElementById("bookingEndTime");
    const notice = document.getElementById("bookingAvailabilityNotice");

    const availStartDate = machine.availability_start_date ? String(machine.availability_start_date).slice(0, 10) : null;
    const availEndDate = machine.availability_end_date ? String(machine.availability_end_date).slice(0, 10) : null;
    const availStartTime = machine.availability_start_time ? String(machine.availability_start_time).slice(0, 5) : null;
    const availEndTime = machine.availability_end_time ? String(machine.availability_end_time).slice(0, 5) : null;

    const today = localDateString(new Date());
    const isExpired = Boolean(availEndDate && availEndDate < today);
    const minAllowedDate = availStartDate && availStartDate > today ? availStartDate : today;

    // Requirement 4 & 6: Constrain native date inputs
    if (isExpired) {
        bookingDateInput.disabled = true;
        if (bookingEndDateInput) bookingEndDateInput.disabled = true;
        bookingStartTimeInput.disabled = true;
        bookingEndTimeInput.disabled = true;
    } else {
        bookingDateInput.disabled = false;
        if (bookingEndDateInput) bookingEndDateInput.disabled = false;
        bookingStartTimeInput.disabled = false;
        bookingEndTimeInput.disabled = false;
        bookingDateInput.min = minAllowedDate;
        if (bookingEndDateInput) bookingEndDateInput.min = minAllowedDate;
        if (availEndDate) {
            bookingDateInput.max = availEndDate;
            if (bookingEndDateInput) bookingEndDateInput.max = availEndDate;
        } else {
            bookingDateInput.removeAttribute("max");
            if (bookingEndDateInput) bookingEndDateInput.removeAttribute("max");
        }
    }

    // Constrain times
    if (availStartTime) {
        bookingStartTimeInput.min = availStartTime;
        bookingEndTimeInput.min = availStartTime;
    } else {
        bookingStartTimeInput.removeAttribute("min");
        bookingEndTimeInput.removeAttribute("min");
    }
    if (availEndTime) {
        bookingStartTimeInput.max = availEndTime;
        bookingEndTimeInput.max = availEndTime;
    } else {
        bookingStartTimeInput.removeAttribute("max");
        bookingEndTimeInput.removeAttribute("max");
    }

    // Notice
    if (notice) {
        const hasLimits = Boolean(availStartTime || availEndTime || availStartDate || availEndDate);
        notice.hidden = !hasLimits;
        if (hasLimits) {
            const timeDesc = (availStartTime && availEndTime)
                ? `Daily hours: ${availStartTime} to ${availEndTime}`
                : (availStartTime ? `Daily start: ${availStartTime}` : (availEndTime ? `Daily end: ${availEndTime}` : "No daily time limits"));
            const dateDesc = (availStartDate && availEndDate)
                ? ` · Listed: ${readableBookingDate(availStartDate)} to ${readableBookingDate(availEndDate)}`
                : (availStartDate ? ` · From date: ${readableBookingDate(availStartDate)}` : (availEndDate ? ` · Until date: ${readableBookingDate(availEndDate)}` : ""));
            notice.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path></svg> <span>Listing details: <strong>${timeDesc}${dateDesc}</strong></span>`;
        }
    }

    // Requirement 6: Choose first genuinely available date
    let initialDate = "";
    if (!isExpired) {
        if (Array.isArray(machine.remaining_available_ranges) && machine.remaining_available_ranges.length > 0) {
            for (const r of machine.remaining_available_ranges) {
                const rStart = r.start < today ? today : r.start;
                if (rStart <= r.end) {
                    initialDate = rStart;
                    break;
                }
            }
        }
        if (!initialDate) {
            initialDate = currentSchedule.booking_date;
            if (!initialDate || initialDate < minAllowedDate || (availEndDate && initialDate > availEndDate)) {
                initialDate = minAllowedDate;
            }
        }
    }

    bookingDateInput.value = initialDate;
    if (bookingEndDateInput) {
        bookingEndDateInput.value = initialDate;
    }

    let initialStart = currentSchedule.start_time;
    if (!initialStart || (availStartTime && initialStart < availStartTime) || (availEndTime && initialStart > availEndTime)) {
        initialStart = availStartTime || "08:00";
    }
    bookingStartTimeInput.value = initialStart;

    let initialEnd = currentSchedule.end_time;
    if (!initialEnd || initialEnd <= initialStart || (availEndTime && initialEnd > availEndTime) || (availStartTime && initialEnd < availStartTime)) {
        initialEnd = availEndTime || "17:00";
    }
    bookingEndTimeInput.value = initialEnd;

    // Set calendar month view to initial date
    if (initialDate) {
        const [iy, im] = initialDate.split("-").map(Number);
        calendarViewYear = iy;
        calendarViewMonth = im - 1;
    } else if (availStartDate) {
        const [ay, am] = availStartDate.split("-").map(Number);
        calendarViewYear = ay;
        calendarViewMonth = am - 1;
    } else {
        const [ty, tm] = today.split("-").map(Number);
        calendarViewYear = ty;
        calendarViewMonth = tm - 1;
    }
    calendarSelectionStep = "end";

    // Requirement 7: Attach real-time update listeners to native inputs
    const syncDateStartListeners = () => {
        if (bookingEndDateInput && bookingEndDateInput.value < bookingDateInput.value) {
            bookingEndDateInput.value = bookingDateInput.value;
        }
        if (bookingDateInput.value) {
            const [y, m] = bookingDateInput.value.split("-").map(Number);
            calendarViewYear = y;
            calendarViewMonth = m - 1;
        }
        renderBookingCalendar(machine);
        handleBookingDatesOrTimeChanged();
    };
    bookingDateInput.oninput = syncDateStartListeners;
    bookingDateInput.onchange = syncDateStartListeners;
    if (bookingEndDateInput) {
        const syncDateEndListeners = () => {
            renderBookingCalendar(machine);
            handleBookingDatesOrTimeChanged();
        };
        bookingEndDateInput.oninput = syncDateEndListeners;
        bookingEndDateInput.onchange = syncDateEndListeners;
    }
    bookingStartTimeInput.oninput = handleBookingDatesOrTimeChanged;
    bookingStartTimeInput.onchange = handleBookingDatesOrTimeChanged;
    bookingEndTimeInput.oninput = handleBookingDatesOrTimeChanged;
    bookingEndTimeInput.onchange = handleBookingDatesOrTimeChanged;

    // Quantity Selector Setup
    const qtyInputEl = document.getElementById("bookingQuantityInput");
    const qtyMinusBtn = document.getElementById("bookingQtyMinus");
    const qtyPlusBtn = document.getElementById("bookingQtyPlus");
    const stockBadgeEl = document.getElementById("bookingStockBadge");
    const totalUnits = Math.max(1, Number(machine.total_quantity ?? 1));
    const availUnits = machine.available_quantity != null ? Math.max(0, Number(machine.available_quantity)) : totalUnits;

    if (stockBadgeEl) {
        stockBadgeEl.textContent = availUnits <= 0
            ? "Out of Stock (0 available)"
            : `Available: ${availUnits} of ${totalUnits} unit${totalUnits === 1 ? "" : "s"}`;
        stockBadgeEl.className = `booking-stock-badge${availUnits <= 0 ? " is-out" : ""}`;
    }
    if (qtyInputEl) {
        qtyInputEl.min = availUnits <= 0 ? "0" : "1";
        qtyInputEl.max = String(Math.max(1, availUnits));
        qtyInputEl.value = availUnits <= 0 ? "0" : "1";
        qtyInputEl.disabled = availUnits <= 0;
        const clampAndSyncQty = () => {
            if (availUnits <= 0) {
                qtyInputEl.value = "0";
            } else {
                const raw = parseInt(qtyInputEl.value || "1", 10);
                const clamped = Number.isFinite(raw) ? Math.max(1, Math.min(availUnits, raw)) : 1;
                qtyInputEl.value = String(clamped);
            }
            if (qtyMinusBtn) qtyMinusBtn.disabled = availUnits <= 0 || Number(qtyInputEl.value) <= 1;
            if (qtyPlusBtn) qtyPlusBtn.disabled = availUnits <= 0 || Number(qtyInputEl.value) >= availUnits;
            updateBookingEstimate();
        };
        qtyInputEl.oninput = clampAndSyncQty;
        if (qtyMinusBtn) {
            qtyMinusBtn.onclick = () => {
                qtyInputEl.value = String(Math.max(1, (parseInt(qtyInputEl.value || "1", 10) || 1) - 1));
                clampAndSyncQty();
            };
        }
        if (qtyPlusBtn) {
            qtyPlusBtn.onclick = () => {
                qtyInputEl.value = String(Math.min(Math.max(1, availUnits), (parseInt(qtyInputEl.value || "1", 10) || 1) + 1));
                clampAndSyncQty();
            };
        }
        clampAndSyncQty();
    }

    // Advanced Operator Availability & Auto-Selection Setup
    const opWithoutRadio = document.getElementById("bookingOpWithout");
    const opWithRadio = document.getElementById("bookingOpWith");
    const opExpEl = document.getElementById("bookingOperatorExperience");
    const opDescEl = document.getElementById("bookingOperatorDesc");
    const machineOffersOp = Boolean(machine.operator_available && Number(machine.operator_price) > 0);
    bookingOperatorUserToggled = preselectedOperator === false;
    bookingOperatorPreference = preselectedOperator === false
        ? "without"
        : (preselectedOperator === true ? "with" : "auto");

    if (opExpEl) {
        if (machineOffersOp && machine.operator_experience && String(machine.operator_experience).trim()) {
            opExpEl.textContent = `Operator Experience: ${String(machine.operator_experience).trim()}`;
            opExpEl.hidden = false;
        } else {
            opExpEl.textContent = "";
            opExpEl.hidden = true;
        }
    }
    if (opDescEl) {
        if (machineOffersOp && machine.operator_description) {
            opDescEl.textContent = machine.operator_description;
            opDescEl.hidden = false;
        } else {
            opDescEl.textContent = "";
            opDescEl.hidden = true;
        }
    }
    if (opWithoutRadio && opWithRadio) {
        opWithoutRadio.onchange = () => {
            bookingOperatorUserToggled = true;
            bookingOperatorPreference = "without";
            selectedOperatorChoice = false;
            updateBookingEstimate();
        };
        opWithRadio.onchange = () => {
            if (opWithRadio.disabled) return;
            bookingOperatorUserToggled = true;
            bookingOperatorPreference = "with";
            selectedOperatorChoice = Boolean(machineOffersOp && opWithRadio.checked);
            updateBookingEstimate();
        };
    }

    // Delivery & Self-Pickup Setup
    const delivBadgeEl = document.getElementById("bookingDeliveryBadge");
    const delivSelfRadio = document.getElementById("bookingDelivSelfPickup");
    const delivOwnerRadio = document.getElementById("bookingDelivOwner");
    const delivOwnerCard = document.getElementById("bookingDeliveryOwnerCard");
    const delivOwnerSub = document.getElementById("bookingDelivOwnerSub");
    const delivPriceEl = document.getElementById("bookingDelivPrice");
    const delivAddressFields = document.getElementById("bookingDeliveryAddressFields");
    const delivAddressInput = document.getElementById("bookingDeliveryAddress");
    const delivDistHint = document.getElementById("bookingDeliveryDistanceHint");
    const delivUseSavedBtn = document.getElementById("bookingUseSavedDeliveryLoc");
    const pickupInfoBox = document.getElementById("bookingPickupInfoBox");
    const pickupLocValEl = document.getElementById("bookingPickupLocationVal");
    const pickupInstValEl = document.getElementById("bookingPickupInstructionsVal");

    const machineOffersDelivery = Boolean(
        machine.delivery_available &&
        machine.delivery_price != null &&
        Number.isFinite(Number(machine.delivery_price)) &&
        Number(machine.delivery_price) >= 0
    );
    let savedUserObj = typeof signedInUser === "object" && signedInUser ? signedInUser : null;
    if (!savedUserObj && typeof localStorage !== "undefined") {
        try {
            savedUserObj = JSON.parse(localStorage.getItem("user") || "null");
        } catch {
            savedUserObj = null;
        }
    }
    const savedLocLabel = savedUserObj?.selected_location || savedUserObj?.farm_location || "";
    bookingDeliveryCoords = farmerCoordinates && Number.isFinite(farmerCoordinates.latitude) && Number.isFinite(farmerCoordinates.longitude)
        ? { latitude: Number(farmerCoordinates.latitude), longitude: Number(farmerCoordinates.longitude) }
        : null;

    if (pickupLocValEl) {
        pickupLocValEl.textContent = machine.pickup_location || machine.location || "Owner's registered pickup location";
    }
    if (pickupInstValEl) {
        if (machine.delivery_instructions && String(machine.delivery_instructions).trim()) {
            pickupInstValEl.textContent = `Instructions: ${String(machine.delivery_instructions).trim()}`;
            pickupInstValEl.hidden = false;
        } else {
            pickupInstValEl.textContent = "";
            pickupInstValEl.hidden = true;
        }
    }
    if (delivAddressInput) {
        delivAddressInput.value = savedLocLabel;
        delivAddressInput.oninput = () => updateBookingEstimate();
    }
    if (delivUseSavedBtn) {
        delivUseSavedBtn.onclick = () => {
            if (delivAddressInput && savedLocLabel) {
                delivAddressInput.value = savedLocLabel;
            }
            if (farmerCoordinates && Number.isFinite(farmerCoordinates.latitude) && Number.isFinite(farmerCoordinates.longitude)) {
                bookingDeliveryCoords = { latitude: Number(farmerCoordinates.latitude), longitude: Number(farmerCoordinates.longitude) };
            }
            updateBookingEstimate();
        };
    }

    const syncBookingDeliveryChoiceUI = () => {
        const useDelivery = machineOffersDelivery && Boolean(delivOwnerRadio?.checked && !delivOwnerRadio?.disabled);
        if (delivAddressFields) delivAddressFields.hidden = !useDelivery;
        if (pickupInfoBox) pickupInfoBox.hidden = useDelivery;
        if (delivDistHint) {
            if (useDelivery && bookingDeliveryCoords && machine.latitude != null && machine.longitude != null) {
                const distKm = calculateDistanceKm(bookingDeliveryCoords, {
                    latitude: Number(machine.latitude),
                    longitude: Number(machine.longitude)
                });
                const maxKm = machine.delivery_max_distance_km != null ? Number(machine.delivery_max_distance_km) : null;
                if (maxKm && distKm > maxKm) {
                    delivDistHint.textContent = `~${distKm.toFixed(1)} km away (Exceeds owner's ${maxKm} km delivery area)`;
                    delivDistHint.className = "booking-delivery-dist-hint is-warning";
                } else {
                    delivDistHint.textContent = maxKm
                        ? `~${distKm.toFixed(1)} km from pickup (Within ${maxKm} km area)`
                        : `~${distKm.toFixed(1)} km from pickup location`;
                    delivDistHint.className = "booking-delivery-dist-hint";
                }
            } else {
                delivDistHint.textContent = machine.delivery_service_area
                    ? `Service Area: ${machine.delivery_service_area}`
                    : "";
                delivDistHint.className = "booking-delivery-dist-hint";
            }
        }
        updateBookingEstimate();
    };

    if (delivBadgeEl) {
        delivBadgeEl.className = `booking-operator-badge ${machineOffersDelivery ? "is-available" : "is-unavailable"}`;
        delivBadgeEl.textContent = machineOffersDelivery ? "Delivery Available" : "Self-Pickup Only";
    }
    if (delivOwnerCard && delivOwnerRadio && delivSelfRadio) {
        delivSelfRadio.checked = true;
        if (machineOffersDelivery) {
            delivOwnerCard.hidden = false;
            delivOwnerRadio.disabled = false;
            delivOwnerRadio.checked = false;
            if (delivPriceEl) delivPriceEl.textContent = `+${money(machine.delivery_price)}`;
            if (delivOwnerSub) {
                const parts = [];
                if (machine.delivery_service_area) parts.push(machine.delivery_service_area);
                else if (machine.delivery_max_distance_km != null) parts.push(`Up to ${machine.delivery_max_distance_km} km`);
                else parts.push("Delivered to your farm address");
                delivOwnerSub.textContent = parts.join(" · ");
            }
        } else {
            delivOwnerCard.hidden = true;
            delivOwnerRadio.disabled = true;
            delivOwnerRadio.checked = false;
        }
        delivSelfRadio.onchange = syncBookingDeliveryChoiceUI;
        delivOwnerRadio.onchange = syncBookingDeliveryChoiceUI;
    }
    syncBookingDeliveryChoiceUI();

    // Render the interactive calendar
    renderBookingCalendar(machine);

    bookingMessage.textContent = "";
    bookingMessage.className = "form-feedback";
    document.getElementById("confirmBookingSummary").checked = false;
    document.querySelector(".booking-dialog-fields").hidden = false;
    document.querySelector(".booking-review").hidden = false;
    document.querySelector(".booking-estimate").hidden = false;
    document.querySelector(".booking-cancellation-policy").hidden = false;
    bookingSubmit.hidden = false;
    bookingSubmit.textContent = "Confirm Booking";

    if (isExpired) {
        bookingMessage.textContent = `This machinery's availability ended on ${readableBookingDate(availEndDate)} and is no longer available for booking.`;
        bookingMessage.className = "form-feedback error";
        bookingSubmit.disabled = true;
    } else if (availUnits <= 0) {
        bookingMessage.textContent = "This machinery listing is currently fully booked / out of stock.";
        bookingMessage.className = "form-feedback error";
        bookingSubmit.disabled = true;
        bookingSubmit.textContent = "Out of Stock";
    } else if (machine.is_fully_booked) {
        bookingMessage.textContent = "This machinery is fully booked for all available dates.";
        bookingMessage.className = "form-feedback error";
        bookingSubmit.disabled = true;
    } else {
        bookingSubmit.disabled = false;
        evaluateAndApplyBookingOperatorAvailability();
    }
    dialog.showModal();
}

function syncOperatorOptionCardsVisual() {
    const withoutCard = document.getElementById("bookingOpWithoutCard");
    const withCard = document.getElementById("bookingOpWithCard");
    const withoutRadio = document.getElementById("bookingOpWithout");
    const withRadio = document.getElementById("bookingOpWith");
    if (withoutCard && withoutRadio) {
        withoutCard.classList.toggle("is-selected", Boolean(withoutRadio.checked));
    }
    if (withCard && withRadio) {
        const isWithActive = Boolean(withRadio.checked && !withRadio.disabled);
        withCard.classList.toggle("is-selected", isWithActive);
        withCard.classList.toggle("is-disabled", Boolean(withRadio.disabled));
    }
}

function applyOperatorEvaluationToBookingDialog(machine, evalResult) {
    const opBadgeEl = document.getElementById("bookingOperatorBadge");
    const opWithoutRadio = document.getElementById("bookingOpWithout");
    const opWithRadio = document.getElementById("bookingOpWith");
    const opWithCard = document.getElementById("bookingOpWithCard");
    const opWithBadge = document.getElementById("bookingOpWithBadge");
    const opWithSub = document.getElementById("bookingOpWithSub");
    const opWithPrice = document.getElementById("bookingOpWithPrice");
    const opUnavailNote = document.getElementById("bookingOpUnavailableNote");
    const opSchedHintEl = document.getElementById("bookingOperatorScheduleSummary");

    const machineOffersOp = Boolean(machine && machine.operator_available && Number(machine.operator_price) > 0);
    const opUnit = machine?.operator_price_unit || "day";
    lastBookingOperatorEval = evalResult;

    if (!machineOffersOp) {
        if (opBadgeEl) {
            opBadgeEl.className = "booking-operator-badge is-unavailable";
            opBadgeEl.textContent = "Operator Not Available";
        }
        if (opWithCard) opWithCard.hidden = true;
        if (opWithRadio) {
            opWithRadio.disabled = true;
            opWithRadio.checked = false;
        }
        if (opWithoutRadio) opWithoutRadio.checked = true;
        selectedOperatorChoice = false;
        if (opUnavailNote) {
            opUnavailNote.textContent = "Operator Not Available for this machinery. You can book this equipment without an operator.";
            opUnavailNote.hidden = false;
        }
        if (opSchedHintEl) opSchedHintEl.hidden = true;
        syncOperatorOptionCardsVisual();
        updateBookingEstimate();
        return;
    }

    if (opWithCard) opWithCard.hidden = false;
    if (opWithPrice) opWithPrice.textContent = `+${money(machine.operator_price)}/${opUnit}`;
    if (opWithSub) opWithSub.textContent = `${formatUnitDisplayLabel(opUnit)}`;

    if (evalResult.available) {
        if (opBadgeEl) {
            opBadgeEl.className = "booking-operator-badge is-available";
            opBadgeEl.textContent = "Operator Available";
        }
        if (opWithBadge) {
            opWithBadge.className = "booking-op-card-pill is-available";
            opWithBadge.textContent = "Available";
        }
        if (opWithCard) opWithCard.classList.remove("is-disabled");
        if (opWithRadio) opWithRadio.disabled = false;
        if (opUnavailNote) {
            opUnavailNote.hidden = true;
            opUnavailNote.textContent = "";
        }
        // Preserve farmer's explicit Without Operator selection across date/time edits & async rechecks
        const preferWithout = bookingOperatorPreference === "without";
        if (preferWithout) {
            if (opWithRadio) opWithRadio.checked = false;
            if (opWithoutRadio) opWithoutRadio.checked = true;
            selectedOperatorChoice = false;
        } else {
            if (opWithRadio) opWithRadio.checked = true;
            if (opWithoutRadio) opWithoutRadio.checked = false;
            selectedOperatorChoice = true;
        }
        if (opSchedHintEl) {
            const schedLabel = evalResult.scheduleSummary || "Available across selected dates & hours";
            opSchedHintEl.textContent = `Operator Schedule: ${schedLabel}`;
            opSchedHintEl.hidden = false;
        }
    } else {
        if (opBadgeEl) {
            opBadgeEl.className = "booking-operator-badge is-unavailable";
            opBadgeEl.textContent = "Operator Unavailable";
        }
        if (opWithBadge) {
            opWithBadge.className = "booking-op-card-pill is-unavailable";
            opWithBadge.textContent = "Unavailable";
        }
        if (opWithCard) opWithCard.classList.add("is-disabled");
        if (opWithRadio) {
            opWithRadio.disabled = true;
            opWithRadio.checked = false;
        }
        if (opWithoutRadio) opWithoutRadio.checked = true;
        selectedOperatorChoice = false;
        if (opUnavailNote) {
            opUnavailNote.textContent = evalResult.reason || "Operator unavailable on your selected date or time. Switched to Without Operator.";
            opUnavailNote.hidden = false;
        }
        if (opSchedHintEl) opSchedHintEl.hidden = true;
    }
    syncOperatorOptionCardsVisual();
    updateBookingEstimate();
}

async function evaluateAndApplyBookingOperatorAvailability() {
    if (!selectedMachine) return;
    const startDate = document.getElementById("bookingDate")?.value || "";
    const endDateInput = document.getElementById("bookingEndDate");
    const endDate = (endDateInput && endDateInput.value) ? endDateInput.value : startDate;
    const startTime = document.getElementById("bookingStartTime")?.value || "08:00";
    const endTime = document.getElementById("bookingEndTime")?.value || "17:00";

    const localEval = evaluateOperatorWindowLocal(selectedMachine, startDate, endDate, startTime, endTime);
    applyOperatorEvaluationToBookingDialog(selectedMachine, localEval);

    if (!selectedMachine.operator_available || selectedMachine.id == null || !startDate || !endDate || endDate < startDate || endTime <= startTime) {
        return;
    }
    const seq = ++operatorAvailabilityCheckSeq;
    try {
        const qs = new URLSearchParams({
            booking_date: startDate,
            booking_end_date: endDate,
            start_time: startTime,
            end_time: endTime
        });
        const remoteEval = await AgriMachApi.request(
            `/machinery/public/${encodeURIComponent(selectedMachine.id)}/operator-availability?${qs.toString()}`
        );
        if (seq !== operatorAvailabilityCheckSeq || !dialog?.open || !remoteEval) return;
        let remoteSummary = remoteEval.scheduleSummary || localEval.scheduleSummary;
        if (!remoteSummary && Array.isArray(remoteEval.dailyBreakdown) && remoteEval.dailyBreakdown.length) {
            const firstWh = remoteEval.dailyBreakdown[0].working_hours;
            const isAllFullDay = remoteEval.dailyBreakdown.every(d => {
                const wh = d.working_hours;
                return wh && String(wh.start_time || "").slice(0, 5) === "00:00" && String(wh.end_time || "").slice(0, 5) === "23:59";
            });
            if (isAllFullDay) {
                remoteSummary = `Full day${remoteEval.dailyBreakdown.length === 1 ? "" : "s"} covered (${remoteEval.dailyBreakdown.length} date${remoteEval.dailyBreakdown.length === 1 ? "" : "s"})`;
            } else if (remoteEval.dailyBreakdown.length === 1 && firstWh) {
                remoteSummary = `${remoteEval.dailyBreakdown[0].date}: ${formatTime12h(firstWh.start_time)}–${formatTime12h(firstWh.end_time)}`;
            } else {
                remoteSummary = `${remoteEval.dailyBreakdown.length} scheduled days`;
            }
        }
        const normalizedRemote = {
            ...localEval,
            ...remoteEval,
            scheduleSummary: remoteSummary
        };
        applyOperatorEvaluationToBookingDialog(selectedMachine, normalizedRemote);
    } catch (err) {
        console.debug("Live operator availability check fell back to local calendar:", err?.message || err);
    }
}

function handleBookingDatesOrTimeChanged() {
    void evaluateAndApplyBookingOperatorAvailability();
}

function updateBookingEstimate() {
    if (!selectedMachine) return;
    const startDate = document.getElementById("bookingDate").value;
    const endDateInput = document.getElementById("bookingEndDate");
    const endDate = (endDateInput && endDateInput.value) ? endDateInput.value : startDate;
    const start = document.getElementById("bookingStartTime").value;
    const end = document.getElementById("bookingEndTime").value;

    const ownerConfirmEl = document.getElementById("bookingOwnerConfirmVal");
    const brandModelConfirmEl = document.getElementById("bookingBrandModelConfirmVal");
    const qtyConfirmEl = document.getElementById("bookingQuantityConfirmVal");
    const qtyInputEl = document.getElementById("bookingQuantityInput");
    const totalAvailUnits = selectedMachine.available_quantity != null
        ? Math.max(0, Number(selectedMachine.available_quantity))
        : Math.max(1, Number(selectedMachine.total_quantity ?? 1));
    const selectedQty = totalAvailUnits <= 0
        ? 0
        : Math.max(1, Math.min(totalAvailUnits, Math.floor(Number(qtyInputEl?.value || 1) || 1)));

    if (brandModelConfirmEl) {
        const bm = [selectedMachine.brand, selectedMachine.model].filter(Boolean).join(" · ");
        brandModelConfirmEl.textContent = bm || (selectedMachine.type || "Equipment");
    }
    if (qtyConfirmEl) {
        qtyConfirmEl.textContent = selectedQty <= 0
            ? "0 (Out of stock)"
            : `${selectedQty} unit${selectedQty === 1 ? "" : "s"}`;
    }
    const opSelectedConfirmEl = document.getElementById("bookingOperatorSelectedVal");
    const opSchedConfirmEl = document.getElementById("bookingOperatorScheduleVal");
    const machRateEl = document.getElementById("bookingMachineryRateVal");
    const opRateEl = document.getElementById("bookingOperatorRateVal");
    const durEl = document.getElementById("bookingDurationVal");
    const machSubEl = document.getElementById("bookingMachinerySubtotalVal");
    const opSubEl = document.getElementById("bookingOperatorSubtotalVal");
    const delivMethodConfirmEl = document.getElementById("bookingDeliveryMethodConfirmVal");
    const delivLocLabelEl = document.getElementById("bookingDeliveryLocationConfirmLabel");
    const delivLocValEl = document.getElementById("bookingDeliveryLocationConfirmVal");
    const delivSubEl = document.getElementById("bookingDeliverySubtotalVal");
    const billingNoteEl = document.getElementById("bookingBillingNote");

    const machUnit = selectedMachine.price_unit || "day";
    const machineOffersOp = Boolean(selectedMachine.operator_available && Number(selectedMachine.operator_price) > 0);
    const opWithRadio = document.getElementById("bookingOpWith");
    const includeOperator = machineOffersOp && Boolean(opWithRadio?.checked && !opWithRadio?.disabled);
    syncOperatorOptionCardsVisual();

    const machineOffersDelivery = Boolean(
        selectedMachine.delivery_available &&
        selectedMachine.delivery_price != null &&
        Number.isFinite(Number(selectedMachine.delivery_price)) &&
        Number(selectedMachine.delivery_price) >= 0
    );
    const delivOwnerRadio = document.getElementById("bookingDelivOwner");
    const includeDelivery = machineOffersDelivery && Boolean(delivOwnerRadio?.checked && !delivOwnerRadio?.disabled);
    const enteredDelivAddr = document.getElementById("bookingDeliveryAddress")?.value.trim() || "";
    const pickupAddrText = selectedMachine.pickup_location || selectedMachine.location || "Owner's location";

    if (delivMethodConfirmEl) {
        delivMethodConfirmEl.textContent = includeDelivery ? "Owner Delivery" : "Self-Pickup";
    }
    if (delivLocLabelEl) {
        delivLocLabelEl.textContent = includeDelivery ? "Delivery address" : "Owner pickup location";
    }
    if (delivLocValEl) {
        delivLocValEl.textContent = includeDelivery ? (enteredDelivAddr || "Enter delivery address above") : pickupAddrText;
    }

    if (ownerConfirmEl) {
        ownerConfirmEl.textContent = `${selectedMachine.owner_name || "Equipment Owner"} (Contact unlocked on acceptance)`;
    }
    if (opSelectedConfirmEl) {
        opSelectedConfirmEl.textContent = includeOperator
            ? "Yes"
            : (machineOffersOp && lastBookingOperatorEval && !lastBookingOperatorEval.available ? "No (Unavailable)" : "No");
    }
    if (opSchedConfirmEl) {
        opSchedConfirmEl.textContent = includeOperator
            ? (lastBookingOperatorEval?.scheduleSummary || `${formatTime12h(start || "08:00")} – ${formatTime12h(end || "18:00")}`)
            : "Not selected";
    }
    if (machRateEl) machRateEl.textContent = `${money(selectedMachine.price)} / ${machUnit}`;
    if (opRateEl) {
        if (!machineOffersOp) {
            opRateEl.textContent = "Not available";
        } else if (includeOperator) {
            opRateEl.textContent = `${money(selectedMachine.operator_price)} / ${selectedMachine.operator_price_unit || "day"}`;
        } else {
            opRateEl.textContent = "Not selected (₹0)";
        }
    }

    if (!startDate || !endDate || !start || !end || end <= start || endDate < startDate) {
        bookingEstimate.textContent = "Choose valid dates & times";
        bookingSummary.textContent = "Choose booking start/end dates and daily times.";
        if (durEl) durEl.textContent = "—";
        if (machSubEl) machSubEl.textContent = "—";
        if (opSubEl) opSubEl.textContent = "₹0";
        bookingSubmit.disabled = true;
        return;
    }

    const availCheck = checkMachineAvailability(selectedMachine, startDate, endDate, start, end);
    if (!availCheck.ok) {
        bookingMessage.textContent = availCheck.message;
        bookingMessage.className = "form-feedback error";
        bookingSubmit.disabled = true;
        bookingEstimate.textContent = "Date/time not available";
        bookingSummary.textContent = `${availCheck.message}`;
        return;
    }
    bookingMessage.textContent = "";
    bookingMessage.className = "form-feedback";
    bookingSubmit.disabled = false;

    const [startHour, startMinute] = start.split(":").map(Number);
    const [endHour, endMinute] = end.split(":").map(Number);
    const durationHoursPerDay = ((endHour * 60 + endMinute) - (startHour * 60 + startMinute)) / 60;
    const days = Math.max(1, daysBetweenDates(startDate, endDate));
    const totalHours = durationHoursPerDay * days;

    const opSubElCard = document.getElementById("bookingOpWithSub");
    const opPeriodTotalEl = document.getElementById("bookingOpWithPeriodCharge");
    const unitMachinerySubtotal = calculateUnitSubtotalClient(selectedMachine.price, machUnit, days, totalHours);
    const machinerySubtotal = roundCurrencyClient(unitMachinerySubtotal * Math.max(1, selectedQty));
    const opUnit = selectedMachine.operator_price_unit || "day";
    const fullOperatorSubtotal = machineOffersOp
        ? calculateUnitSubtotalClient(selectedMachine.operator_price, opUnit, days, totalHours)
        : 0;
    const operatorSubtotal = includeOperator ? fullOperatorSubtotal : 0;
    if (opSubElCard) {
        if (machineOffersOp && !opWithRadio?.disabled) {
            opSubElCard.textContent = opUnit === "day"
                ? `${days} ${days === 1 ? "day" : "days"} × ${money(selectedMachine.operator_price)}/day`
                : formatUnitDisplayLabel(opUnit);
        } else if (machineOffersOp) {
            opSubElCard.textContent = "Unavailable on selected date(s)";
        }
    }
    if (opPeriodTotalEl) {
        if (machineOffersOp && !opWithRadio?.disabled) {
            opPeriodTotalEl.textContent = `Period fee: ${money(fullOperatorSubtotal)} (${days} ${days === 1 ? "day" : "days"})`;
        } else if (machineOffersOp) {
            opPeriodTotalEl.textContent = "Unavailable";
        } else {
            opPeriodTotalEl.textContent = "";
        }
    }
    const deliverySubtotal = includeDelivery ? roundCurrencyClient(selectedMachine.delivery_price) : 0;
    const finalTotal = roundCurrencyClient(machinerySubtotal + operatorSubtotal + deliverySubtotal);

    if (selectedQty <= 0 || totalAvailUnits <= 0) {
        bookingSubmit.disabled = true;
    }

    const hrsFmt = Number.isInteger(totalHours) ? totalHours : Number(totalHours.toFixed(2));
    const durationDisplay = `${days} ${days === 1 ? "day" : "days"} · ${start}–${end} (${hrsFmt} hrs total)`;
    if (durEl) durEl.textContent = durationDisplay;
    if (machSubEl) {
        const qtyTag = selectedQty > 1 ? ` × ${selectedQty} units` : "";
        machSubEl.textContent = `${money(machinerySubtotal)} (${formatDurationFormulaText(machUnit, days, durationHoursPerDay, totalHours)}${qtyTag})`;
    }
    if (opSubEl) {
        opSubEl.textContent = includeOperator
            ? `${money(operatorSubtotal)} (${formatDurationFormulaText(opUnit, days, durationHoursPerDay, totalHours)})`
            : "₹0";
    }
    if (delivSubEl) {
        delivSubEl.textContent = includeDelivery ? money(deliverySubtotal) : "₹0";
    }
    if (billingNoteEl) {
        const usesWeekly = machUnit === "week" || (includeOperator && opUnit === "week");
        const usesHourly = machUnit === "hour" || (includeOperator && opUnit === "hour");
        const notes = ["Final amount verified by server on submission."];
        if (usesHourly) notes.push("Hourly pricing uses actual booked hours (daily hours × booked days).");
        if (usesWeekly) notes.push("Weekly pricing strictly uses a 7-day period (booked days ÷ 7).");
        billingNoteEl.textContent = notes.join(" ");
    }

    const rangeText = startDate === endDate ? readableBookingDate(startDate) : `${readableBookingDate(startDate)} to ${readableBookingDate(endDate)}`;
    bookingEstimate.textContent = money(finalTotal);
    const opSummaryPart = includeOperator
        ? `With Operator (+${money(selectedMachine.operator_price)}/${opUnit})`
        : (machineOffersOp ? "Without Operator" : "Operator Not Available");
    const delivSummaryPart = includeDelivery
        ? `Owner Delivery (+${money(deliverySubtotal)})`
        : "Self-Pickup (₹0)";
    bookingSummary.textContent = `${selectedMachine.name} · ${rangeText} · ${start}–${end} · Machinery ${money(selectedMachine.price)}/${machUnit} · ${opSummaryPart} · ${delivSummaryPart}`;
}

function specificationLabel(key) {
    const labels = {
        horsepower_hp: "Horsepower (HP)",
        tractor_type: "Tractor type",
        harvesting_type: "Harvesting type",
        capacity: "Capacity",
        tiller_type: "Tiller / rotavator type",
        working_width_cm: "Working width (cm)",
        compatible_power_hp: "Compatible power (HP)",
        engine_power_hp: "Engine power (HP)",
        sprayer_type: "Sprayer type",
        tank_capacity_l: "Tank capacity (litres)",
        payload_capacity_kg: "Payload capacity (kg)",
        battery_endurance_minutes: "Battery endurance (minutes)",
        battery_details: "Battery details",
        trailer_type: "Trailer type",
        load_capacity_t: "Load capacity (tonnes)",
        dimensions: "Dimensions",
        supported_features: "Extra features"
    };
    return labels[key] || key.replace(/[_-]/g, " ");
}

let currentSearchAbortController = null;
let isSearching = false;

function updateSpecificationFilterVisibility() {
    if (category === "all") {
        if (horsepowerFilter) horsepowerFilter.hidden = false;
        if (horsepowerRangeInput) horsepowerRangeInput.disabled = false;
        if (sprayerTankCapacityFilter) sprayerTankCapacityFilter.hidden = false;
        if (tankCapacityInput) tankCapacityInput.disabled = false;
    } else if (category === "tractor") {
        if (horsepowerFilter) horsepowerFilter.hidden = false;
        if (horsepowerRangeInput) horsepowerRangeInput.disabled = false;
        if (sprayerTankCapacityFilter) sprayerTankCapacityFilter.hidden = true;
        if (tankCapacityInput) {
            tankCapacityInput.disabled = true;
            tankCapacityInput.value = "";
        }
    } else if (category === "adike-sprayer") {
        if (horsepowerFilter) {
            horsepowerFilter.hidden = true;
            if (horsepowerRangeInput) {
                horsepowerRangeInput.disabled = true;
                horsepowerRangeInput.value = "";
            }
        }
        if (sprayerTankCapacityFilter) sprayerTankCapacityFilter.hidden = false;
        if (tankCapacityInput) tankCapacityInput.disabled = false;
    } else {
        if (horsepowerFilter) {
            horsepowerFilter.hidden = true;
            if (horsepowerRangeInput) {
                horsepowerRangeInput.disabled = true;
                horsepowerRangeInput.value = "";
            }
        }
        if (sprayerTankCapacityFilter) {
            sprayerTankCapacityFilter.hidden = true;
            if (tankCapacityInput) {
                tankCapacityInput.disabled = true;
                tankCapacityInput.value = "";
            }
        }
    }
}

async function resetFilters() {
    category = "all";
    searchTerm = "";
    if (searchInput) searchInput.value = "";
    if (clearKeywordSearch) clearKeywordSearch.hidden = true;
    if (villageFilterInput) villageFilterInput.value = "";
    if (minPriceInput) minPriceInput.value = "";
    if (maxPriceInput) maxPriceInput.value = "";
    resetPriceFilterUI();
    if (tankCapacityInput) tankCapacityInput.value = "";
    if (horsepowerRangeInput) horsepowerRangeInput.value = "";
    if (brandFilterInput) brandFilterInput.value = "";
    if (conditionFilterInput) conditionFilterInput.value = "";
    if (availabilityFilterInput) availabilityFilterInput.value = "any";
    syncDistanceUI(DEFAULT_RADIUS_KM, false);
    categoryCards.forEach(button => {
        const active = button.dataset.category === "all";
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
    });
    if (showAllCategoriesButton) showAllCategoriesButton.setAttribute("aria-pressed", "true");
    updateSpecificationFilterVisibility();
    if (dateInput) dateInput.value = "";
    if (startInput) startInput.value = "";
    if (endInput) endInput.value = "";
    if (filterMessage) filterMessage.textContent = "";
    updateFilterSummary();
    await loadMachinery();
}

async function loadMachinery() {
    const schedule = selectedSchedule();
    const today = localDateString(new Date());

    if (schedule.booking_date && schedule.booking_date < today) {
        filterMessage.textContent = "Choose a future booking date.";
        return;
    }
    if ((schedule.start_time || schedule.end_time) && !schedule.booking_date) {
        filterMessage.textContent = "Choose a booking date when selecting start and end times.";
        return;
    }
    if ((schedule.start_time || schedule.end_time) && (!schedule.start_time || !schedule.end_time || schedule.end_time <= schedule.start_time)) {
        filterMessage.textContent = "Choose an end time later than the start time.";
        return;
    }
    if (
        minPriceInput.value && maxPriceInput.value &&
        Number(minPriceInput.value) > Number(maxPriceInput.value)
    ) {
        filterMessage.textContent = "Minimum price cannot exceed maximum price.";
        return;
    }
    filterMessage.textContent = "";
    setError("");
    resultsSummary.textContent = "Checking real owner listings and availability…";

    // Abort previous in-flight search request to prevent race conditions
    if (currentSearchAbortController) {
        currentSearchAbortController.abort();
    }
    currentSearchAbortController = new AbortController();
    const { signal } = currentSearchAbortController;

    const loadingIndicator = document.getElementById("machineryLoading");
    if (loadingIndicator) loadingIndicator.hidden = machinery.length > 0;
    isSearching = true;

    const params = new URLSearchParams({ radius: String(radiusKm), category });
    if (schedule.booking_date) {
        params.set("booking_date", schedule.booking_date);
    }
    if (schedule.start_time && schedule.end_time && schedule.end_time > schedule.start_time) {
        params.set("start_time", schedule.start_time);
        params.set("end_time", schedule.end_time);
    }
    if (availabilityFilterInput.value) {
        params.set("availability_mode", availabilityFilterInput.value);
    }
    if (minPriceInput.value) params.set("minPrice", minPriceInput.value);
    if (maxPriceInput.value) params.set("maxPrice", maxPriceInput.value);
    if (tankCapacityInput.value) params.set("tank_capacity_l", tankCapacityInput.value);
    if (horsepowerRangeInput.value) params.set("horsepower_range", horsepowerRangeInput.value);
    if (brandFilterInput && brandFilterInput.value.trim()) params.set("brand", brandFilterInput.value.trim());
    if (conditionFilterInput && conditionFilterInput.value.trim()) params.set("condition", conditionFilterInput.value.trim());

    try {
        const endpoint = isAuthenticatedFarmer()
            ? `/machinery?${params}`
            : (() => {
                const publicParams = new URLSearchParams(params);
                publicParams.set("lat", String(farmerCoordinates?.latitude ?? DEFAULT_CENTER.latitude));
                publicParams.set("lng", String(farmerCoordinates?.longitude ?? DEFAULT_CENTER.longitude));
                return `/machinery/public?${publicParams}`;
            })();
        const requestOptions = isAuthenticatedFarmer()
            ? { headers: apiHeaders(), signal, cacheKey: endpoint }
            : { signal, cacheKey: endpoint };

        let data;
        let fromCache = false;
        let cachedAt = null;
        if (typeof AgriMachApi.requestCached === "function") {
            const res = await AgriMachApi.requestCached(endpoint, requestOptions);
            data = res.data;
            fromCache = res.fromCache;
            cachedAt = res.cachedAt;
        } else {
            data = await AgriMachApi.request(endpoint, requestOptions);
        }

        if (!Array.isArray(data)) throw new Error("The machinery service returned an invalid response.");
        machinery = data;
        renderMachinery();
        if (fromCache) {
            window.AgriMachNetwork?.showStaleBadge?.(machineryContainer?.parentElement, cachedAt, loadMachinery);
        } else {
            window.AgriMachNetwork?.clearStaleBadge?.(machineryContainer?.parentElement);
        }
    } catch (error) {
        if (error.name === "AbortError" || signal.aborted) {
            return;
        }
        console.error("Nearby machinery request failed:", error);
        const errMsg = error instanceof Error ? error.message : "Nearby machinery could not be loaded.";
        if (machinery.length === 0) {
            machineryContainer.replaceChildren();
            if (window.AgriMachNetwork?.createErrorCard) {
                machineryContainer.appendChild(
                    window.AgriMachNetwork.createErrorCard({
                        title: "Unable to load nearby machinery",
                        message: errMsg,
                        onRetry: loadMachinery
                    })
                );
            }
            resultsSummary.textContent = "Listings could not be loaded.";
            renderMachineryMap([]);
        }
        setError(errMsg);
    } finally {
        isSearching = false;
        if (loadingIndicator) loadingIndicator.hidden = true;
    }
}

function statusBadgeInfo(status) {
    const fallbackText = {
        accepted: "Accepted",
        pending: "Pending",
        rejected: "Rejected",
        cancelled: "Cancelled",
        completed: "Completed"
    }[status] || String(status || "Unknown");
    const text = window.AgriMachI18n ? AgriMachI18n.t(`status.${status}`, fallbackText) : fallbackText;
    return { text, className: `status-${status}` };
}

function updateFarmerBookingTabCounts(bookings = []) {
    const counts = { all: 0, pending: 0, accepted: 0, rejected: 0, cancelled: 0 };
    if (Array.isArray(bookings)) {
        counts.all = bookings.length;
        bookings.forEach(booking => {
            const st = String(booking?.status || "").toLowerCase();
            if (Object.prototype.hasOwnProperty.call(counts, st)) {
                counts[st]++;
            }
        });
    }
    const mapIds = {
        all: "farmerBookingCountAll",
        pending: "farmerBookingCountPending",
        accepted: "farmerBookingCountAccepted",
        rejected: "farmerBookingCountRejected",
        cancelled: "farmerBookingCountCancelled"
    };
    Object.entries(mapIds).forEach(([key, elId]) => {
        const el = document.getElementById(elId);
        if (el) el.textContent = String(counts[key] || 0);
    });
}

function createBookingDetailCell(label, value) {
    const cell = document.createElement("div");
    cell.className = "farmer-booking-detail-cell";
    const lbl = document.createElement("small");
    lbl.textContent = label;
    const val = document.createElement("span");
    val.textContent = value || "—";
    cell.append(lbl, val);
    return cell;
}

function renderFarmerBookingsList() {
    if (!bookingContainer) return;
    updateFarmerBookingTabCounts(farmerBookings);
    bookingContainer.replaceChildren();

    if (!Array.isArray(farmerBookings) || !farmerBookings.length) {
        const empty = document.createElement("p");
        empty.className = "farmer-booking-empty";
        empty.textContent = "You have not sent any machinery booking requests yet.";
        bookingContainer.append(empty);
        if (detailsModal?.open && selectedMachine) {
            renderDetailsModalContent(selectedMachine);
        }
        return;
    }

    const filteredBookings = activeFarmerBookingStatus === "all"
        ? farmerBookings
        : farmerBookings.filter(b => String(b?.status || "").toLowerCase() === activeFarmerBookingStatus);

    if (!filteredBookings.length) {
        const empty = document.createElement("p");
        empty.className = "farmer-booking-empty";
        empty.textContent = `No ${activeFarmerBookingStatus} booking requests found in your history.`;
        bookingContainer.append(empty);
        if (detailsModal?.open && selectedMachine) {
            renderDetailsModalContent(selectedMachine);
        }
        return;
    }

    filteredBookings.forEach(booking => {
        const normalizedStatus = String(booking.status || "").toLowerCase();
        const isAccepted = normalizedStatus === "accepted";
        const bookingKey = String(booking.id);
        const categoryInfo = categoryInfoFor(booking.machinery_type || booking.type) || {
            icon: "🚜",
            title: booking.machinery_type || "Machinery",
            image: "images/Mahindra Tractor in Sunny Fields.png"
        };

        const item = document.createElement("article");
        item.className = "farmer-booking-item";
        item.dataset.bookingId = booking.id;
        item.dataset.status = normalizedStatus;

        // 1. Header Row: Photo, Identity & Status
        const headerRow = document.createElement("div");
        headerRow.className = "farmer-booking-header-row";

        const identity = document.createElement("div");
        identity.className = "farmer-booking-identity";

        const thumb = document.createElement("img");
        thumb.className = "farmer-booking-thumb";
        thumb.src = booking.image_url || categoryInfo.image || "images/Mahindra Tractor in Sunny Fields.png";
        thumb.alt = booking.machinery_name ? `${booking.machinery_name} photo` : "Machinery photo";
        thumb.loading = "lazy";
        thumb.addEventListener("error", () => {
            thumb.src = categoryInfo.image || "images/Mahindra Tractor in Sunny Fields.png";
        }, { once: true });

        const titleBlock = document.createElement("div");
        titleBlock.className = "farmer-booking-title-block";

        const name = document.createElement("strong");
        name.className = "farmer-booking-name";
        name.textContent = booking.machinery_name || "Machinery";

        const submeta = document.createElement("div");
        submeta.className = "farmer-booking-submeta";
        const idPill = document.createElement("span");
        idPill.className = "farmer-booking-id-pill";
        idPill.textContent = `#${booking.id}`;
        const catSpan = document.createElement("span");
        catSpan.textContent = `${categoryInfo.icon} ${categoryInfo.title}`;
        submeta.append(idPill, catSpan);
        if (booking.pickup_location || booking.location) {
            const locSpan = document.createElement("span");
            locSpan.textContent = `· ${booking.pickup_location || booking.location}`;
            submeta.append(locSpan);
        }
        titleBlock.append(name, submeta);
        identity.append(thumb, titleBlock);

        const badge = statusBadgeInfo(normalizedStatus);
        const statusBadge = document.createElement("span");
        statusBadge.className = `farmer-booking-status ${badge.className}`;
        statusBadge.textContent = badge.text;

        headerRow.append(identity, statusBadge);
        item.append(headerRow);

        // 2. Readable Key Booking Metrics (Dates, Duration & Time, Total Price)
        const inclusiveDays = calculateInclusiveDays(booking.booking_date, booking.booking_end_date);
        const dateRangeStr = formatDateRangeCard(booking.booking_date, booking.booking_end_date);
        const timeStr = `${formatTime12h(booking.start_time)} – ${formatTime12h(booking.end_time)}`;
        const durationLabel = `${inclusiveDays} ${inclusiveDays === 1 ? "day" : "days"}`;
        const rentalRate = booking.rental_rate != null ? money(booking.rental_rate) : (booking.price != null ? money(booking.price) : null);
        const rentalUnit = booking.rental_unit || booking.price_unit || "day";
        const operatorSelected = booking.operator_selected === true;
        const operatorAmount = Number(booking.operator_amount ?? 0);
        const deliveryMethod = booking.delivery_method === "delivery" ? "delivery" : "self_pickup";
        const deliveryCharge = Number(booking.delivery_charge_snapshot ?? 0);
        const totalAmount = Number(booking.total_amount ?? booking.estimated_total ?? 0);
        const machineryAmount = Number(
            booking.machinery_amount != null
                ? booking.machinery_amount
                : Math.max(0, totalAmount - operatorAmount - deliveryCharge)
        );
        const opSnapRate = booking.operator_price_snapshot != null ? money(booking.operator_price_snapshot) : null;
        const opSnapUnit = booking.operator_price_unit_snapshot || booking.operator_price_unit || "day";

        const metrics = document.createElement("div");
        metrics.className = "farmer-booking-metrics";

        const dateMetric = document.createElement("div");
        dateMetric.className = "farmer-booking-metric";
        const dateLbl = document.createElement("small");
        dateLbl.textContent = "Rental Period";
        const dateVal = document.createElement("strong");
        dateVal.textContent = dateRangeStr || readableBookingDate(booking.booking_date);
        dateMetric.append(dateLbl, dateVal);

        const durMetric = document.createElement("div");
        durMetric.className = "farmer-booking-metric";
        const durLbl = document.createElement("small");
        durLbl.textContent = "Duration & Time";
        const durVal = document.createElement("strong");
        durVal.textContent = `${durationLabel} · ${timeStr}`;
        durMetric.append(durLbl, durVal);

        const opMetric = document.createElement("div");
        opMetric.className = "farmer-booking-metric";
        const opLbl = document.createElement("small");
        opLbl.textContent = "Operator Selected";
        const opVal = document.createElement("strong");
        opVal.textContent = operatorSelected
            ? `Yes (${opSnapRate ? `${opSnapRate}/${opSnapUnit} · ` : ""}${money(operatorAmount)})`
            : "No (₹0)";
        opMetric.append(opLbl, opVal);

        const delivMetric = document.createElement("div");
        delivMetric.className = "farmer-booking-metric";
        const delivLbl = document.createElement("small");
        delivLbl.textContent = "Delivery & Pickup";
        const delivVal = document.createElement("strong");
        delivVal.textContent = deliveryMethod === "delivery"
            ? `Owner Delivery (${money(deliveryCharge)})`
            : "Self-Pickup (₹0)";
        delivMetric.append(delivLbl, delivVal);

        const priceMetric = document.createElement("div");
        priceMetric.className = "farmer-booking-metric";
        const priceLbl = document.createElement("small");
        priceLbl.textContent = booking.status === "completed" ? "Total Paid Amount" : "Total Payable Amount";
        const priceVal = document.createElement("strong");
        priceVal.textContent = `${money(totalAmount)} (Machinery ${money(machineryAmount)} + Op ${money(operatorAmount)}${deliveryMethod === "delivery" ? ` + Deliv ${money(deliveryCharge)}` : ""})`;
        priceMetric.append(priceLbl, priceVal);

        metrics.append(dateMetric, durMetric, opMetric, delivMetric, priceMetric);
        item.append(metrics);

        // 3. Owner Contact & Chat — STRICTLY unlocked ONLY when this specific booking is accepted
        const ownerContact = document.createElement("div");
        ownerContact.className = "farmer-booking-contact-card";
        const contactMeta = document.createElement("div");
        contactMeta.className = "booking-contact-meta";
        const contactLabel = document.createElement("span");
        contactLabel.className = "booking-contact-label";
        contactLabel.textContent = "Owner Contact:";
        contactMeta.append(contactLabel);

        if (isAccepted) {
            const contactEntry = authorizedOwnerContacts.get(bookingKey);
            const verifiedPhoneEl = document.createElement("span");
            if (contactEntry?.authorized && contactEntry.owner_phone) {
                const phoneLink = document.createElement("a");
                phoneLink.href = `tel:${String(contactEntry.owner_phone).replace(/[^\d+]/g, "")}`;
                phoneLink.className = "booking-owner-phone-link";
                phoneLink.textContent = `📞 ${contactEntry.owner_phone}`;
                verifiedPhoneEl.replaceChildren(phoneLink);
            } else if (contactEntry?.authorized) {
                verifiedPhoneEl.textContent = "Phone number not registered by owner";
            } else if (contactEntry && contactEntry.authorized === false) {
                verifiedPhoneEl.textContent = "Contact details available after booking acceptance";
            } else {
                verifiedPhoneEl.textContent = "Verifying owner contact...";
                void fetchAuthorizedOwnerContact(booking.id).then(entry => {
                    if (entry?.authorized && entry.owner_phone) {
                        const phoneLink = document.createElement("a");
                        phoneLink.href = `tel:${String(entry.owner_phone).replace(/[^\d+]/g, "")}`;
                        phoneLink.className = "booking-owner-phone-link";
                        phoneLink.textContent = `📞 ${entry.owner_phone}`;
                        verifiedPhoneEl.replaceChildren(phoneLink);
                    } else if (entry?.authorized) {
                        verifiedPhoneEl.textContent = "Phone number not registered by owner";
                    } else {
                        verifiedPhoneEl.textContent = "Contact details available after booking acceptance";
                    }
                });
            }
            contactMeta.append(verifiedPhoneEl);
            ownerContact.append(contactMeta);

            const chatUrl = `messages.html?machinery_id=${encodeURIComponent(booking.machinery_id || "")}&booking_id=${encodeURIComponent(booking.id || "")}`;
            const chatLink = document.createElement("a");
            chatLink.href = chatUrl;
            chatLink.className = "btn btn-sm chat-owner-btn";
            chatLink.textContent = "💬 Chat with Owner";
            ownerContact.append(chatLink);
        } else {
            const hiddenText = document.createElement("span");
            hiddenText.className = "details-privacy-note";
            hiddenText.textContent = "Contact details available after booking acceptance";
            contactMeta.append(hiddenText);
            ownerContact.append(contactMeta);
        }
        item.append(ownerContact);

        // 4. Footer Row: Cancellation Countdown + Cancel Action + Expand Details Button
        const footerRow = document.createElement("div");
        footerRow.className = "farmer-booking-footer-row";

        const actionGroup = document.createElement("div");
        actionGroup.className = "farmer-booking-action-group";

        const cancellationDeadline = Date.parse(booking.cancellation_deadline);
        if (["pending", "accepted"].includes(normalizedStatus)) {
            const remaining = cancellationDeadline - Date.now();
            const countdown = document.createElement("span");
            countdown.className = "cancellation-countdown";
            countdown.textContent = booking.cancellation_allowed && remaining > 0
                ? `${formatRemaining(remaining)} remaining to cancel`
                : (window.AgriMachI18n ? AgriMachI18n.t("myBookings.cancellationTimeExpired", "Cancellation time expired. You can no longer cancel this booking.") : "Cancellation time expired. You can no longer cancel this booking.");
            footerRow.append(countdown);

            const cancelButton = document.createElement("button");
            cancelButton.type = "button";
            cancelButton.className = "booking-cancel-button";
            cancelButton.textContent = window.AgriMachI18n ? AgriMachI18n.t("myBookings.cancelRequest", "Cancel booking") : "Cancel booking";
            cancelButton.disabled = booking.cancellation_allowed !== true || remaining <= 0;
            cancelButton.addEventListener("click", () => updateBookingStatus(booking.id, "cancelled"));
            actionGroup.append(cancelButton);
        }

        const isExpanded = expandedFarmerBookingIds.has(bookingKey);
        const expandBtn = document.createElement("button");
        expandBtn.type = "button";
        expandBtn.className = "farmer-booking-expand-btn";
        expandBtn.setAttribute("aria-expanded", String(isExpanded));
        expandBtn.setAttribute("aria-controls", `farmerBookingDetails-${booking.id}`);
        expandBtn.textContent = isExpanded ? "Hide Booking Details" : "Booking Details";

        actionGroup.append(expandBtn);
        footerRow.append(actionGroup);
        item.append(footerRow);

        // 5. Expandable Booking Details Panel
        const detailsPanel = document.createElement("div");
        detailsPanel.id = `farmerBookingDetails-${booking.id}`;
        detailsPanel.className = "farmer-booking-details-panel";
        detailsPanel.hidden = !isExpanded;

        const detailsGrid = document.createElement("div");
        detailsGrid.className = "farmer-booking-details-grid";
        const qtyNum = Math.max(1, Number(booking.quantity ?? 1));
        const unitSnap = booking.unit_price_snapshot ?? booking.rental_rate ?? booking.price;
        const brandModelTxt = [booking.brand || booking.brand_snapshot, booking.model || booking.model_snapshot].filter(Boolean).join(" · ") || (booking.machinery_type || "Equipment");
        detailsGrid.append(
            createBookingDetailCell("Booking ID", `#${booking.id}`),
            createBookingDetailCell("Machinery Name", booking.machinery_name || "Equipment"),
            createBookingDetailCell("Brand & Model", brandModelTxt),
            createBookingDetailCell("Quantity Booked", `${qtyNum} unit${qtyNum === 1 ? "" : "s"}`),
            createBookingDetailCell("Status", badge.text),
            createBookingDetailCell("Machinery Owner", booking.owner_name || "Equipment Owner"),
            createBookingDetailCell("Rental Period", `${dateRangeStr || formatDateLong(booking.booking_date)} (${durationLabel})`),
            createBookingDetailCell("Time Window", timeStr),
            createBookingDetailCell("Rental Rate (Snapshot)", unitSnap ? `${money(unitSnap)} / ${rentalUnit} per unit` : "—"),
            createBookingDetailCell("Operator Selected", operatorSelected ? `Yes (${opSnapRate ? `${opSnapRate}/${opSnapUnit}` : "Included"})` : "No"),
            createBookingDetailCell("Operator Schedule", operatorSelected ? summarizeBookingOperatorSchedule(booking) : "Not selected"),
            createBookingDetailCell("Machinery Rental Amount", money(machineryAmount)),
            createBookingDetailCell("Operator Charge", money(operatorAmount)),
            createBookingDetailCell("Delivery Method", deliveryMethod === "delivery" ? "Owner Delivery" : "Self-Pickup"),
            createBookingDetailCell("Delivery Charge", money(deliveryCharge)),
            createBookingDetailCell(
                deliveryMethod === "delivery" ? "Delivery Address" : "Owner Pickup Location",
                deliveryMethod === "delivery"
                    ? (booking.delivery_address || "Specified on request")
                    : (booking.pickup_location || booking.location || "Available in details")
            ),
            createBookingDetailCell(booking.status === "completed" ? "Total Paid Amount" : "Total Payable Amount", money(totalAmount))
        );

        const lat = Number(booking.pickup_latitude ?? booking.latitude);
        const lng = Number(booking.pickup_longitude ?? booking.longitude);
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
            detailsGrid.append(createBookingDetailCell("Pickup Coordinates", `${lat.toFixed(4)}, ${lng.toFixed(4)}`));
        }
        if (booking.created_at) {
            detailsGrid.append(createBookingDetailCell("Requested On", readableBookingDate(booking.created_at)));
        }

        detailsPanel.append(detailsGrid);
        item.append(detailsPanel);

        expandBtn.addEventListener("click", () => {
            const currentlyExpanded = expandedFarmerBookingIds.has(bookingKey);
            if (currentlyExpanded) {
                expandedFarmerBookingIds.delete(bookingKey);
            } else {
                expandedFarmerBookingIds.add(bookingKey);
            }
            const nowExpanded = !currentlyExpanded;
            detailsPanel.hidden = !nowExpanded;
            expandBtn.setAttribute("aria-expanded", String(nowExpanded));
            expandBtn.textContent = nowExpanded ? "Hide Booking Details" : "Booking Details";
        });

        bookingContainer.append(item);
    });

    if (detailsModal?.open && selectedMachine) {
        renderDetailsModalContent(selectedMachine);
    }
}

async function loadFarmerBookings() {
    if (!isAuthenticatedFarmer()) {
        farmerBookings = [];
        updateFarmerBookingTabCounts([]);
        if (navBookingsBadge) navBookingsBadge.hidden = true;
        renderGuestBookingsNotice();
        return;
    }
    const isInitialEmpty = bookingContainer && bookingContainer.children.length === 0;
    if (isInitialEmpty && window.AgriMachNetwork?.renderSkeleton) {
        window.AgriMachNetwork.renderSkeleton(bookingContainer, "machinery", 2);
    }
    try {
        let data;
        let fromCache = false;
        let cachedAt = null;
        if (typeof AgriMachApi.requestCached === "function") {
            const res = await AgriMachApi.requestCached("/bookings/farmer", {
                headers: apiHeaders(),
                cacheKey: "/bookings/farmer"
            });
            data = res.data;
            fromCache = res.fromCache;
            cachedAt = res.cachedAt;
        } else {
            data = await AgriMachApi.request("/bookings/farmer", { headers: apiHeaders() });
        }
        window.AgriMachNetwork?.clearSkeleton?.(bookingContainer);
        farmerBookings = Array.isArray(data) ? data : [];
        pruneAuthorizedOwnerContacts(farmerBookings);
        if (navBookingsBadge) {
            if (Array.isArray(data) && data.length > 0) {
                navBookingsBadge.textContent = data.length > 99 ? "99+" : String(data.length);
                navBookingsBadge.hidden = false;
            } else {
                navBookingsBadge.hidden = true;
            }
        }
        if (fromCache) {
            window.AgriMachNetwork?.showStaleBadge?.(bookingContainer, cachedAt, loadFarmerBookings);
        } else {
            window.AgriMachNetwork?.clearStaleBadge?.(bookingContainer);
        }
        renderFarmerBookingsList();
    } catch (error) {
        console.error("Farmer bookings request failed:", error);
        bookingContainer.replaceChildren();
        const message = document.createElement("p");
        message.className = "farmer-booking-empty";
        message.textContent = error instanceof Error ? error.message : "Your bookings could not be loaded.";
        bookingContainer.append(message);
    }
}

async function updateBookingStatus(id, status) {
    if (status === "cancelled" && !window.confirm("Cancel this booking? The requested time slot will be released.")) return;
    try {
        await AgriMachApi.request(`/bookings/${encodeURIComponent(id)}/status`, {
            method: "PUT",
            headers: apiHeaders(true),
            body: JSON.stringify({ status })
        });
        if (status === "cancelled") {
            authorizedOwnerContacts.delete(String(id));
        }
        await loadFarmerBookings();
        await loadMachinery();
        if (typeof BroadcastChannel !== "undefined") {
            try {
                const channel = new BroadcastChannel("agri_mech_bookings");
                channel.postMessage({ type: "BOOKING_STATUS_CHANGED", id, status });
                channel.close();
            } catch (broadcastErr) {
                console.debug("BroadcastChannel not available:", broadcastErr);
            }
        }
        try {
            localStorage.setItem("agri_mech_booking_sync", JSON.stringify({ id, status, timestamp: Date.now() }));
        } catch (storageErr) {
            console.debug("Storage sync not available:", storageErr);
        }
    } catch (error) {
        console.error("Booking status change failed:", error);
        window.alert(error instanceof Error ? error.message : "Could not update the booking.");
    }
}

function formatRemaining(milliseconds) {
    const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return `${hours}h ${minutes}m ${seconds}s`;
}

bookingForm.addEventListener("submit", async event => {
    event.preventDefault();
    if (!selectedMachine) return;
    if (!guardProtectedAction({
        title: "Log In to Send Booking Request",
        description: `Sign in or create a free Farmer account to book "${selectedMachine.name}".`,
        redirectUrl: buildMachineActionRedirectUrl(selectedMachine, "book"),
        machine: selectedMachine
    })) {
        dialog?.close();
        return;
    }
    const confirmBox = document.getElementById("confirmBookingSummary");
    if (confirmBox && !confirmBox.checked) {
        bookingMessage.textContent = "Please check the box confirming you reviewed the booking summary and cancellation policy.";
        bookingMessage.className = "form-feedback error";
        return;
    }
    const bookingDate = document.getElementById("bookingDate").value;
    const bookingEndDateInput = document.getElementById("bookingEndDate");
    const bookingEndDate = (bookingEndDateInput && bookingEndDateInput.value) ? bookingEndDateInput.value : bookingDate;
    const startTime = document.getElementById("bookingStartTime").value;
    const endTime = document.getElementById("bookingEndTime").value;

    const machineOffersOp = Boolean(selectedMachine.operator_available && Number(selectedMachine.operator_price) > 0);
    const opWithRadioEl = document.getElementById("bookingOpWith");
    const operatorSelectedPayload = machineOffersOp && Boolean(opWithRadioEl?.checked && !opWithRadioEl?.disabled);

    const machineOffersDelivery = Boolean(
        selectedMachine.delivery_available &&
        selectedMachine.delivery_price != null &&
        Number.isFinite(Number(selectedMachine.delivery_price)) &&
        Number(selectedMachine.delivery_price) >= 0
    );
    const delivOwnerRadioEl = document.getElementById("bookingDelivOwner");
    const wantsDelivery = machineOffersDelivery && Boolean(delivOwnerRadioEl?.checked && !delivOwnerRadioEl?.disabled);
    const deliveryAddrVal = document.getElementById("bookingDeliveryAddress")?.value.trim() || "";
    if (wantsDelivery && deliveryAddrVal.length < 3) {
        bookingMessage.textContent = "Enter your delivery address when Owner Delivery is selected.";
        bookingMessage.className = "form-feedback error";
        document.getElementById("bookingDeliveryAddress")?.focus();
        return;
    }

    const schedule = {
        booking_date: bookingDate,
        booking_end_date: bookingEndDate,
        start_time: startTime,
        end_time: endTime,
        quantity: Math.max(1, parseInt(document.getElementById("bookingQuantityInput")?.value || "1", 10) || 1),
        operator_selected: operatorSelectedPayload,
        rental_type: operatorSelectedPayload ? "with_operator" : "without_operator",
        delivery_method: wantsDelivery ? "delivery" : "self_pickup",
        ...(wantsDelivery ? {
            delivery_address: deliveryAddrVal,
            ...(bookingDeliveryCoords ? {
                delivery_latitude: bookingDeliveryCoords.latitude,
                delivery_longitude: bookingDeliveryCoords.longitude
            } : {})
        } : {})
    };
    if (!bookingDate || !bookingEndDate || bookingEndDate < bookingDate || !startTime || !endTime || endTime <= startTime) {
        bookingMessage.textContent = "Choose valid dates and an end time later than the start time.";
        bookingMessage.className = "form-feedback error";
        return;
    }
    const availCheck = checkMachineAvailability(selectedMachine, bookingDate, bookingEndDate, startTime, endTime);
    if (!availCheck.ok) {
        bookingMessage.textContent = availCheck.message;
        bookingMessage.className = "form-feedback error";
        return;
    }
    bookingSubmit.disabled = true;
    bookingSubmit.textContent = "Checking availability…";
    bookingMessage.textContent = "";
    try {
        const result = await AgriMachApi.request("/bookings", {
            method: "POST",
            headers: apiHeaders(true),
            body: JSON.stringify({ machinery_id: selectedMachine.id, ...schedule })
        });
        const bk = result.booking || {};
        const machSub = bk.machinery_amount ?? bk.estimated_total;
        const opSub = bk.operator_amount ?? 0;
        const delivSub = bk.delivery_charge_snapshot ?? 0;
        const totalAmt = bk.total_amount ?? bk.estimated_total;
        bookingMessage.textContent = `${result.message} Total: ${money(totalAmt)} (Machinery ${money(machSub)}${bk.operator_selected ? ` + Operator ${money(opSub)}` : ""}${bk.delivery_method === "delivery" ? ` + Delivery ${money(delivSub)}` : ""}).`;
        bookingMessage.className = "form-feedback success";
        bookingSubmit.textContent = "Request Sent";
        await loadFarmerBookings();
        await loadMachinery();
        if (typeof BroadcastChannel !== "undefined") {
            try {
                const channel = new BroadcastChannel("agri_mech_bookings");
                channel.postMessage({ type: "BOOKING_CREATED", id: result.booking?.id });
                channel.close();
            } catch (broadcastErr) {
                console.debug("BroadcastChannel not available:", broadcastErr);
            }
        }
        try {
            localStorage.setItem("agri_mech_booking_sync", JSON.stringify({ id: result.booking?.id, type: "BOOKING_CREATED", timestamp: Date.now() }));
        } catch (storageErr) {
            console.debug("Storage sync not available:", storageErr);
        }
        window.setTimeout(() => dialog.close(), 1400);
    } catch (error) {
        console.error("Booking request failed:", error);
        if (error?.status === 409 && error?.data?.code === "OPERATOR_UNAVAILABLE") {
            const evalData = error.data.operator_availability || { available: false, reason: error.message };
            bookingOperatorUserToggled = false;
            bookingOperatorPreference = "without";
            applyOperatorEvaluationToBookingDialog(selectedMachine, evalData);
            bookingMessage.textContent = `${error.message} Switched to Without Operator — confirm booking without operator or change your dates.`;
        } else {
            bookingMessage.textContent = error instanceof Error ? error.message : "Booking failed. Your request was not saved.";
        }
        bookingMessage.className = "form-feedback error";
        bookingSubmit.disabled = false;
        bookingSubmit.textContent = "Confirm Booking";
    }
});

document.getElementById("closeMachineryDialog").addEventListener("click", () => dialog.close());

const backToMachineryHeaderBtn = document.getElementById("backToMachineryHeaderBtn");
if (backToMachineryHeaderBtn) {
    backToMachineryHeaderBtn.addEventListener("click", closeDetailsModalWithAnimation);
}
if (closeMachineryDetailsModal) {
    closeMachineryDetailsModal.addEventListener("click", closeDetailsModalWithAnimation);
}
if (closeDetailsButton) {
    closeDetailsButton.addEventListener("click", closeDetailsModalWithAnimation);
}
if (detailsChatOwnerButton) {
    detailsChatOwnerButton.addEventListener("click", () => {
        const machine = selectedMachine;
        if (!machine) return;
        const acceptedBooking = acceptedBookingForMachine(machine.id);
        destroyDetailsPickupMap();
        if (detailsGalleryKeyCleanup) {
            detailsGalleryKeyCleanup();
            detailsGalleryKeyCleanup = null;
        }
        detailsModal?.close();
        if (!guardProtectedAction({
            title: "Log In to Contact Owner",
            description: `Sign in or register as a Farmer to start a private chat with the owner of "${machine.name}".`,
            redirectUrl: buildMachineActionRedirectUrl(machine, "chat"),
            machine
        })) {
            return;
        }
        if (!acceptedBooking) {
            detailsChatOwnerButton.hidden = true;
            return;
        }
        window.location.assign(`messages.html?machinery_id=${encodeURIComponent(String(machine.id))}&booking_id=${encodeURIComponent(String(acceptedBooking.id))}`);
    });
}
if (detailsBookNowButton) {
    detailsBookNowButton.addEventListener("click", () => {
        destroyDetailsPickupMap();
        if (detailsGalleryKeyCleanup) {
            detailsGalleryKeyCleanup();
            detailsGalleryKeyCleanup = null;
        }
        detailsModal.close();
        if (selectedMachine) {
            openBookingDialog(selectedMachine, selectedOperatorChoice);
        }
    });
}
if (closeAuthPromptModal) {
    closeAuthPromptModal.addEventListener("click", () => authPromptModal?.close());
}
if (authPromptCancelBtn) {
    authPromptCancelBtn.addEventListener("click", () => authPromptModal?.close());
}
if (authPromptModal) {
    authPromptModal.addEventListener("click", event => {
        if (event.target === authPromptModal) authPromptModal.close();
    });
}
if (detailsModal) {
    detailsModal.addEventListener("click", event => {
        if (event.target === detailsModal) closeDetailsModalWithAnimation();
    });
    detailsModal.addEventListener("cancel", event => {
        event.preventDefault();
        closeDetailsModalWithAnimation();
    });
}
dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
});
["bookingDate", "bookingEndDate", "bookingStartTime", "bookingEndTime"].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
        el.addEventListener("input", updateBookingEstimate);
        el.addEventListener("change", updateBookingEstimate);
    }
});

// Distance Filter & 3D Interactive Slider Controls
const customRadiusInput = document.getElementById("customRadiusInput");
const applyCustomRadiusBtn = document.getElementById("applyCustomRadiusBtn");

function syncDistanceUI(radius, shouldReload = true) {
    const clamped = Math.max(1, Math.min(25, Number(radius) || DEFAULT_RADIUS_KM));
    radiusKm = clamped;
    
    if (distanceRangeSlider) {
        distanceRangeSlider.value = String(clamped);
        const progress = ((clamped - 1) / (25 - 1)) * 100;
        distanceRangeSlider.style.setProperty("--slider-progress", `${progress}%`);
        if (distanceValueBubble) {
            distanceValueBubble.style.setProperty("--bubble-left", `${progress}%`);
            distanceValueBubble.textContent = `${clamped} km`;
        }
    }
    if (distanceCurrentDisplay) {
        distanceCurrentDisplay.textContent = String(clamped);
    }
    if (customRadiusInput) {
        customRadiusInput.value = "";
    }
    radiusButtons.forEach(btn => {
        const active = Number(btn.dataset.radius) === clamped;
        btn.classList.toggle("active", active);
        btn.setAttribute("aria-pressed", String(active));
    });

    updateMapRadiusCircle();
    saveFarmerPreferences();
    updateFilterSummary();
    if (shouldReload) {
        loadMachinery();
    }
}

if (distanceRangeSlider) {
    distanceRangeSlider.addEventListener("input", () => {
        const val = Number(distanceRangeSlider.value);
        syncDistanceUI(val, false);
    });
    distanceRangeSlider.addEventListener("change", () => {
        const val = Number(distanceRangeSlider.value);
        syncDistanceUI(val, true);
    });
}

radiusButtons.forEach(button => {
    button.addEventListener("click", () => {
        const rad = Number(button.dataset.radius);
        syncDistanceUI(rad, true);
    });
});

if (applyCustomRadiusBtn && customRadiusInput) {
    applyCustomRadiusBtn.addEventListener("click", () => {
        const val = parseInt(customRadiusInput.value, 10);
        if (isNaN(val) || val < 1 || val > 25) {
            alert("Please enter a distance between 1 and 25 km (maximum service radius).");
            return;
        }
        syncDistanceUI(val, true);
    });

    customRadiusInput.addEventListener("keydown", event => {
        if (event.key === "Enter") {
            event.preventDefault();
            applyCustomRadiusBtn.click();
        }
    });
}

// 9 Machinery Category Selection Controls
categoryCards.forEach(button => {
    button.addEventListener("click", () => {
        category = button.dataset.category;
        categoryCards.forEach(candidate => {
            const selected = candidate === button;
            candidate.classList.toggle("active", selected);
            candidate.setAttribute("aria-pressed", String(selected));
        });
        const isAll = category === "all";
        if (showAllCategoriesButton) {
            showAllCategoriesButton.setAttribute("aria-pressed", String(isAll));
        }
        updateSpecificationFilterVisibility();
        updateFilterSummary();
        loadMachinery();
    });
});

if (showAllCategoriesButton) {
    showAllCategoriesButton.addEventListener("click", () => {
        category = "all";
        categoryCards.forEach(candidate => {
            const isAll = candidate.dataset.category === "all";
            candidate.classList.toggle("active", isAll);
            candidate.setAttribute("aria-pressed", String(isAll));
        });
        showAllCategoriesButton.setAttribute("aria-pressed", "true");
        updateSpecificationFilterVisibility();
        updateFilterSummary();
        loadMachinery();
    });
}

// 3D Rental Price Refinement Controls
let selectedPriceUnit = "day";

function updatePriceSliderRange() {
    if (!priceRangeSlider) return;
    const isDay = selectedPriceUnit === "day";
    priceRangeSlider.min = isDay ? "500" : "50";
    priceRangeSlider.max = isDay ? "15000" : "2500";
    priceRangeSlider.step = isDay ? "250" : "25";
    if (priceMinLimit) priceMinLimit.textContent = isDay ? "₹500" : "₹50";
    if (priceMaxLimit) priceMaxLimit.textContent = isDay ? "₹15,000+ (Any)" : "₹2,500+ (Any)";
    
    // Check if current maxPrice input exists
    const currentMax = Number(maxPriceInput?.value);
    const maxLimit = isDay ? 15000 : 2500;
    if (currentMax > 0 && currentMax < maxLimit) {
        priceRangeSlider.value = String(currentMax);
    } else {
        priceRangeSlider.value = String(maxLimit);
    }
    syncPriceSliderDisplay();
}

function syncPriceSliderDisplay() {
    if (!priceRangeSlider || !priceValueBubble) return;
    const min = Number(priceRangeSlider.min);
    const max = Number(priceRangeSlider.max);
    const val = Number(priceRangeSlider.value);
    const progress = Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100));
    
    priceRangeSlider.style.setProperty("--slider-progress", `${progress}%`);
    priceValueBubble.style.setProperty("--bubble-left", `${progress}%`);

    if (val >= max) {
        priceValueBubble.textContent = "Any Budget";
    } else {
        priceValueBubble.textContent = `Up to ₹${val.toLocaleString("en-IN")} / ${selectedPriceUnit}`;
    }
}

function resetPriceFilterUI() {
    if (!priceRangeSlider) return;
    priceRangeSlider.value = priceRangeSlider.max;
    syncPriceSliderDisplay();
    pricePresetButtons.forEach(btn => {
        const isAny = !btn.dataset.min && !btn.dataset.max;
        btn.classList.toggle("active", isAny);
    });
}

function syncPriceInputsToUI() {
    if (!priceRangeSlider) return;
    const minStr = minPriceInput?.value?.trim() || "";
    const maxStr = maxPriceInput?.value?.trim() || "";
    const maxLimit = Number(priceRangeSlider.max);
    const minLimit = Number(priceRangeSlider.min);
    const maxNum = Number(maxStr);

    if (maxStr && Number.isFinite(maxNum) && maxNum > 0) {
        priceRangeSlider.value = String(Math.max(minLimit, Math.min(maxLimit, maxNum)));
    } else {
        priceRangeSlider.value = String(maxLimit);
    }
    syncPriceSliderDisplay();

    pricePresetButtons.forEach(btn => {
        const bMin = btn.dataset.min || "";
        const bMax = btn.dataset.max || "";
        btn.classList.toggle("active", bMin === minStr && bMax === maxStr);
    });
}

function initPriceFilter() {
    updatePriceSliderRange();

    if (priceUnitDayBtn) {
        priceUnitDayBtn.addEventListener("click", () => {
            selectedPriceUnit = "day";
            priceUnitDayBtn.classList.add("active");
            priceUnitDayBtn.setAttribute("aria-pressed", "true");
            if (priceUnitHourBtn) {
                priceUnitHourBtn.classList.remove("active");
                priceUnitHourBtn.setAttribute("aria-pressed", "false");
            }
            updatePriceSliderRange();
            updateFilterSummary();
            loadMachinery();
        });
    }

    if (priceUnitHourBtn) {
        priceUnitHourBtn.addEventListener("click", () => {
            selectedPriceUnit = "hour";
            priceUnitHourBtn.classList.add("active");
            priceUnitHourBtn.setAttribute("aria-pressed", "true");
            if (priceUnitDayBtn) {
                priceUnitDayBtn.classList.remove("active");
                priceUnitDayBtn.setAttribute("aria-pressed", "false");
            }
            updatePriceSliderRange();
            updateFilterSummary();
            loadMachinery();
        });
    }

    if (priceRangeSlider) {
        priceRangeSlider.addEventListener("input", () => {
            const max = Number(priceRangeSlider.max);
            const val = Number(priceRangeSlider.value);
            syncPriceSliderDisplay();
            if (maxPriceInput) {
                maxPriceInput.value = val >= max ? "" : String(val);
            }
            pricePresetButtons.forEach(btn => {
                const isAny = !btn.dataset.min && !btn.dataset.max;
                btn.classList.toggle("active", isAny && val >= max && !(minPriceInput?.value));
            });
            renderMachinery();
        });

        priceRangeSlider.addEventListener("change", () => {
            loadMachinery();
        });
    }

    pricePresetButtons.forEach(btn => {
        btn.addEventListener("click", () => {
            const minVal = btn.dataset.min;
            const maxVal = btn.dataset.max;
            
            if (minPriceInput) minPriceInput.value = minVal || "";
            if (maxPriceInput) maxPriceInput.value = maxVal || "";
            
            if (priceRangeSlider) {
                priceRangeSlider.value = maxVal ? String(maxVal) : priceRangeSlider.max;
                syncPriceSliderDisplay();
            }

            pricePresetButtons.forEach(candidate => {
                candidate.classList.toggle("active", candidate === btn);
            });

            updateFilterSummary();
            loadMachinery();
        });
    });

    [minPriceInput, maxPriceInput].forEach(priceInput => {
        if (!priceInput) return;
        priceInput.addEventListener("input", () => {
            syncPriceInputsToUI();
            renderMachinery();
        });
        priceInput.addEventListener("change", () => {
            syncPriceInputsToUI();
            loadMachinery();
        });
    });
}

// Category Selection Gallery Modal
const openCategoryModalBtn = document.getElementById("openCategoryModalBtn");
const categorySelectModal = document.getElementById("categorySelectModal");
const closeCategoryModalBtn = document.getElementById("closeCategoryModalBtn");
const cancelCategoryModalBtn = document.getElementById("cancelCategoryModalBtn");
const catModalSelectAll = document.getElementById("catModalSelectAll");
const catModalClear = document.getElementById("catModalClear");
const catModalSelectedCount = document.getElementById("catModalSelectedCount");
const categoryModalGrid = document.getElementById("categoryModalGrid");
const applyCategoryModalBtn = document.getElementById("applyCategoryModalBtn");

let selectedModalCategories = new Set();

function renderCategoryModalGrid() {
    if (!categoryModalGrid) return;
    categoryModalGrid.replaceChildren();
    
    const catKeys = ["tractor", "harvester", "rotavator", "power-tiller", "adike-sprayer", "drone", "trailer", "other"];
    catKeys.forEach(catKey => {
        const catData = CATEGORIES[catKey] || { title: catKey, icon: "🚜", image: "" };
        const item = document.createElement("div");
        item.className = `category-modal-item ${selectedModalCategories.has(catKey) ? "selected" : ""}`;
        item.dataset.category = catKey;

        const img = document.createElement("img");
        img.src = catData.image;
        img.alt = catData.title;
        img.onerror = () => { img.src = "images/Mahindra Tractor in Sunny Fields.png"; };

        const title = document.createElement("div");
        title.className = "category-modal-item-title";
        title.textContent = `${catData.icon} ${catData.title}`;

        const badge = document.createElement("span");
        badge.className = "category-modal-badge";
        badge.textContent = "✓";

        item.append(badge, img, title);

        item.addEventListener("click", () => {
            if (selectedModalCategories.has(catKey)) {
                selectedModalCategories.delete(catKey);
                item.classList.remove("selected");
            } else {
                selectedModalCategories.add(catKey);
                item.classList.add("selected");
            }
            updateCategoryModalCount();
        });

        categoryModalGrid.append(item);
    });
    updateCategoryModalCount();
}

function updateCategoryModalCount() {
    if (catModalSelectedCount) {
        catModalSelectedCount.textContent = `${selectedModalCategories.size} selected`;
    }
}

if (openCategoryModalBtn && categorySelectModal) {
    openCategoryModalBtn.addEventListener("click", () => {
        selectedModalCategories.clear();
        if (category !== "all" && CATEGORIES[category]) {
            selectedModalCategories.add(category);
        }
        renderCategoryModalGrid();
        categorySelectModal.showModal();
    });

    if (closeCategoryModalBtn) {
        closeCategoryModalBtn.addEventListener("click", () => categorySelectModal.close());
    }
    if (cancelCategoryModalBtn) {
        cancelCategoryModalBtn.addEventListener("click", () => categorySelectModal.close());
    }
    categorySelectModal.addEventListener("click", event => {
        if (event.target === categorySelectModal) categorySelectModal.close();
    });

    if (catModalSelectAll) {
        catModalSelectAll.addEventListener("click", () => {
            ["tractor", "harvester", "rotavator", "power-tiller", "adike-sprayer", "drone", "trailer", "other"].forEach(k => selectedModalCategories.add(k));
            renderCategoryModalGrid();
        });
    }

    if (catModalClear) {
        catModalClear.addEventListener("click", () => {
            selectedModalCategories.clear();
            renderCategoryModalGrid();
        });
    }

    if (applyCategoryModalBtn) {
        applyCategoryModalBtn.addEventListener("click", () => {
            categorySelectModal.close();
            if (selectedModalCategories.size === 0 || selectedModalCategories.size === 8) {
                category = "all";
                categoryCards.forEach(c => {
                    c.classList.remove("active");
                    c.setAttribute("aria-pressed", "false");
                });
                showAllCategoriesButton.setAttribute("aria-pressed", "true");
            } else {
                const first = Array.from(selectedModalCategories)[0];
                category = first;
                categoryCards.forEach(c => {
                    const active = c.dataset.category === first;
                    c.classList.toggle("active", active);
                    c.setAttribute("aria-pressed", String(active));
                });
                showAllCategoriesButton.setAttribute("aria-pressed", "false");
            }
            updateSpecificationFilterVisibility();
            updateFilterSummary();
            loadMachinery();
        });
    }
}

if (clearKeywordSearch && searchInput) {
    clearKeywordSearch.hidden = !searchInput.value;
    searchInput.addEventListener("input", () => {
        clearKeywordSearch.hidden = !searchInput.value;
        clearTimeout(searchTimer);
        searchTerm = searchInput.value.trim();
        searchTimer = window.setTimeout(() => {
            updateFilterSummary();
            renderMachinery();
        }, 180);
    });
    searchInput.addEventListener("keydown", event => {
        if (event.key === "Enter") {
            event.preventDefault();
            clearTimeout(searchTimer);
            searchTerm = searchInput.value.trim();
            renderMachinery();
        }
    });
    clearKeywordSearch.addEventListener("click", () => {
        searchInput.value = "";
        searchTerm = "";
        clearKeywordSearch.hidden = true;
        renderMachinery();
    });
} else if (searchInput) {
    searchInput.addEventListener("input", () => {
        clearTimeout(searchTimer);
        searchTerm = searchInput.value.trim();
        searchTimer = window.setTimeout(() => {
            updateFilterSummary();
            renderMachinery();
        }, 180);
    });
}

if (villageFilterInput) {
    villageFilterInput.addEventListener("input", () => {
        clearTimeout(searchTimer);
        searchTimer = window.setTimeout(() => {
            updateFilterSummary();
            renderMachinery();
        }, 180);
    });
    villageFilterInput.addEventListener("keydown", event => {
        if (event.key === "Enter") {
            event.preventDefault();
            clearTimeout(searchTimer);
            renderMachinery();
        }
    });
}

if (brandFilterInput) {
    brandFilterInput.addEventListener("input", () => {
        clearTimeout(searchTimer);
        searchTimer = window.setTimeout(() => {
            updateFilterSummary();
            renderMachinery();
        }, 180);
    });
}
if (conditionFilterInput) {
    conditionFilterInput.addEventListener("change", () => {
        updateFilterSummary();
        renderMachinery();
    });
}

[tankCapacityInput, horsepowerRangeInput, dateInput, startInput, endInput, availabilityFilterInput].forEach(input => {
    if (input) {
        input.addEventListener("input", updateFilterSummary);
        input.addEventListener("change", updateFilterSummary);
    }
});

function saveFarmerPreferences() {
    const preferences = {
        radius: radiusKm,
        village: villageFilterInput ? villageFilterInput.value.trim() : ""
    };
    try {
        localStorage.setItem("farmer_search_preferences", JSON.stringify(preferences));
        if (filterSavedToast) {
            filterSavedToast.hidden = false;
            setTimeout(() => {
                filterSavedToast.hidden = true;
            }, 2500);
        }
    } catch (err) {
        console.error("Could not save preferences:", err);
    }
}

function loadFarmerPreferences() {
    try {
        const saved = localStorage.getItem("farmer_search_preferences");
        if (!saved) return;
        const preferences = JSON.parse(saved);
        if (preferences.radius && Number(preferences.radius) >= 1 && Number(preferences.radius) <= 25) {
            radiusKm = Number(preferences.radius);
            radiusButtons.forEach(button => {
                const active = Number(button.dataset.radius) === radiusKm;
                button.classList.toggle("active", active);
                button.setAttribute("aria-pressed", String(active));
            });
        }
        if (preferences.village && villageFilterInput) {
            villageFilterInput.value = preferences.village;
        }
    } catch (err) {
        console.error("Could not load preferences:", err);
    }
}

if (saveFilterPreferencesBtn) {
    saveFilterPreferencesBtn.addEventListener("click", saveFarmerPreferences);
}

const applyFiltersBtn = document.getElementById("applyFiltersBtn");
if (applyFiltersBtn) {
    applyFiltersBtn.addEventListener("click", async () => {
        await loadMachinery();
        if (!filterMessage?.textContent) setFiltersOpen(false);
    });
}
const resetFiltersBtn = document.getElementById("resetFiltersBtn");
if (resetFiltersBtn) {
    resetFiltersBtn.addEventListener("click", resetFilters);
}

if (openFiltersBtn) {
    openFiltersBtn.addEventListener("click", () => {
        const isOpen = machineryFilters?.classList.contains("is-open");
        setFiltersOpen(!isOpen);
    });
}
[quickDistancePillBtn, quickBudgetPillBtn].forEach(pillBtn => {
    if (!pillBtn) return;
    pillBtn.addEventListener("click", () => {
        setFiltersOpen(true);
        machineryFilters?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
    });
});
if (closeFiltersBtn) {
    closeFiltersBtn.addEventListener("click", () => setFiltersOpen(false));
}
document.addEventListener("keydown", event => {
    if (event.key === "Escape" && machineryFilters?.classList.contains("is-open")) {
        setFiltersOpen(false);
    }
});

document.getElementById("showListView")?.addEventListener("click", () => setResultView("list"));
document.getElementById("showMapView")?.addEventListener("click", () => setResultView("map"));
if (fitMapBoundsBtn) {
    fitMapBoundsBtn.addEventListener("click", fitAllMapPins);
}

if (farmerBookingTabsEl) {
    const tabButtons = Array.from(farmerBookingTabsEl.querySelectorAll(".farmer-booking-tab"));
    tabButtons.forEach(tabBtn => {
        tabBtn.addEventListener("click", () => {
            activeFarmerBookingStatus = tabBtn.dataset.status || "all";
            tabButtons.forEach(btn => {
                const isSelected = btn === tabBtn;
                btn.classList.toggle("active", isSelected);
                btn.setAttribute("aria-selected", String(isSelected));
            });
            renderFarmerBookingsList();
        });
    });
}

if (navMyBookingsLink) {
    navMyBookingsLink.addEventListener("click", event => {
        if (!isAuthenticatedFarmer()) {
            event.preventDefault();
            guardProtectedAction({
                title: "Log In to View Bookings",
                description: "Sign in or create a Farmer account to view your booking requests and accepted owner contact details.",
                redirectUrl: "my-bookings.html"
            });
        }
    });
}
if (navMessagesLink) {
    navMessagesLink.addEventListener("click", event => {
        if (!isAuthenticatedFarmer()) {
            event.preventDefault();
            guardProtectedAction({
                title: "Log In to Message Owners",
                description: "Sign in or create a Farmer account to start and read private conversations with machinery owners.",
                redirectUrl: "messages.html"
            });
        }
    });
}
const viewAllBookingsLink = document.querySelector('.farmer-bookings-section a[href="my-bookings.html"]');
if (viewAllBookingsLink) {
    viewAllBookingsLink.addEventListener("click", event => {
        if (!isAuthenticatedFarmer()) {
            event.preventDefault();
            guardProtectedAction({
                title: "Log In to View All Bookings",
                description: "Sign in as a Farmer to track all pending, accepted, and completed machinery bookings.",
                redirectUrl: "my-bookings.html"
            });
        }
    });
}
const changeLocationLink = document.querySelector(".change-location-btn");
if (changeLocationLink) {
    changeLocationLink.addEventListener("click", event => {
        if (!isAuthenticatedFarmer()) {
            event.preventDefault();
            guardProtectedAction({
                title: "Log In to Set Farm Location",
                description: "Sign in or create a Farmer account to pin your exact Sullia farm location for personalized distances and bookings.",
                redirectUrl: "select-role-location.html?redirect=farmer-dashboard.html"
            });
        }
    });
}

// Real-time synchronization across tabs, windows, and visibility changes
if (typeof BroadcastChannel !== "undefined") {
    try {
        const channel = new BroadcastChannel("agri_mech_bookings");
        channel.onmessage = () => {
            if (isAuthenticatedFarmer()) loadFarmerBookings();
            loadMachinery();
        };
    } catch (e) {
        console.debug("BroadcastChannel not available:", e);
    }
}

window.addEventListener("storage", (event) => {
    if (event.key === "agri_mech_booking_sync") {
        if (isAuthenticatedFarmer()) loadFarmerBookings();
        loadMachinery();
    }
});

document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
        if (isAuthenticatedFarmer()) loadFarmerBookings();
        loadMachinery();
    }
});

window.addEventListener("focus", () => {
    if (isAuthenticatedFarmer()) loadFarmerBookings();
    loadMachinery();
});

const refreshFarmerBookingsBtn = document.getElementById("refreshFarmerBookingsBtn");
if (refreshFarmerBookingsBtn) {
    refreshFarmerBookingsBtn.addEventListener("click", async () => {
        if (!guardProtectedAction({
            title: "Log In to Refresh Your Bookings",
            description: "Sign in or create a Farmer account to view and refresh your personal machinery booking requests.",
            redirectUrl: "farmer-dashboard.html"
        })) {
            return;
        }
        refreshFarmerBookingsBtn.disabled = true;
        try {
            await loadFarmerBookings();
            await loadMachinery();
        } finally {
            refreshFarmerBookingsBtn.disabled = false;
        }
    });
}

async function initializeFarmerDashboard() {
    updateSpecificationFilterVisibility();
    loadFarmerPreferences();
    try {
        signedInUser = JSON.parse(localStorage.getItem("user") || "null");
    } catch (error) {
        console.error("Saved farmer session could not be read:", error);
    }
    token = localStorage.getItem("token");
    if (token && signedInUser?.role === "owner") {
        window.location.replace("owner-dashboard.html");
        return;
    }
    if (token && signedInUser && signedInUser.role !== "farmer") {
        window.location.replace("login.html");
        return;
    }

    const loggedInFarmer = isAuthenticatedFarmer();
    if (loggedInFarmer) {
        const latitude = Number(signedInUser.selected_latitude ?? signedInUser.farm_latitude);
        const longitude = Number(signedInUser.selected_longitude ?? signedInUser.farm_longitude);
        if (
            !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
            !Number.isFinite(longitude) || longitude < -180 || longitude > 180
        ) {
            const currentDest = window.AgriMachApi?.getSafeRedirectTarget?.(
                `${window.location.pathname.split("/").pop() || ""}${window.location.search || ""}`
            );
            const target = currentDest
                ? `select-role-location.html?redirect=${encodeURIComponent(currentDest)}`
                : "select-role-location.html";
            window.location.replace(target);
            return;
        }
        farmerCoordinates = { latitude, longitude };
        farmerLocationName.textContent =
            signedInUser.selected_location ||
            signedInUser.farm_location ||
            `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
    } else {
        token = null;
        signedInUser = null;
        farmerCoordinates = { ...DEFAULT_CENTER };
    }

    syncMarketplaceAuthUI();
    dateInput.min = localDateString(new Date());
    dateInput.value = "";
    document.getElementById("bookingDate").min = dateInput.min;
    syncDistanceUI(radiusKm, false);
    initPriceFilter();
    initializeMap();
    await loadMachinery();
    await loadFarmerBookings();
    const navAddMachinery = document.getElementById("navAddMachinery");
    if (navAddMachinery) {
        const canAdd = loggedInFarmer && (signedInUser?.role === "owner" || signedInUser?.role === "both");
        navAddMachinery.style.display = canAdd ? "" : "none";
    }
    if (loggedInFarmer) {
        updateNavUnreadCount();
        await handlePendingDeepLinkAction();
    }
    // Fast 4-second polling interval while page is active
    refreshTimer = window.setInterval(() => {
        if (!document.hidden) {
            loadMachinery();
            if (isAuthenticatedFarmer()) {
                loadFarmerBookings();
                updateNavUnreadCount();
            }
        }
    }, 4000);
}

async function updateNavUnreadCount() {
    const badge = document.getElementById("navUnreadBadge");
    const link = document.getElementById("navMessagesLink");
    if (!badge) return;
    try {
        const authToken = localStorage.getItem("token");
        if (!authToken) return;
        const res = await AgriMachApi.request("/chat/unread-count", { headers: apiHeaders() });
        const count = Number(res?.total_unread) || 0;
        if (count > 0) {
            badge.textContent = count > 99 ? "99+" : String(count);
            badge.hidden = false;
            if (link) link.classList.add("has-unread-pulse");
        } else {
            badge.hidden = true;
            if (link) link.classList.remove("has-unread-pulse");
        }
    } catch {
        badge.hidden = true;
        if (link) link.classList.remove("has-unread-pulse");
    }
}

window.addEventListener("beforeunload", () => clearInterval(refreshTimer));
initializeFarmerDashboard();
window.AgriMachNetwork?.registerRefresh?.("farmer-dashboard", async () => {
    await loadMachinery();
    if (isAuthenticatedFarmer()) {
        await Promise.allSettled([loadFarmerBookings(), updateNavUnreadCount()]);
    }
});


// Re-render when language changes
window.addEventListener("languageChanged", () => {
    renderMachinery();
    loadFarmerBookings();
});
