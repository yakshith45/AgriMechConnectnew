const express = require("express");
const pool = require("../config/db");
const {
    authenticateToken,
    requireRole
} = require("../middleware/authMiddleware");

const router = express.Router();

const {
    getIndiaToday,
    daysBetweenInclusive,
    dateRangesOverlap,
    checkBlockedDatesOverlap
} = require("../utils/dateAvailability");
const {
    calculateChargeForUnit,
    calculateBookingDuration,
    calculateBookingPricing
} = require("../utils/pricingCalculator");
const {
    evaluateOperatorAvailability,
    buildBookingOperatorScheduleSnapshot
} = require("../utils/operatorScheduler");

function getLocalTodayDateStr() {
    return getIndiaToday();
}

function validDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [y, m, d] = value.split("-").map(Number);
    const parsed = new Date(y, m - 1, d);
    if (parsed.getFullYear() !== y || parsed.getMonth() !== m - 1 || parsed.getDate() !== d) {
        return false;
    }
    return value >= getLocalTodayDateStr();
}

function validTime(value) {
    return typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function rentalEstimate(startTime, endTime, rate, unit, startDateStr = null, endDateStr = null) {
    const duration = calculateBookingDuration(
        startDateStr || "2026-01-01",
        endDateStr || startDateStr || "2026-01-01",
        startTime,
        endTime
    );
    return calculateChargeForUnit(rate, unit, duration).amount;
}

function normalizeDateStr(value) {
    if (!value) return null;
    if (value instanceof Date) {
        const y = value.getFullYear();
        const m = String(value.getMonth() + 1).padStart(2, "0");
        const d = String(value.getDate()).padStart(2, "0");
        return `${y}-${m}-${d}`;
    }
    return String(value).trim().slice(0, 10);
}

function normalizeTimeStr(value) {
    if (!value) return null;
    return String(value).trim().slice(0, 5);
}

function withinListingAvailability(listing, startDate, endDateOrStartTime, startTimeOrEndTime, maybeEndTime) {
    let endDate = startDate;
    let startTime = endDateOrStartTime;
    let endTime = startTimeOrEndTime;
    if (maybeEndTime !== undefined) {
        endDate = endDateOrStartTime;
        startTime = startTimeOrEndTime;
        endTime = maybeEndTime;
    }

    const sDate = normalizeDateStr(startDate);
    const eDate = normalizeDateStr(endDate || startDate);
    const sTime = normalizeTimeStr(startTime);
    const eTime = normalizeTimeStr(endTime);
    const availStartDate = normalizeDateStr(listing.availability_start_date);
    const availEndDate = normalizeDateStr(listing.availability_end_date);
    const availStartTime = normalizeTimeStr(listing.availability_start_time);
    const availEndTime = normalizeTimeStr(listing.availability_end_time);

    if (availStartDate && sDate && sDate < availStartDate) return false;
    if (availEndDate && eDate && eDate > availEndDate) return false;
    if (availStartTime && sTime && sTime < availStartTime) return false;
    if (availEndTime && eTime && eTime > availEndTime) return false;
    return true;
}

function formatAvailabilityMismatchMessage(listing) {
    const availStart = normalizeTimeStr(listing.availability_start_time);
    const availEnd = normalizeTimeStr(listing.availability_end_time);
    const availStartDate = normalizeDateStr(listing.availability_start_date);
    const availEndDate = normalizeDateStr(listing.availability_end_date);

    let message = "This time is outside the owner's listed availability.";
    const parts = [];
    if (availStart && availEnd) {
        parts.push(`daily hours are ${availStart} to ${availEnd}`);
    } else if (availStart) {
        parts.push(`daily start time is ${availStart}`);
    } else if (availEnd) {
        parts.push(`daily end time is ${availEnd}`);
    }
    if (availStartDate && availEndDate) {
        parts.push(`dates are ${availStartDate} to ${availEndDate}`);
    } else if (availStartDate) {
        parts.push(`available from date ${availStartDate}`);
    } else if (availEndDate) {
        parts.push(`available until date ${availEndDate}`);
    }
    if (parts.length) {
        message += ` Owner's listed availability: ${parts.join(", ")}.`;
    }
    return message;
}

function attachBookingRentalType(row) {
    if (!row || typeof row !== "object") return row;
    return {
        ...row,
        rental_type: row.operator_selected ? "with_operator" : "without_operator"
    };
}

router.post("/", authenticateToken, requireRole("farmer"), async (req, res) => {
    const {
        machinery_id: machineryId,
        booking_date: bookingDate,
        booking_end_date: bookingEndDateRaw,
        start_time: startTime,
        end_time: endTime,
        quantity: quantityRaw,
        operator_selected: operatorSelectedRaw,
        rental_type: rentalTypeRaw,
        delivery_method: deliveryMethodRaw,
        delivery_address: deliveryAddressRaw,
        delivery_latitude: deliveryLatitudeRaw,
        delivery_longitude: deliveryLongitudeRaw
    } = req.body;

    let resolvedOperatorSelected = operatorSelectedRaw;
    if (rentalTypeRaw !== undefined && rentalTypeRaw !== null && rentalTypeRaw !== "") {
        const normalizedRentalType = String(rentalTypeRaw).trim().toLowerCase();
        if (!["with_operator", "without_operator"].includes(normalizedRentalType)) {
            return res.status(400).json({ message: "Rental type must be with_operator or without_operator." });
        }
        const expectedBool = normalizedRentalType === "with_operator";
        if (operatorSelectedRaw !== undefined && typeof operatorSelectedRaw === "boolean" && operatorSelectedRaw !== expectedBool) {
            return res.status(400).json({ message: "rental_type conflicts with operator_selected." });
        }
        resolvedOperatorSelected = expectedBool;
    }

    const requestedQuantity = quantityRaw === undefined || quantityRaw === null || quantityRaw === ""
        ? 1
        : Number(quantityRaw);
    if (!Number.isInteger(requestedQuantity) || requestedQuantity < 1) {
        return res.status(400).json({ message: "Quantity must be a positive whole number of at least 1." });
    }

    const bookingEndDate = (bookingEndDateRaw && String(bookingEndDateRaw).trim())
        ? String(bookingEndDateRaw).trim()
        : bookingDate;

    if (!/^\d+$/.test(String(machineryId ?? ""))) {
        return res.status(400).json({ message: "Choose a valid machinery listing." });
    }
    if (!validDate(bookingDate) || !validDate(bookingEndDate) || bookingEndDate < bookingDate ||
        !validTime(startTime) || !validTime(endTime) || endTime <= startTime) {
        return res.status(400).json({
            message: "Choose valid future dates (end date on or after start date) and an end time later than start time."
        });
    }

    let client;
    let transactionOpen = false;
    try {
        client = await pool.connect();
        await client.query("BEGIN");
        transactionOpen = true;

        const listingResult = await client.query(
            `SELECT id, availability, admin_active, owner_id, verification_status, price, price_unit,
                    name, brand, model,
                    GREATEST(COALESCE(total_quantity, 1), 1)::INT AS total_quantity,
                    GREATEST(COALESCE(available_quantity, GREATEST(COALESCE(total_quantity, 1), 1)), 0)::INT AS available_quantity,
                    GREATEST(COALESCE(booked_quantity, 0), 0)::INT AS booked_quantity,
                    COALESCE(is_paused, FALSE) AS is_paused,
                    location, latitude, longitude,
                    COALESCE(pickup_location, location) AS pickup_location,
                    COALESCE(delivery_available, FALSE) AS delivery_available,
                    delivery_price, delivery_service_area, delivery_max_distance_km, delivery_instructions,
                    pickup_instructions, security_deposit,
                    COALESCE(blocked_dates, '[]'::JSONB) AS blocked_dates,
                    COALESCE(listing_status, 'published') AS listing_status,
                    COALESCE(operator_available, FALSE) AS operator_available,
                    operator_price, operator_price_unit, operator_description, operator_experience,
                    operator_weekly_schedule,
                    availability_start_date::TEXT, availability_end_date::TEXT,
                    availability_start_time::TEXT, availability_end_time::TEXT
             FROM machinery
             WHERE id = $1
             FOR UPDATE`,
            [machineryId]
        );
        if (
            !listingResult.rows.length ||
            !listingResult.rows[0].availability ||
            listingResult.rows[0].is_paused === true ||
            listingResult.rows[0].listing_status === "draft" ||
            !listingResult.rows[0].admin_active ||
            (listingResult.rows[0].verification_status && listingResult.rows[0].verification_status !== "approved")
        ) {
            await client.query("ROLLBACK");
            transactionOpen = false;
            return res.status(404).json({ message: "Machinery is not currently available." });
        }
        const listing = listingResult.rows[0];
        const totalQty = Math.max(1, Number(listing.total_quantity ?? 1));
        const availQty = Math.max(0, Number(listing.available_quantity ?? totalQty));
        if (availQty <= 0) {
            await client.query("ROLLBACK");
            transactionOpen = false;
            return res.status(409).json({
                code: "OUT_OF_STOCK",
                message: "This machinery listing is currently fully booked / out of stock."
            });
        }
        if (requestedQuantity > availQty) {
            await client.query("ROLLBACK");
            transactionOpen = false;
            return res.status(409).json({
                code: "INSUFFICIENT_QUANTITY",
                message: `Only ${availQty} unit${availQty === 1 ? "" : "s"} currently available for booking.`
            });
        }
        if (!withinListingAvailability(listing, bookingDate, bookingEndDate, startTime, endTime)) {
            await client.query("ROLLBACK");
            transactionOpen = false;
            return res.status(409).json({ message: formatAvailabilityMismatchMessage(listing) });
        }
        const blockedConflict = checkBlockedDatesOverlap(listing.blocked_dates, bookingDate, bookingEndDate);
        if (blockedConflict) {
            await client.query("ROLLBACK");
            transactionOpen = false;
            return res.status(409).json({
                code: "MACHINERY_DATE_BLOCKED",
                message: `This machinery is unavailable on ${blockedConflict.date} (${blockedConflict.reason || "Blocked by owner"}).`
            });
        }

        const overlap = await client.query(
            `SELECT id, status,
                    GREATEST(COALESCE(quantity, 1), 1)::INT AS quantity,
                    booking_date::TEXT, COALESCE(booking_end_date, booking_date)::TEXT AS booking_end_date
             FROM bookings
             WHERE machinery_id = $1
               AND booking_date <= $3::DATE
               AND COALESCE(booking_end_date, booking_date) >= $2::DATE
               AND (
                 status = 'accepted'
                 OR (status = 'pending' AND start_time < $5::TIME AND end_time > $4::TIME)
               )`,
            [machineryId, bookingDate, bookingEndDate, startTime, endTime]
        );
        if (totalQty <= 1 && overlap.rows.length) {
            await client.query("ROLLBACK");
            transactionOpen = false;
            const conflict = overlap.rows[0];
            const msg = conflict.status === 'accepted'
                ? `This machinery is already confirmed booked from ${conflict.booking_date} to ${conflict.booking_end_date}. Confirmed bookings cannot be double-booked.`
                : "This machinery has a pending booking that overlaps this date range and time. Choose another date or time.";
            return res.status(409).json({ message: msg });
        }
        if (totalQty > 1) {
            const overlappingAcceptedUnits = overlap.rows
                .filter(row => row.status === "accepted")
                .reduce((sum, row) => sum + Math.max(1, Number(row.quantity || 1)), 0);
            const remainingUnitsForDates = Math.max(0, totalQty - overlappingAcceptedUnits);
            if (requestedQuantity > remainingUnitsForDates) {
                await client.query("ROLLBACK");
                transactionOpen = false;
                return res.status(409).json({
                    code: "INSUFFICIENT_QUANTITY",
                    message: remainingUnitsForDates <= 0
                        ? "All units of this machinery are already confirmed booked for your selected dates."
                        : `Only ${remainingUnitsForDates} unit${remainingUnitsForDates === 1 ? "" : "s"} available for your selected dates.`
                });
            }
        }

        let resolvedDeliveryLat = deliveryLatitudeRaw;
        let resolvedDeliveryLng = deliveryLongitudeRaw;
        if (
            String(deliveryMethodRaw || "").trim().toLowerCase() === "delivery" &&
            (resolvedDeliveryLat === undefined || resolvedDeliveryLat === null || resolvedDeliveryLat === "" ||
             resolvedDeliveryLng === undefined || resolvedDeliveryLng === null || resolvedDeliveryLng === "") &&
            listing.delivery_max_distance_km != null
        ) {
            const farmerLocRes = await client.query(
                `SELECT selected_latitude, selected_longitude FROM users WHERE id = $1`,
                [req.user.id]
            );
            const savedLoc = farmerLocRes.rows[0];
            if (savedLoc?.selected_latitude != null && savedLoc?.selected_longitude != null) {
                resolvedDeliveryLat = savedLoc.selected_latitude;
                resolvedDeliveryLng = savedLoc.selected_longitude;
            }
        }

        const pricing = calculateBookingPricing({
            listing,
            bookingDate,
            bookingEndDate,
            startTime,
            endTime,
            quantity: requestedQuantity,
            operatorSelected: resolvedOperatorSelected === undefined ? false : resolvedOperatorSelected,
            deliveryMethod: deliveryMethodRaw === undefined ? "self_pickup" : deliveryMethodRaw,
            deliveryAddress: deliveryAddressRaw ?? null,
            deliveryLatitude: resolvedDeliveryLat ?? null,
            deliveryLongitude: resolvedDeliveryLng ?? null
        });
        if (pricing.error) {
            await client.query("ROLLBACK");
            transactionOpen = false;
            return res.status(pricing.statusCode || 400).json({ message: pricing.error });
        }

        let operatorScheduleSnapshot = null;
        if (pricing.operatorSelected) {
            const [scheduleRes, activeOpRes] = await Promise.all([
                client.query(
                    `SELECT id, machinery_id, owner_id,
                            available_date::TEXT AS available_date,
                            start_time::TEXT AS start_time,
                            end_time::TEXT AS end_time,
                            breaks, blocked_slots, is_blocked, block_reason,
                            COALESCE(exception_type, CASE WHEN COALESCE(is_blocked, FALSE) THEN 'blocked' ELSE 'available' END) AS exception_type
                     FROM operator_schedules
                     WHERE machinery_id = $1
                     ORDER BY available_date ASC
                     FOR UPDATE`,
                    [machineryId]
                ),
                client.query(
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
                       AND status IN ('pending', 'accepted')
                     FOR UPDATE`,
                    [machineryId]
                )
            ]);

            const operatorCheck = evaluateOperatorAvailability({
                listing,
                bookingDate,
                bookingEndDate,
                startTime,
                endTime,
                schedules: scheduleRes.rows || [],
                activeOperatorBookings: activeOpRes.rows || []
            });
            if (!operatorCheck.available) {
                await client.query("ROLLBACK");
                transactionOpen = false;
                return res.status(409).json({
                    code: "OPERATOR_UNAVAILABLE",
                    message: operatorCheck.reason || "Operator is unavailable on your selected date and hours.",
                    operator_availability: operatorCheck
                });
            }
            operatorScheduleSnapshot = buildBookingOperatorScheduleSnapshot({
                evaluation: operatorCheck,
                startTime,
                endTime,
                bookingDate,
                bookingEndDate
            });
        }

        const result = await client.query(
            `INSERT INTO bookings
                (farmer_id, machinery_id, booking_date, booking_end_date, start_time, end_time,
                 rental_rate, rental_unit, estimated_total,
                 operator_selected, operator_price_snapshot, operator_price_unit_snapshot,
                 operator_amount, machinery_amount, total_amount, operator_schedule_snapshot,
                 delivery_method, delivery_address, delivery_latitude, delivery_longitude,
                 delivery_charge_snapshot, delivery_status, status,
                 quantity, unit_price_snapshot, brand_snapshot, model_snapshot, inventory_reserved, inventory_restored)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16::JSONB,
                     $17, $18, $19, $20, $21, $22, 'pending',
                     $23, $24, $25, $26, $27, $28)
             RETURNING id, farmer_id, machinery_id,
                 GREATEST(COALESCE(quantity, 1), 1)::INT AS quantity,
                 COALESCE(unit_price_snapshot, rental_rate) AS unit_price_snapshot,
                 brand_snapshot, model_snapshot,
                 COALESCE(inventory_reserved, FALSE) AS inventory_reserved,
                 COALESCE(inventory_restored, FALSE) AS inventory_restored,
                 booking_date::TEXT AS booking_date,
                 COALESCE(booking_end_date, booking_date)::TEXT AS booking_end_date,
                 start_time::TEXT AS start_time,
                 end_time::TEXT AS end_time,
                 rental_rate, rental_unit, estimated_total,
                 COALESCE(operator_selected, FALSE) AS operator_selected,
                 operator_price_snapshot, operator_price_unit_snapshot,
                 COALESCE(operator_amount, 0) AS operator_amount,
                 COALESCE(machinery_amount, estimated_total) AS machinery_amount,
                 COALESCE(total_amount, estimated_total) AS total_amount,
                 operator_schedule_snapshot,
                 COALESCE(delivery_method, 'self_pickup') AS delivery_method,
                 delivery_address, delivery_latitude, delivery_longitude,
                 COALESCE(delivery_charge_snapshot, 0) AS delivery_charge_snapshot,
                 COALESCE(delivery_status, 'self_pickup') AS delivery_status,
                 status, created_at`,
            [
                req.user.id,
                machineryId,
                bookingDate,
                bookingEndDate,
                startTime,
                endTime,
                listing.price,
                pricing.machineryUnit,
                pricing.totalAmount,
                pricing.operatorSelected,
                pricing.operatorPriceSnapshot,
                pricing.operatorPriceUnitSnapshot,
                pricing.operatorAmount,
                pricing.machineryAmount,
                pricing.totalAmount,
                operatorScheduleSnapshot ? JSON.stringify(operatorScheduleSnapshot) : null,
                pricing.deliveryMethod,
                pricing.deliveryAddress,
                pricing.deliveryLatitude,
                pricing.deliveryLongitude,
                pricing.deliveryChargeSnapshot,
                pricing.deliveryStatus,
                pricing.quantity,
                pricing.machineryRate,
                listing.brand ?? null,
                listing.model ?? null,
                false,
                false
            ]
        );
        await client.query("COMMIT");
        transactionOpen = false;
        res.status(201).json({
            message: "Booking request sent. The machinery owner will review it.",
            booking: attachBookingRentalType(result.rows[0]),
            billing_breakdown: pricing
        });
    } catch (error) {
        if (transactionOpen) {
            try {
                await client.query("ROLLBACK");
            } catch (rollbackError) {
                console.error("Booking rollback failed:", rollbackError.message);
            }
        }
        console.error("Booking creation failed:", error.message);
        res.status(500).json({ message: "Booking failed. Your request was not saved." });
    } finally {
        client?.release();
    }
});

router.get("/farmer", authenticateToken, requireRole("farmer"), async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT b.id, b.farmer_id, b.machinery_id,
                    b.booking_date::TEXT AS booking_date,
                    COALESCE(b.booking_end_date, b.booking_date)::TEXT AS booking_end_date,
                    b.start_time::TEXT AS start_time,
                    b.end_time::TEXT AS end_time,
                    COALESCE(b.rental_rate, m.price)::NUMERIC AS rental_rate,
                    COALESCE(b.rental_unit, m.price_unit, 'day') AS rental_unit,
                    COALESCE(b.total_amount, b.estimated_total, m.price)::NUMERIC AS estimated_total,
                    COALESCE(b.operator_selected, FALSE) AS operator_selected,
                    b.operator_price_snapshot::NUMERIC AS operator_price_snapshot,
                    b.operator_price_unit_snapshot,
                    COALESCE(b.operator_amount, 0)::NUMERIC AS operator_amount,
                    COALESCE(b.machinery_amount, b.estimated_total, m.price)::NUMERIC AS machinery_amount,
                    COALESCE(b.total_amount, b.estimated_total, m.price)::NUMERIC AS total_amount,
                    b.operator_schedule_snapshot,
                    COALESCE(b.delivery_method, 'self_pickup') AS delivery_method,
                    b.delivery_address,
                    b.delivery_latitude,
                    b.delivery_longitude,
                    COALESCE(b.delivery_charge_snapshot, 0)::NUMERIC AS delivery_charge_snapshot,
                    COALESCE(b.delivery_status, CASE WHEN COALESCE(b.delivery_method, 'self_pickup') = 'delivery' THEN 'pending' ELSE 'self_pickup' END) AS delivery_status,
                    b.status, b.created_at,
                    (b.created_at + INTERVAL '2 hours') AS cancellation_deadline,
                    (b.created_at > NOW() - INTERVAL '2 hours') AS cancellation_allowed,
                    GREATEST(COALESCE(b.quantity, 1), 1)::INT AS quantity,
                    COALESCE(b.unit_price_snapshot, b.rental_rate, m.price)::NUMERIC AS unit_price_snapshot,
                    COALESCE(b.brand_snapshot, m.brand) AS brand,
                    COALESCE(b.model_snapshot, m.model) AS model,
                    GREATEST(COALESCE(m.total_quantity, 1), 1)::INT AS total_quantity,
                    GREATEST(COALESCE(m.available_quantity, GREATEST(COALESCE(m.total_quantity, 1), 1)), 0)::INT AS available_quantity,
                    m.operator_weekly_schedule,
                    m.name AS machinery_name, m.type AS machinery_type,
                    m.location, COALESCE(m.pickup_location, m.location) AS pickup_location,
                    COALESCE(m.delivery_available, FALSE) AS delivery_available,
                    m.delivery_price, m.delivery_service_area, m.delivery_max_distance_km, m.delivery_instructions,
                    m.latitude AS pickup_latitude, m.longitude AS pickup_longitude,
                    m.latitude, m.longitude,
                    m.price, m.price_unit,
                    COALESCE(m.operator_available, FALSE) AS operator_available,
                    m.operator_price, m.operator_price_unit, m.operator_description,
                    m.operator_experience,
                    m.image_url, m.specifications,
                    u.name AS owner_name,
                    CASE WHEN b.status = 'accepted' THEN u.phone ELSE NULL END AS owner_phone,
                    (SELECT c.id FROM conversations c WHERE c.farmer_id = b.farmer_id AND c.machinery_id = b.machinery_id LIMIT 1) AS conversation_id
             FROM bookings b
             JOIN machinery m ON b.machinery_id = m.id
             JOIN users u ON m.owner_id = u.id
             WHERE b.farmer_id = $1
             ORDER BY b.created_at DESC`,
            [req.user.id]
        );
        res.json((result.rows || []).map(attachBookingRentalType));
    } catch (error) {
        console.error("Farmer booking fetch failed:", error.message);
        res.status(500).json({ message: "Failed to fetch bookings" });
    }
});

router.get("/owner", authenticateToken, requireRole("owner"), async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT b.id, b.farmer_id, b.machinery_id,
                    b.booking_date::TEXT AS booking_date,
                    COALESCE(b.booking_end_date, b.booking_date)::TEXT AS booking_end_date,
                    b.start_time::TEXT AS start_time,
                    b.end_time::TEXT AS end_time,
                    COALESCE(b.rental_rate, m.price)::NUMERIC AS rental_rate,
                    COALESCE(b.rental_unit, m.price_unit, 'day') AS rental_unit,
                    COALESCE(b.total_amount, b.estimated_total, m.price)::NUMERIC AS estimated_total,
                    COALESCE(b.operator_selected, FALSE) AS operator_selected,
                    b.operator_price_snapshot::NUMERIC AS operator_price_snapshot,
                    b.operator_price_unit_snapshot,
                    COALESCE(b.operator_amount, 0)::NUMERIC AS operator_amount,
                    COALESCE(b.machinery_amount, b.estimated_total, m.price)::NUMERIC AS machinery_amount,
                    COALESCE(b.total_amount, b.estimated_total, m.price)::NUMERIC AS total_amount,
                    b.operator_schedule_snapshot,
                    COALESCE(b.delivery_method, 'self_pickup') AS delivery_method,
                    b.delivery_address,
                    b.delivery_latitude,
                    b.delivery_longitude,
                    COALESCE(b.delivery_charge_snapshot, 0)::NUMERIC AS delivery_charge_snapshot,
                    COALESCE(b.delivery_status, CASE WHEN COALESCE(b.delivery_method, 'self_pickup') = 'delivery' THEN 'pending' ELSE 'self_pickup' END) AS delivery_status,
                    b.status, b.created_at,
                    GREATEST(COALESCE(b.quantity, 1), 1)::INT AS quantity,
                    COALESCE(b.unit_price_snapshot, b.rental_rate, m.price)::NUMERIC AS unit_price_snapshot,
                    COALESCE(b.brand_snapshot, m.brand) AS brand,
                    COALESCE(b.model_snapshot, m.model) AS model,
                    GREATEST(COALESCE(m.total_quantity, 1), 1)::INT AS total_quantity,
                    GREATEST(COALESCE(m.available_quantity, GREATEST(COALESCE(m.total_quantity, 1), 1)), 0)::INT AS available_quantity,
                    m.operator_weekly_schedule,
                    m.name AS machinery_name, m.type AS machinery_type,
                    m.location, COALESCE(m.pickup_location, m.location) AS pickup_location,
                    COALESCE(m.delivery_available, FALSE) AS delivery_available,
                    m.delivery_price, m.delivery_service_area, m.delivery_max_distance_km, m.delivery_instructions,
                    m.latitude AS pickup_latitude, m.longitude AS pickup_longitude,
                    m.latitude, m.longitude,
                    m.price, m.price_unit,
                    COALESCE(m.operator_available, FALSE) AS operator_available,
                    m.operator_price, m.operator_price_unit, m.operator_description,
                    m.operator_experience,
                    m.image_url, m.specifications,
                    u.name AS farmer_name, u.phone AS farmer_phone, u.email AS farmer_email,
                    COALESCE(u.selected_location, u.farm_location) AS farmer_location,
                    COALESCE(u.selected_latitude, u.farm_latitude) AS farmer_latitude,
                    COALESCE(u.selected_longitude, u.farm_longitude) AS farmer_longitude,
                    (SELECT c.id FROM conversations c WHERE c.farmer_id = b.farmer_id AND c.machinery_id = b.machinery_id LIMIT 1) AS conversation_id
             FROM bookings b
             JOIN machinery m ON b.machinery_id = m.id
             JOIN users u ON b.farmer_id = u.id
             WHERE m.owner_id = $1
             ORDER BY b.created_at DESC`,
            [req.user.id]
        );
        res.json((result.rows || []).map(attachBookingRentalType));
    } catch (error) {
        console.error("Owner booking fetch failed:", error.message);
        res.status(500).json({ message: "Failed to fetch requests" });
    }
});

const handleBookingStatusUpdate = async (req, res) => {
    const { status } = req.body;
    const isOwner = req.user.role === "owner";
    const isFarmer = req.user.role === "farmer";
    const allowedStatus = isOwner
        ? ["accepted", "rejected", "completed"].includes(status)
            : isFarmer && status === "cancelled";
    if (!allowedStatus) {
        return res.status(400).json({ message: "This account cannot set the requested booking status." });
    }
    if (!/^\d+$/.test(req.params.id)) {
        return res.status(400).json({ message: "Invalid booking ID." });
    }

    let client;
    let transactionOpen = false;
    try {
        client = await pool.connect();
        await client.query("BEGIN");
        transactionOpen = true;

        const referenceResult = await client.query(
            `SELECT machinery_id
             FROM bookings
             WHERE id = $1`,
            [req.params.id]
        );
        if (!referenceResult.rows.length) {
            await client.query("ROLLBACK");
            transactionOpen = false;
            return res.status(404).json({ message: "Booking not found." });
        }

        const machineryResult = await client.query(
            `SELECT id,
                    GREATEST(COALESCE(total_quantity, 1), 1)::INT AS total_quantity,
                    GREATEST(COALESCE(available_quantity, GREATEST(COALESCE(total_quantity, 1), 1)), 0)::INT AS available_quantity,
                    GREATEST(COALESCE(booked_quantity, 0), 0)::INT AS booked_quantity,
                    COALESCE(is_paused, FALSE) AS is_paused
             FROM machinery WHERE id = $1 FOR UPDATE`,
            [referenceResult.rows[0].machinery_id]
        );
        if (!machineryResult.rows.length) {
            await client.query("ROLLBACK");
            transactionOpen = false;
            return res.status(404).json({ message: "Machinery listing not found." });
        }
        const machineryLockRow = machineryResult.rows[0];
        const hasInventorySchema = Object.prototype.hasOwnProperty.call(machineryLockRow, "total_quantity");

        const bookingResult = await client.query(
                `SELECT b.id, b.farmer_id, b.machinery_id,
                    GREATEST(COALESCE(b.quantity, 1), 1)::INT AS quantity,
                    COALESCE(b.operator_selected, FALSE) AS operator_selected,
                    COALESCE(b.inventory_reserved, FALSE) AS inventory_reserved,
                    COALESCE(b.inventory_restored, FALSE) AS inventory_restored,
                    b.booking_date::TEXT AS booking_date,
                    COALESCE(b.booking_end_date, b.booking_date)::TEXT AS booking_end_date,
                    b.start_time::TEXT AS start_time,
                    b.end_time::TEXT AS end_time,
                    b.status, b.created_at,
                    COALESCE(b.delivery_method, 'self_pickup') AS delivery_method,
                    COALESCE(b.delivery_status, 'self_pickup') AS delivery_status,
                    m.owner_id, m.availability,
                    COALESCE(m.blocked_dates, '[]'::JSONB) AS blocked_dates,
                    COALESCE(m.operator_available, FALSE) AS operator_available,
                    m.operator_price, m.operator_price_unit, m.operator_description, m.operator_experience,
                    m.operator_weekly_schedule,
                    (b.created_at > NOW() - INTERVAL '2 hours') AS cancellation_allowed,
                    (b.created_at + INTERVAL '2 hours') AS cancellation_deadline,
                    m.availability_start_date::TEXT, m.availability_end_date::TEXT,
                    m.availability_start_time::TEXT, m.availability_end_time::TEXT
             FROM bookings b
             JOIN machinery m ON m.id = b.machinery_id
             WHERE b.id = $1
             FOR UPDATE OF b`,
            [req.params.id]
        );
        const booking = bookingResult.rows[0];
        if (!booking) {
            await client.query("ROLLBACK");
            transactionOpen = false;
            return res.status(404).json({ message: "Booking not found." });
        }
        if (
            (isOwner && String(booking.owner_id) !== String(req.user.id)) ||
            (isFarmer && String(booking.farmer_id) !== String(req.user.id))
        ) {
            await client.query("ROLLBACK");
            transactionOpen = false;
            return res.status(403).json({ message: "You are not authorized to update this booking." });
        }

        const validTransition = isOwner
            ? (booking.status === "pending" && ["accepted", "rejected"].includes(status)) ||
                (booking.status === "accepted" && status === "completed")
            : ["pending", "accepted"].includes(booking.status) && status === "cancelled";
        if (!validTransition) {
            await client.query("ROLLBACK");
            transactionOpen = false;
            return res.status(409).json({
                message: "This booking can no longer be changed from its current status."
            });
        }

        if (isOwner && status === "accepted" && (
            !booking.availability ||
            !withinListingAvailability(booking, booking.booking_date, booking.booking_end_date, booking.start_time, booking.end_time)
        )) {
            await client.query("ROLLBACK");
            transactionOpen = false;
            return res.status(409).json({ message: "This listing is no longer available for the requested date and time." });
        }

        if (!isOwner && status === "cancelled") {
            if (booking.cancellation_allowed !== true) {
                await client.query("ROLLBACK");
                transactionOpen = false;
                return res.status(409).json({
                    message: "The 2-hour cancellation period has expired. This booking can no longer be cancelled by the farmer."
                });
            }
        }

        if (isOwner && status === "accepted") {
            const blockedConflictOnAccept = checkBlockedDatesOverlap(
                booking.blocked_dates,
                booking.booking_date,
                booking.booking_end_date
            );
            if (blockedConflictOnAccept) {
                await client.query("ROLLBACK");
                transactionOpen = false;
                return res.status(409).json({
                    code: "MACHINERY_DATE_BLOCKED",
                    message: `Cannot accept booking because ${blockedConflictOnAccept.date} is marked unavailable (${blockedConflictOnAccept.reason || "Blocked by owner"}).`
                });
            }
        }
        const bookingQty = Math.max(1, Number(booking.quantity ?? 1));
        const totalQty = hasInventorySchema ? Math.max(1, Number(machineryLockRow.total_quantity ?? 1)) : 1;
        const availQty = hasInventorySchema ? Math.max(0, Number(machineryLockRow.available_quantity ?? totalQty)) : 1;

        if (isOwner && status === "accepted") {
            if (hasInventorySchema && availQty < bookingQty) {
                await client.query("ROLLBACK");
                transactionOpen = false;
                return res.status(409).json({
                    code: "INSUFFICIENT_QUANTITY",
                    message: availQty <= 0
                        ? "All units of this machinery are currently booked."
                        : `Only ${availQty} unit(s) available; cannot confirm ${bookingQty} unit(s).`
                });
            }

            const conflict = await client.query(
                `SELECT id, booking_date::TEXT, COALESCE(booking_end_date, booking_date)::TEXT AS booking_end_date,
                        GREATEST(COALESCE(quantity, 1), 1)::INT AS quantity
                 FROM bookings
                 WHERE machinery_id = $1
                   AND id <> $2
                   AND booking_date <= $4::DATE
                   AND COALESCE(booking_end_date, booking_date) >= $3::DATE
                   AND status = 'accepted'`,
                [booking.machinery_id, booking.id, booking.booking_date, booking.booking_end_date]
            );
            const overlappingUnits = (conflict.rows || []).reduce(
                (sum, row) => sum + Math.max(1, Number(row.quantity || 1)),
                0
            );
            if ((totalQty <= 1 && conflict.rows.length) || (totalQty > 1 && overlappingUnits + bookingQty > totalQty)) {
                await client.query("ROLLBACK");
                transactionOpen = false;
                return res.status(409).json({
                    message: totalQty <= 1
                        ? "Another booking for this machinery has already been accepted for an overlapping date range."
                        : `Only ${Math.max(0, totalQty - overlappingUnits)} unit(s) available for those dates.`
                });
            }

            if (hasInventorySchema && booking.operator_selected === true) {
                const [opSchedRes, acceptedOpRes] = await Promise.all([
                    client.query(
                        `SELECT id, machinery_id, owner_id, available_date::TEXT AS available_date,
                                start_time::TEXT AS start_time, end_time::TEXT AS end_time,
                                breaks, blocked_slots, is_blocked, block_reason,
                                COALESCE(exception_type, 'available') AS exception_type
                         FROM operator_schedules
                         WHERE machinery_id = $1`,
                        [booking.machinery_id]
                    ),
                    client.query(
                        `SELECT id, booking_date::TEXT AS booking_date,
                                COALESCE(booking_end_date, booking_date)::TEXT AS booking_end_date,
                                start_time::TEXT AS start_time, end_time::TEXT AS end_time,
                                status, COALESCE(operator_selected, FALSE) AS operator_selected
                         FROM bookings
                         WHERE machinery_id = $1
                           AND id <> $2
                           AND COALESCE(operator_selected, FALSE) = TRUE
                           AND status = 'accepted'
                         FOR UPDATE`,
                        [booking.machinery_id, booking.id]
                    )
                ]);
                const opConfirmEval = evaluateOperatorAvailability({
                    listing: {
                        operator_available: booking.operator_available !== false,
                        operator_price: booking.operator_price,
                        operator_price_unit: booking.operator_price_unit,
                        operator_description: booking.operator_description,
                        operator_experience: booking.operator_experience,
                        operator_weekly_schedule: booking.operator_weekly_schedule,
                        availability_start_date: booking.availability_start_date,
                        availability_end_date: booking.availability_end_date
                    },
                    bookingDate: booking.booking_date,
                    bookingEndDate: booking.booking_end_date,
                    startTime: booking.start_time,
                    endTime: booking.end_time,
                    schedules: opSchedRes.rows || [],
                    activeOperatorBookings: acceptedOpRes.rows || [],
                    excludeBookingId: booking.id
                });
                if (!opConfirmEval.available) {
                    await client.query("ROLLBACK");
                    transactionOpen = false;
                    return res.status(409).json({
                        code: "OPERATOR_UNAVAILABLE",
                        message: opConfirmEval.reason || "Operator is no longer available for this booking slot."
                    });
                }
            }
        }

        const updated = await client.query(
            `UPDATE bookings
             SET status = $1
             WHERE id = $2
             RETURNING id, farmer_id, machinery_id,
                 booking_date::TEXT AS booking_date,
                 COALESCE(booking_end_date, booking_date)::TEXT AS booking_end_date,
                 start_time::TEXT AS start_time,
                 end_time::TEXT AS end_time,
                 rental_rate, rental_unit, estimated_total,
                 COALESCE(operator_selected, FALSE) AS operator_selected,
                 operator_price_snapshot, operator_price_unit_snapshot,
                 COALESCE(operator_amount, 0) AS operator_amount,
                 COALESCE(machinery_amount, estimated_total) AS machinery_amount,
                 COALESCE(total_amount, estimated_total) AS total_amount,
                 operator_schedule_snapshot,
                 COALESCE(delivery_method, 'self_pickup') AS delivery_method,
                 delivery_address, delivery_latitude, delivery_longitude,
                 COALESCE(delivery_charge_snapshot, 0) AS delivery_charge_snapshot,
                 COALESCE(delivery_status, 'self_pickup') AS delivery_status,
                 status, created_at`,
            [status, booking.id]
        );
        if (hasInventorySchema) {
            if (status === "accepted" && booking.inventory_reserved !== true) {
                await client.query(
                    `UPDATE machinery
                     SET booked_quantity = LEAST(total_quantity, booked_quantity + $1),
                         available_quantity = GREATEST(0, total_quantity - LEAST(total_quantity, booked_quantity + $1))
                     WHERE id = $2`,
                    [bookingQty, booking.machinery_id]
                );
                await client.query(
                    `UPDATE bookings SET inventory_reserved = TRUE, inventory_restored = FALSE WHERE id = $1`,
                    [booking.id]
                );
                if (updated.rows[0]) {
                    updated.rows[0].quantity = bookingQty;
                    updated.rows[0].inventory_reserved = true;
                    updated.rows[0].inventory_restored = false;
                }
            } else if (["cancelled", "completed"].includes(status) && booking.inventory_reserved === true && booking.inventory_restored !== true) {
                await client.query(
                    `UPDATE machinery
                     SET booked_quantity = GREATEST(0, booked_quantity - $1),
                         available_quantity = LEAST(total_quantity, total_quantity - GREATEST(0, booked_quantity - $1))
                     WHERE id = $2`,
                    [bookingQty, booking.machinery_id]
                );
                await client.query(
                    `UPDATE bookings SET inventory_restored = TRUE WHERE id = $1`,
                    [booking.id]
                );
                if (updated.rows[0]) {
                    updated.rows[0].quantity = bookingQty;
                    updated.rows[0].inventory_restored = true;
                }
            }
        }
        if (booking.delivery_method === "delivery") {
            const nextDeliveryStatus = status === "accepted"
                ? "scheduled"
                : (status === "completed" ? "delivered" : (["rejected", "cancelled"].includes(status) ? "cancelled" : (booking.delivery_status || "pending")));
            const delivStatusRes = await client.query(
                `UPDATE bookings SET delivery_status = $1 WHERE id = $2 RETURNING delivery_status`,
                [nextDeliveryStatus, booking.id]
            );
            if (updated.rows[0] && delivStatusRes.rows[0]) {
                updated.rows[0].delivery_status = delivStatusRes.rows[0].delivery_status;
            }
        }
        await client.query("COMMIT");
        transactionOpen = false;
        res.json({
            message: status === "accepted"
                ? "Booking Successfully Accepted"
                : `Booking ${status}.`,
            booking: attachBookingRentalType(updated.rows[0])
        });
    } catch (error) {
        if (transactionOpen) {
            try {
                await client.query("ROLLBACK");
            } catch (rollbackError) {
                console.error("Booking status rollback failed:", rollbackError.message);
            }
        }
        console.error("Booking status update failed:", error.message);
        res.status(500).json({ message: "Failed to update booking status." });
    } finally {
        client?.release();
    }
};

router.put("/:id/status", authenticateToken, handleBookingStatusUpdate);
router.patch("/:id/status", authenticateToken, handleBookingStatusUpdate);

// GET /api/bookings/:id/owner-contact
// Returns owner contact details ONLY if:
// 1. Authenticated user is the farmer who created the booking (farmer_id = req.user.id)
// 2. Booking status is 'accepted'
router.get("/:id/owner-contact", authenticateToken, requireRole("farmer"), async (req, res) => {
    if (!/^\d+$/.test(req.params.id)) {
        return res.status(400).json({ message: "Invalid booking ID." });
    }
    try {
        const result = await pool.query(
            `SELECT b.id, b.status, b.farmer_id, u.name AS owner_name, u.phone AS owner_phone
             FROM bookings b
             JOIN machinery m ON b.machinery_id = m.id
             JOIN users u ON m.owner_id = u.id
             WHERE b.id = $1`,
            [req.params.id]
        );
        if (!result.rows.length) {
            return res.status(404).json({ message: "Booking not found." });
        }
        const booking = result.rows[0];
        if (String(booking.farmer_id) !== String(req.user.id)) {
            return res.status(403).json({ message: "You are not authorized to view this booking's contact details." });
        }
        if (booking.status !== "accepted") {
            return res.status(403).json({
                message: "Owner phone number is only available after the booking request has been accepted."
            });
        }
        res.json({
            booking_id: booking.id,
            owner_name: booking.owner_name,
            owner_phone: booking.owner_phone
        });
    } catch (error) {
        console.error("Owner contact fetch failed:", error.message);
        res.status(500).json({ message: "Failed to fetch owner contact." });
    }
});

module.exports = router;
