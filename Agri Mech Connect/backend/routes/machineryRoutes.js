const express = require("express");
const pool = require("../config/db");
const { SULLIA_CENTER, isWithinLocationRadius, LOCATION_RADIUS_KM } = require("../config/location");
const { authenticateToken, requireRole } = require("../middleware/authMiddleware");
const { calculateListingAvailability, getIndiaToday } = require("../utils/dateAvailability");
const {
    DEFAULT_OPERATOR_START_TIME,
    DEFAULT_OPERATOR_END_TIME,
    evaluateOperatorAvailability,
    serializeScheduleRow
} = require("../utils/operatorScheduler");

const router = express.Router();
const ALLOWED_RADII = [5, 10, 15, 20, 25];
const HORSEPOWER_RANGES = {
    "20-30": [20, 30],
    "31-40": [31, 40],
    "41-50": [41, 50],
    "above-50": [51, null]
};
const CATEGORY_TYPES = {
    tractor: ["tractor"],
    "mini-tractor": ["mini tractor"],
    harvester: ["harvester"],
    "rice-harvester": ["rice harvester"],
    rotavator: ["tiller / rotavator", "rotavator"],
    "power-tiller": ["power tiller"],
    "grass-cutter": ["grass cutter"],
    "water-pump": ["water pump"],
    "power-sprayer": ["power sprayer"],
    "adike-sprayer": ["adike (arecanut) sprayer"],
    drone: ["agricultural drone"],
    "seed-drill": ["seed drill"],
    trailer: ["trailer"],
    other: ["other machinery", "other"]
};
const CATEGORIES = Object.keys(CATEGORY_TYPES);
const APPROVED_CATEGORY_TYPES = Object.values(CATEGORY_TYPES).flat();
const STANDARD_7_CATEGORY_TYPES = [
    "tractor",
    "harvester",
    "tiller / rotavator",
    "power tiller",
    "adike (arecanut) sprayer",
    "agricultural drone",
    "trailer"
];

function getLocalTodayDateStr() {
    return getIndiaToday();
}

function isValidDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [y, m, d] = value.split("-").map(Number);
    const parsed = new Date(y, m - 1, d);
    if (parsed.getFullYear() !== y || parsed.getMonth() !== m - 1 || parsed.getDate() !== d) {
        return false;
    }
    return value >= getLocalTodayDateStr();
}

function isValidTime(value) {
    return typeof value === "string" &&
        /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function parseOptionalPrice(value, label) {
    if (value == null || value === "") return { value: null };
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 0) {
        return { error: `${label} must be a non-negative number.` };
    }
    return { value: parsed };
}

function categoryTypes(category) {
    return CATEGORY_TYPES[category] || [];
}

/**
 * Validate and normalize shared machinery catalog filter query parameters.
 */
function parseMachinerySearchFilters(query = {}) {
    const radius = Number(query.radius ?? 25);
    if (!Number.isFinite(radius) || radius < 1 || radius > 25) {
        return { error: "Choose a search radius between 1 and 25 km (e.g. 5, 10, 15, 20, or 25 km)." };
    }

    const category = query.category == null || query.category === "all"
        ? null
        : String(query.category).toLowerCase();
    if (category && !CATEGORIES.includes(category)) {
        return { error: "Choose a valid machinery category." };
    }

    const minPrice = parseOptionalPrice(query.minPrice, "Minimum price");
    const maxPrice = parseOptionalPrice(query.maxPrice, "Maximum price");
    if (minPrice.error || maxPrice.error) {
        return { error: minPrice.error || maxPrice.error };
    }
    if (minPrice.value !== null && maxPrice.value !== null && minPrice.value > maxPrice.value) {
        return { error: "Minimum price cannot exceed maximum price." };
    }

    const tankCapacity = query.tank_capacity_l == null || query.tank_capacity_l === ""
        ? null
        : String(query.tank_capacity_l);
    if (tankCapacity !== null && (tankCapacity !== "25" || (category !== null && category !== "adike-sprayer"))) {
        return { error: "The 25-litre capacity filter is available for Adike (Arecanut) Sprayers only." };
    }

    const horsepowerRange = query.horsepower_range == null || query.horsepower_range === ""
        ? null
        : String(query.horsepower_range);
    if (horsepowerRange !== null && (!HORSEPOWER_RANGES[horsepowerRange] || (category !== null && category !== "tractor"))) {
        return { error: "Choose a valid tractor horsepower range." };
    }

    const availabilityMode = query.availability_mode == null || query.availability_mode === ""
        ? "any"
        : String(query.availability_mode);
    if (!["any", "no_restrictions"].includes(availabilityMode)) {
        return { error: "Choose a valid machinery availability filter." };
    }

    const brand = query.brand ? String(query.brand).trim() : null;
    const model = query.model ? String(query.model).trim() : null;
    const condition = query.condition ? String(query.condition).trim().toLowerCase() : null;
    const requestedQuantity = query.quantity != null && query.quantity !== ""
        ? Number.parseInt(query.quantity, 10)
        : 1;
    if (!Number.isInteger(requestedQuantity) || requestedQuantity < 1) {
        return { error: "Quantity must be a positive whole number of at least 1." };
    }

    const bookingDate = query.booking_date || null;
    const bookingEndDate = (bookingDate && query.booking_end_date)
        ? query.booking_end_date
        : bookingDate;
    const startTime = query.start_time || null;
    const endTime = query.end_time || null;

    if (bookingDate && !isValidDate(bookingDate)) {
        return { error: "Choose a valid future booking date." };
    }
    if (bookingEndDate && (!isValidDate(bookingEndDate) || bookingEndDate < bookingDate)) {
        return { error: "Booking end date must be on or after booking start date." };
    }
    if (startTime || endTime) {
        if (!bookingDate || !isValidTime(startTime) || !isValidTime(endTime) || endTime <= startTime) {
            return { error: "Choose a valid future booking date and an end time later than the start time." };
        }
    }

    return {
        radius,
        category,
        matchingTypes: category ? categoryTypes(category) : null,
        minPrice: minPrice.value,
        maxPrice: maxPrice.value,
        tankCapacity,
        horsepowerRange,
        horsepowerMin: horsepowerRange ? HORSEPOWER_RANGES[horsepowerRange][0] : null,
        horsepowerMax: horsepowerRange ? HORSEPOWER_RANGES[horsepowerRange][1] : null,
        availabilityMode,
        brand,
        model,
        condition,
        requestedQuantity,
        bookingDate,
        bookingEndDate,
        startTime,
        endTime
    };
}

