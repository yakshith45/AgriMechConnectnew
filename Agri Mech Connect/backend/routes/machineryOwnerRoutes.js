const express = require("express");
const pool = require("../config/db");
const {
    isWithinLocationRadius,
    LOCATION_RADIUS_KM
} = require("../config/location");
const {
    authenticateToken,
    requireRole
} = require("../middleware/authMiddleware");
const {
    calculateListingAvailability,
    getIndiaToday,
    normalizeBlockedDates,
    checkBlockedDatesOverlap
} = require("../utils/dateAvailability");
const {
    extractListingImages,
    VERIFICATION_MESSAGES
} = require("../utils/aiVerifier");
const {
    enqueueVerificationJob,
    getTargetSlaMs,
    refreshOverdueProcessingStatuses
} = require("../utils/aiVerificationQueue");
const {
    ORDERED_WEEKDAY_KEYS,
    EXCEPTION_TYPES,
    validateAndNormalizeOperatorSchedules,
    buildSchedulesFromAvailableDates,
    validateAndNormalizeWeeklySchedule,
    parseWeeklyScheduleObject,
    serializeScheduleRow,
    normalizeDateString,
    parseTimeToMinutes,
    normalizeTimeHHMM,
    timesOverlap,
    formatTime12h
} = require("../utils/operatorScheduler");

const router = express.Router();
const PRICE_UNITS = ["hour", "day", "week"];
const MAX_IMAGE_DATA_URL_LENGTH = 4_200_000;
const MACHINERY_CATEGORIES = [
    "Tractor",
    "Mini Tractor",
    "Harvester",
    "Rice Harvester",
    "Tiller / Rotavator",
    "Rotavator",
    "Power Tiller",
    "Grass Cutter",
    "Water Pump",
    "Power Sprayer",
    "Adike (Arecanut) Sprayer",
    "Agricultural Drone",
    "Seed Drill",
    "Trailer",
    "Other Machinery"
];

router.use(authenticateToken, requireRole("owner"));

function optionalText(value, field, maxLength) {
    if (value == null) return { value: null };
    if (typeof value !== "string" || value.trim().length > maxLength) {
        return { error: `${field} must be text no longer than ${maxLength} characters.` };
    }
    return { value: value.trim() || null };
}

function parseSpecifications(value) {
    if (value == null || value === "") return { value: {} };
    let specifications = value;
    if (typeof value === "string") {
        try {
            specifications = JSON.parse(value);
        } catch {
            return { error: "Specifications must be valid JSON." };
        }
    }
    if (
        !specifications ||
        typeof specifications !== "object" ||
        Array.isArray(specifications) ||
        Object.keys(specifications).length > 20 ||
        Object.values(specifications).some(item =>
            !["string", "number", "boolean"].includes(typeof item) &&
                !(Array.isArray(item) && item.length <= 20 && item.every(feature => typeof feature === "string" && feature.length <= 100)) ||
            (typeof item === "string" && item.length > 300) ||
            (typeof item === "number" && !Number.isFinite(item))
        )
    ) {
        return { error: "Specifications must be an object with up to 20 simple values." };
    }
    return { value: specifications };
}

function validAvailabilityDate(value) {
    if (value == null || value === "") return true;
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [y, m, d] = value.split("-").map(Number);
    const parsed = new Date(y, m - 1, d);
    return parsed.getFullYear() === y && parsed.getMonth() === m - 1 && parsed.getDate() === d;
}

function normalizeAvailabilityTime(value) {
    if (value == null || value === "") return null;
    if (typeof value !== "string") return null;
    const match = value.trim().match(/^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d(?:\.\d+)?)?$/);
    return match ? `${match[1]}:${match[2]}` : null;
}

function validImageUrl(value) {
    if (value == null || value === "") return true;
    if (typeof value !== "string" || value.length > MAX_IMAGE_DATA_URL_LENGTH) return false;
    if (/^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) return true;
    return /^(?:https?:\/\/|\/|images\/)[^\s]+$/i.test(value);
}

function validCoordinates(latitude, longitude) {
    const valid = (value, min, max) => {
        if (
            (typeof value !== "number" && typeof value !== "string") ||
            (typeof value === "string" && !value.trim())
        ) {
            return false;
        }
        const coordinate = Number(value);
        return Number.isFinite(coordinate) && coordinate >= min && coordinate <= max;
    };
    return valid(latitude, -90, 90) && valid(longitude, -180, 180);
}

function validateListing(body, { partial = false } = {}) {
    const fields = {};
    const required = ["name", "type", "price", "location", "latitude", "longitude"];
    for (const key of required) {
        if (!partial && (body[key] === undefined || body[key] === null || body[key] === "")) {
            return { error: `${key} is required.` };
        }
    }
    for (const key of ["name", "type", "location"]) {
        if (body[key] !== undefined) {
            if (typeof body[key] !== "string" || !body[key].trim() || body[key].trim().length > 200) {
                return { error: `${key} must be non-empty text no longer than 200 characters.` };
            }
            const value = body[key].trim();
            if (key === "type" && !MACHINERY_CATEGORIES.includes(value) && value.toLowerCase() !== "other") {
                return { error: "Choose one of the supported machinery categories or Other Machinery." };
            }
            fields[key] = value;
        }
    }
    if (body.price !== undefined) {
        if (!Number.isFinite(Number(body.price)) || Number(body.price) <= 0) {
            return { error: "Rental price must be a positive number." };
        }
        fields.price = Number(body.price);
    }
    if (body.price_unit !== undefined || !partial) {
        const priceUnit = body.price_unit ?? "day";
        if (!PRICE_UNITS.includes(priceUnit)) {
            return { error: "Pricing unit must be per hour, per day, or per week." };
        }
        fields.price_unit = priceUnit;
    }
    if (body.operator_available !== undefined) {
        if (typeof body.operator_available !== "boolean") {
            return { error: "Operator availability must be true or false." };
        }
        fields.operator_available = body.operator_available;
    } else if (!partial) {
        fields.operator_available = false;
    }

    if (fields.operator_available === false) {
        fields.operator_price = null;
        fields.operator_price_unit = null;
        fields.operator_description = null;
        fields.operator_experience = null;
        fields.operator_weekly_schedule = null;
    } else {
        if (body.operator_weekly_schedule !== undefined) {
            const parsedWeekly = validateAndNormalizeWeeklySchedule(body.operator_weekly_schedule);
            if (parsedWeekly.error) return parsedWeekly;
            fields.operator_weekly_schedule = parsedWeekly.weeklySchedule ?? null;
        }
        if (body.operator_price !== undefined) {
            if (
                body.operator_price === null ||
                body.operator_price === "" ||
                !Number.isFinite(Number(body.operator_price)) ||
                Number(body.operator_price) <= 0
            ) {
                return { error: "Operator charge must be a positive number." };
            }
            fields.operator_price = Math.round(Number(body.operator_price) * 100) / 100;
        } else if (fields.operator_available === true && !partial) {
            return { error: "Operator charge is required when Operator Available is checked." };
        }

        if (body.operator_price_unit !== undefined) {
            if (body.operator_price_unit === null || body.operator_price_unit === "") {
                if (fields.operator_available === true && !partial) {
                    fields.operator_price_unit = "day";
                }
            } else {
                const normalizedOpUnit = String(body.operator_price_unit).trim().toLowerCase();
                if (!PRICE_UNITS.includes(normalizedOpUnit)) {
                    return { error: "Operator pricing unit must be hour, day, or week." };
                }
                fields.operator_price_unit = normalizedOpUnit;
            }
        } else if (fields.operator_available === true && !partial) {
            fields.operator_price_unit = "day";
        }

        if (body.operator_description !== undefined) {
            const parsedOpDesc = optionalText(body.operator_description, "Operator description", 1000);
            if (parsedOpDesc.error) return parsedOpDesc;
            fields.operator_description = parsedOpDesc.value;
        } else if (!partial) {
            fields.operator_description = null;
        }

        if (body.operator_experience !== undefined) {
            const parsedOpExp = optionalText(body.operator_experience, "Operator experience", 200);
            if (parsedOpExp.error) return parsedOpExp;
            fields.operator_experience = parsedOpExp.value;
        } else if (!partial) {
            fields.operator_experience = null;
        }
    }

    if (body.delivery_available !== undefined) {
        if (typeof body.delivery_available !== "boolean") {
            return { error: "Delivery availability must be true or false." };
        }
        fields.delivery_available = body.delivery_available;
    } else if (!partial) {
        fields.delivery_available = false;
    }

    if (fields.delivery_available === false) {
        fields.delivery_price = null;
        fields.delivery_service_area = null;
        fields.delivery_max_distance_km = null;
    } else {
        if (body.delivery_price !== undefined) {
            if (
                body.delivery_price === null ||
                body.delivery_price === "" ||
                !Number.isFinite(Number(body.delivery_price)) ||
                Number(body.delivery_price) < 0
            ) {
                return { error: "Delivery charge must be a non-negative amount in Indian Rupees." };
            }
            fields.delivery_price = Math.round(Number(body.delivery_price) * 100) / 100;
        } else if (fields.delivery_available === true && !partial) {
            return { error: "Delivery charge in Indian Rupees is required when Delivery Available is checked." };
        }

        if (body.delivery_service_area !== undefined) {
            const parsedArea = optionalText(body.delivery_service_area, "Delivery service area", 200);
            if (parsedArea.error) return parsedArea;
            fields.delivery_service_area = parsedArea.value;
        } else if (!partial) {
            fields.delivery_service_area = null;
        }

        if (body.delivery_max_distance_km !== undefined) {
            if (body.delivery_max_distance_km === null || body.delivery_max_distance_km === "") {
                fields.delivery_max_distance_km = null;
            } else {
                const distVal = Number(body.delivery_max_distance_km);
                if (!Number.isFinite(distVal) || distVal <= 0 || distVal > LOCATION_RADIUS_KM) {
                    return {
                        error: `Maximum delivery distance must be between 1 and ${LOCATION_RADIUS_KM} km (within Sullia service radius).`
                    };
                }
                fields.delivery_max_distance_km = Math.round(distVal * 100) / 100;
            }
        } else if (!partial) {
            fields.delivery_max_distance_km = null;
        }
    }

    if (body.pickup_location !== undefined) {
        const parsedPickup = optionalText(body.pickup_location, "Pickup location", 200);
        if (parsedPickup.error) return parsedPickup;
        fields.pickup_location = parsedPickup.value;
    } else if (!partial) {
        fields.pickup_location = null;
    }

    if (body.pickup_instructions !== undefined) {
        const parsedPickupInst = optionalText(body.pickup_instructions, "Pickup instructions", 1000);
        if (parsedPickupInst.error) return parsedPickupInst;
        fields.pickup_instructions = parsedPickupInst.value;
    } else if (!partial) {
        fields.pickup_instructions = null;
    }

    if (body.security_deposit !== undefined) {
        if (body.security_deposit === null || body.security_deposit === "") {
            fields.security_deposit = null;
        } else {
            const depVal = Number(body.security_deposit);
            if (!Number.isFinite(depVal) || depVal < 0 || depVal > 1000000) {
                return { error: "Security deposit must be a non-negative amount." };
            }
            fields.security_deposit = Math.round(depVal * 100) / 100;
        }
    } else if (!partial) {
        fields.security_deposit = null;
    }

    if (body.draft_step !== undefined) {
        const stepNum = Number(body.draft_step);
        if (!Number.isInteger(stepNum) || stepNum < 1 || stepNum > 6) {
            return { error: "Draft step must be between 1 and 6." };
        }
        fields.draft_step = stepNum;
    }

    if (body.delivery_instructions !== undefined) {
        const parsedInst = optionalText(body.delivery_instructions, "Delivery instructions", 1000);
        if (parsedInst.error) return parsedInst;
        fields.delivery_instructions = parsedInst.value;
    } else if (!partial) {
        fields.delivery_instructions = null;
    }
    for (const [key, label, maxLength] of [
        ["brand", "Brand", 100],
        ["model", "Model", 100],
        ["description", "Description", 2000]
    ]) {
        if (body[key] !== undefined) {
            const parsed = optionalText(body[key], label, maxLength);
            if (parsed.error) return parsed;
            fields[key] = parsed.value;
        }
    }
    if (body.specifications !== undefined || !partial) {
        const parsed = parseSpecifications(body.specifications);
        if (parsed.error) return parsed;
        fields.specifications = parsed.value;
    }
    if (body.image_url !== undefined) {
        if (!validImageUrl(body.image_url)) {
            return { error: "Upload a PNG, JPEG, or WebP photo smaller than 3 MB." };
        }
        fields.image_url = body.image_url || null;
    }
    if (body.images !== undefined) {
        if (!Array.isArray(body.images)) {
            return { error: "Images must be a list of photo URLs or image files." };
        }
        const validImages = [];
        for (const img of body.images) {
            if (typeof img === "string" && img.trim() && validImageUrl(img)) {
                validImages.push(img.trim());
            } else if (typeof img === "string" && img.trim() && !validImageUrl(img)) {
                return { error: "Upload PNG, JPEG, or WebP photos smaller than 3 MB." };
            }
        }
        fields.images = validImages;
        if (validImages.length && !fields.image_url) {
            fields.image_url = validImages[0];
        }
    }
    if (body.availability !== undefined) {
        if (typeof body.availability !== "boolean") {
            return { error: "Availability must be true or false." };
        }
        fields.availability = body.availability;
    }
    if (body.is_paused !== undefined) {
        if (typeof body.is_paused !== "boolean") {
            return { error: "Paused status must be true or false." };
        }
        fields.is_paused = body.is_paused;
    } else if (!partial) {
        fields.is_paused = false;
    }
    const rawQty = body.total_quantity !== undefined ? body.total_quantity : body.quantity;
    if (rawQty !== undefined) {
        const parsedQty = Number(rawQty);
        if (!Number.isInteger(parsedQty) || parsedQty < 1 || parsedQty > 10000) {
            return { error: "Total quantity must be a whole number of at least 1." };
        }
        fields.total_quantity = parsedQty;
    } else if (!partial) {
        fields.total_quantity = 1;
    }
    const availabilityKeys = [
        "availability_start_date",
        "availability_end_date",
        "availability_start_time",
        "availability_end_time"
    ];
    for (const key of availabilityKeys) {
        if (body[key] !== undefined || !partial) {
            const value = body[key] || null;
            if (key.endsWith("_date")) {
                if (!validAvailabilityDate(value)) {
                    return { error: `Provide a valid ${key.replaceAll("_", " ")}.` };
                }
                fields[key] = value;
            } else {
                const normalizedTime = normalizeAvailabilityTime(value);
                if (value !== null && normalizedTime === null) {
                    return { error: `Provide a valid ${key.replaceAll("_", " ")}.` };
                }
                fields[key] = normalizedTime;
            }
        }
    }
    const availabilityStartDate = fields.availability_start_date ?? body.availability_start_date;
    const availabilityEndDate = fields.availability_end_date ?? body.availability_end_date;
    const availabilityStartTime = fields.availability_start_time ?? body.availability_start_time;
    const availabilityEndTime = fields.availability_end_time ?? body.availability_end_time;
    if (availabilityStartDate && availabilityEndDate && availabilityStartDate > availabilityEndDate) {
        return { error: "Availability end date cannot be before the start date." };
    }
    if (availabilityStartTime && availabilityEndTime && availabilityStartTime >= availabilityEndTime) {
        return { error: "Availability end time must be later than the start time." };
    }
    if (body.blocked_dates !== undefined || !partial) {
        const parsedBlocked = normalizeBlockedDates(body.blocked_dates, {
            listingStartDate: availabilityStartDate || null,
            listingEndDate: availabilityEndDate || null
        });
        if (parsedBlocked && parsedBlocked.error) {
            return { error: parsedBlocked.error };
        }
        fields.blocked_dates = Array.isArray(parsedBlocked) ? parsedBlocked : [];
    }
    if (body.latitude !== undefined || body.longitude !== undefined || !partial) {
        if (!validCoordinates(body.latitude, body.longitude)) {
            return { error: "Valid machinery latitude and longitude are required." };
        }
        fields.latitude = Number(body.latitude);
        fields.longitude = Number(body.longitude);
        if (!isWithinLocationRadius(fields.latitude, fields.longitude)) {
            return { error: `Machinery location must be within ${LOCATION_RADIUS_KM} km of Sullia, Karnataka.` };
        }
    }
    return { fields };
}

