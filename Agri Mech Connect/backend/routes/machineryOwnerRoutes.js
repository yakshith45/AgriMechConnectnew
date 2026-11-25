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
    getIndiaToday
} = require("../utils/dateAvailability");
const {
    verifyListingWithAI,
    recordVerificationAudit,
    extractListingImages,
    VERIFICATION_MESSAGES
} = require("../utils/aiVerifier");

const router = express.Router();
const PRICE_UNITS = ["hour", "day", "week"];
const MAX_IMAGE_DATA_URL_LENGTH = 4_200_000;
const MACHINERY_CATEGORIES = [
    "Tractor",
    "Harvester",
    "Tiller / Rotavator",
    "Power Tiller",
    "Adike (Arecanut) Sprayer",
    "Agricultural Drone",
    "Trailer",
    "Other Machinery"
];

router.use(authenticateToken, requireRole("owner", "farmer"));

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

router.get("/", async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT m.id, m.owner_id, m.name, m.type, m.brand, m.model,
                    m.description, m.price, m.price_unit, m.specifications,
                    m.location, m.latitude, m.longitude, m.image_url,
                    m.availability, m.admin_active, m.created_at,
                    m.verification_status, m.verification_confidence, m.verification_reason,
                    m.ai_detected_category, m.verified_at, m.admin_verification_note,
                    m.availability_start_date::TEXT AS availability_start_date,
                    m.availability_end_date::TEXT AS availability_end_date,
                    m.availability_start_time::TEXT AS availability_start_time,
                    m.availability_end_time::TEXT AS availability_end_time,
                    COALESCE(b_stats.total_bookings_count, 0) AS total_bookings_count,
                    COALESCE(b_stats.pending_bookings_count, 0) AS pending_bookings_count,
                    COALESCE(b_stats.accepted_bookings_count, 0) AS accepted_bookings_count,
                    COALESCE(b_stats.active_bookings, '[]'::json) AS active_bookings
             FROM machinery m
             LEFT JOIN (
                 SELECT b.machinery_id,
                        COUNT(*)::INT AS total_bookings_count,
                        COUNT(*) FILTER (WHERE b.status = 'pending')::INT AS pending_bookings_count,
                        COUNT(*) FILTER (WHERE b.status = 'accepted')::INT AS accepted_bookings_count,
                        COALESCE(json_agg(json_build_object(
                            'id', b.id,
                            'booking_date', b.booking_date::TEXT,
                            'booking_end_date', COALESCE(b.booking_end_date, b.booking_date)::TEXT,
                            'start_time', b.start_time::TEXT,
                            'end_time', b.end_time::TEXT,
                            'status', b.status,
                            'farmer_name', u.name,
                            'farmer_phone', u.phone,
                            'estimated_total', b.estimated_total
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
            return {
                ...listing,
                ...availabilityInfo
            };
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

router.post("/", async (req, res) => {
    const parsed = validateListing(req.body);
    if (parsed.error) return res.status(400).json({ message: parsed.error });
    const listing = parsed.fields;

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
        const verification = await verifyListingWithAI(pool, {
            ownerId: req.user.id,
            name: listing.name,
            type: listing.type,
            brand: listing.brand || "",
            model: listing.model || "",
            description: listing.description || "",
            image_url: listing.image_url,
            images: uploadedImages
        });

        if (verification.status === "missing_image") {
            return res.status(400).json({
                message: VERIFICATION_MESSAGES.missing_image,
                verification_status: "rejected"
            });
        }

        const isApproved = verification.status === "approved";
        const effectiveAvailability = verification.status === "rejected"
            ? false
            : (listing.availability ?? true);
        const verifiedAt = isApproved ? new Date().toISOString() : null;

        const result = await pool.query(
            `INSERT INTO machinery
                (owner_id, name, type, brand, model, description, price,
                 price_unit, specifications, location, latitude, longitude,
                 image_url, availability, availability_start_date, availability_end_date,
                 availability_start_time, availability_end_time,
                 admin_active, verification_status, verification_confidence,
                 verification_reason, ai_detected_category, ai_raw_scores, verified_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::JSONB,$10,$11,$12,$13,$14,$15,$16,$17,$18,
                     $19,$20,$21,$22,$23,$24::JSONB,$25)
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
                listing.image_url ?? uploadedImages[0] ?? null,
                effectiveAvailability,
                listing.availability_start_date,
                listing.availability_end_date,
                listing.availability_start_time,
                listing.availability_end_time,
                isApproved,
                verification.status,
                verification.confidence,
                verification.reason,
                verification.detectedCategory,
                JSON.stringify(verification.scores || {}),
                verifiedAt
            ]
        );
        const inserted = result.rows[0];
        await recordVerificationAudit(pool, {
            machineryId: inserted.id,
            ownerId: req.user.id,
            imageUrl: inserted.image_url,
            listingName: inserted.name,
            selectedCategory: inserted.type,
            verification
        });

        const httpStatus = verification.status === "rejected"
            ? 422
            : (verification.status === "manual_review" ? 202 : 201);

        res.status(httpStatus).json({
            message: verification.userMessage,
            verification_status: verification.status,
            verification: {
                status: verification.status,
                confidence: verification.confidence,
                detected_category: verification.detectedCategory,
                reason: verification.reason,
                model: verification.model,
                service_available: verification.serviceAvailable
            },
            machinery: inserted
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
    if (!Object.keys(listing).length) {
        return res.status(400).json({ message: "Provide at least one listing field to update." });
    }

    try {
        const existingRes = await pool.query(
            `SELECT id, owner_id, name, type, brand, model, description, image_url,
                    availability, admin_active, verification_status
             FROM machinery
             WHERE owner_id = $1`,
            [req.user.id]
        );
        const existing = existingRes.rows.find(row => String(row.id) === String(req.params.id));
        if (!existing) {
            return res.status(404).json({ message: "Machinery listing not found" });
        }

        const visualOrTextChanged = ["name", "type", "brand", "model", "description", "image_url", "images"]
            .some(key => listing[key] !== undefined);
        const mergedImages = extractListingImages({
            image_url: listing.image_url !== undefined ? listing.image_url : existing.image_url,
            images: listing.images
        });

        if (listing.availability === true && !visualOrTextChanged &&
            ((existing.verification_status && existing.verification_status !== "approved") || existing.admin_active === false)) {
            return res.status(403).json({
                message: "This listing requires AI or Admin verification before it can be activated."
            });
        }

        let verification = null;
        if (visualOrTextChanged && (mergedImages.length > 0 || listing.image_url !== undefined || listing.images !== undefined)) {
            if (!mergedImages.length) {
                return res.status(400).json({
                    message: VERIFICATION_MESSAGES.missing_image,
                    verification_status: "rejected"
                });
            }
            verification = await verifyListingWithAI(pool, {
                ownerId: req.user.id,
                listingId: existing.id,
                name: listing.name ?? existing.name,
                type: listing.type ?? existing.type,
                brand: listing.brand !== undefined ? listing.brand : (existing.brand || ""),
                model: listing.model !== undefined ? listing.model : (existing.model || ""),
                description: listing.description !== undefined ? listing.description : (existing.description || ""),
                image_url: mergedImages[0],
                images: mergedImages
            });
        }

        const effectiveAvailability = verification
            ? (verification.status === "rejected" ? false : (listing.availability ?? null))
            : (listing.availability ?? null);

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
                 availability = COALESCE($13, availability),
                 availability_start_date = CASE WHEN $14 THEN $15::DATE ELSE availability_start_date END,
                 availability_end_date = CASE WHEN $16 THEN $17::DATE ELSE availability_end_date END,
                 availability_start_time = CASE WHEN $18 THEN $19::TIME ELSE availability_start_time END,
                 availability_end_time = CASE WHEN $20 THEN $21::TIME ELSE availability_end_time END,
                 admin_active = CASE WHEN $24::BOOLEAN THEN $25 ELSE admin_active END,
                 verification_status = CASE WHEN $24::BOOLEAN THEN $26 ELSE verification_status END,
                 verification_confidence = CASE WHEN $24::BOOLEAN THEN $27 ELSE verification_confidence END,
                 verification_reason = CASE WHEN $24::BOOLEAN THEN $28 ELSE verification_reason END,
                 ai_detected_category = CASE WHEN $24::BOOLEAN THEN $29 ELSE ai_detected_category END,
                 ai_raw_scores = CASE WHEN $24::BOOLEAN THEN $30::JSONB ELSE ai_raw_scores END,
                 verified_at = CASE WHEN $24::BOOLEAN THEN $31 ELSE verified_at END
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
                listing.image_url ?? null,
                effectiveAvailability,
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
                Boolean(verification),
                verification ? (verification.status === "approved") : null,
                verification ? verification.status : null,
                verification ? verification.confidence : null,
                verification ? verification.reason : null,
                verification ? verification.detectedCategory : null,
                verification ? JSON.stringify(verification.scores || {}) : null,
                verification && verification.status === "approved" ? new Date().toISOString() : null
            ]
        );
        if (!result.rows.length) {
            return res.status(404).json({ message: "Machinery listing not found" });
        }
        const updated = result.rows[0];
        if (verification) {
            await recordVerificationAudit(pool, {
                machineryId: updated.id,
                ownerId: req.user.id,
                imageUrl: updated.image_url,
                listingName: updated.name,
                selectedCategory: updated.type,
                verification
            });
        }
        const httpStatus = verification?.status === "rejected"
            ? 422
            : (verification?.status === "manual_review" ? 202 : 200);
        res.status(httpStatus).json({
            message: verification ? verification.userMessage : "Machinery updated successfully",
            verification_status: verification?.status || updated.verification_status || "approved",
            verification: verification ? {
                status: verification.status,
                confidence: verification.confidence,
                detected_category: verification.detectedCategory,
                reason: verification.reason,
                model: verification.model,
                service_available: verification.serviceAvailable
            } : null,
            machinery: updated
        });
    } catch (error) {
        console.error("Machinery listing update failed:", error.message);
        res.status(500).json({ message: "Failed to update machinery" });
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
