"use strict";

const { daysBetweenInclusive } = require("./dateAvailability");
const {
    distanceBetweenCoordinatesKm,
    isWithinLocationRadius,
    LOCATION_RADIUS_KM
} = require("../config/location");

const OPERATOR_PRICE_UNITS = ["hour", "day", "week"];
const DELIVERY_METHODS = ["delivery", "self_pickup"];

function normalizeDeliveryMethod(value) {
    if (value === undefined || value === null || value === "") return "self_pickup";
    const norm = String(value).trim().toLowerCase();
    return DELIVERY_METHODS.includes(norm) ? norm : null;
}

function roundCurrency(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return 0;
    return Math.round((num + Number.EPSILON) * 100) / 100;
}

function normalizePriceUnit(unit, fallback = "day") {
    const normalized = String(unit || fallback).trim().toLowerCase();
    return OPERATOR_PRICE_UNITS.includes(normalized) ? normalized : fallback;
}

/**
 * Computes exact booking duration metrics from inclusive calendar dates and daily clock times.
 * - Hourly: actual daily booking hours * inclusive booking days
 * - Daily: inclusive calendar days (YYYY-MM-DD start..end)
 * - Weekly: explicit 7-day period (inclusive days / 7)
 */
function calculateBookingDuration(bookingDate, bookingEndDate, startTime, endTime) {
    const startStr = String(bookingDate).slice(0, 10);
    const endStr = String(bookingEndDate || bookingDate).slice(0, 10);
    const days = Math.max(1, daysBetweenInclusive(startStr, endStr));

    const [startHour, startMinute] = String(startTime).split(":").map(Number);
    const [endHour, endMinute] = String(endTime).split(":").map(Number);
    const dailyMinutes = (endHour * 60 + endMinute) - (startHour * 60 + startMinute);
    const hoursPerDay = dailyMinutes > 0 ? dailyMinutes / 60 : 0;
    const totalHours = hoursPerDay * days;
    const weeks = days / 7;

    return {
        days,
        hoursPerDay: Math.round(hoursPerDay * 10000) / 10000,
        totalHours: Math.round(totalHours * 10000) / 10000,
        weeks: Math.round(weeks * 10000) / 10000,
        rawHoursPerDay: hoursPerDay,
        rawTotalHours: totalHours,
        rawWeeks: weeks
    };
}

/**
 * Calculates rental amount for a rate and unit ('hour', 'day', or 'week').
 * Weekly pricing strictly uses a 7-day period (days / 7).
 */
function calculateChargeForUnit(rate, unit, duration) {
    const safeRate = Number(rate);
    const safeUnit = normalizePriceUnit(unit, "day");
    if (!Number.isFinite(safeRate) || safeRate < 0) {
        return { unit: safeUnit, billingUnits: 0, amount: 0, formulaLabel: "" };
    }

    if (safeUnit === "hour") {
        const amount = roundCurrency(safeRate * duration.rawTotalHours);
        return {
            unit: "hour",
            billingUnits: duration.totalHours,
            amount,
            formulaLabel: `${duration.totalHours} hr${duration.totalHours === 1 ? "" : "s"} (${duration.days} day${duration.days === 1 ? "" : "s"} × ${duration.hoursPerDay} hrs/day)`
        };
    }

    if (safeUnit === "week") {
        const amount = roundCurrency(safeRate * duration.rawWeeks);
        return {
            unit: "week",
            billingUnits: duration.weeks,
            amount,
            formulaLabel: `${duration.days} day${duration.days === 1 ? "" : "s"} ÷ 7-day week (${Number(duration.weeks.toFixed(2))} wk${duration.weeks === 1 ? "" : "s"})`
        };
    }

    const amount = roundCurrency(safeRate * duration.days);
    return {
        unit: "day",
        billingUnits: duration.days,
        amount,
        formulaLabel: `${duration.days} day${duration.days === 1 ? "" : "s"}`
    };
}

/**
 * Server-authoritative booking pricing calculator.
 * Never trusts client-submitted prices or subtotals.
 */