function enrichVerificationTelemetry(listing) {
    const slaMs = getTargetSlaMs();
    const verStatus = String(listing.verification_status || "approved").toLowerCase();
    const startedMs = listing.verification_started_at ? new Date(listing.verification_started_at).getTime() : null;
    const liveElapsed = (verStatus === "processing" && Number.isFinite(startedMs))
        ? Math.max(0, Date.now() - startedMs)
        : (listing.verification_duration_ms != null ? Number(listing.verification_duration_ms) : null);
    const over60s = verStatus === "processing" && liveElapsed != null && liveElapsed >= slaMs;
    const verificationReason = over60s
        ? VERIFICATION_MESSAGES.processing_slow
        : listing.verification_reason;
    return {
        ...listing,
        verification_elapsed_ms: liveElapsed,
        verification_over_60s: over60s,
        verification_reason: verificationReason
    };
}

async function findConfirmedOperatorConflicts(db, { machineryId, schedules = [], weeklySchedule = null, checkDates = [], fullReplacement = false }) {
    try {
        const bookedRes = await db.query(
            `SELECT id,
                    booking_date::TEXT AS booking_date,
                    COALESCE(booking_end_date, booking_date)::TEXT AS booking_end_date,
                    start_time::TEXT AS start_time,
                    end_time::TEXT AS end_time
             FROM bookings
             WHERE machinery_id = $1
               AND COALESCE(operator_selected, FALSE) = TRUE
               AND status = 'accepted'
               AND COALESCE(booking_end_date, booking_date) >= (NOW() AT TIME ZONE 'Asia/Kolkata')::DATE`,
            [machineryId]
        );
        const acceptedOpBookings = bookedRes.rows || [];
        if (!acceptedOpBookings.length) return null;

        const schedByDate = new Map((schedules || []).map(s => [s.available_date, s]));
        for (const booking of acceptedOpBookings) {
            const bStart = String(booking.booking_date).slice(0, 10);
            const bEnd = String(booking.booking_end_date || bStart).slice(0, 10);
            const bStartMin = parseTimeToMinutes(booking.start_time);
            const bEndMin = parseTimeToMinutes(booking.end_time);
            if (bStartMin === null || bEndMin === null) continue;

            if (fullReplacement && schedules && schedules.length > 0) {
                let cursor = bStart;
                while (cursor <= bEnd) {
                    const matched = schedByDate.get(cursor);
                    if (!matched) {
                        return `Cannot remove ${cursor} from available operator dates because confirmed booking #${booking.id} (${formatTime12h(booking.start_time)} – ${formatTime12h(booking.end_time)}) is already scheduled.`;
                    }
                    const nextDt = new Date(cursor + "T00:00:00Z");
                    nextDt.setUTCDate(nextDt.getUTCDate() + 1);
                    cursor = nextDt.toISOString().slice(0, 10);
                }
            }
            for (const s of schedules || []) {
                if (s.available_date < bStart || s.available_date > bEnd) continue;
                if (s.is_blocked) {
                    return `Cannot mark ${s.available_date} as unavailable/blocked because confirmed booking #${booking.id} (${formatTime12h(booking.start_time)} – ${formatTime12h(booking.end_time)}) is already scheduled. Please cancel or complete booking #${booking.id} first.`;
                }
                const sStartMin = parseTimeToMinutes(s.start_time);
                const sEndMin = parseTimeToMinutes(s.end_time);
                if (bStartMin < sStartMin || bEndMin > sEndMin) {
                    return `Cannot shrink operator working hours on ${s.available_date} below ${formatTime12h(booking.start_time)} – ${formatTime12h(booking.end_time)}: confirmed booking #${booking.id} already reserves this slot.`;
                }
                for (const brk of s.breaks || []) {
                    if (timesOverlap(bStartMin, bEndMin, parseTimeToMinutes(brk.start_time), parseTimeToMinutes(brk.end_time))) {
                        return `Cannot add a break overlapping ${formatTime12h(booking.start_time)} – ${formatTime12h(booking.end_time)} on ${s.available_date}: occupied by confirmed booking #${booking.id}.`;
                    }
                }
                for (const slot of s.blocked_slots || []) {
                    if (timesOverlap(bStartMin, bEndMin, parseTimeToMinutes(slot.start_time), parseTimeToMinutes(slot.end_time))) {
                        return `Cannot block ${formatTime12h(slot.start_time)} – ${formatTime12h(slot.end_time)} on ${s.available_date}: occupied by confirmed booking #${booking.id}.`;
                    }
                }
            }

            if (weeklySchedule) {
                for (const targetDate of checkDates) {
                    if (targetDate < bStart || targetDate > bEnd || schedByDate.has(targetDate)) continue;
                    const dayKey = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"][
                        new Date(Date.UTC(...targetDate.split("-").map((v, i) => i === 1 ? Number(v) - 1 : Number(v)))).getUTCDay()
                    ];
                    const rule = weeklySchedule[dayKey];
                    if (rule && !rule.enabled) {
                        return `Cannot set ${dayKey} (${targetDate}) as unavailable because confirmed booking #${booking.id} is already scheduled on that date.`;
                    }
                }
            }
        }
        return null;
    } catch (err) {
        if (["42P01", "42703"].includes(err?.code)) return null;
        throw err;
    }
}

async function findConfirmedMachineryBookingConflicts(db, { machineryId, blockedDates }) {
    if (!Array.isArray(blockedDates) || !blockedDates.length) return null;
    try {
        const res = await db.query(
            `SELECT id, booking_date::TEXT AS booking_date,
                    COALESCE(booking_end_date, booking_date)::TEXT AS booking_end_date
             FROM bookings
             WHERE machinery_id = $1
               AND status = 'accepted'`,
            [machineryId]
        );
        for (const booking of res.rows || []) {
            const conflict = checkBlockedDatesOverlap(
                blockedDates,
                booking.booking_date,
                booking.booking_end_date
            );
            if (conflict) {
                return `Cannot block ${conflict.date} because confirmed booking #${booking.id} (${booking.booking_date} to ${booking.booking_end_date}) already exists.`;
            }
        }
        return null;
    } catch (err) {
        if (["42P01", "42703"].includes(err?.code)) return null;
        throw err;
    }
}