function buildCatalogQueryParams(latitude, longitude, filters) {
    return [
        latitude,
        longitude,
        filters.radius,
        filters.category,
        filters.matchingTypes,
        filters.minPrice,
        filters.maxPrice,
        filters.bookingDate,
        filters.startTime,
        filters.endTime,
        filters.tankCapacity,
        filters.bookingDate,
        filters.startTime,
        filters.endTime,
        filters.horsepowerRange,
        filters.horsepowerMin,
        filters.horsepowerMax,
        APPROVED_CATEGORY_TYPES,
        filters.availabilityMode === "no_restrictions",
        STANDARD_7_CATEGORY_TYPES,
        filters.brand,
        filters.condition,
        filters.bookingEndDate,
        filters.requestedQuantity || 1,
        filters.model || null
    ];
}

const SHARED_CATALOG_WHERE_SQL = `
                  m.availability = TRUE
                  AND COALESCE(m.listing_status, 'published') = 'published'
                  AND COALESCE(m.is_paused, FALSE) = FALSE
                  AND GREATEST(COALESCE(m.available_quantity, 1), 0) > 0
                  AND COALESCE(m.admin_active, FALSE) = TRUE
                  AND COALESCE(m.verification_status, 'pending_review') = 'approved'
                  AND m.latitude IS NOT NULL
                  AND m.longitude IS NOT NULL
                  AND ($18::TEXT[] IS NULL OR LOWER(TRIM(m.type)) = ANY($18::TEXT[]) OR NOT (LOWER(TRIM(m.type)) = ANY($20::TEXT[])))
                  AND ($12::DATE IS NULL OR m.availability_start_date IS NULL OR m.availability_start_date <= $12::DATE)
                  AND ($23::DATE IS NULL OR m.availability_end_date IS NULL OR m.availability_end_date >= $23::DATE)
                  AND (m.availability_end_date IS NULL OR m.availability_end_date >= CURRENT_DATE)
                  AND ($13::TIME IS NULL OR m.availability_start_time IS NULL OR m.availability_start_time <= $13::TIME)
                  AND ($14::TIME IS NULL OR m.availability_end_time IS NULL OR m.availability_end_time >= $14::TIME)
                  AND (
                    $19::BOOLEAN = FALSE OR (
                        m.availability_start_date IS NULL AND m.availability_end_date IS NULL
                        AND m.availability_start_time IS NULL AND m.availability_end_time IS NULL
                    )
                  )
                  AND (
                    $15::TEXT IS NULL OR
                    CASE
                        WHEN COALESCE(m.specifications->>'horsepower_hp', '') ~ '^\\s*[0-9]+([.][0-9]+)?\\s*$'
                        THEN (m.specifications->>'horsepower_hp')::NUMERIC >= $16::NUMERIC
                             AND ($17::NUMERIC IS NULL OR (m.specifications->>'horsepower_hp')::NUMERIC <= $17::NUMERIC)
                        ELSE FALSE
                    END
                  )
                  AND (
                    $4::TEXT IS NULL OR
                    ($4::TEXT = 'other' AND (
                        LOWER(TRIM(m.type)) = ANY($5::TEXT[]) OR
                        NOT (LOWER(TRIM(m.type)) = ANY($20::TEXT[]))
                    )) OR
                    ($4::TEXT != 'other' AND LOWER(TRIM(m.type)) = ANY($5::TEXT[]))
                  )
                  AND ($21::TEXT IS NULL OR LOWER(TRIM(COALESCE(m.brand, ''))) ILIKE '%' || LOWER(TRIM($21)) || '%')
                  AND ($25::TEXT IS NULL OR LOWER(TRIM(COALESCE(m.model, ''))) ILIKE '%' || LOWER(TRIM($25)) || '%')
                  AND ($22::TEXT IS NULL OR LOWER(TRIM(COALESCE(m.specifications->>'condition', ''))) ILIKE '%' || LOWER(TRIM($22)) || '%')
                  AND ($6::NUMERIC IS NULL OR m.price >= $6)
                  AND ($7::NUMERIC IS NULL OR m.price <= $7)
                  AND (
                    $8::DATE IS NULL OR (
                        GREATEST(COALESCE(m.total_quantity, 1), 1) - COALESCE((
                            SELECT SUM(GREATEST(COALESCE(b.quantity, 1), 1))::INT
                            FROM bookings b
                            WHERE b.machinery_id = m.id
                              AND b.booking_date <= $23::DATE
                              AND COALESCE(b.booking_end_date, b.booking_date) >= $8::DATE
                              AND b.status = 'accepted'
                              AND ($9::TIME IS NULL OR $10::TIME IS NULL OR (b.start_time < $10::TIME AND b.end_time > $9::TIME))
                        ), 0)
                    ) >= COALESCE($24::INT, 1)
                  )
                  AND (
                    $11::TEXT IS NULL OR LOWER(TRIM(COALESCE(
                        m.specifications->>'tank_capacity_l', ''
                    ))) IN (
                        $11::TEXT, $11::TEXT || ' l', $11::TEXT || ' litre',
                        $11::TEXT || ' litres', $11::TEXT || ' liter',
                        $11::TEXT || ' liters'
                    )
                  )`;