function calculateBookingPricing({
    listing,
    bookingDate,
    bookingEndDate,
    startTime,
    endTime,
    quantity = 1,
    operatorSelected = false,
    deliveryMethod = "self_pickup",
    deliveryAddress = null,
    deliveryLatitude = null,
    deliveryLongitude = null
}) {
    const parsedQuantity = quantity === undefined || quantity === null ? 1 : Number(quantity);
    if (!Number.isInteger(parsedQuantity) || parsedQuantity < 1) {
        return { error: "Quantity must be a positive whole number of at least 1.", statusCode: 400 };
    }
    if (operatorSelected !== undefined && typeof operatorSelected !== "boolean") {
        return { error: "Operator selection must be true or false.", statusCode: 400 };
    }

    const normalizedDeliveryMethod = normalizeDeliveryMethod(deliveryMethod);
    if (!normalizedDeliveryMethod) {
        return { error: "Delivery method must be 'delivery' or 'self_pickup'.", statusCode: 400 };
    }

    const wantsOperator = operatorSelected === true;
    const listingOffersOperator = Boolean(listing?.operator_available) &&
        listing?.operator_price != null &&
        Number.isFinite(Number(listing.operator_price)) &&
        Number(listing.operator_price) > 0 &&
        OPERATOR_PRICE_UNITS.includes(String(listing.operator_price_unit || "day").trim().toLowerCase());

    if (wantsOperator && !listingOffersOperator) {
        return {
            error: "Operator service is not available for this machinery listing.",
            statusCode: 400
        };
    }

    const wantsDelivery = normalizedDeliveryMethod === "delivery";
    let sanitizedDeliveryAddress = null;
    let parsedDeliveryLat = null;
    let parsedDeliveryLng = null;
    let deliveryDistanceKm = null;
    let deliveryChargeSnapshot = 0;

    if (wantsDelivery) {
        const listingOffersDelivery = Boolean(listing?.delivery_available) &&
            listing?.delivery_price != null &&
            Number.isFinite(Number(listing.delivery_price)) &&
            Number(listing.delivery_price) >= 0;
        if (!listingOffersDelivery) {
            return {
                error: "Owner delivery is not available for this machinery listing. Choose Self-Pickup instead.",
                statusCode: 400
            };
        }
        if (typeof deliveryAddress !== "string" || deliveryAddress.trim().length < 3 || deliveryAddress.trim().length > 300) {
            return {
                error: "Provide a delivery address (3 to 300 characters) when Owner Delivery is selected.",
                statusCode: 400
            };
        }
        sanitizedDeliveryAddress = deliveryAddress.trim();

        const hasLat = deliveryLatitude !== undefined && deliveryLatitude !== null && deliveryLatitude !== "";
        const hasLng = deliveryLongitude !== undefined && deliveryLongitude !== null && deliveryLongitude !== "";
        if (hasLat !== hasLng) {
            return {
                error: "Provide both delivery latitude and longitude coordinates, or leave both blank.",
                statusCode: 400
            };
        }
        if (hasLat && hasLng) {
            const latNum = Number(deliveryLatitude);
            const lngNum = Number(deliveryLongitude);
            if (!Number.isFinite(latNum) || latNum < -90 || latNum > 90 ||
                !Number.isFinite(lngNum) || lngNum < -180 || lngNum > 180) {
                return { error: "Delivery coordinates must be valid latitude and longitude values.", statusCode: 400 };
            }
            if (!isWithinLocationRadius(latNum, lngNum)) {
                return {
                    error: `Delivery address must stay within the ${LOCATION_RADIUS_KM} km Sullia service area.`,
                    statusCode: 400
                };
            }
            parsedDeliveryLat = latNum;
            parsedDeliveryLng = lngNum;

            const pickupLat = listing?.pickup_latitude ?? listing?.latitude;
            const pickupLng = listing?.pickup_longitude ?? listing?.longitude;
            if (pickupLat != null && pickupLng != null &&
                Number.isFinite(Number(pickupLat)) && Number.isFinite(Number(pickupLng))) {
                deliveryDistanceKm = Math.round(
                    distanceBetweenCoordinatesKm(Number(pickupLat), Number(pickupLng), latNum, lngNum) * 100
                ) / 100;
            }
            const maxDist = listing?.delivery_max_distance_km != null ? Number(listing.delivery_max_distance_km) : null;
            if (maxDist != null && Number.isFinite(maxDist) && maxDist > 0 && deliveryDistanceKm != null && deliveryDistanceKm > maxDist) {
                return {
                    error: `Delivery location is ${deliveryDistanceKm} km away, outside the owner's maximum delivery distance of ${maxDist} km.`,
                    statusCode: 400
                };
            }
        }
        deliveryChargeSnapshot = roundCurrency(listing.delivery_price);
    }

    const duration = calculateBookingDuration(bookingDate, bookingEndDate, startTime, endTime);
    const machineryUnit = normalizePriceUnit(listing?.price_unit, "day");
    const machineryCalc = calculateChargeForUnit(listing?.price, machineryUnit, duration);

    let operatorPriceSnapshot = null;
    let operatorPriceUnitSnapshot = null;
    let operatorCalc = { unit: null, billingUnits: 0, amount: 0, formulaLabel: "Not selected" };

    if (wantsOperator) {
        operatorPriceSnapshot = roundCurrency(listing.operator_price);
        operatorPriceUnitSnapshot = normalizePriceUnit(listing.operator_price_unit, "day");
        operatorCalc = calculateChargeForUnit(operatorPriceSnapshot, operatorPriceUnitSnapshot, duration);
    }

    const unitMachineryAmount = machineryCalc.amount;
    const machineryAmount = roundCurrency(unitMachineryAmount * parsedQuantity);
    const operatorAmount = wantsOperator ? operatorCalc.amount : 0;
    const totalAmount = roundCurrency(machineryAmount + operatorAmount + deliveryChargeSnapshot);

    return {
        quantity: parsedQuantity,
        duration,
        machineryRate: roundCurrency(listing?.price),
        machineryUnit,
        unitMachineryAmount,
        machineryAmount,
        machineryFormula: parsedQuantity > 1
            ? `${machineryCalc.formulaLabel} × ${parsedQuantity} units`
            : machineryCalc.formulaLabel,
        operatorSelected: wantsOperator,
        operatorPriceSnapshot,
        operatorPriceUnitSnapshot,
        operatorAmount,
        operatorFormula: operatorCalc.formulaLabel,
        deliveryMethod: normalizedDeliveryMethod,
        deliveryAddress: sanitizedDeliveryAddress,
        deliveryLatitude: parsedDeliveryLat,
        deliveryLongitude: parsedDeliveryLng,
        deliveryDistanceKm,
        deliveryChargeSnapshot,
        deliveryStatus: wantsDelivery ? "pending" : "self_pickup",
        totalAmount
    };
}

module.exports = {
    OPERATOR_PRICE_UNITS,
    DELIVERY_METHODS,
    normalizeDeliveryMethod,
    roundCurrency,
    normalizePriceUnit,
    calculateBookingDuration,
    calculateChargeForUnit,
    calculateBookingPricing
};
