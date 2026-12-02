"use strict";

const { daysBetweenInclusive } = require("./dateAvailability");

const OPERATOR_PRICE_UNITS = ["hour", "day", "week"];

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
    operatorSelected = false
}) {
    if (operatorSelected !== undefined && typeof operatorSelected !== "boolean") {
        return { error: "Operator selection must be true or false.", statusCode: 400 };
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

    const machineryAmount = machineryCalc.amount;
    const operatorAmount = wantsOperator ? operatorCalc.amount : 0;
    const totalAmount = roundCurrency(machineryAmount + operatorAmount);

    return {
        duration,
        machineryRate: roundCurrency(listing?.price),
        machineryUnit,
        machineryAmount,
        machineryFormula: machineryCalc.formulaLabel,
        operatorSelected: wantsOperator,
        operatorPriceSnapshot,
        operatorPriceUnitSnapshot,
        operatorAmount,
        operatorFormula: operatorCalc.formulaLabel,
        totalAmount
    };
}

module.exports = {
    OPERATOR_PRICE_UNITS,
    roundCurrency,
    normalizePriceUnit,
    calculateBookingDuration,
    calculateChargeForUnit,
    calculateBookingPricing
};