const OWNER_COMPLETED_RENTALS_SQL = `(
                        SELECT COUNT(*)::INT
                        FROM bookings b
                        JOIN machinery bm ON bm.id = b.machinery_id
                        WHERE bm.owner_id = m.owner_id
                          AND b.status IN ('accepted', 'completed')
                    ) AS completed_rentals_count`;

const PUBLIC_REDACTED_PII_KEYS = [
    "phone",
    "owner_phone",
    "ownerPhone",
    "email",
    "owner_email",
    "ownerEmail",
    "farmer_phone",
    "farmerPhone",
    "password",
    "password_hash"
];

function stripPublicMachineryPII(record = {}) {
    if (!record || typeof record !== "object") return record;
    const sanitized = { ...record };
    for (const piiKey of PUBLIC_REDACTED_PII_KEYS) {
        if (Object.prototype.hasOwnProperty.call(sanitized, piiKey)) {
            delete sanitized[piiKey];
        }
    }
    return sanitized;
}

function enrichCatalogListings(rows, extra = {}) {
    return rows
        .map(row => {
            const sanitizedRow = stripPublicMachineryPII(row);
            const availabilityInfo = calculateListingAvailability(sanitizedRow, sanitizedRow.accepted_bookings || []);
            const serializedSchedules = Array.isArray(sanitizedRow.operator_schedules)
                ? sanitizedRow.operator_schedules.map(serializeScheduleRow).filter(Boolean)
                : [];
            const activeOperatorBookings = Array.isArray(sanitizedRow.operator_active_bookings)
                ? sanitizedRow.operator_active_bookings
                : [];
            return stripPublicMachineryPII({
                ...sanitizedRow,
                operator_schedules: serializedSchedules,
                operator_active_bookings: activeOperatorBookings,
                ...availabilityInfo,
                ...extra
            });
        })
        .filter(item => item.status === "active");
}