function buildSanitizedDraftPayload(body = {}, user = {}) {
    const stepRaw = Number(body.draft_step ?? body.step ?? 1);
    const draftStep = Number.isInteger(stepRaw) && stepRaw >= 1 && stepRaw <= 6 ? stepRaw : 1;
    const rawName = typeof body.name === "string" && body.name.trim()
        ? body.name.trim().slice(0, 200)
        : "Untitled Machinery Draft";
    const rawType = typeof body.type === "string" && MACHINERY_CATEGORIES.includes(body.type.trim())
        ? body.type.trim()
        : "Other Machinery";
    const priceNum = Number(body.price);
    const safePrice = Number.isFinite(priceNum) && priceNum >= 0 ? Math.round(priceNum * 100) / 100 : 0;
    const priceUnit = PRICE_UNITS.includes(body.price_unit) ? body.price_unit : "day";
    const qtyRaw = Number(body.total_quantity ?? body.quantity ?? 1);
    const totalQty = Number.isInteger(qtyRaw) && qtyRaw >= 1 && qtyRaw <= 10000 ? qtyRaw : 1;

    const latRaw = Number(body.latitude);
    const lngRaw = Number(body.longitude);
    const hasCustomCoords = body.latitude != null && body.latitude !== "" &&
        body.longitude != null && body.longitude !== "" &&
        Number.isFinite(latRaw) && Number.isFinite(lngRaw);
    if (hasCustomCoords && !isWithinLocationRadius(latRaw, lngRaw)) {
        return { error: `Machinery location must be within ${LOCATION_RADIUS_KM} km of Sullia, Karnataka.` };
    }
    const safeLat = hasCustomCoords ? latRaw : (Number.isFinite(Number(user.selected_latitude)) ? Number(user.selected_latitude) : 12.561);
    const safeLng = hasCustomCoords ? lngRaw : (Number.isFinite(Number(user.selected_longitude)) ? Number(user.selected_longitude) : 75.387);
    const safeLoc = (typeof body.location === "string" && body.location.trim())
        ? body.location.trim().slice(0, 200)
        : (user.selected_location || "Sullia, Karnataka");

    const parsedSpecs = parseSpecifications(body.specifications);
    if (parsedSpecs.error) return parsedSpecs;

    const blockedParsed = normalizeBlockedDates(body.blocked_dates, {
        listingStartDate: validAvailabilityDate(body.availability_start_date) ? (body.availability_start_date || null) : null,
        listingEndDate: validAvailabilityDate(body.availability_end_date) ? (body.availability_end_date || null) : null
    });
    if (blockedParsed && blockedParsed.error) return blockedParsed;

    let weeklySched = null;
    if (body.operator_available === true && body.operator_weekly_schedule) {
        const w = validateAndNormalizeWeeklySchedule(body.operator_weekly_schedule);
        if (w.error) return w;
        weeklySched = w.weeklySchedule;
    }

    const uploadedImages = extractListingImages({
        image_url: validImageUrl(body.image_url) ? body.image_url : null,
        images: Array.isArray(body.images) ? body.images.filter(img => typeof img === "string" && validImageUrl(img)) : []
    });

    const secDepNum = body.security_deposit !== undefined && body.security_deposit !== null && body.security_deposit !== ""
        ? Number(body.security_deposit)
        : null;
    if (secDepNum !== null && (!Number.isFinite(secDepNum) || secDepNum < 0)) {
        return { error: "Security deposit must be a non-negative amount." };
    }

    const draftDataObj = {
        ...(body.draft_data && typeof body.draft_data === "object" ? body.draft_data : {}),
        name: typeof body.name === "string" ? body.name : "",
        type: typeof body.type === "string" ? body.type : "",
        brand: typeof body.brand === "string" ? body.brand : "",
        model: typeof body.model === "string" ? body.model : "",
        description: typeof body.description === "string" ? body.description : "",
        specifications: parsedSpecs.value || {},
        total_quantity: totalQty,
        price: body.price ?? "",
        price_unit: priceUnit,
        security_deposit: secDepNum,
        availability_start_date: validAvailabilityDate(body.availability_start_date) ? (body.availability_start_date || "") : "",
        availability_end_date: validAvailabilityDate(body.availability_end_date) ? (body.availability_end_date || "") : "",
        availability_start_time: normalizeAvailabilityTime(body.availability_start_time) || "",
        availability_end_time: normalizeAvailabilityTime(body.availability_end_time) || "",
        availability: body.availability !== false,
        blocked_dates: Array.isArray(blockedParsed) ? blockedParsed : [],
        operator_available: body.operator_available === true,
        operator_price: body.operator_price ?? "",
        operator_price_unit: PRICE_UNITS.includes(body.operator_price_unit) ? body.operator_price_unit : "day",
        operator_experience: typeof body.operator_experience === "string" ? body.operator_experience : "",
        operator_description: typeof body.operator_description === "string" ? body.operator_description : "",
        operator_weekly_schedule: weeklySched,
        operator_schedules: Array.isArray(body.operator_schedules) ? body.operator_schedules : [],
        delivery_available: body.delivery_available === true,
        delivery_price: body.delivery_price ?? "",
        delivery_max_distance_km: body.delivery_max_distance_km ?? "",
        delivery_service_area: typeof body.delivery_service_area === "string" ? body.delivery_service_area : "",
        pickup_location: typeof body.pickup_location === "string" ? body.pickup_location : "",
        pickup_instructions: typeof body.pickup_instructions === "string" ? body.pickup_instructions : "",
        delivery_instructions: typeof body.delivery_instructions === "string" ? body.delivery_instructions : "",
        location: typeof body.location === "string" ? body.location : "",
        latitude: hasCustomCoords ? latRaw : null,
        longitude: hasCustomCoords ? lngRaw : null,
        images: uploadedImages,
        image_url: uploadedImages[0] || null,
        draft_step: draftStep,
        saved_at: new Date().toISOString()
    };

    const opPriceNum = Number(body.operator_price);
    const delivPriceNum = Number(body.delivery_price);
    const delivDistNum = Number(body.delivery_max_distance_km);

    return {
        draftStep,
        name: rawName,
        type: rawType,
        brand: typeof body.brand === "string" ? (body.brand.trim().slice(0, 100) || null) : null,
        model: typeof body.model === "string" ? (body.model.trim().slice(0, 100) || null) : null,
        description: typeof body.description === "string" ? (body.description.trim().slice(0, 2000) || null) : null,
        price: safePrice,
        price_unit: priceUnit,
        security_deposit: secDepNum != null ? Math.round(secDepNum * 100) / 100 : null,
        total_quantity: totalQty,
        specifications: parsedSpecs.value || {},
        location: safeLoc,
        latitude: safeLat,
        longitude: safeLng,
        image_url: uploadedImages[0] || null,
        submitted_images: uploadedImages,
        availability_start_date: validAvailabilityDate(body.availability_start_date) ? (body.availability_start_date || null) : null,
        availability_end_date: validAvailabilityDate(body.availability_end_date) ? (body.availability_end_date || null) : null,
        availability_start_time: normalizeAvailabilityTime(body.availability_start_time) || null,
        availability_end_time: normalizeAvailabilityTime(body.availability_end_time) || null,
        blocked_dates: Array.isArray(blockedParsed) ? blockedParsed : [],
        operator_available: body.operator_available === true,
        operator_price: body.operator_available === true && Number.isFinite(opPriceNum) && opPriceNum > 0 ? Math.round(opPriceNum * 100) / 100 : null,
        operator_price_unit: body.operator_available === true ? (PRICE_UNITS.includes(body.operator_price_unit) ? body.operator_price_unit : "day") : null,
        operator_description: body.operator_available === true && typeof body.operator_description === "string" ? (body.operator_description.trim().slice(0, 1000) || null) : null,
        operator_experience: body.operator_available === true && typeof body.operator_experience === "string" ? (body.operator_experience.trim().slice(0, 200) || null) : null,
        operator_weekly_schedule: weeklySched,
        delivery_available: body.delivery_available === true,
        delivery_price: body.delivery_available === true && Number.isFinite(delivPriceNum) && delivPriceNum >= 0 ? Math.round(delivPriceNum * 100) / 100 : null,
        delivery_service_area: body.delivery_available === true && typeof body.delivery_service_area === "string" ? (body.delivery_service_area.trim().slice(0, 200) || null) : null,
        delivery_max_distance_km: body.delivery_available === true && Number.isFinite(delivDistNum) && delivDistNum > 0 && delivDistNum <= LOCATION_RADIUS_KM ? Math.round(delivDistNum * 100) / 100 : null,
        pickup_location: typeof body.pickup_location === "string" && body.pickup_location.trim() ? body.pickup_location.trim().slice(0, 200) : safeLoc,
        pickup_instructions: typeof body.pickup_instructions === "string" ? (body.pickup_instructions.trim().slice(0, 1000) || null) : null,
        delivery_instructions: typeof body.delivery_instructions === "string" ? (body.delivery_instructions.trim().slice(0, 1000) || null) : null,
        draft_data: draftDataObj
    };
}

async function syncOperatorSchedulesForMachinery(db, { machineryId, ownerId, schedules }) {
    await db.query(
        "DELETE FROM operator_schedules WHERE machinery_id = $1 AND owner_id = $2",
        [machineryId, ownerId]
    );
    if (!Array.isArray(schedules) || !schedules.length) {
        return [];
    }
    const upsertRes = await db.query(
        `INSERT INTO operator_schedules
            (machinery_id, owner_id, available_date, start_time, end_time,
             breaks, blocked_slots, is_blocked, block_reason, exception_type, updated_at)
         SELECT
             $1::INT,
             $2::INT,
             x.available_date,
             COALESCE(x.start_time, '08:00:00'::TIME),
             COALESCE(x.end_time, '18:00:00'::TIME),
             COALESCE(x.breaks, '[]'::JSONB),
             COALESCE(x.blocked_slots, '[]'::JSONB),
             COALESCE(x.is_blocked, FALSE),
             x.block_reason,
             COALESCE(NULLIF(x.exception_type, ''), CASE WHEN COALESCE(x.is_blocked, FALSE) THEN 'blocked' ELSE 'available' END),
             NOW()
         FROM jsonb_to_recordset($3::JSONB) AS x(
             available_date DATE,
             start_time TIME,
             end_time TIME,
             breaks JSONB,
             blocked_slots JSONB,
             is_blocked BOOLEAN,
             block_reason TEXT,
             exception_type VARCHAR(32)
         )
         RETURNING id, machinery_id, owner_id, available_date::TEXT AS available_date,
                   start_time::TEXT AS start_time, end_time::TEXT AS end_time,
                   breaks, blocked_slots, is_blocked, block_reason,
                   COALESCE(exception_type, CASE WHEN COALESCE(is_blocked, FALSE) THEN 'blocked' ELSE 'available' END) AS exception_type`,
        [machineryId, ownerId, JSON.stringify(schedules)]
    );
    return (upsertRes.rows || []).map(serializeScheduleRow);
}