// Public non-PII catalog endpoint for public machinery browsing (respects 25 km Sullia perimeter and Privacy Guard)
router.get("/public", async (req, res) => {
    try {
        const filters = parseMachinerySearchFilters(req.query);
        if (filters.error) {
            return res.status(400).json({ message: filters.error });
        }

        const requestedLat = Number(req.query.lat);
        const requestedLng = Number(req.query.lng);
        const hasValidSulliaOrigin =
            Number.isFinite(requestedLat) &&
            Number.isFinite(requestedLng) &&
            isWithinLocationRadius(requestedLat, requestedLng);
        const centerLat = hasValidSulliaOrigin ? requestedLat : SULLIA_CENTER.latitude;
        const centerLng = hasValidSulliaOrigin ? requestedLng : SULLIA_CENTER.longitude;

        const result = await pool.query(
            `WITH nearby_public AS (
                SELECT
                    m.id, m.owner_id, m.name, m.type, m.brand, m.model,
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
                    m.location, m.latitude, m.longitude, m.image_url,
                    m.availability,
                    m.availability_start_date::TEXT AS availability_start_date,
                    m.availability_end_date::TEXT AS availability_end_date,
                    m.availability_start_time::TEXT AS availability_start_time,
                    m.availability_end_time::TEXT AS availability_end_time,
                    m.created_at,
                    u.name AS owner_name,
                    ${OWNER_COMPLETED_RENTALS_SQL},
                    (
                        SELECT COUNT(*)::INT
                        FROM bookings b
                        WHERE b.machinery_id = m.id
                          AND b.status IN ('accepted', 'completed')
                    ) AS completed_rentals_count,
                    (
                        SELECT COALESCE(json_agg(json_build_object(
                            'quantity', GREATEST(COALESCE(b.quantity, 1), 1),
                            'booking_date', b.booking_date::TEXT,
                            'booking_end_date', COALESCE(b.booking_end_date, b.booking_date)::TEXT,
                            'start_time', b.start_time::TEXT,
                            'end_time', b.end_time::TEXT
                        )), '[]'::json)
                        FROM bookings b
                        WHERE b.machinery_id = m.id
                          AND b.status = 'accepted'
                          AND COALESCE(b.booking_end_date, b.booking_date) >= CURRENT_DATE
                    ) AS accepted_bookings,
                    (
                        SELECT COALESCE(json_agg(json_build_object(
                            'id', os.id,
                            'available_date', os.available_date::TEXT,
                            'start_time', os.start_time::TEXT,
                            'end_time', os.end_time::TEXT,
                            'breaks', COALESCE(os.breaks, '[]'::jsonb),
                            'blocked_slots', COALESCE(os.blocked_slots, '[]'::jsonb),
                            'is_blocked', COALESCE(os.is_blocked, FALSE),
                            'block_reason', os.block_reason
                        ) ORDER BY os.available_date ASC), '[]'::json)
                        FROM operator_schedules os
                        WHERE os.machinery_id = m.id
                    ) AS operator_schedules,
                    (
                        SELECT COALESCE(json_agg(json_build_object(
                            'id', ob.id,
                            'booking_date', ob.booking_date::TEXT,
                            'booking_end_date', COALESCE(ob.booking_end_date, ob.booking_date)::TEXT,
                            'start_time', ob.start_time::TEXT,
                            'end_time', ob.end_time::TEXT,
                            'status', ob.status,
                            'operator_selected', TRUE
                        )), '[]'::json)
                        FROM bookings ob
                        WHERE ob.machinery_id = m.id
                          AND COALESCE(ob.operator_selected, FALSE) = TRUE
                          AND ob.status IN ('pending', 'accepted')
                          AND COALESCE(ob.booking_end_date, ob.booking_date) >= CURRENT_DATE
                    ) AS operator_active_bookings,
                    (
                        6371 * 2 * ASIN(SQRT(LEAST(1, GREATEST(0,
                            POWER(SIN(RADIANS(m.latitude - $1) / 2), 2) +
                            COS(RADIANS($1)) * COS(RADIANS(m.latitude)) *
                            POWER(SIN(RADIANS(m.longitude - $2) / 2), 2)
                        ))))
                    ) AS distance_km
                FROM machinery m
                JOIN users u ON u.id = m.owner_id
                WHERE COALESCE(u.is_suspended, FALSE) = FALSE
                  AND ${SHARED_CATALOG_WHERE_SQL}
            )
            SELECT *
            FROM nearby_public
            WHERE distance_km <= $3
            ORDER BY distance_km ASC, created_at DESC`,
            buildCatalogQueryParams(centerLat, centerLng, filters)
        );

        res.json(enrichCatalogListings(result.rows, { verified_owner: true }));
    } catch (error) {
        console.error("Public machinery catalog error:", error.message);
        res.status(500).json({ message: "Failed to load machinery catalog" });
    }
});

async function handleCheckOperatorAvailability(req, res) {
    try {
        const machineryId = Number(req.params.id);
        if (!Number.isInteger(machineryId) || machineryId <= 0) {
            return res.status(400).json({ message: "Invalid machinery listing ID." });
        }

        const listingRes = await pool.query(
            `SELECT m.id, m.owner_id, m.name, m.availability,
                    COALESCE(m.is_paused, FALSE) AS is_paused,
                    GREATEST(COALESCE(m.total_quantity, 1), 1)::INT AS total_quantity,
                    GREATEST(COALESCE(m.available_quantity, GREATEST(COALESCE(m.total_quantity, 1), 1)), 0)::INT AS available_quantity,
                    GREATEST(COALESCE(m.booked_quantity, 0), 0)::INT AS booked_quantity,
                    COALESCE(m.operator_available, FALSE) AS operator_available,
                    m.operator_price, m.operator_price_unit, m.operator_description,
                    m.operator_experience, m.operator_weekly_schedule,
                    m.availability_start_date::TEXT AS availability_start_date,
                    m.availability_end_date::TEXT AS availability_end_date,
                    m.availability_start_time::TEXT AS availability_start_time,
                    m.availability_end_time::TEXT AS availability_end_time
             FROM machinery m
             JOIN users u ON u.id = m.owner_id
             WHERE m.id = $1
               AND m.availability = TRUE
               AND COALESCE(m.listing_status, 'published') = 'published'
               AND COALESCE(m.is_paused, FALSE) = FALSE
               AND COALESCE(m.admin_active, FALSE) = TRUE
               AND COALESCE(m.verification_status, 'pending_review') = 'approved'
               AND COALESCE(u.is_suspended, FALSE) = FALSE
               AND (m.availability_end_date IS NULL OR m.availability_end_date >= CURRENT_DATE)`,
            [machineryId]
        );
        if (!listingRes.rows.length) {
            return res.status(404).json({ message: "Machinery listing not found or unavailable." });
        }
        const listing = listingRes.rows[0];

        const [scheduleRes, activeOpRes] = await Promise.all([
            pool.query(
                `SELECT id, machinery_id, owner_id,
                        available_date::TEXT AS available_date,
                        start_time::TEXT AS start_time,
                        end_time::TEXT AS end_time,
                        breaks, blocked_slots, is_blocked, block_reason,
                        COALESCE(exception_type, CASE WHEN COALESCE(is_blocked, FALSE) THEN 'blocked' ELSE 'available' END) AS exception_type
                 FROM operator_schedules
                 WHERE machinery_id = $1
                 ORDER BY available_date ASC`,
                [machineryId]
            ),
            pool.query(
                `SELECT id,
                        booking_date::TEXT AS booking_date,
                        COALESCE(booking_end_date, booking_date)::TEXT AS booking_end_date,
                        start_time::TEXT AS start_time,
                        end_time::TEXT AS end_time,
                        status,
                        COALESCE(operator_selected, FALSE) AS operator_selected
                 FROM bookings
                 WHERE machinery_id = $1
                   AND COALESCE(operator_selected, FALSE) = TRUE
                   AND status IN ('pending', 'accepted')`,
                [machineryId]
            )
        ]);

        const bookingDate = String(
            req.query?.booking_date ||
            req.query?.start_date ||
            listing.availability_start_date ||
            getIndiaToday()
        ).slice(0, 10);
        const bookingEndDate = String(
            req.query?.booking_end_date ||
            req.query?.end_date ||
            bookingDate
        ).slice(0, 10);
        const startTime = String(
            req.query?.start_time ||
            listing.availability_start_time ||
            DEFAULT_OPERATOR_START_TIME
        ).slice(0, 5);
        const endTime = String(
            req.query?.end_time ||
            listing.availability_end_time ||
            DEFAULT_OPERATOR_END_TIME
        ).slice(0, 5);

        const requestedQuantity = Number.parseInt(req.query?.quantity ?? "1", 10);
        const evaluation = evaluateOperatorAvailability({
            listing,
            bookingDate,
            bookingEndDate,
            startTime,
            endTime,
            schedules: scheduleRes.rows || [],
            activeOperatorBookings: activeOpRes.rows || []
        });

        res.json({
            machinery_id: Number(listing.id),
            total_quantity: Number(listing.total_quantity ?? 1),
            available_quantity: Number(listing.available_quantity ?? listing.total_quantity ?? 1),
            booked_quantity: Number(listing.booked_quantity ?? 0),
            requested_quantity: Number.isInteger(requestedQuantity) && requestedQuantity > 0 ? requestedQuantity : 1,
            booking_date: bookingDate,
            booking_end_date: bookingEndDate,
            start_time: startTime,
            end_time: endTime,
            ...evaluation
        });
    } catch (error) {
        console.error("Operator availability check failed:", error.message);
        res.status(500).json({ message: "Failed to evaluate operator availability." });
    }
}

router.get("/public/:id/operator-availability", handleCheckOperatorAvailability);