router.get("/drafts", async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT id, owner_id, name, type, brand, model, description, price, price_unit,
                    security_deposit, total_quantity, available_quantity, booked_quantity,
                    specifications, location, latitude, longitude, image_url, submitted_images,
                    availability, availability_start_date::TEXT AS availability_start_date,
                    availability_end_date::TEXT AS availability_end_date,
                    availability_start_time::TEXT AS availability_start_time,
                    availability_end_time::TEXT AS availability_end_time,
                    COALESCE(blocked_dates, '[]'::JSONB) AS blocked_dates,
                    COALESCE(operator_available, FALSE) AS operator_available,
                    operator_price, operator_price_unit, operator_description, operator_experience,
                    operator_weekly_schedule,
                    COALESCE(delivery_available, FALSE) AS delivery_available,
                    delivery_price, delivery_service_area, delivery_max_distance_km,
                    COALESCE(pickup_location, location) AS pickup_location,
                    pickup_instructions, delivery_instructions,
                    COALESCE(listing_status, 'draft') AS listing_status,
                    COALESCE(draft_step, 1)::INT AS draft_step,
                    draft_data,
                    created_at, updated_at
             FROM machinery
             WHERE owner_id = $1
               AND listing_status = 'draft'
             ORDER BY COALESCE(updated_at, created_at) DESC, id DESC`,
            [req.user.id]
        );
        res.json({ drafts: result.rows || [] });
    } catch (error) {
        console.error("Failed to fetch machinery drafts:", error.message);
        res.status(500).json({ message: "Failed to load saved drafts." });
    }
});

async function handleSaveDraftRequest(req, res, explicitDraftId = null) {
    try {
        const userRes = await pool.query(
            "SELECT selected_location, selected_latitude, selected_longitude FROM users WHERE id = $1",
            [req.user.id]
        );
        const userLoc = userRes.rows[0] || {};
        const parsedDraft = buildSanitizedDraftPayload(req.body || {}, userLoc);
        if (parsedDraft.error) {
            return res.status(400).json({ message: parsedDraft.error });
        }
        const targetDraftId = explicitDraftId || (req.body?.id && /^\d+$/.test(String(req.body.id)) ? Number(req.body.id) : null);

        if (targetDraftId) {
            const upd = await pool.query(
                `UPDATE machinery
                 SET name = $1,
                     type = $2,
                     brand = $3,
                     model = $4,
                     description = $5,
                     price = $6,
                     price_unit = $7,
                     security_deposit = $8,
                     total_quantity = $9,
                     available_quantity = $9,
                     booked_quantity = 0,
                     specifications = $10::JSONB,
                     location = $11,
                     latitude = $12,
                     longitude = $13,
                     image_url = $14,
                     submitted_images = $15::JSONB,
                     availability = FALSE,
                     admin_active = FALSE,
                     availability_start_date = $16,
                     availability_end_date = $17,
                     availability_start_time = $18,
                     availability_end_time = $19,
                     blocked_dates = $20::JSONB,
                     operator_available = $21,
                     operator_price = $22,
                     operator_price_unit = $23,
                     operator_description = $24,
                     operator_experience = $25,
                     operator_weekly_schedule = $26::JSONB,
                     delivery_available = $27,
                     delivery_price = $28,
                     delivery_service_area = $29,
                     delivery_max_distance_km = $30,
                     pickup_location = $31,
                     pickup_instructions = $32,
                     delivery_instructions = $33,
                     listing_status = 'draft',
                     draft_step = $34,
                     draft_data = $35::JSONB,
                     updated_at = NOW()
                 WHERE id = $36 AND owner_id = $37 AND listing_status = 'draft'
                 RETURNING *, availability_start_date::TEXT AS availability_start_date, availability_end_date::TEXT AS availability_end_date`,
                [
                    parsedDraft.name,
                    parsedDraft.type,
                    parsedDraft.brand,
                    parsedDraft.model,
                    parsedDraft.description,
                    parsedDraft.price,
                    parsedDraft.price_unit,
                    parsedDraft.security_deposit,
                    parsedDraft.total_quantity,
                    JSON.stringify(parsedDraft.specifications),
                    parsedDraft.location,
                    parsedDraft.latitude,
                    parsedDraft.longitude,
                    parsedDraft.image_url,
                    JSON.stringify(parsedDraft.submitted_images),
                    parsedDraft.availability_start_date,
                    parsedDraft.availability_end_date,
                    parsedDraft.availability_start_time,
                    parsedDraft.availability_end_time,
                    JSON.stringify(parsedDraft.blocked_dates),
                    parsedDraft.operator_available,
                    parsedDraft.operator_price,
                    parsedDraft.operator_price_unit,
                    parsedDraft.operator_description,
                    parsedDraft.operator_experience,
                    parsedDraft.operator_weekly_schedule ? JSON.stringify(parsedDraft.operator_weekly_schedule) : null,
                    parsedDraft.delivery_available,
                    parsedDraft.delivery_price,
                    parsedDraft.delivery_service_area,
                    parsedDraft.delivery_max_distance_km,
                    parsedDraft.pickup_location,
                    parsedDraft.pickup_instructions,
                    parsedDraft.delivery_instructions,
                    parsedDraft.draftStep,
                    JSON.stringify(parsedDraft.draft_data),
                    targetDraftId,
                    req.user.id
                ]
            );
            if (!upd.rows.length) {
                return res.status(404).json({ message: "Saved draft not found." });
            }
            return res.json({ message: "Draft updated and saved to your account.", draft: upd.rows[0] });
        }

        const ins = await pool.query(
            `INSERT INTO machinery
                (owner_id, name, type, brand, model, description, price, price_unit,
                 security_deposit, total_quantity, available_quantity, booked_quantity,
                 specifications, location, latitude, longitude, image_url, submitted_images,
                 availability, admin_active, verification_status,
                 availability_start_date, availability_end_date, availability_start_time, availability_end_time,
                 blocked_dates, operator_available, operator_price, operator_price_unit,
                 operator_description, operator_experience, operator_weekly_schedule,
                 delivery_available, delivery_price, delivery_service_area, delivery_max_distance_km,
                 pickup_location, pickup_instructions, delivery_instructions,
                 listing_status, draft_step, draft_data, updated_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::JSONB,$14,$15,$16,$17,$18::JSONB,
                     FALSE,FALSE,'pending_review',$19,$20,$21,$22,$23::JSONB,$24,$25,$26,$27,$28,$29::JSONB,
                     $30,$31,$32,$33,$34,$35,$36,'draft',$37,$38::JSONB,NOW())
             RETURNING *, availability_start_date::TEXT AS availability_start_date, availability_end_date::TEXT AS availability_end_date`,
            [
                req.user.id,
                parsedDraft.name,
                parsedDraft.type,
                parsedDraft.brand,
                parsedDraft.model,
                parsedDraft.description,
                parsedDraft.price,
                parsedDraft.price_unit,
                parsedDraft.security_deposit,
                parsedDraft.total_quantity,
                parsedDraft.total_quantity,
                0,
                JSON.stringify(parsedDraft.specifications),
                parsedDraft.location,
                parsedDraft.latitude,
                parsedDraft.longitude,
                parsedDraft.image_url,
                JSON.stringify(parsedDraft.submitted_images),
                parsedDraft.availability_start_date,
                parsedDraft.availability_end_date,
                parsedDraft.availability_start_time,
                parsedDraft.availability_end_time,
                JSON.stringify(parsedDraft.blocked_dates),
                parsedDraft.operator_available,
                parsedDraft.operator_price,
                parsedDraft.operator_price_unit,
                parsedDraft.operator_description,
                parsedDraft.operator_experience,
                parsedDraft.operator_weekly_schedule ? JSON.stringify(parsedDraft.operator_weekly_schedule) : null,
                parsedDraft.delivery_available,
                parsedDraft.delivery_price,
                parsedDraft.delivery_service_area,
                parsedDraft.delivery_max_distance_km,
                parsedDraft.pickup_location,
                parsedDraft.pickup_instructions,
                parsedDraft.delivery_instructions,
                parsedDraft.draftStep,
                JSON.stringify(parsedDraft.draft_data)
            ]
        );
        return res.status(201).json({ message: "Draft saved to your account.", draft: ins.rows[0] });
    } catch (error) {
        console.error("Draft save failed:", error.message);
        res.status(500).json({ message: "Failed to save draft listing." });
    }
}

router.post("/drafts", (req, res) => handleSaveDraftRequest(req, res, null));
router.put("/:id/draft", (req, res) => {
    if (!/^\d+$/.test(req.params.id)) {
        return res.status(400).json({ message: "Invalid draft listing ID." });
    }
    return handleSaveDraftRequest(req, res, Number(req.params.id));
});

router.delete("/drafts/:id", async (req, res) => {
    if (!/^\d+$/.test(req.params.id)) {
        return res.status(400).json({ message: "Invalid draft listing ID." });
    }
    try {
        const del = await pool.query(
            `DELETE FROM machinery m
             WHERE m.id = $1
               AND m.owner_id = $2
               AND m.listing_status = 'draft'
               AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.machinery_id = m.id)
             RETURNING m.id`,
            [req.params.id, req.user.id]
        );
        if (!del.rows.length) {
            return res.status(404).json({ message: "Unpublished draft not found." });
        }
        res.json({ message: "Draft discarded successfully.", id: del.rows[0].id });
    } catch (error) {
        console.error("Draft discard failed:", error.message);
        res.status(500).json({ message: "Failed to discard draft." });
    }
});

router.get("/", async (req, res) => {
    try {
        await refreshOverdueProcessingStatuses(pool);
        const result = await pool.query(
            `SELECT m.id, m.owner_id, m.name, m.type, m.brand, m.model,
                    m.description, m.price, m.price_unit, m.specifications,
                    GREATEST(COALESCE(m.total_quantity, 1), 1)::INT AS total_quantity,
                    GREATEST(COALESCE(m.available_quantity, GREATEST(COALESCE(m.total_quantity, 1), 1)), 0)::INT AS available_quantity,
                    GREATEST(COALESCE(m.booked_quantity, 0), 0)::INT AS booked_quantity,
                    COALESCE(m.is_paused, FALSE) AS is_paused,
                    m.operator_weekly_schedule,
                    COALESCE(m.operator_available, FALSE) AS operator_available,
                    m.operator_price, m.operator_price_unit, m.operator_description,
                    m.operator_experience,
                    COALESCE(m.delivery_available, FALSE) AS delivery_available,
                    m.delivery_price, m.delivery_service_area, m.delivery_max_distance_km,
                    COALESCE(m.pickup_location, m.location) AS pickup_location,
                    m.delivery_instructions,
                    m.pickup_instructions,
                    m.security_deposit,
                    COALESCE(m.blocked_dates, '[]'::JSONB) AS blocked_dates,
                    COALESCE(m.listing_status, 'published') AS listing_status,
                    COALESCE(m.draft_step, 1)::INT AS draft_step,
                    m.draft_data,
                    m.updated_at,
                    m.location, m.latitude, m.longitude, m.image_url,
                    m.submitted_images, m.availability, m.admin_active, m.created_at,
                    m.verification_status, m.verification_confidence, m.verification_reason,
                    m.ai_detected_category, m.ai_raw_scores, m.verified_at,
                    m.admin_verification_note, m.correction_requested, m.correction_note,
                    m.verification_started_at, m.verification_completed_at,
                    m.verification_duration_ms, m.verification_attempts,
                    m.verification_last_error, m.verification_job_id,
                    m.availability_start_date::TEXT AS availability_start_date,
                    m.availability_end_date::TEXT AS availability_end_date,
                    m.availability_start_time::TEXT AS availability_start_time,
                    m.availability_end_time::TEXT AS availability_end_time,
                    COALESCE(os_stats.operator_schedules, '[]'::json) AS operator_schedules,
                    COALESCE(b_stats.total_bookings_count, 0) AS total_bookings_count,
                    COALESCE(b_stats.pending_bookings_count, 0) AS pending_bookings_count,
                    COALESCE(b_stats.accepted_bookings_count, 0) AS accepted_bookings_count,
                    COALESCE(b_stats.active_bookings, '[]'::json) AS active_bookings
             FROM machinery m
             LEFT JOIN (
                 SELECT os.machinery_id,
                        COALESCE(json_agg(json_build_object(
                            'id', os.id,
                            'available_date', os.available_date::TEXT,
                            'start_time', os.start_time::TEXT,
                            'end_time', os.end_time::TEXT,
                            'breaks', COALESCE(os.breaks, '[]'::jsonb),
                            'blocked_slots', COALESCE(os.blocked_slots, '[]'::jsonb),
                            'is_blocked', COALESCE(os.is_blocked, FALSE),
                            'block_reason', os.block_reason,
                            'exception_type', COALESCE(os.exception_type, CASE WHEN COALESCE(os.is_blocked, FALSE) THEN 'blocked' ELSE 'available' END)
                        ) ORDER BY os.available_date ASC), '[]'::json) AS operator_schedules
                 FROM operator_schedules os
                 GROUP BY os.machinery_id
             ) os_stats ON os_stats.machinery_id = m.id
             LEFT JOIN (
                 SELECT b.machinery_id,
                        COUNT(*)::INT AS total_bookings_count,
                        COUNT(*) FILTER (WHERE b.status = 'pending')::INT AS pending_bookings_count,
                        COUNT(*) FILTER (WHERE b.status = 'accepted')::INT AS accepted_bookings_count,
                        COALESCE(SUM(GREATEST(COALESCE(b.quantity, 1), 1)) FILTER (
                            WHERE b.status = 'accepted'
                              AND COALESCE(b.inventory_reserved, TRUE) = TRUE
                              AND COALESCE(b.inventory_restored, FALSE) = FALSE
                        ), 0)::INT AS active_booked_units,
                        COALESCE(json_agg(json_build_object(
                            'id', b.id,
                            'quantity', GREATEST(COALESCE(b.quantity, 1), 1),
                            'booking_date', b.booking_date::TEXT,
                            'booking_end_date', COALESCE(b.booking_end_date, b.booking_date)::TEXT,
                            'start_time', b.start_time::TEXT,
                            'end_time', b.end_time::TEXT,
                            'status', b.status,
                            'farmer_name', u.name,
                            'farmer_phone', u.phone,
                            'operator_selected', COALESCE(b.operator_selected, FALSE),
                            'operator_amount', COALESCE(b.operator_amount, 0),
                            'machinery_amount', COALESCE(b.machinery_amount, b.estimated_total),
                            'total_amount', COALESCE(b.total_amount, b.estimated_total),
                            'estimated_total', b.estimated_total,
                            'operator_schedule_snapshot', b.operator_schedule_snapshot,
                            'delivery_method', COALESCE(b.delivery_method, 'self_pickup'),
                            'delivery_address', b.delivery_address,
                            'delivery_charge_snapshot', COALESCE(b.delivery_charge_snapshot, 0),
                            'delivery_status', COALESCE(b.delivery_status, 'self_pickup')
                        ) ORDER BY b.booking_date, b.start_time) FILTER (WHERE b.status IN ('pending', 'accepted')), '[]'::json) AS active_bookings
                 FROM bookings b
                 JOIN users u ON u.id = b.farmer_id
                 GROUP BY b.machinery_id
             ) b_stats ON b_stats.machinery_id = m.id
             WHERE m.owner_id = $1
             ORDER BY m.created_at DESC`,
            [req.user.id]
        );
        const enriched = result.rows.map(listing => {
            const acceptedBookings = (listing.active_bookings || []).filter(b => b.status === "accepted");
            const availabilityInfo = calculateListingAvailability(listing, acceptedBookings);
            return enrichVerificationTelemetry({
                ...listing,
                ...availabilityInfo
            });
        });
        console.info("Owner machinery listings loaded:", {
            ownerId: req.user.id,
            totalListings: enriched.length,
            availableListings: enriched.filter(l => l.status === "active").length,
            expiredListings: enriched.filter(l => l.status === "expired").length,
            fullyBookedListings: enriched.filter(l => l.status === "fully_booked").length,
            draftListings: enriched.filter(l => l.status === "draft").length
        });
        res.json(enriched);
    } catch (error) {
        console.error("Owner listing fetch failed:", error.message);
        res.status(500).json({ message: "Failed to fetch your listings" });
    }
});

router.get("/operator-schedule/overview", async (req, res) => {
    try {
        const [listingsRes, schedulesRes, bookingsRes] = await Promise.all([
            pool.query(
                `SELECT id, owner_id, name, type, location, availability,
                        COALESCE(is_paused, FALSE) AS is_paused,
                        GREATEST(COALESCE(total_quantity, 1), 1)::INT AS total_quantity,
                        COALESCE(operator_available, FALSE) AS operator_available,
                        operator_price, operator_price_unit, operator_description, operator_experience,
                        operator_weekly_schedule,
                        availability_start_date::TEXT AS availability_start_date,
                        availability_end_date::TEXT AS availability_end_date,
                        availability_start_time::TEXT AS availability_start_time,
                        availability_end_time::TEXT AS availability_end_time
                 FROM machinery
                 WHERE owner_id = $1
                   AND COALESCE(operator_available, FALSE) = TRUE
                 ORDER BY created_at DESC`,
                [req.user.id]
            ),
            pool.query(
                `SELECT id, machinery_id, owner_id,
                        available_date::TEXT AS available_date,
                        start_time::TEXT AS start_time,
                        end_time::TEXT AS end_time,
                        breaks, blocked_slots, is_blocked, block_reason,
                        COALESCE(exception_type, CASE WHEN COALESCE(is_blocked, FALSE) THEN 'blocked' ELSE 'available' END) AS exception_type
                 FROM operator_schedules
                 WHERE owner_id = $1
                 ORDER BY available_date ASC`,
                [req.user.id]
            ),
            pool.query(
                `SELECT b.id, b.machinery_id, m.name AS machinery_name, m.type AS machinery_type,
                        b.booking_date::TEXT AS booking_date,
                        COALESCE(b.booking_end_date, b.booking_date)::TEXT AS booking_end_date,
                        b.start_time::TEXT AS start_time,
                        b.end_time::TEXT AS end_time,
                        b.status,
                        COALESCE(b.operator_selected, FALSE) AS operator_selected,
                        COALESCE(b.operator_amount, 0)::NUMERIC AS operator_amount,
                        COALESCE(b.machinery_amount, b.estimated_total)::NUMERIC AS machinery_amount,
                        COALESCE(b.total_amount, b.estimated_total)::NUMERIC AS total_amount,
                        b.operator_schedule_snapshot,
                        u.name AS farmer_name, u.phone AS farmer_phone
                 FROM bookings b
                 JOIN machinery m ON m.id = b.machinery_id
                 JOIN users u ON u.id = b.farmer_id
                 WHERE m.owner_id = $1
                   AND COALESCE(b.operator_selected, FALSE) = TRUE
                   AND b.status IN ('pending', 'accepted')
                 ORDER BY b.booking_date ASC, b.start_time ASC`,
                [req.user.id]
            )
        ]);
        res.json({
            listings: listingsRes.rows,
            schedules: (schedulesRes.rows || []).map(serializeScheduleRow),
            operator_bookings: bookingsRes.rows
        });
    } catch (error) {
        console.error("Operator schedule overview failed:", error.message);
        res.status(500).json({ message: "Failed to load operator schedule overview." });
    }
});

router.get("/:id/operator-schedule", async (req, res) => {
    if (!/^\d+$/.test(req.params.id)) {
        return res.status(400).json({ message: "Invalid machinery listing ID." });
    }
    try {
        const listingRes = await pool.query(
            `SELECT id, owner_id, name, type,
                    GREATEST(COALESCE(total_quantity, 1), 1)::INT AS total_quantity,
                    COALESCE(is_paused, FALSE) AS is_paused,
                    COALESCE(operator_available, FALSE) AS operator_available,
                    operator_price, operator_price_unit, operator_description, operator_experience,
                    operator_weekly_schedule,
                    availability_start_date::TEXT AS availability_start_date,
                    availability_end_date::TEXT AS availability_end_date,
                    availability_start_time::TEXT AS availability_start_time,
                    availability_end_time::TEXT AS availability_end_time
             FROM machinery
             WHERE id = $1 AND owner_id = $2`,
            [req.params.id, req.user.id]
        );
        if (!listingRes.rows.length) {
            return res.status(404).json({ message: "Machinery listing not found." });
        }
        const [scheduleRes, bookingRes] = await Promise.all([
            pool.query(
                `SELECT id, machinery_id, owner_id,
                        available_date::TEXT AS available_date,
                        start_time::TEXT AS start_time,
                        end_time::TEXT AS end_time,
                        breaks, blocked_slots, is_blocked, block_reason,
                        COALESCE(exception_type, CASE WHEN COALESCE(is_blocked, FALSE) THEN 'blocked' ELSE 'available' END) AS exception_type
                 FROM operator_schedules
                 WHERE machinery_id = $1 AND owner_id = $2
                 ORDER BY available_date ASC`,
                [req.params.id, req.user.id]
            ),
            pool.query(
                `SELECT b.id, b.booking_date::TEXT AS booking_date,
                        COALESCE(b.booking_end_date, b.booking_date)::TEXT AS booking_end_date,
                        b.start_time::TEXT AS start_time, b.end_time::TEXT AS end_time,
                        b.status, COALESCE(b.operator_selected, FALSE) AS operator_selected,
                        GREATEST(COALESCE(b.quantity, 1), 1)::INT AS quantity,
                        COALESCE(b.operator_amount, 0)::NUMERIC AS operator_amount,
                        COALESCE(b.total_amount, b.estimated_total)::NUMERIC AS total_amount,
                        b.operator_schedule_snapshot,
                        u.name AS farmer_name, u.phone AS farmer_phone
                 FROM bookings b
                 JOIN users u ON u.id = b.farmer_id
                 WHERE b.machinery_id = $1
                   AND COALESCE(b.operator_selected, FALSE) = TRUE
                   AND b.status IN ('pending', 'accepted')
                 ORDER BY b.booking_date ASC, b.start_time ASC`,
                [req.params.id]
            )
        ]);
        res.json({
            machinery: listingRes.rows[0],
            schedules: (scheduleRes.rows || []).map(serializeScheduleRow),
            operator_bookings: bookingRes.rows
        });
    } catch (error) {
        console.error("Failed to fetch operator schedule:", error.message);
        res.status(500).json({ message: "Failed to load operator schedule." });
    }
});

router.put("/:id/operator-schedule", async (req, res) => {
    if (!/^\d+$/.test(req.params.id)) {
        return res.status(400).json({ message: "Invalid machinery listing ID." });
    }
    try {
        const listingRes = await pool.query(
            `SELECT id, owner_id, name,
                    COALESCE(operator_available, FALSE) AS operator_available,
                    operator_price, operator_price_unit,
                    operator_weekly_schedule,
                    availability_start_date::TEXT AS availability_start_date,
                    availability_end_date::TEXT AS availability_end_date
             FROM machinery
             WHERE id = $1 AND owner_id = $2`,
            [req.params.id, req.user.id]
        );
        if (!listingRes.rows.length) {
            return res.status(404).json({ message: "Machinery listing not found." });
        }
        const listing = listingRes.rows[0];
        const rawSchedules = req.body?.schedules !== undefined
            ? req.body.schedules
            : req.body?.operator_schedules;
        const rawAvailableDates = req.body?.operator_available_dates;
        const hasWeeklyUpdate = req.body?.operator_weekly_schedule !== undefined;
        let normalizedWeekly;
        if (hasWeeklyUpdate) {
            const weeklyCheck = validateAndNormalizeWeeklySchedule(req.body.operator_weekly_schedule);
            if (weeklyCheck.error) {
                return res.status(weeklyCheck.statusCode || 400).json({ message: weeklyCheck.error });
            }
            normalizedWeekly = weeklyCheck.weeklySchedule;
        }
        const scheduleCheck = rawSchedules === undefined && rawAvailableDates !== undefined
            ? buildSchedulesFromAvailableDates(rawAvailableDates, {
                listingStartDate: listing.availability_start_date,
                listingEndDate: listing.availability_end_date
            })
            : validateAndNormalizeOperatorSchedules(rawSchedules ?? [], {
                listingStartDate: listing.availability_start_date,
                listingEndDate: listing.availability_end_date
            });
        if (scheduleCheck.error) {
            return res.status(scheduleCheck.statusCode || 400).json({ message: scheduleCheck.error });
        }

        const hasExplicitSchedulePayload = rawSchedules !== undefined || rawAvailableDates !== undefined;
        const conflictMsg = await findConfirmedOperatorConflicts(pool, {
            machineryId: Number(listing.id),
            schedules: scheduleCheck.schedules || [],
            weeklySchedule: hasWeeklyUpdate ? normalizedWeekly : parseWeeklyScheduleObject(listing.operator_weekly_schedule),
            checkDates: [],
            fullReplacement: hasExplicitSchedulePayload
        });
        if (conflictMsg) {
            return res.status(409).json({ message: conflictMsg, code: "CONFIRMED_BOOKING_PROTECTED" });
        }

        let updatedWeeklySchedule = listing.operator_weekly_schedule || null;
        if (hasWeeklyUpdate) {
            const weeklySaveRes = await pool.query(
                `UPDATE machinery
                 SET operator_weekly_schedule = $1::JSONB
                 WHERE id = $2 AND owner_id = $3
                 RETURNING operator_weekly_schedule`,
                [normalizedWeekly ? JSON.stringify(normalizedWeekly) : null, listing.id, req.user.id]
            );
            updatedWeeklySchedule = weeklySaveRes.rows[0]
                ? weeklySaveRes.rows[0].operator_weekly_schedule
                : normalizedWeekly;
        }

        const saved = hasExplicitSchedulePayload
            ? await syncOperatorSchedulesForMachinery(pool, {
                machineryId: Number(listing.id),
                ownerId: Number(req.user.id),
                schedules: scheduleCheck.schedules || []
            })
            : undefined;
        const confirmedRes = await pool.query(
            `SELECT COUNT(*)::INT AS count
             FROM bookings
             WHERE machinery_id = $1
               AND COALESCE(operator_selected, FALSE) = TRUE
               AND status = 'accepted'`,
            [listing.id]
        );
        res.json({
            message: "Operator availability schedule updated. Existing confirmed bookings remain unchanged.",
            machinery_id: Number(listing.id),
            operator_weekly_schedule: updatedWeeklySchedule,
            ...(saved !== undefined ? { schedules: saved } : {}),
            confirmed_bookings_count: Number(confirmedRes.rows[0]?.count || 0)
        });
    } catch (error) {
        console.error("Failed to update operator schedule:", error.message);
        res.status(500).json({ message: "Failed to update operator schedule." });
    }
});

router.post("/:id/operator-schedule/block", async (req, res) => {
    if (!/^\d+$/.test(req.params.id)) {
        return res.status(400).json({ message: "Invalid machinery listing ID." });
    }
    try {
        const listingRes = await pool.query(
            `SELECT id, owner_id,
                    COALESCE(operator_available, FALSE) AS operator_available,
                    availability_start_date::TEXT AS availability_start_date,
                    availability_end_date::TEXT AS availability_end_date,
                    availability_start_time::TEXT AS availability_start_time,
                    availability_end_time::TEXT AS availability_end_time
             FROM machinery
             WHERE id = $1 AND owner_id = $2`,
            [req.params.id, req.user.id]
        );
        if (!listingRes.rows.length) {
            return res.status(404).json({ message: "Machinery listing not found." });
        }
        const listing = listingRes.rows[0];
        const dateStr = normalizeDateString(req.body?.date || req.body?.available_date);
        if (!dateStr) {
            return res.status(400).json({ message: "Provide a valid YYYY-MM-DD date to block." });
        }
        if (
            (listing.availability_start_date && dateStr < listing.availability_start_date) ||
            (listing.availability_end_date && dateStr > listing.availability_end_date)
        ) {
            return res.status(400).json({
                message: `Blocked date ${dateStr} must stay within machinery listing dates (${listing.availability_start_date || "..."} to ${listing.availability_end_date || "..."}).`
            });
        }

        const existingSchedRes = await pool.query(
            `SELECT id, machinery_id, owner_id, available_date::TEXT AS available_date,
                    start_time::TEXT AS start_time, end_time::TEXT AS end_time,
                    breaks, blocked_slots, is_blocked, block_reason
             FROM operator_schedules
             WHERE machinery_id = $1 AND available_date = $2::DATE`,
            [listing.id, dateStr]
        );
        const existingSched = existingSchedRes.rows[0] ? serializeScheduleRow(existingSchedRes.rows[0]) : null;
        const baseStart = normalizeTimeHHMM(
            existingSched?.start_time || listing.availability_start_time,
            "08:00"
        );
        const baseEnd = normalizeTimeHHMM(
            existingSched?.end_time || listing.availability_end_time,
            "18:00"
        );
        const blockReason = String(req.body?.block_reason || req.body?.reason || "Blocked by owner")
            .trim()
            .slice(0, 250) || "Blocked by owner";
        const rawExType = String(req.body?.exception_type || req.body?.exceptionType || "").trim().toLowerCase();
        const exceptionType = EXCEPTION_TYPES.includes(rawExType)
            ? rawExType
            : (/holiday|festival/i.test(blockReason) ? "holiday" : (/personal/i.test(blockReason) ? "personal_work" : "blocked"));

        const slotStart = normalizeTimeHHMM(req.body?.block_start_time || req.body?.start_time);
        const slotEnd = normalizeTimeHHMM(req.body?.block_end_time || req.body?.end_time);
        const blockFullDay = req.body?.is_blocked !== false && (!slotStart || !slotEnd);

        let nextBlockedSlots = Array.isArray(existingSched?.blocked_slots) ? [...existingSched.blocked_slots] : [];
        let nextIsBlocked = existingSched ? Boolean(existingSched.is_blocked) : false;
        let nextBlockReason = existingSched?.block_reason || null;

        if (!blockFullDay && slotStart && slotEnd) {
            if (parseTimeToMinutes(slotEnd) <= parseTimeToMinutes(slotStart)) {
                return res.status(400).json({ message: "Blocked time slot end must be later than start." });
            }
            nextBlockedSlots.push({
                start_time: slotStart,
                end_time: slotEnd,
                reason: blockReason
            });
        } else {
            nextIsBlocked = true;
            nextBlockReason = blockReason;
        }

        const blockConflictMsg = await findConfirmedOperatorConflicts(pool, {
            machineryId: listing.id,
            schedules: [{
                available_date: dateStr,
                start_time: baseStart,
                end_time: baseEnd,
                breaks: existingSched?.breaks || [],
                blocked_slots: nextBlockedSlots,
                is_blocked: nextIsBlocked
            }]
        });
        if (blockConflictMsg) {
            return res.status(409).json({ message: blockConflictMsg, code: "CONFIRMED_BOOKING_PROTECTED" });
        }

        const upsertRes = await pool.query(
            `INSERT INTO operator_schedules
                (machinery_id, owner_id, available_date, start_time, end_time,
                 breaks, blocked_slots, is_blocked, block_reason, exception_type, updated_at)
             VALUES ($1, $2, $3::DATE, $4::TIME, $5::TIME,
                     $6::JSONB, $7::JSONB, $8::BOOLEAN, $9::TEXT, $10::VARCHAR, NOW())
             ON CONFLICT (machinery_id, available_date) DO UPDATE
             SET blocked_slots = EXCLUDED.blocked_slots,
                 is_blocked = EXCLUDED.is_blocked,
                 block_reason = EXCLUDED.block_reason,
                 exception_type = EXCLUDED.exception_type,
                 updated_at = NOW()
             RETURNING id, machinery_id, owner_id, available_date::TEXT AS available_date,
                       start_time::TEXT AS start_time, end_time::TEXT AS end_time,
                       breaks, blocked_slots, is_blocked, block_reason, exception_type`,
            [
                listing.id,
                req.user.id,
                dateStr,
                baseStart,
                baseEnd,
                JSON.stringify(existingSched?.breaks || []),
                JSON.stringify(nextBlockedSlots),
                nextIsBlocked,
                nextBlockReason,
                nextIsBlocked ? exceptionType : "available"
            ]
        );
        res.json({
            message: blockFullDay
                ? `Operator marked unavailable on ${dateStr}.`
                : `Operator time slot ${slotStart}-${slotEnd} blocked on ${dateStr}.`,
            schedule: serializeScheduleRow(upsertRes.rows[0])
        });
    } catch (error) {
        console.error("Failed to block operator schedule:", error.message);
        res.status(500).json({ message: "Failed to block operator availability." });
    }
});

router.delete("/:id/operator-schedule/block/:date", async (req, res) => {
    if (!/^\d+$/.test(req.params.id)) {
        return res.status(400).json({ message: "Invalid machinery listing ID." });
    }
    const dateStr = normalizeDateString(req.params.date);
    if (!dateStr) {
        return res.status(400).json({ message: "Invalid YYYY-MM-DD schedule date." });
    }
    try {
        const slotStart = normalizeTimeHHMM(req.query?.start_time);
        const slotEnd = normalizeTimeHHMM(req.query?.end_time);
        if (slotStart && slotEnd) {
            const existingRes = await pool.query(
                `SELECT id, machinery_id, owner_id, available_date::TEXT AS available_date,
                        start_time::TEXT AS start_time, end_time::TEXT AS end_time,
                        breaks, blocked_slots, is_blocked, block_reason
                 FROM operator_schedules
                 WHERE machinery_id = $1 AND owner_id = $2 AND available_date = $3::DATE`,
                [req.params.id, req.user.id, dateStr]
            );
            if (!existingRes.rows.length) {
                return res.status(404).json({ message: "Operator schedule entry not found." });
            }
            const existingSched = serializeScheduleRow(existingRes.rows[0]);
            const remainingSlots = (existingSched.blocked_slots || []).filter(
                s => !(s.start_time === slotStart && s.end_time === slotEnd)
            );
            const updatedRes = await pool.query(
                `UPDATE operator_schedules
                 SET blocked_slots = $1::JSONB,
                     updated_at = NOW()
                 WHERE machinery_id = $2 AND owner_id = $3 AND available_date = $4::DATE
                 RETURNING id, machinery_id, owner_id, available_date::TEXT AS available_date,
                           start_time::TEXT AS start_time, end_time::TEXT AS end_time,
                           breaks, blocked_slots, is_blocked, block_reason`,
                [JSON.stringify(remainingSlots), req.params.id, req.user.id, dateStr]
            );
            return res.json({
                message: `Blocked slot ${slotStart}-${slotEnd} removed on ${dateStr}.`,
                schedule: serializeScheduleRow(updatedRes.rows[0])
            });
        }

        const updatedRes = await pool.query(
            `UPDATE operator_schedules
             SET is_blocked = FALSE,
                 block_reason = NULL,
                 blocked_slots = '[]'::JSONB,
                 updated_at = NOW()
             WHERE machinery_id = $1 AND owner_id = $2 AND available_date = $3::DATE
             RETURNING id, machinery_id, owner_id, available_date::TEXT AS available_date,
                       start_time::TEXT AS start_time, end_time::TEXT AS end_time,
                       breaks, blocked_slots, is_blocked, block_reason`,
            [req.params.id, req.user.id, dateStr]
        );
        if (!updatedRes.rows.length) {
            return res.status(404).json({ message: "Operator schedule entry not found for that date." });
        }
        res.json({
            message: `Operator availability restored on ${dateStr}.`,
            schedule: serializeScheduleRow(updatedRes.rows[0])
        });
    } catch (error) {
        console.error("Failed to unblock operator schedule:", error.message);
        res.status(500).json({ message: "Failed to restore operator availability." });
    }
});

router.get("/:id/verification-status", async (req, res) => {
    if (!/^\d+$/.test(req.params.id)) {
        return res.status(400).json({ message: "Invalid machinery listing ID." });
    }
    try {
        await refreshOverdueProcessingStatuses(pool);
        const result = await pool.query(
            `SELECT m.id, m.owner_id, m.name, m.type, m.image_url, m.availability, m.admin_active,
                    m.verification_status, m.verification_confidence, m.verification_reason,
                    m.ai_detected_category, m.ai_raw_scores, m.verified_at,
                    m.admin_verification_note, m.correction_requested, m.correction_note,
                    m.verification_started_at, m.verification_completed_at,
                    m.verification_duration_ms, m.verification_attempts,
                    m.verification_last_error, m.verification_job_id,
                    j.status AS job_status, j.attempts AS job_attempts, j.max_attempts AS job_max_attempts,
                    j.started_at AS job_started_at, j.completed_at AS job_completed_at,
                    j.duration_ms AS job_duration_ms, j.last_error AS job_last_error
             FROM machinery m
             LEFT JOIN ai_verification_jobs j ON j.id = m.verification_job_id
             WHERE m.id = $1 AND m.owner_id = $2`,
            [req.params.id, req.user.id]
        );
        if (!result.rows.length) {
            return res.status(404).json({ message: "Machinery listing not found." });
        }
        const row = enrichVerificationTelemetry(result.rows[0]);
        res.json({
            machinery_id: row.id,
            name: row.name,
            type: row.type,
            verification_status: row.verification_status,
            admin_active: row.admin_active,
            availability: row.availability,
            verification_confidence: row.verification_confidence,
            verification_reason: row.verification_reason,
            ai_detected_category: row.ai_detected_category,
            ai_raw_scores: row.ai_raw_scores,
            verified_at: row.verified_at,
            admin_verification_note: row.admin_verification_note,
            correction_requested: row.correction_requested,
            correction_note: row.correction_note,
            verification_started_at: row.verification_started_at,
            verification_completed_at: row.verification_completed_at,
            verification_duration_ms: row.verification_duration_ms,
            verification_elapsed_ms: row.verification_elapsed_ms,
            verification_over_60s: row.verification_over_60s,
            verification_attempts: row.verification_attempts,
            verification_last_error: row.verification_last_error,
            verification_job_id: row.verification_job_id,
            target_sla_ms: getTargetSlaMs(),
            job: row.verification_job_id ? {
                id: row.verification_job_id,
                status: row.job_status,
                attempts: row.job_attempts,
                max_attempts: row.job_max_attempts,
                started_at: row.job_started_at,
                completed_at: row.job_completed_at,
                duration_ms: row.job_duration_ms,
                last_error: row.job_last_error
            } : null
        });
    } catch (error) {
        console.error("Verification status check failed:", error.message);
        res.status(500).json({ message: "Failed to check verification status." });
    }
});

router.post("/:id/reverify", async (req, res) => {
    if (!/^\d+$/.test(req.params.id)) {
        return res.status(400).json({ message: "Invalid machinery listing ID." });
    }
    try {
        const existingRes = await pool.query(
            `SELECT id, owner_id, name, type, brand, model, description, image_url, submitted_images,
                    availability, verification_status
             FROM machinery
             WHERE id = $1 AND owner_id = $2`,
            [req.params.id, req.user.id]
        );
        if (!existingRes.rows.length) {
            return res.status(404).json({ message: "Machinery listing not found." });
        }
        const existing = existingRes.rows[0];
        if (existing.verification_status === "processing") {
            return res.status(202).json({
                message: VERIFICATION_MESSAGES.processing,
                verification_status: "processing",
                deduplicated: true
            });
        }
        const uploadedImages = extractListingImages({
            image_url: existing.image_url,
            images: Array.isArray(existing.submitted_images) ? existing.submitted_images : []
        });
        if (!uploadedImages.length) {
            return res.status(400).json({
                message: VERIFICATION_MESSAGES.missing_image,
                verification_status: "rejected"
            });
        }
        const enqueueRes = await enqueueVerificationJob(pool, {
            machineryId: existing.id,
            ownerId: req.user.id,
            force: true,
            listingPayload: {
                name: existing.name,
                type: existing.type,
                brand: existing.brand || "",
                model: existing.model || "",
                description: existing.description || "",
                image_url: uploadedImages[0],
                images: uploadedImages,
                requested_availability: existing.verification_status === "rejected" ? true : (existing.availability ?? true)
            }
        });
        res.status(202).json({
            message: VERIFICATION_MESSAGES.processing,
            verification_status: "processing",
            deduplicated: Boolean(enqueueRes.deduplicated),
            job_id: enqueueRes.job?.id || null
        });
    } catch (error) {
        console.error("Owner re-verification trigger failed:", error.message);
        res.status(500).json({ message: "Failed to queue listing for AI re-verification." });
    }
});

router.post("/", async (req, res) => {
    const parsed = validateListing(req.body);
    if (parsed.error) return res.status(400).json({ message: parsed.error });
    const listing = parsed.fields;

    let normalizedOperatorSchedules = [];
    if (listing.operator_available && (req.body?.operator_schedules !== undefined || req.body?.operator_available_dates !== undefined)) {
        const scheduleValidation = req.body?.operator_schedules !== undefined
            ? validateAndNormalizeOperatorSchedules(req.body.operator_schedules, {
                listingStartDate: listing.availability_start_date,
                listingEndDate: listing.availability_end_date
            })
            : buildSchedulesFromAvailableDates(req.body.operator_available_dates, {
                listingStartDate: listing.availability_start_date,
                listingEndDate: listing.availability_end_date
            });
        if (scheduleValidation.error) {
            return res.status(scheduleValidation.statusCode || 400).json({ message: scheduleValidation.error });
        }
        normalizedOperatorSchedules = scheduleValidation.schedules || [];
    }

    const uploadedImages = extractListingImages({
        image_url: listing.image_url,
        images: listing.images || req.body?.images
    });
    if (!uploadedImages.length) {
        return res.status(400).json({
            message: VERIFICATION_MESSAGES.missing_image,
            verification_status: "rejected"
        });
    }

    try {
        const requestedAvailability = listing.availability ?? true;
        const primaryImage = listing.image_url ?? uploadedImages[0] ?? null;

        const result = await pool.query(
            `INSERT INTO machinery
                (owner_id, name, type, brand, model, description, price,
                 price_unit, specifications, location, latitude, longitude,
                 image_url, submitted_images, availability, availability_start_date, availability_end_date,
                 availability_start_time, availability_end_time,
                 admin_active, verification_status, verification_confidence,
                 verification_reason, ai_detected_category, ai_raw_scores,
                 verified_at, verification_started_at,
                 operator_available, operator_price, operator_price_unit, operator_description, operator_experience,
                 delivery_available, delivery_price, delivery_service_area, delivery_max_distance_km, pickup_location, delivery_instructions,
                 total_quantity, available_quantity, booked_quantity, is_paused, operator_weekly_schedule,
                 security_deposit, blocked_dates, pickup_instructions, listing_status, draft_step, draft_data)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::JSONB,$10,$11,$12,$13,$14::JSONB,$15,$16,$17,$18,$19,
                     $20,$21,$22,$23,$24,$25::JSONB,$26,NOW(),$27,$28,$29,$30,$31,
                     $32,$33,$34,$35,$36,$37,
                     $38,$39,$40,$41,$42::JSONB,
                     $43,$44::JSONB,$45,$46,$47,$48::JSONB)
             RETURNING *,
                 availability_start_date::TEXT AS availability_start_date,
                 availability_end_date::TEXT AS availability_end_date,
                 availability_start_time::TEXT AS availability_start_time,
                 availability_end_time::TEXT AS availability_end_time`,
            [
                req.user.id,
                listing.name,
                listing.type,
                listing.brand ?? null,
                listing.model ?? null,
                listing.description ?? null,
                listing.price,
                listing.price_unit,
                JSON.stringify(listing.specifications),
                listing.location,
                listing.latitude,
                listing.longitude,
                primaryImage,
                JSON.stringify(uploadedImages),
                requestedAvailability,
                listing.availability_start_date,
                listing.availability_end_date,
                listing.availability_start_time,
                listing.availability_end_time,
                false,
                "processing",
                null,
                VERIFICATION_MESSAGES.processing,
                "Processing",
                JSON.stringify({ queued: true, images_count: uploadedImages.length }),
                null,
                Boolean(listing.operator_available),
                listing.operator_available ? listing.operator_price : null,
                listing.operator_available ? (listing.operator_price_unit || "day") : null,
                listing.operator_available ? (listing.operator_description ?? null) : null,
                listing.operator_available ? (listing.operator_experience ?? null) : null,
                Boolean(listing.delivery_available),
                listing.delivery_available ? listing.delivery_price : null,
                listing.delivery_available ? (listing.delivery_service_area ?? null) : null,
                listing.delivery_available ? (listing.delivery_max_distance_km ?? null) : null,
                listing.pickup_location || listing.location,
                listing.delivery_instructions ?? null,
                listing.total_quantity ?? 1,
                listing.total_quantity ?? 1,
                0,
                Boolean(listing.is_paused),
                listing.operator_available && listing.operator_weekly_schedule
                    ? JSON.stringify(listing.operator_weekly_schedule)
                    : null,
                listing.security_deposit ?? null,
                JSON.stringify(listing.blocked_dates || []),
                listing.pickup_instructions ?? null,
                "published",
                6,
                null
            ]
        );
        const inserted = result.rows[0];
        let savedSchedules = [];
        if (listing.operator_available && normalizedOperatorSchedules.length > 0) {
            savedSchedules = await syncOperatorSchedulesForMachinery(pool, {
                machineryId: inserted.id,
                ownerId: req.user.id,
                schedules: normalizedOperatorSchedules
            });
        }

        const enqueueRes = await enqueueVerificationJob(pool, {
            machineryId: inserted.id,
            ownerId: req.user.id,
            listingPayload: {
                name: inserted.name,
                type: inserted.type,
                brand: inserted.brand || "",
                model: inserted.model || "",
                description: inserted.description || "",
                image_url: primaryImage,
                images: uploadedImages,
                requested_availability: requestedAvailability
            }
        });

        const responseMachinery = enrichVerificationTelemetry({
            ...inserted,
            operator_schedules: savedSchedules,
            verification_status: "processing",
            admin_active: false,
            verification_job_id: enqueueRes.job?.id || inserted.verification_job_id || null,
            verification_started_at: enqueueRes.job?.started_at || inserted.verification_started_at || new Date().toISOString()
        });

        res.status(202).json({
            message: VERIFICATION_MESSAGES.processing,
            verification_status: "processing",
            verification: {
                status: "processing",
                job_id: enqueueRes.job?.id || null,
                deduplicated: Boolean(enqueueRes.deduplicated),
                target_sla_ms: getTargetSlaMs(),
                reason: VERIFICATION_MESSAGES.processing,
                detected_category: "Processing"
            },
            machinery: responseMachinery
        });
    } catch (error) {
        console.error("Machinery listing creation failed:", error.message);
        res.status(500).json({ message: "Failed to add machinery" });
    }
});

router.put("/:id", async (req, res) => {
    if (!/^\d+$/.test(req.params.id)) {
        return res.status(400).json({ message: "Invalid machinery listing ID." });
    }
    const parsed = validateListing(req.body, { partial: true });
    if (parsed.error) return res.status(400).json({ message: parsed.error });
    const listing = parsed.fields;
    const hasScheduleUpdate = req.body?.operator_schedules !== undefined || req.body?.operator_available_dates !== undefined;
    if (!Object.keys(listing).length && !hasScheduleUpdate) {
        return res.status(400).json({ message: "Provide at least one listing field to update." });
    }

    try {
        const existingRes = await pool.query(
            `SELECT id, owner_id, name, type, brand, model, description, image_url, submitted_images,
                    price, price_unit, location, latitude, longitude,
                    availability, admin_active, verification_status,
                    GREATEST(COALESCE(total_quantity, 1), 1)::INT AS total_quantity,
                    GREATEST(COALESCE(available_quantity, GREATEST(COALESCE(total_quantity, 1), 1)), 0)::INT AS available_quantity,
                    GREATEST(COALESCE(booked_quantity, 0), 0)::INT AS booked_quantity,
                    COALESCE(is_paused, FALSE) AS is_paused,
                    operator_weekly_schedule,
                    availability_start_date::TEXT AS availability_start_date,
                    availability_end_date::TEXT AS availability_end_date,
                    COALESCE(operator_available, FALSE) AS operator_available,
                    operator_price, operator_price_unit, operator_description, operator_experience,
                    COALESCE(delivery_available, FALSE) AS delivery_available,
                    delivery_price, delivery_service_area, delivery_max_distance_km,
                    COALESCE(pickup_location, location) AS pickup_location,
                    delivery_instructions,
                    pickup_instructions,
                    security_deposit,
                    COALESCE(blocked_dates, '[]'::JSONB) AS blocked_dates,
                    COALESCE(listing_status, 'published') AS listing_status,
                    COALESCE(draft_step, 1)::INT AS draft_step
             FROM machinery
             WHERE owner_id = $1`,
            [req.user.id]
        );
        const existing = existingRes.rows.find(row => String(row.id) === String(req.params.id));
        if (!existing) {
            return res.status(404).json({ message: "Machinery listing not found" });
        }

        const currentBookedUnits = Math.max(0, Number(existing.booked_quantity ?? 0));
        if (listing.total_quantity !== undefined && listing.total_quantity < currentBookedUnits) {
            return res.status(400).json({
                message: `Total quantity (${listing.total_quantity}) cannot be less than currently booked units (${currentBookedUnits}).`
            });
        }
        const updatedTotalQty = listing.total_quantity !== undefined
            ? listing.total_quantity
            : Math.max(1, Number(existing.total_quantity ?? 1));
        const updatedAvailQty = listing.total_quantity !== undefined
            ? Math.max(0, updatedTotalQty - currentBookedUnits)
            : null;

        const effectiveOperatorAvailable = listing.operator_available !== undefined
            ? listing.operator_available
            : Boolean(existing.operator_available);
        if (effectiveOperatorAvailable) {
            const resultingOpPrice = listing.operator_price !== undefined
                ? listing.operator_price
                : existing.operator_price;
            const resultingOpUnit = listing.operator_price_unit !== undefined
                ? listing.operator_price_unit
                : (existing.operator_price_unit || "day");
            if (resultingOpPrice == null || !Number.isFinite(Number(resultingOpPrice)) || Number(resultingOpPrice) <= 0) {
                return res.status(400).json({ message: "Operator charge must be a positive number when Operator Available is checked." });
            }
            if (!PRICE_UNITS.includes(String(resultingOpUnit || "").trim().toLowerCase())) {
                return res.status(400).json({ message: "Operator pricing unit must be hour, day, or week." });
            }
            if (listing.operator_available === true && listing.operator_price_unit === undefined && !existing.operator_price_unit) {
                listing.operator_price_unit = "day";
            }
        } else if (
            listing.operator_available === undefined &&
            (
                listing.operator_price !== undefined ||
                listing.operator_price_unit !== undefined ||
                listing.operator_description !== undefined ||
                listing.operator_experience !== undefined
            )
        ) {
            return res.status(400).json({ message: "Enable Operator Available before setting operator pricing." });
        }

        const effectiveDeliveryAvailable = listing.delivery_available !== undefined
            ? listing.delivery_available
            : Boolean(existing.delivery_available);
        if (effectiveDeliveryAvailable) {
            const resultingDeliveryPrice = listing.delivery_price !== undefined
                ? listing.delivery_price
                : existing.delivery_price;
            if (resultingDeliveryPrice == null || !Number.isFinite(Number(resultingDeliveryPrice)) || Number(resultingDeliveryPrice) < 0) {
                return res.status(400).json({ message: "Delivery charge must be a non-negative amount when Delivery Available is enabled." });
            }
        } else if (
            listing.delivery_available === undefined &&
            (
                listing.delivery_price !== undefined ||
                listing.delivery_service_area !== undefined ||
                listing.delivery_max_distance_km !== undefined
            )
        ) {
            return res.status(400).json({ message: "Enable Delivery Available before setting delivery pricing or service area." });
        }

        const effectiveStartDate = listing.availability_start_date !== undefined
            ? listing.availability_start_date
            : existing.availability_start_date;
        const effectiveEndDate = listing.availability_end_date !== undefined
            ? listing.availability_end_date
            : existing.availability_end_date;

        const isPublishingDraft = String(existing.listing_status || "published") === "draft" &&
            (req.body?.publish_draft === true || req.body?.listing_status === "published" || req.body?.is_draft === false);

        if (isPublishingDraft) {
            const fullCheck = validateListing({
                name: req.body?.name ?? existing.name,
                type: req.body?.type ?? existing.type,
                price: req.body?.price ?? existing.price,
                price_unit: req.body?.price_unit ?? existing.price_unit,
                location: req.body?.location ?? existing.location,
                latitude: req.body?.latitude ?? existing.latitude,
                longitude: req.body?.longitude ?? existing.longitude,
                operator_available: req.body?.operator_available ?? existing.operator_available,
                operator_price: req.body?.operator_price ?? existing.operator_price,
                operator_price_unit: req.body?.operator_price_unit ?? existing.operator_price_unit,
                delivery_available: req.body?.delivery_available ?? existing.delivery_available,
                delivery_price: req.body?.delivery_price ?? existing.delivery_price,
                total_quantity: req.body?.total_quantity ?? existing.total_quantity,
                availability_start_date: effectiveStartDate,
                availability_end_date: effectiveEndDate,
                blocked_dates: req.body?.blocked_dates ?? existing.blocked_dates
            }, { partial: false });
            if (fullCheck.error) {
                return res.status(400).json({ message: fullCheck.error });
            }
        }

        if (req.body?.blocked_dates !== undefined) {
            const blockedCheck = normalizeBlockedDates(req.body.blocked_dates, {
                listingStartDate: effectiveStartDate,
                listingEndDate: effectiveEndDate
            });
            if (blockedCheck && blockedCheck.error) {
                return res.status(400).json({ message: blockedCheck.error });
            }
            const conflictMsg = await findConfirmedMachineryBookingConflicts(pool, {
                machineryId: existing.id,
                blockedDates: Array.isArray(blockedCheck) ? blockedCheck : []
            });
            if (conflictMsg) {
                return res.status(409).json({
                    code: "CONFIRMED_BOOKING_PROTECTED",
                    message: conflictMsg
                });
            }
        }

        let normalizedUpdatedSchedules;
        if (hasScheduleUpdate) {
            const scheduleValidation = !effectiveOperatorAvailable
                ? { schedules: [] }
                : (req.body?.operator_schedules !== undefined
                    ? validateAndNormalizeOperatorSchedules(req.body.operator_schedules, {
                        listingStartDate: effectiveStartDate,
                        listingEndDate: effectiveEndDate
                    })
                    : buildSchedulesFromAvailableDates(req.body.operator_available_dates, {
                        listingStartDate: effectiveStartDate,
                        listingEndDate: effectiveEndDate
                    }));
            if (scheduleValidation.error) {
                return res.status(scheduleValidation.statusCode || 400).json({ message: scheduleValidation.error });
            }
            normalizedUpdatedSchedules = scheduleValidation.schedules || [];
            const opConflictMsg = await findConfirmedOperatorConflicts(pool, {
                machineryId: existing.id,
                schedules: normalizedUpdatedSchedules,
                weeklySchedule: null,
                checkDates: [],
                fullReplacement: true
            });
            if (opConflictMsg) {
                return res.status(409).json({
                    code: "CONFIRMED_BOOKING_PROTECTED",
                    message: opConflictMsg
                });
            }
        }

        const visualOrTextChanged = ["name", "type", "brand", "model", "description", "image_url", "images"]
            .some(key => listing[key] !== undefined);
        const existingImages = Array.isArray(existing.submitted_images) && existing.submitted_images.length
            ? existing.submitted_images
            : extractListingImages({ image_url: existing.image_url });
        const mergedImages = extractListingImages({
            image_url: listing.image_url !== undefined ? listing.image_url : existing.image_url,
            images: listing.images !== undefined ? listing.images : existingImages
        });

        if (listing.availability === true && !visualOrTextChanged && !isPublishingDraft &&
            ((existing.verification_status && existing.verification_status !== "approved") || existing.admin_active === false)) {
            return res.status(403).json({
                message: "This listing requires AI or Admin verification before it can be activated."
            });
        }

        const shouldReverify = (visualOrTextChanged || isPublishingDraft) &&
            (mergedImages.length > 0 || listing.image_url !== undefined || listing.images !== undefined);
        if ((shouldReverify || isPublishingDraft) && !mergedImages.length) {
            return res.status(400).json({
                message: VERIFICATION_MESSAGES.missing_image,
                verification_status: "rejected"
            });
        }

        const requestedAvailability = listing.availability !== undefined
            ? listing.availability
            : (isPublishingDraft ? true : (existing.verification_status === "rejected" ? true : existing.availability));

        const result = await pool.query(
            `UPDATE machinery
             SET name = COALESCE($1, name),
                 type = COALESCE($2, type),
                 brand = COALESCE($3, brand),
                 model = COALESCE($4, model),
                 description = COALESCE($5, description),
                 price = COALESCE($6, price),
                 price_unit = COALESCE($7, price_unit),
                 specifications = COALESCE($8::JSONB, specifications),
                 location = COALESCE($9, location),
                 latitude = COALESCE($10, latitude),
                 longitude = COALESCE($11, longitude),
                 image_url = COALESCE($12, image_url),
                 submitted_images = CASE WHEN $24::BOOLEAN THEN $25::JSONB ELSE submitted_images END,
                 availability = COALESCE($13, availability),
                 availability_start_date = CASE WHEN $14 THEN $15::DATE ELSE availability_start_date END,
                 availability_end_date = CASE WHEN $16 THEN $17::DATE ELSE availability_end_date END,
                 availability_start_time = CASE WHEN $18 THEN $19::TIME ELSE availability_start_time END,
                 availability_end_time = CASE WHEN $20 THEN $21::TIME ELSE availability_end_time END,
                 admin_active = CASE WHEN $24::BOOLEAN THEN FALSE ELSE admin_active END,
                 verification_status = CASE WHEN $24::BOOLEAN THEN 'processing' ELSE verification_status END,
                 verification_confidence = CASE WHEN $24::BOOLEAN THEN NULL ELSE verification_confidence END,
                 verification_reason = CASE WHEN $24::BOOLEAN THEN $26 ELSE verification_reason END,
                 ai_detected_category = CASE WHEN $24::BOOLEAN THEN 'Processing' ELSE ai_detected_category END,
                 verified_at = CASE WHEN $24::BOOLEAN THEN NULL ELSE verified_at END,
                 verification_started_at = CASE WHEN $24::BOOLEAN THEN NOW() ELSE verification_started_at END,
                 verification_completed_at = CASE WHEN $24::BOOLEAN THEN NULL ELSE verification_completed_at END,
                 verification_duration_ms = CASE WHEN $24::BOOLEAN THEN NULL ELSE verification_duration_ms END,
                 verification_last_error = CASE WHEN $24::BOOLEAN THEN NULL ELSE verification_last_error END,
                 correction_requested = CASE WHEN $24::BOOLEAN THEN FALSE ELSE correction_requested END,
                 operator_available = CASE WHEN $27::BOOLEAN THEN $28::BOOLEAN ELSE operator_available END,
                 operator_price = CASE WHEN $29::BOOLEAN THEN $30::NUMERIC ELSE operator_price END,
                 operator_price_unit = CASE WHEN $31::BOOLEAN THEN $32::VARCHAR ELSE operator_price_unit END,
                 operator_description = CASE WHEN $33::BOOLEAN THEN $34::TEXT ELSE operator_description END,
                 operator_experience = CASE WHEN $35::BOOLEAN THEN $36::TEXT ELSE operator_experience END,
                 delivery_available = CASE WHEN $37::BOOLEAN THEN $38::BOOLEAN ELSE delivery_available END,
                 delivery_price = CASE WHEN $39::BOOLEAN THEN $40::NUMERIC ELSE delivery_price END,
                 delivery_service_area = CASE WHEN $41::BOOLEAN THEN $42::TEXT ELSE delivery_service_area END,
                 delivery_max_distance_km = CASE WHEN $43::BOOLEAN THEN $44::NUMERIC ELSE delivery_max_distance_km END,
                 pickup_location = CASE WHEN $45::BOOLEAN THEN $46::TEXT ELSE pickup_location END,
                 delivery_instructions = CASE WHEN $47::BOOLEAN THEN $48::TEXT ELSE delivery_instructions END,
                 total_quantity = COALESCE($49::INT, total_quantity),
                 available_quantity = COALESCE($50::INT, available_quantity),
                 is_paused = COALESCE($51::BOOLEAN, is_paused),
                 operator_weekly_schedule = CASE WHEN $52::BOOLEAN THEN $53::JSONB ELSE operator_weekly_schedule END,
                 security_deposit = CASE WHEN $54::BOOLEAN THEN $55::NUMERIC ELSE security_deposit END,
                 blocked_dates = CASE WHEN $56::BOOLEAN THEN $57::JSONB ELSE blocked_dates END,
                 pickup_instructions = CASE WHEN $58::BOOLEAN THEN $59::TEXT ELSE pickup_instructions END,
                 listing_status = CASE WHEN $60::BOOLEAN THEN 'published' ELSE listing_status END,
                 draft_step = CASE WHEN $60::BOOLEAN THEN 6 ELSE COALESCE($61::INT, draft_step) END,
                 draft_data = CASE WHEN $60::BOOLEAN THEN NULL ELSE draft_data END,
                 updated_at = NOW()
             WHERE id = $22 AND owner_id = $23
             RETURNING *,
                 availability_start_date::TEXT AS availability_start_date,
                 availability_end_date::TEXT AS availability_end_date,
                 availability_start_time::TEXT AS availability_start_time,
                 availability_end_time::TEXT AS availability_end_time`,
            [
                listing.name ?? null,
                listing.type ?? null,
                listing.brand ?? null,
                listing.model ?? null,
                listing.description ?? null,
                listing.price ?? null,
                listing.price_unit ?? null,
                listing.specifications === undefined ? null : JSON.stringify(listing.specifications),
                listing.location ?? null,
                listing.latitude ?? null,
                listing.longitude ?? null,
                listing.image_url ?? (shouldReverify ? mergedImages[0] : null),
                shouldReverify ? requestedAvailability : (listing.availability ?? null),
                listing.availability_start_date !== undefined,
                listing.availability_start_date ?? null,
                listing.availability_end_date !== undefined,
                listing.availability_end_date ?? null,
                listing.availability_start_time !== undefined,
                listing.availability_start_time ?? null,
                listing.availability_end_time !== undefined,
                listing.availability_end_time ?? null,
                req.params.id,
                req.user.id,
                shouldReverify,
                JSON.stringify(mergedImages),
                VERIFICATION_MESSAGES.processing,
                listing.operator_available !== undefined,
                listing.operator_available ?? null,
                listing.operator_price !== undefined,
                listing.operator_price ?? null,
                listing.operator_price_unit !== undefined,
                listing.operator_price_unit ?? null,
                listing.operator_description !== undefined,
                listing.operator_description ?? null,
                listing.operator_experience !== undefined,
                listing.operator_experience ?? null,
                listing.delivery_available !== undefined,
                listing.delivery_available ?? null,
                listing.delivery_price !== undefined,
                listing.delivery_price ?? null,
                listing.delivery_service_area !== undefined,
                listing.delivery_service_area ?? null,
                listing.delivery_max_distance_km !== undefined,
                listing.delivery_max_distance_km ?? null,
                listing.pickup_location !== undefined || listing.location !== undefined,
                listing.pickup_location !== undefined ? listing.pickup_location : (listing.location ?? null),
                listing.delivery_instructions !== undefined,
                listing.delivery_instructions ?? null,
                listing.total_quantity !== undefined ? updatedTotalQty : null,
                updatedAvailQty,
                listing.is_paused !== undefined ? listing.is_paused : null,
                listing.operator_available === false || listing.operator_weekly_schedule !== undefined,
                listing.operator_available === false
                    ? null
                    : (listing.operator_weekly_schedule ? JSON.stringify(listing.operator_weekly_schedule) : null),
                listing.security_deposit !== undefined,
                listing.security_deposit ?? null,
                req.body?.blocked_dates !== undefined,
                JSON.stringify(listing.blocked_dates || []),
                listing.pickup_instructions !== undefined,
                listing.pickup_instructions ?? null,
                Boolean(isPublishingDraft),
                listing.draft_step ?? null
            ]
        );
        if (!result.rows.length) {
            return res.status(404).json({ message: "Machinery listing not found" });
        }
        const updated = result.rows[0];
        let savedSchedules;
        if (effectiveOperatorAvailable === false && (listing.operator_available === false || hasScheduleUpdate)) {
            savedSchedules = await syncOperatorSchedulesForMachinery(pool, {
                machineryId: updated.id,
                ownerId: req.user.id,
                schedules: []
            });
        } else if (hasScheduleUpdate) {
            savedSchedules = await syncOperatorSchedulesForMachinery(pool, {
                machineryId: updated.id,
                ownerId: req.user.id,
                schedules: normalizedUpdatedSchedules || []
            });
        } else if (listing.availability_start_date !== undefined || listing.availability_end_date !== undefined) {
            await pool.query(
                `DELETE FROM operator_schedules
                 WHERE machinery_id = $1 AND owner_id = $2
                   AND (($3::DATE IS NOT NULL AND available_date < $3::DATE)
                        OR ($4::DATE IS NOT NULL AND available_date > $4::DATE))`,
                [updated.id, req.user.id, effectiveStartDate ?? null, effectiveEndDate ?? null]
            );
        }
        let enqueueRes = null;
        if (shouldReverify) {
            enqueueRes = await enqueueVerificationJob(pool, {
                machineryId: updated.id,
                ownerId: req.user.id,
                listingPayload: {
                    name: updated.name,
                    type: updated.type,
                    brand: updated.brand || "",
                    model: updated.model || "",
                    description: updated.description || "",
                    image_url: updated.image_url || mergedImages[0],
                    images: mergedImages,
                    requested_availability: requestedAvailability
                }
            });
        }

        const httpStatus = shouldReverify ? 202 : 200;
        const enriched = enrichVerificationTelemetry({
            ...updated,
            ...(savedSchedules !== undefined ? { operator_schedules: savedSchedules } : {}),
            ...(shouldReverify ? {
                verification_status: "processing",
                admin_active: false,
                verification_job_id: enqueueRes?.job?.id || updated.verification_job_id || null
            } : {})
        });

        res.status(httpStatus).json({
            message: shouldReverify ? VERIFICATION_MESSAGES.processing : "Machinery updated successfully",
            verification_status: enriched.verification_status || "approved",
            verification: shouldReverify ? {
                status: "processing",
                job_id: enqueueRes?.job?.id || null,
                deduplicated: Boolean(enqueueRes?.deduplicated),
                target_sla_ms: getTargetSlaMs(),
                reason: VERIFICATION_MESSAGES.processing,
                detected_category: "Processing"
            } : null,
            machinery: enriched
        });
    } catch (error) {
        console.error("Machinery listing update failed:", error.message);
        res.status(500).json({ message: "Failed to update machinery" });
    }
});

router.patch("/:id/status", async (req, res) => {
    if (!/^\d+$/.test(req.params.id)) {
        return res.status(400).json({ message: "Invalid machinery listing ID." });
    }
    const { is_paused: pausedRaw, availability: availabilityRaw } = req.body || {};
    if (pausedRaw === undefined && availabilityRaw === undefined) {
        return res.status(400).json({ message: "Provide is_paused or availability boolean status." });
    }
    try {
        const existingRes = await pool.query(
            `SELECT id, verification_status, admin_active, COALESCE(is_paused, FALSE) AS is_paused, availability
             FROM machinery WHERE id = $1 AND owner_id = $2`,
            [req.params.id, req.user.id]
        );
        if (!existingRes.rows.length) {
            return res.status(404).json({ message: "Machinery listing not found." });
        }
        const existing = existingRes.rows[0];
        const nextPaused = pausedRaw !== undefined ? Boolean(pausedRaw) : (availabilityRaw === false);
        const nextAvailability = availabilityRaw !== undefined ? Boolean(availabilityRaw) : !nextPaused;
        if (nextAvailability && !nextPaused &&
            ((existing.verification_status && existing.verification_status !== "approved") || existing.admin_active === false)) {
            return res.status(403).json({
                message: "This listing requires AI or Admin verification before it can be activated."
            });
        }
        const updRes = await pool.query(
            `UPDATE machinery
             SET is_paused = $1, availability = $2
             WHERE id = $3 AND owner_id = $4
             RETURNING *,
                 availability_start_date::TEXT AS availability_start_date,
                 availability_end_date::TEXT AS availability_end_date,
                 availability_start_time::TEXT AS availability_start_time,
                 availability_end_time::TEXT AS availability_end_time`,
            [nextPaused, nextAvailability, req.params.id, req.user.id]
        );
        res.json({
            message: nextPaused ? "Machinery listing paused." : "Machinery listing activated.",
            machinery: updRes.rows[0]
        });
    } catch (error) {
        console.error("Failed to toggle machinery status:", error.message);
        res.status(500).json({ message: "Failed to update listing status." });
    }
});

router.delete("/:id", async (req, res) => {
    if (!/^\d+$/.test(req.params.id)) {
        return res.status(400).json({ message: "Invalid machinery listing ID." });
    }
    try {
        const result = await pool.query(
            `UPDATE machinery
             SET availability = FALSE
             WHERE id = $1 AND owner_id = $2
             RETURNING id`,
            [req.params.id, req.user.id]
        );
        if (!result.rows.length) {
            return res.status(404).json({ message: "Machinery listing not found." });
        }
        res.json({ message: "Listing marked unavailable. Its record and booking history were preserved." });
    } catch (error) {
        console.error("Machinery listing deactivation failed:", error.message);
        res.status(500).json({ message: "Failed to mark listing unavailable." });
    }
});

router.post("/:id/renew", async (req, res) => {
    if (!/^\d+$/.test(req.params.id)) {
        return res.status(400).json({ message: "Invalid machinery listing ID." });
    }
    const {
        availability_start_date: startDateRaw,
        availability_end_date: endDateRaw,
        availability_start_time: startTimeRaw,
        availability_end_time: endTimeRaw
    } = req.body;

    const todayStr = getIndiaToday();
    const startDate = startDateRaw ? String(startDateRaw).trim().slice(0, 10) : todayStr;
    const endDate = endDateRaw ? String(endDateRaw).trim().slice(0, 10) : null;

    if (!validAvailabilityDate(startDate) || startDate < todayStr) {
        return res.status(400).json({ message: "Renewal start date must be today or a future date." });
    }
    if (!endDate || !validAvailabilityDate(endDate) || endDate < startDate) {
        return res.status(400).json({ message: "Renewal end date must be on or after the start date." });
    }

    const startTime = startTimeRaw !== undefined && startTimeRaw !== null && String(startTimeRaw).trim() !== ""
        ? normalizeAvailabilityTime(startTimeRaw)
        : null;
    const endTime = endTimeRaw !== undefined && endTimeRaw !== null && String(endTimeRaw).trim() !== ""
        ? normalizeAvailabilityTime(endTimeRaw)
        : null;

    if (startTime && endTime && startTime >= endTime) {
        return res.status(400).json({ message: "Availability end time must be later than the start time." });
    }

    try {
        const existingRes = await pool.query(
            `SELECT id, owner_id, admin_active, verification_status
             FROM machinery
             WHERE owner_id = $1`,
            [req.user.id]
        );
        const existing = existingRes.rows.find(row => String(row.id) === String(req.params.id));
        if (!existing) {
            return res.status(404).json({ message: "Machinery listing not found." });
        }
        if ((existing.verification_status && existing.verification_status !== "approved") || existing.admin_active === false) {
            return res.status(403).json({
                message: "Only verified agricultural machinery listings approved by AI or Admin can be renewed."
            });
        }

        const result = await pool.query(
            `UPDATE machinery
             SET availability = TRUE,
                 is_paused = FALSE,
                 availability_start_date = $1::DATE,
                 availability_end_date = $2::DATE,
                 availability_start_time = CASE WHEN $3::BOOLEAN THEN $4::TIME ELSE availability_start_time END,
                 availability_end_time = CASE WHEN $5::BOOLEAN THEN $6::TIME ELSE availability_end_time END
             WHERE id = $7 AND owner_id = $8
             RETURNING *,
                 availability_start_date::TEXT AS availability_start_date,
                 availability_end_date::TEXT AS availability_end_date,
                 availability_start_time::TEXT AS availability_start_time,
                 availability_end_time::TEXT AS availability_end_time`,
            [
                startDate,
                endDate,
                startTime !== null,
                startTime,
                endTime !== null,
                endTime,
                req.params.id,
                req.user.id
            ]
        );
        if (!result.rows.length) {
            return res.status(404).json({ message: "Machinery listing not found." });
        }
        const updated = result.rows[0];
        const availabilityInfo = calculateListingAvailability(updated, []);
        res.json({
            message: "Listing renewed successfully and republished as active.",
            machinery: {
                ...updated,
                ...availabilityInfo
            }
        });
    } catch (error) {
        console.error("Machinery renewal failed:", error.message);
        res.status(500).json({ message: "Failed to renew machinery listing." });
    }
});

router.put("/:id/renew", async (req, res) => {
    // Alias PUT to POST handler
    req.url = `/${req.params.id}/renew`;
    return router.handle(req, res);
});

module.exports = router;