// Public single-listing non-PII details endpoint
router.get("/public/:id", async (req, res) => {
    try {
        const machineryId = Number(req.params.id);
        if (!Number.isInteger(machineryId) || machineryId <= 0) {
            return res.status(400).json({ message: "Invalid machinery listing ID." });
        }

        const result = await pool.query(
            `SELECT
                m.id, m.owner_id, m.name, m.type, m.brand, m.model,
                m.description, m.price, m.price_unit, m.specifications,
                GREATEST(COALESCE(m.total_quantity, 1), 1)::INT AS total_quantity,
                GREATEST(COALESCE(m.available_quantity, GREATEST(COALESCE(m.total_quantity, 1), 1)), 0)::INT AS available_quantity,
                GREATEST(COALESCE(m.booked_quantity, 0), 0)::INT AS booked_quantity,
                COALESCE(m.is_paused, FALSE) AS is_paused,
                m.operator_weekly_schedule,
                m.security_deposit,
                COALESCE(m.blocked_dates, '[]'::JSONB) AS blocked_dates,
                m.pickup_instructions,
                m.submitted_images,
                COALESCE(m.operator_available, FALSE) AS operator_available,
                m.operator_price, m.operator_price_unit, m.operator_description,
                m.operator_experience,
                COALESCE(m.delivery_available, FALSE) AS delivery_available,
                m.delivery_price, m.delivery_service_area, m.delivery_max_distance_km,
                COALESCE(m.pickup_location, m.location) AS pickup_location,
                m.delivery_instructions,
                m.location, m.latitude, m.longitude, m.image_url,
                m.availability,
                m.availability_start_date::TEXT AS availability_start_date,
                m.availability_end_date::TEXT AS availability_end_date,
                m.availability_start_time::TEXT AS availability_start_time,
                m.availability_end_time::TEXT AS availability_end_time,
                m.created_at,
                u.name AS owner_name,
                ${OWNER_COMPLETED_RENTALS_SQL},
                (
                    SELECT COUNT(*)::INT
                    FROM bookings b
                    WHERE b.machinery_id = m.id
                      AND b.status IN ('accepted', 'completed')
                ) AS completed_rentals_count,
                (
                    SELECT COALESCE(json_agg(json_build_object(
                        'booking_date', b.booking_date::TEXT,
                        'booking_end_date', COALESCE(b.booking_end_date, b.booking_date)::TEXT,
                        'start_time', b.start_time::TEXT,
                        'end_time', b.end_time::TEXT
                    )), '[]'::json)
                    FROM bookings b
                    WHERE b.machinery_id = m.id
                      AND b.status = 'accepted'
                      AND COALESCE(b.booking_end_date, b.booking_date) >= CURRENT_DATE
                ) AS accepted_bookings,
                (
                    SELECT COALESCE(json_agg(json_build_object(
                        'id', os.id,
                        'available_date', os.available_date::TEXT,
                        'start_time', os.start_time::TEXT,
                        'end_time', os.end_time::TEXT,
                        'breaks', COALESCE(os.breaks, '[]'::jsonb),
                        'blocked_slots', COALESCE(os.blocked_slots, '[]'::jsonb),
                        'is_blocked', COALESCE(os.is_blocked, FALSE),
                        'block_reason', os.block_reason
                    ) ORDER BY os.available_date ASC), '[]'::json)
                    FROM operator_schedules os
                    WHERE os.machinery_id = m.id
                ) AS operator_schedules,
                (
                    SELECT COALESCE(json_agg(json_build_object(
                        'id', ob.id,
                        'booking_date', ob.booking_date::TEXT,
                        'booking_end_date', COALESCE(ob.booking_end_date, ob.booking_date)::TEXT,
                        'start_time', ob.start_time::TEXT,
                        'end_time', ob.end_time::TEXT,
                        'status', ob.status,
                        'operator_selected', TRUE
                    )), '[]'::json)
                    FROM bookings ob
                    WHERE ob.machinery_id = m.id
                      AND COALESCE(ob.operator_selected, FALSE) = TRUE
                      AND ob.status IN ('pending', 'accepted')
                      AND COALESCE(ob.booking_end_date, ob.booking_date) >= CURRENT_DATE
                ) AS operator_active_bookings,
                (
                    6371 * 2 * ASIN(SQRT(LEAST(1, GREATEST(0,
                        POWER(SIN(RADIANS(m.latitude - $2) / 2), 2) +
                        COS(RADIANS($2)) * COS(RADIANS(m.latitude)) *
                        POWER(SIN(RADIANS(m.longitude - $3) / 2), 2)
                    ))))
                ) AS distance_km
             FROM machinery m
             JOIN users u ON u.id = m.owner_id
             WHERE m.id = $1
               AND m.availability = TRUE
               AND COALESCE(m.listing_status, 'published') = 'published'
               AND COALESCE(m.admin_active, FALSE) = TRUE
               AND COALESCE(m.verification_status, 'pending_review') = 'approved'
               AND COALESCE(u.is_suspended, FALSE) = FALSE
               AND (m.availability_end_date IS NULL OR m.availability_end_date >= CURRENT_DATE)`,
            [machineryId, SULLIA_CENTER.latitude, SULLIA_CENTER.longitude]
        );

        const active = enrichCatalogListings(result.rows, { verified_owner: true });
        if (!active.length) {
            return res.status(404).json({ message: "Machinery listing not found or unavailable." });
        }
        res.json(active[0]);
    } catch (error) {
        console.error("Public machinery detail error:", error.message);
        res.status(500).json({ message: "Failed to load machinery listing" });
    }
});

router.get("/:id/operator-availability", authenticateToken, requireRole("farmer"), handleCheckOperatorAvailability);

// GET /api/machinery?radius=25&category=tractor&booking_date=YYYY-MM-DD&start_time=08:00&end_time=17:00
router.get("/", authenticateToken, requireRole("farmer"), async (req, res) => {
    try {
        const accountResult = await pool.query(
            `SELECT selected_latitude, selected_longitude
             FROM users
             WHERE id = $1`,
            [req.user.id]
        );
        if (!accountResult.rows.length) {
            return res.status(401).json({ message: "Your account could not be found. Please log in again." });
        }
        const latitude = Number(accountResult.rows[0].selected_latitude);
        const longitude = Number(accountResult.rows[0].selected_longitude);
        if (
            !Number.isFinite(latitude) ||
            !Number.isFinite(longitude) ||
            !isWithinLocationRadius(latitude, longitude)
        ) {
            return res.status(400).json({
                message: `Confirm a location within ${LOCATION_RADIUS_KM} km of Sullia before searching.`
            });
        }

        const filters = parseMachinerySearchFilters(req.query);
        if (filters.error) {
            return res.status(400).json({ message: filters.error });
        }
        const {
            radius,
            category,
            matchingTypes,
            horsepowerRange,
            availabilityMode,
            bookingDate,
            bookingEndDate,
            startTime,
            endTime
        } = filters;
        let diagnosticResult = { rows: [] };
        let diagnosticListingsResult = { rows: [] };
        try {
            [diagnosticResult, diagnosticListingsResult] = await Promise.all([
                pool.query(
                    `SELECT
                    COUNT(*)::INT AS total_count,
                    COUNT(*) FILTER (
                        WHERE COALESCE(admin_active, FALSE) = TRUE
                          AND COALESCE(verification_status, 'pending_review') = 'approved'
                    )::INT AS published_count,
                    COUNT(*) FILTER (
                        WHERE availability = TRUE
                          AND COALESCE(admin_active, FALSE) = TRUE
                          AND COALESCE(verification_status, 'pending_review') = 'approved'
                    )::INT AS published_available_count
                 FROM machinery`
                ),
                pool.query(
                    `SELECT
                    m.id, m.name, m.type, m.owner_id, m.availability, m.admin_active,
                    m.verification_status,
                    m.latitude, m.longitude,
                    m.availability_start_date::TEXT AS availability_start_date, m.availability_end_date::TEXT AS availability_end_date,
                    m.availability_start_time::TEXT AS availability_start_time, m.availability_end_time::TEXT AS availability_end_time,
                    (
                        6371 * 2 * ASIN(SQRT(LEAST(1, GREATEST(0,
                            POWER(SIN(RADIANS(m.latitude - $1) / 2), 2) +
                            COS(RADIANS($1)) * COS(RADIANS(m.latitude)) *
                            POWER(SIN(RADIANS(m.longitude - $2) / 2), 2)
                        ))))
                    ) AS distance_km,
                    EXISTS (
                        SELECT 1
                        FROM bookings b
                        WHERE b.machinery_id = m.id
                          AND b.booking_date <= COALESCE($4::DATE, $3::DATE)
                          AND COALESCE(b.booking_end_date, b.booking_date) >= $3::DATE
                          AND b.status = 'accepted'
                          AND ($6::TIME IS NULL OR $5::TIME IS NULL OR (b.start_time < $6::TIME AND b.end_time > $5::TIME))
                    ) AS has_booking_conflict
                 FROM machinery m
                 ORDER BY m.created_at DESC
                 LIMIT 100`,
                    [latitude, longitude, bookingDate, bookingEndDate, startTime, endTime]
                )
            ]);
        } catch (error) {
            console.warn("Machinery search diagnostics unavailable:", error.message);
        }
        const diagnostics = diagnosticResult.rows[0] || {};
        const exclusionReasons = diagnosticListingsResult.rows.map(listing => {
            const reasons = [];
            const normalizedType = String(listing.type || "").trim().toLowerCase();
            const hasCoordinates = listing.latitude != null && listing.longitude != null;
            const distance = Number(listing.distance_km);
            if (listing.availability !== true) reasons.push("unavailable");
            if (listing.admin_active === false) reasons.push("admin_inactive");
            if (listing.verification_status && listing.verification_status !== "approved") {
                if (listing.verification_status === "processing") reasons.push("ai_processing");
                else if (listing.verification_status === "failed") reasons.push("ai_failed");
                else reasons.push("unverified");
            }
            if (!hasCoordinates) reasons.push("missing_coordinates");
            if (hasCoordinates && (!Number.isFinite(distance) || distance > radius)) reasons.push("outside_radius");
            if (!APPROVED_CATEGORY_TYPES.includes(normalizedType) && !normalizedType) reasons.push("unsupported_category");
            if (category) {
                if (category === "other") {
                    if (STANDARD_7_CATEGORY_TYPES.includes(normalizedType)) reasons.push("category_filter");
                } else if (!matchingTypes.includes(normalizedType)) {
                    reasons.push("category_filter");
                }
            }
            if (bookingDate && listing.availability_start_date &&
                bookingDate < String(listing.availability_start_date).slice(0, 10)) reasons.push("before_owner_date_window");
            if (bookingDate && listing.availability_end_date &&
                bookingDate > String(listing.availability_end_date).slice(0, 10)) reasons.push("after_owner_date_window");
            if (startTime && listing.availability_start_time &&
                startTime < String(listing.availability_start_time).slice(0, 5)) reasons.push("before_owner_time_window");
            if (endTime && listing.availability_end_time &&
                endTime > String(listing.availability_end_time).slice(0, 5)) reasons.push("after_owner_time_window");
            if (availabilityMode === "no_restrictions" && [
                listing.availability_start_date,
                listing.availability_end_date,
                listing.availability_start_time,
                listing.availability_end_time
            ].some(Boolean)) reasons.push("owner_restrictions_requested_off");
            if (listing.has_booking_conflict) reasons.push("booking_conflict");
            return {
                id: listing.id,
                name: listing.name,
                type: listing.type,
                ownerId: listing.owner_id,
                latitude: listing.latitude,
                longitude: listing.longitude,
                distanceKm: distance,
                reasons
            };
        });
        console.info("Machinery search diagnostics:", {
            farmerId: req.user.id,
            farmerCoordinates: { latitude, longitude },
            totalMachineryRecords: diagnostics.total_count,
            publishedListings: diagnostics.published_count,
            publishedAvailableListings: diagnostics.published_available_count,
            radiusKm: radius,
            category: category || "all",
            bookingDate,
            startTime,
            endTime,
            listings: exclusionReasons
        });
        const result = await pool.query(
            `WITH nearby AS (
                SELECT
                    m.id, m.owner_id, m.name, m.type, m.brand, m.model,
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
                    m.location, m.latitude, m.longitude, m.image_url,
                    m.availability, m.availability_start_date::TEXT AS availability_start_date, m.availability_end_date::TEXT AS availability_end_date,
                    m.availability_start_time::TEXT AS availability_start_time, m.availability_end_time::TEXT AS availability_end_time, m.created_at,
                    u.name AS owner_name,
                    ${OWNER_COMPLETED_RENTALS_SQL},
                    (
                        SELECT COALESCE(json_agg(json_build_object(
                            'quantity', GREATEST(COALESCE(b.quantity, 1), 1),
                            'booking_date', b.booking_date::TEXT,
                            'booking_end_date', COALESCE(b.booking_end_date, b.booking_date)::TEXT,
                            'start_time', b.start_time::TEXT,
                            'end_time', b.end_time::TEXT
                        )), '[]'::json)
                        FROM bookings b
                        WHERE b.machinery_id = m.id
                          AND b.status = 'accepted'
                          AND COALESCE(b.booking_end_date, b.booking_date) >= CURRENT_DATE
                    ) AS accepted_bookings,
                    (
                        SELECT COALESCE(json_agg(json_build_object(
                            'id', os.id,
                            'available_date', os.available_date::TEXT,
                            'start_time', os.start_time::TEXT,
                            'end_time', os.end_time::TEXT,
                            'breaks', COALESCE(os.breaks, '[]'::jsonb),
                            'blocked_slots', COALESCE(os.blocked_slots, '[]'::jsonb),
                            'is_blocked', COALESCE(os.is_blocked, FALSE),
                            'block_reason', os.block_reason
                        ) ORDER BY os.available_date ASC), '[]'::json)
                        FROM operator_schedules os
                        WHERE os.machinery_id = m.id
                    ) AS operator_schedules,
                    (
                        SELECT COALESCE(json_agg(json_build_object(
                            'id', ob.id,
                            'booking_date', ob.booking_date::TEXT,
                            'booking_end_date', COALESCE(ob.booking_end_date, ob.booking_date)::TEXT,
                            'start_time', ob.start_time::TEXT,
                            'end_time', ob.end_time::TEXT,
                            'status', ob.status,
                            'operator_selected', TRUE
                        )), '[]'::json)
                        FROM bookings ob
                        WHERE ob.machinery_id = m.id
                          AND COALESCE(ob.operator_selected, FALSE) = TRUE
                          AND ob.status IN ('pending', 'accepted')
                          AND COALESCE(ob.booking_end_date, ob.booking_date) >= CURRENT_DATE
                    ) AS operator_active_bookings,
                    (
                        6371 * 2 * ASIN(SQRT(LEAST(1, GREATEST(0,
                            POWER(SIN(RADIANS(m.latitude - $1) / 2), 2) +
                            COS(RADIANS($1)) * COS(RADIANS(m.latitude)) *
                            POWER(SIN(RADIANS(m.longitude - $2) / 2), 2)
                        ))))
                    ) AS distance_km
                FROM machinery m
                JOIN users u ON u.id = m.owner_id
                WHERE ${SHARED_CATALOG_WHERE_SQL}
            )
            SELECT *
            FROM nearby
            WHERE distance_km <= $3
            ORDER BY distance_km ASC`,
            buildCatalogQueryParams(latitude, longitude, filters)
        );

        const enriched = enrichCatalogListings(result.rows);

        console.info("Machinery search completed:", {
            farmerId: req.user.id,
            radiusKm: radius,
            category: category || "all",
            bookingDate: bookingDate || null,
            bookingEndDate: bookingEndDate || null,
            resultCount: enriched.length,
            returnedListingIds: enriched.map(listing => listing.id),
            returnedOwnerIds: [...new Set(enriched.map(listing => listing.owner_id))]
        });
        res.json(enriched);
    } catch (error) {
        console.error("Machinery search error:", {
            farmerId: req.user?.id,
            code: typeof error.code === "string" ? error.code : "unknown",
            message: error.message
        });
        res.status(500).json({ message: "Failed to search machinery" });
    }
});

module.exports = router;
