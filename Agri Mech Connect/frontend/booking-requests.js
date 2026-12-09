/**
 * AgriMachConnect - Owner Dashboard Booking Requests Management
 * Handles real machinery listing photo rendering, thumbnail gallery,
 * inclusive date range & duration calculations, 12-hour AM/PM time formatting,
 * interactive Leaflet pickup/farmer location map, booking status timeline,
 * and seamless cross-tab synchronization.
 */

const token = localStorage.getItem("token");
const container = document.getElementById("bookingList");
const message = document.getElementById("bookingMessage");

// Modal & 3D Flip-Card State
const detailsModal = document.getElementById("ownerBookingDetailsModal");
const modalCloseBtn = document.getElementById("closeOwnerBookingModal");
const modalBottomCloseBtn = document.getElementById("ownerBookingModalCloseBtn");
const flippedBookingIds = new Set();
const inlineBookingMaps = new Map();
const flipMapCleanupTimers = new Map();
const flipInvalidateTimers = new Map();
let currentBookingsCache = [];
let lastBookingsSignature = null;

function ownerHeaders(json = false) {
    return {
        ...(json ? { "Content-Type": "application/json" } : {}),
        Authorization: `Bearer ${localStorage.getItem("token") || token}`
    };
}

function showOwnerMessage(text, error = false) {
    if (!message) return;
    message.className = `form-feedback ${error ? "error" : "success"}`;
    message.textContent = text;
}

// ==========================================================================
// Timezone-Safe Date & Duration Utilities
// ==========================================================================

function parseYMD(dateStr) {
    if (!dateStr) return null;
    const parts = String(dateStr).slice(0, 10).split("-").map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return null;
    return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
}

/**
 * Calculates number of inclusive calendar days between two YYYY-MM-DD strings.
 * e.g., 04 Nov 2026 to 07 Nov 2026 -> 4 days (04, 05, 06, 07 inclusive).
 */
function calculateInclusiveDays(startDateStr, endDateStr) {
    const start = parseYMD(startDateStr);
    const end = parseYMD(endDateStr || startDateStr);
    if (!start || !end) return 1;
    const diffMs = end.getTime() - start.getTime();
    if (diffMs < 0) return 1;
    const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
    return diffDays + 1; // inclusive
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

function formatPeriodLong(startDateStr, endDateStr) {
    if (!startDateStr) return "";
    const startYMD = String(startDateStr).slice(0, 10);
    const endYMD = endDateStr ? String(endDateStr).slice(0, 10) : startYMD;
    if (startYMD === endYMD) {
        return formatDateLong(startYMD);
    }
    return `${formatDateLong(startYMD)} – ${formatDateLong(endYMD)}`;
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

function formatInr(amount) {
    const val = Number(amount || 0);
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0
    }).format(val);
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

function bookingCategory(type) {
    const normalized = String(type || "").toLowerCase();
    if (normalized.includes("adike") || normalized.includes("arecanut") || normalized.includes("areca")) {
        return { icon: "🌴", label: "Adike (Arecanut) Sprayer", defaultImage: "images/Areca Palm Orchard Sprayer in Mist.png" };
    }
    if (normalized.includes("power tiller") || normalized.includes("powertiller")) {
        return { icon: "⚙️", label: "Power Tiller", defaultImage: "images/Walk-Behind-Power-Tiller.jpg" };
    }
    if (normalized.includes("tractor")) {
        return { icon: "🚜", label: "Tractor", defaultImage: "images/Mahindra Tractor in Sunny Fields.png" };
    }
    if (normalized.includes("harvester") || normalized.includes("combine")) {
        return { icon: "🌾", label: "Harvester", defaultImage: "images/8. Combine Harvester Working, Uses, and Importance-min (1)_0.jpg.jpeg" };
    }
    if (normalized.includes("tiller") || normalized.includes("rotavator") || normalized.includes("cultivator")) {
        return { icon: "⚙️", label: "Tiller / Rotavator", defaultImage: "images/Tractor-Mounted-Rotavator.jpg" };
    }
    if (normalized.includes("drone")) {
        return { icon: "🛸", label: "Agricultural Drone", defaultImage: "images/Agricultural Drone Spraying Green Crops.png" };
    }
    if (normalized.includes("trailer")) {
        return { icon: "🚛", label: "Trailer", defaultImage: "images/trailer.jpg" };
    }
    return { icon: "🛠️", label: "Other Machinery", defaultImage: "images/All Machinery_ Modern Farm Lineup.png" };
}

/**
 * Extracts all valid image URLs/data-URIs associated with a booking's machinery listing.
 * Checks primary image_url from database and any additional photos in specifications.
 * Returns an array with at least one valid image source.
 */
function getBookingImages(booking) {
    const images = [];
    const seen = new Set();

    function add(src) {
        if (!src || typeof src !== "string") return;
        const trimmed = src.trim();
        if (trimmed && !seen.has(trimmed)) {
            seen.add(trimmed);
            images.push(trimmed);
        }
    }

    // 1. Direct listing image_url from database
    add(booking?.image_url);

    // 2. Specifications photo array or additional images
    let specs = booking?.specifications;
    if (typeof specs === "string") {
        try { specs = JSON.parse(specs); } catch (e) {}
    }
    if (specs && typeof specs === "object") {
        const candidateArrays = [specs.images, specs.photos, specs.gallery, specs.image_urls];
        for (const arr of candidateArrays) {
            if (Array.isArray(arr)) {
                arr.forEach(add);
            }
        }
        if (typeof specs.image === "string") add(specs.image);
    }

    // 3. Fallback to category default image ONLY if no real listing image exists
    if (images.length === 0) {
        const cat = bookingCategory(booking?.machinery_type);
        if (cat.defaultImage) {
            images.push(cat.defaultImage);
        }
    }

    return images;
}

// ==========================================================================
// Coordinate, Timing & Pricing Helpers
// ==========================================================================

function parseCoordinate(value) {
    if (value === null || value === undefined) return null;
    const raw = String(value).trim();
    if (!raw) return null;
    const num = Number(raw);
    return Number.isFinite(num) ? num : null;
}

function hasValidCoords(lat, lng) {
    return (
        lat !== null &&
        lng !== null &&
        lat >= -90 &&
        lat <= 90 &&
        lng >= -180 &&
        lng <= 180 &&
        (lat !== 0 || lng !== 0)
    );
}

function formatBookingTimeRange(startTime, endTime) {
    const startFmt = formatTime12h(startTime);
    const endFmt = formatTime12h(endTime);
    if (startFmt && endFmt) return `${startFmt} – ${endFmt}`;
    if (startFmt) return `From ${startFmt}`;
    if (endFmt) return `Until ${endFmt}`;
    return "";
}

function parseBookingSpecs(rawSpecs) {
    let specs = rawSpecs;
    if (typeof specs === "string") {
        try {
            specs = JSON.parse(specs);
        } catch (e) {
            specs = null;
        }
    }
    return specs && typeof specs === "object" ? specs : null;
}

function buildGoogleMapsUrl(pickupLat, pickupLng, pickupLoc) {
    if (hasValidCoords(pickupLat, pickupLng)) {
        return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${pickupLat},${pickupLng}`)}`;
    }
    if (pickupLoc && String(pickupLoc).trim()) {
        return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(String(pickupLoc).trim())}`;
    }
    return null;
}

function getBookingStatusLabels() {
    const tSt = window.AgriMachI18n ? AgriMachI18n.t : (k, fb) => fb;
    return {
        pending: tSt("status.pending", "Pending Confirmation"),
        accepted: tSt("status.accepted", "Booking Accepted"),
        rejected: tSt("status.rejected", "Booking Rejected"),
        cancelled: tSt("status.cancelled", "Cancelled by Farmer"),
        completed: tSt("status.completed", "Completed")
    };
}

function getBookingCardStatusLabels() {
    const tSt = window.AgriMachI18n ? AgriMachI18n.t : (k, fb) => fb;
    return {
        pending: tSt("status.pending", "Pending"),
        accepted: tSt("status.accepted", "Accepted"),
        rejected: tSt("status.rejected", "Rejected"),
        cancelled: tSt("status.cancelled", "Cancelled"),
        completed: tSt("status.completed", "Completed")
    };
}

function getBookingComputedMetrics(booking) {
    const startDate = booking.booking_date;
    const endDate = booking.booking_end_date || booking.booking_date;
    const inclusiveDays = calculateInclusiveDays(startDate, endDate);
    const durationText = `${inclusiveDays} ${inclusiveDays === 1 ? "day" : "days"}`;
    const timeRangeStr = formatBookingTimeRange(booking.start_time, booking.end_time);
    const rentalRate = booking.unit_price_snapshot != null
        ? Number(booking.unit_price_snapshot)
        : (booking.rental_rate != null ? Number(booking.rental_rate) : Number(booking.price || 0));
    const rentalUnit = booking.rental_unit || booking.price_unit || "day";
    const quantity = Math.max(1, Number.isFinite(Number(booking.quantity)) ? Math.floor(Number(booking.quantity)) : 1);
    const fallbackMachineryAmount = rentalRate * quantity * (rentalUnit === "hour" ? inclusiveDays * 8 : (rentalUnit === "week" ? inclusiveDays / 7 : inclusiveDays));
    const operatorSelected = booking.operator_selected === true;
    const operatorPriceSnapshot = booking.operator_price_snapshot != null
        ? Number(booking.operator_price_snapshot)
        : (operatorSelected && booking.operator_price != null ? Number(booking.operator_price) : null);
    const operatorPriceUnit = booking.operator_price_unit_snapshot || booking.operator_price_unit || "day";
    const operatorAmount = booking.operator_amount != null ? Number(booking.operator_amount) : 0;
    const deliveryMethod = booking.delivery_method === "delivery" ? "delivery" : "self_pickup";
    const deliveryMethodLabel = deliveryMethod === "delivery" ? "Owner Delivery" : "Self-Pickup";
    const deliveryCharge = booking.delivery_charge_snapshot != null ? Number(booking.delivery_charge_snapshot) : 0;
    const deliveryAddress = booking.delivery_address ? String(booking.delivery_address).trim() : null;
    const deliveryStatus = booking.delivery_status || (deliveryMethod === "delivery" ? "pending" : "self_pickup");
    const machineryAmount = booking.machinery_amount != null
        ? Number(booking.machinery_amount)
        : (booking.total_amount != null
            ? Math.max(0, Number(booking.total_amount) - operatorAmount - deliveryCharge)
            : (booking.estimated_total != null ? Number(booking.estimated_total) : fallbackMachineryAmount));
    const totalAmount = booking.total_amount != null
        ? Number(booking.total_amount)
        : (booking.estimated_total != null ? Number(booking.estimated_total) : (machineryAmount + operatorAmount + deliveryCharge));
    const pickupLoc = booking.pickup_location || booking.location || "Location provided by owner";
    const pickupLat = parseCoordinate(booking.pickup_latitude ?? booking.latitude);
    const pickupLng = parseCoordinate(booking.pickup_longitude ?? booking.longitude);
    const farmerLat = parseCoordinate(booking.farmer_latitude);
    const farmerLng = parseCoordinate(booking.farmer_longitude);

    let operatorScheduleText = "";
    if (operatorSelected) {
        const snap = booking.operator_schedule_snapshot;
        const dates = snap && typeof snap === "object" && Array.isArray(snap.dates) ? snap.dates : [];
        const allFullDay = dates.length > 0 && dates.every(d => {
            const wh = d.working_hours || {};
            return String(wh.start_time || "").slice(0, 5) === "00:00" && String(wh.end_time || "").slice(0, 5) === "23:59";
        });
        if (allFullDay) {
            operatorScheduleText = dates.length === 1
                ? `${dates[0].date} (Full Day)`
                : `${dates.length} available dates (${dates[0].date} to ${dates[dates.length - 1].date})`;
        } else if (dates.length === 1) {
            const wh = dates[0].working_hours || {};
            operatorScheduleText = `${dates[0].date} (${String(wh.start_time || booking.start_time || "").slice(0, 5)}–${String(wh.end_time || booking.end_time || "").slice(0, 5)})`;
        } else if (dates.length > 1) {
            operatorScheduleText = `${dates.length} scheduled days (${dates[0].date} to ${dates[dates.length - 1].date})`;
        } else {
            operatorScheduleText = timeRangeStr;
        }
    } else {
        operatorScheduleText = "Not requested";
    }

    return {
        startDate,
        endDate,
        inclusiveDays,
        durationText,
        timeRangeStr,
        rentalRate,
        rentalUnit,
        machineryAmount,
        operatorSelected,
        operatorPriceSnapshot,
        operatorPriceUnit,
        operatorAmount,
        operatorScheduleText,
        deliveryMethod,
        deliveryMethodLabel,
        deliveryCharge,
        deliveryAddress,
        deliveryStatus,
        totalAmount,
        pickupLoc,
        pickupLat,
        pickupLng,
        farmerLat,
        farmerLng,
        hasPickupCoords: hasValidCoords(pickupLat, pickupLng),
        hasFarmerCoords: hasValidCoords(farmerLat, farmerLng),
        quantity,
        brandModelText: [booking.brand || booking.brand_snapshot, booking.model || booking.model_snapshot].filter(Boolean).join(" · ") || bookingCategory(booking.machinery_type).label
    };
}

function clearBookingFlipTimers(bookingId) {
    const key = String(bookingId);
    if (flipMapCleanupTimers.has(key)) {
        window.clearTimeout?.(flipMapCleanupTimers.get(key));
        flipMapCleanupTimers.delete(key);
    }
    if (flipInvalidateTimers.has(key)) {
        for (const tid of flipInvalidateTimers.get(key)) {
            window.clearTimeout?.(tid);
        }
        flipInvalidateTimers.delete(key);
    }
}

function destroyInlineBookingMap(bookingId) {
    const key = String(bookingId);
    const existing = inlineBookingMaps.get(key);
    if (existing) {
        try {
            existing.remove();
        } catch (e) {
            console.debug("Leaflet map cleanup warning:", e);
        }
        inlineBookingMaps.delete(key);
    }
}

function cleanupInlineBookingMaps() {
    for (const id of Array.from(flipMapCleanupTimers.keys())) {
        clearBookingFlipTimers(id);
    }
    for (const id of Array.from(flipInvalidateTimers.keys())) {
        clearBookingFlipTimers(id);
    }
    for (const id of Array.from(inlineBookingMaps.keys())) {
        destroyInlineBookingMap(id);
    }
}

function createBookingMarkerIcon(kind) {
    const isPickup = kind === "pickup";
    return window.L.divIcon({
        className: "owner-map-pin-wrapper",
        html: `<span class="owner-map-pin-badge ${isPickup ? "owner-map-pin-badge--pickup" : "owner-map-pin-badge--farmer"}" aria-hidden="true">${isPickup ? "🚜" : "👤"}</span>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
        popupAnchor: [0, -14]
    });
}

function initInlineBookingMap(mapContainer, booking, metrics) {
    if (!mapContainer || !window.L) return;
    if (!metrics.hasPickupCoords && !metrics.hasFarmerCoords) return;

    const key = String(booking.id);
    clearBookingFlipTimers(key);
    destroyInlineBookingMap(key);

    const initialCenter = metrics.hasPickupCoords
        ? [metrics.pickupLat, metrics.pickupLng]
        : [metrics.farmerLat, metrics.farmerLng];

    const map = window.L.map(mapContainer, { scrollWheelZoom: false }).setView(initialCenter, 14);
    window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
    }).addTo(map);

    const bounds = [];

    if (metrics.hasPickupCoords) {
        const pickupMarker = window.L.marker([metrics.pickupLat, metrics.pickupLng], {
            icon: createBookingMarkerIcon("pickup")
        }).addTo(map);

        pickupMarker.bindTooltip(`🚜 Pickup: ${booking.machinery_name || "Machinery"}`, {
            direction: "top",
            offset: [0, -14]
        });
        pickupMarker.bindPopup(
            `<strong>🚜 Machinery Pickup Location</strong><br>${escapeHtml(booking.machinery_name || "Machinery")}<br>📍 ${escapeHtml(metrics.pickupLoc)}`
        );
        bounds.push([metrics.pickupLat, metrics.pickupLng]);
        if (!metrics.hasFarmerCoords) {
            pickupMarker.openPopup();
        }
    }

    if (metrics.hasFarmerCoords) {
        const farmerMarker = window.L.marker([metrics.farmerLat, metrics.farmerLng], {
            icon: createBookingMarkerIcon("farmer")
        }).addTo(map);

        farmerMarker.bindTooltip(`👤 Farmer: ${booking.farmer_name || "Registered Farmer"}`, {
            direction: "top",
            offset: [0, -14]
        });
        farmerMarker.bindPopup(
            `<strong>👤 Farmer Location</strong><br>${escapeHtml(booking.farmer_name || "Registered Farmer")}${booking.farmer_location ? `<br>📍 ${escapeHtml(booking.farmer_location)}` : ""}`
        );
        bounds.push([metrics.farmerLat, metrics.farmerLng]);
    }

    if (bounds.length > 1) {
        map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
    }

    inlineBookingMaps.set(key, map);
    const invalidateIds = [180, 760].map((delay) =>
        window.setTimeout(() => {
            const active = inlineBookingMaps.get(key);
            if (!active) return;
            active.invalidateSize();
            if (bounds.length > 1 && typeof active.fitBounds === "function") {
                active.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
            }
        }, delay)
    );
    flipInvalidateTimers.set(key, invalidateIds);
}

function setFaceInteractivity(faceEl, isActive) {
    if (!faceEl) return;
    faceEl.setAttribute("aria-hidden", isActive ? "false" : "true");
    try {
        faceEl.inert = !isActive;
    } catch (err) {
        // Fallback if inert property assignment throws in restricted environments
    }
    if (typeof faceEl.querySelectorAll === "function") {
        const controls = faceEl.querySelectorAll(".owner-card-focusable");
        controls.forEach((node) => {
            if (typeof node.setAttribute !== "function") return;
            if (isActive) {
                if (node.dataset && node.dataset.prevTabindex !== undefined) {
                    if (node.dataset.prevTabindex === "") {
                        node.removeAttribute?.("tabindex");
                    } else {
                        node.setAttribute("tabindex", node.dataset.prevTabindex);
                    }
                    delete node.dataset.prevTabindex;
                } else {
                    node.removeAttribute?.("tabindex");
                }
            } else {
                if (node.dataset && node.dataset.prevTabindex === undefined) {
                    const cur = typeof node.getAttribute === "function" ? node.getAttribute("tabindex") : null;
                    node.dataset.prevTabindex = cur ?? "";
                }
                node.setAttribute("tabindex", "-1");
            }
        });
    }
}

function appendDecisionAndChatControls(actionBar, booking) {
    if (booking.status === "pending") {
        const acceptBtn = document.createElement("button");
        acceptBtn.type = "button";
        acceptBtn.className = "btn btn-accent owner-card-focusable";
        acceptBtn.textContent = window.AgriMachI18n ? AgriMachI18n.t("ownerDashboard.acceptBtn", "Accept") : "Accept";
        acceptBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            updateBooking(booking.id, "accepted");
        });

        const rejectBtn = document.createElement("button");
        rejectBtn.type = "button";
        rejectBtn.className = "btn btn-outline owner-reject-button owner-card-focusable";
        rejectBtn.textContent = window.AgriMachI18n ? AgriMachI18n.t("ownerDashboard.rejectBtn", "Decline") : "Decline";
        rejectBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            updateBooking(booking.id, "rejected");
        });

        actionBar.append(acceptBtn, rejectBtn);
    }

    if (booking.machinery_id && booking.farmer_id) {
        const chatLink = document.createElement("a");
        chatLink.className = "btn btn-outline owner-card-focusable";
        chatLink.href = `messages.html?machinery_id=${encodeURIComponent(booking.machinery_id)}&farmer_id=${encodeURIComponent(booking.farmer_id)}&booking_id=${encodeURIComponent(booking.id)}`;
        chatLink.textContent = "💬 Message Farmer";
        actionBar.append(chatLink);
    }
}

function buildBookingTimelineMarkup(booking, startDate, endDate) {
    let step2Status = "is-completed";
    let step2Desc = "Request reviewed";
    let step3Status = "is-completed";
    let step3Label = "Booking Confirmed";
    let step3Desc = "Approved by owner";
    let progressWidth = "75%";

    if (booking.status === "pending") {
        step2Status = "is-active";
        step2Desc = "Awaiting your review";
        step3Status = "";
        step3Label = "Confirmation";
        step3Desc = "Pending decision";
        progressWidth = "25%";
    } else if (booking.status === "rejected") {
        step3Status = "is-rejected";
        step3Label = "Booking Declined";
        step3Desc = "Declined by owner";
        progressWidth = "66%";
    } else if (booking.status === "cancelled") {
        step3Status = "is-rejected";
        step3Label = "Cancelled";
        step3Desc = "Cancelled by farmer";
        progressWidth = "66%";
    } else if (booking.status === "completed") {
        progressWidth = "100%";
    }

    return `
        <h4 class="owner-inline-section-title">⏱️ Booking Status &amp; Timeline</h4>
        <div class="owner-booking-timeline">
            <div class="owner-timeline-progress" style="width: ${progressWidth};"></div>
            <div class="owner-timeline-step is-completed">
                <div class="owner-timeline-node">✓</div>
                <span class="owner-timeline-title">Submitted</span>
                <span class="owner-timeline-desc">${escapeHtml(formatDateMedium(booking.created_at || startDate))}</span>
            </div>
            <div class="owner-timeline-step ${step2Status}">
                <div class="owner-timeline-node">${step2Status === "is-completed" ? "✓" : "2"}</div>
                <span class="owner-timeline-title">Owner Review</span>
                <span class="owner-timeline-desc">${escapeHtml(step2Desc)}</span>
            </div>
            <div class="owner-timeline-step ${step3Status}">
                <div class="owner-timeline-node">${step3Status === "is-rejected" ? "✕" : (step3Status === "is-completed" ? "✓" : "3")}</div>
                <span class="owner-timeline-title">${escapeHtml(step3Label)}</span>
                <span class="owner-timeline-desc">${escapeHtml(step3Desc)}</span>
            </div>
            <div class="owner-timeline-step ${booking.status === "completed" ? "is-completed" : ""}">
                <div class="owner-timeline-node">${booking.status === "completed" ? "✓" : "📅"}</div>
                <span class="owner-timeline-title">Rental Period</span>
                <span class="owner-timeline-desc">${escapeHtml(formatDateMedium(startDate))} – ${escapeHtml(formatDateMedium(endDate))}</span>
            </div>
        </div>
    `;
}

function buildMachinerySpecsHtml(booking, catInfo, pickupLoc) {
    const specs = parseBookingSpecs(booking.specifications);
    let specsHtml = `
        <div class="owner-booking-spec-item">
            <span>Machinery Name</span>
            <strong>${escapeHtml(booking.machinery_name || "Machinery")}</strong>
        </div>
        <div class="owner-booking-spec-item">
            <span>Category</span>
            <strong>${catInfo.icon} ${escapeHtml(catInfo.label)}</strong>
        </div>
        <div class="owner-booking-spec-item">
            <span>Pickup Address</span>
            <strong>📍 ${escapeHtml(pickupLoc)}</strong>
        </div>
        <div class="owner-booking-spec-item">
            <span>Booking Status</span>
            <strong style="text-transform:capitalize;">${escapeHtml(booking.status)}</strong>
        </div>
    `;

    if (specs) {
        const optionalSpecs = [
            ["brand", "Brand", ""],
            ["model", "Model", ""],
            ["fuel_type", "Fuel Type", ""],
            ["year", "Model Year", ""],
            ["horsepower_hp", "Horsepower", "HP"],
            ["tank_capacity_l", "Tank Capacity", "Litres"],
            ["battery_endurance_minutes", "Battery Endurance", "minutes"],
            ["payload_capacity_kg", "Payload Capacity", "kg"],
            ["working_width_cm", "Working Width", "cm"],
            ["condition", "Condition", ""]
        ];
        for (const [key, label, suffix] of optionalSpecs) {
            if (specs[key] != null && String(specs[key]).trim() !== "") {
                specsHtml += `
                    <div class="owner-booking-spec-item">
                        <span>${escapeHtml(label)}</span>
                        <strong>${escapeHtml(specs[key])}${suffix ? ` ${escapeHtml(suffix)}` : ""}</strong>
                    </div>`;
            }
        }
    }
    return specsHtml;
}

function populateBookingBackDetails(backFace, booking, onBackToSummary) {
    backFace.replaceChildren();

    const catInfo = bookingCategory(booking.machinery_type);
    const metrics = getBookingComputedMetrics(booking);
    const statusLabels = getBookingStatusLabels();
    const statusText = statusLabels[booking.status] || booking.status;
    const images = getBookingImages(booking);
    const formattedFromDate = formatDateLong(metrics.startDate);
    const formattedToDate = formatDateLong(metrics.endDate);
    const formattedStartTime = formatTime12h(booking.start_time);
    const formattedEndTime = formatTime12h(booking.end_time);

    // 1. Back Face Fixed Header (Title, Booking ID, Status & Quick Return Button)
    const backHeader = document.createElement("div");
    backHeader.className = "owner-flip-back-header";

    const headMain = document.createElement("div");
    headMain.className = "owner-flip-back-head-main";

    const headerThumb = document.createElement("img");
    headerThumb.src = images[0];
    headerThumb.alt = booking.machinery_name || "Machinery";
    headerThumb.className = "owner-flip-back-thumb";
    headerThumb.onerror = () => {
        headerThumb.src = catInfo.defaultImage;
        headerThumb.onerror = null;
    };

    const titleWrap = document.createElement("div");
    titleWrap.className = "owner-flip-back-title-wrap";
    titleWrap.innerHTML = `
        <h3 class="owner-flip-back-title">${escapeHtml(booking.machinery_name || "Machinery")}</h3>
        <div class="owner-flip-back-sub">
            <span>Request #${escapeHtml(booking.id)}</span>
            <span>·</span>
            <span>${catInfo.icon} ${escapeHtml(catInfo.label)}</span>
            <span class="booking-status-chip status-${escapeHtml(booking.status)}">${escapeHtml(statusText)}</span>
        </div>
    `;
    headMain.append(headerThumb, titleWrap);

    const headerBackBtn = document.createElement("button");
    headerBackBtn.type = "button";
    headerBackBtn.className = "owner-flip-back-icon-btn owner-card-focusable";
    headerBackBtn.setAttribute("aria-label", "Back to Summary");
    headerBackBtn.title = "Back to Summary";
    headerBackBtn.textContent = "↩";
    headerBackBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        onBackToSummary();
    });

    backHeader.append(headMain, headerBackBtn);
    backFace.append(backHeader);

    // 2. Scrollable Back Face Body
    const scrollBody = document.createElement("div");
    scrollBody.className = "owner-flip-back-scroll";

    // 2A. Machinery Photo Gallery & Complete Details
    const machinerySection = document.createElement("div");
    machinerySection.className = "owner-inline-section";

    const sectionTitle = document.createElement("h4");
    sectionTitle.className = "owner-inline-section-title";
    sectionTitle.textContent = "🚜 Machinery Details";
    machinerySection.append(sectionTitle);

    const heroWrap = document.createElement("div");
    heroWrap.className = "owner-inline-gallery-hero";
    const heroImg = document.createElement("img");
    heroImg.src = images[0];
    heroImg.alt = `${booking.machinery_name || "Machinery"} detail photo`;
    heroImg.onerror = () => {
        heroImg.src = catInfo.defaultImage;
        heroImg.onerror = null;
    };
    heroWrap.append(heroImg);
    machinerySection.append(heroWrap);

    if (images.length > 1) {
        const strip = document.createElement("div");
        strip.className = "owner-inline-gallery-strip";
        images.forEach((src, idx) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = `owner-gallery-thumb-btn owner-card-focusable ${idx === 0 ? "is-active" : ""}`;
            btn.setAttribute("aria-label", `View machinery photo ${idx + 1}`);
            const tImg = document.createElement("img");
            tImg.src = src;
            tImg.alt = `Machinery photo ${idx + 1}`;
            tImg.loading = "lazy";
            tImg.onerror = () => { tImg.src = catInfo.defaultImage; };
            btn.append(tImg);
            btn.addEventListener("click", () => {
                strip.querySelectorAll(".owner-gallery-thumb-btn").forEach(b => b.classList.remove("is-active"));
                btn.classList.add("is-active");
                heroImg.src = src;
                headerThumb.src = src;
            });
            strip.append(btn);
        });
        machinerySection.append(strip);
    }

    const specsGrid = document.createElement("div");
    specsGrid.className = "owner-booking-specs-grid";
    specsGrid.style.marginTop = "12px";
    specsGrid.innerHTML = buildMachinerySpecsHtml(booking, catInfo, metrics.pickupLoc);
    machinerySection.append(specsGrid);
    scrollBody.append(machinerySection);

    // 2B. Dates, Time, Duration & Pricing Breakdown
    const datesSection = document.createElement("div");
    datesSection.className = "owner-inline-section";
    datesSection.innerHTML = `
        <h4 class="owner-inline-section-title">📅 Rental Dates, Timing &amp; Pricing</h4>
        <div class="owner-booking-dates-grid">
            <div class="owner-booking-date-stat-card is-highlight">
                <span class="owner-booking-stat-label">📅 Start Date</span>
                <span class="owner-booking-stat-val">${escapeHtml(formattedFromDate || "Not specified")}</span>
                <span class="owner-booking-stat-sub">${formattedStartTime ? `Starts ${escapeHtml(formattedStartTime)}` : "Start time not specified"}</span>
            </div>
            <div class="owner-booking-date-stat-card is-highlight">
                <span class="owner-booking-stat-label">📅 End Date</span>
                <span class="owner-booking-stat-val">${escapeHtml(formattedToDate || "Not specified")}</span>
                <span class="owner-booking-stat-sub">${formattedEndTime ? `Ends ${escapeHtml(formattedEndTime)}` : "End time not specified"}</span>
            </div>
            <div class="owner-booking-date-stat-card">
                <span class="owner-booking-stat-label">🕒 Scheduled Hours</span>
                <span class="owner-booking-stat-val">${escapeHtml(metrics.timeRangeStr || "Not specified")}</span>
                <span class="owner-booking-stat-sub">Booking time window</span>
            </div>
            <div class="owner-booking-date-stat-card">
                <span class="owner-booking-stat-label">⏳ Total Duration</span>
                <span class="owner-booking-stat-val">${escapeHtml(metrics.durationText)}</span>
                <span class="owner-booking-stat-sub">Inclusive booking period</span>
            </div>
            <div class="owner-booking-date-stat-card">
                <span class="owner-booking-stat-label">🏷️ Brand / Model &amp; Qty</span>
                <span class="owner-booking-stat-val">${metrics.quantity} unit${metrics.quantity === 1 ? "" : "s"}</span>
                <span class="owner-booking-stat-sub">${escapeHtml(metrics.brandModelText)}</span>
            </div>
            <div class="owner-booking-date-stat-card">
                <span class="owner-booking-stat-label">🏷️ Machinery Rental Rate</span>
                <span class="owner-booking-stat-val">${formatInr(metrics.rentalRate)}</span>
                <span class="owner-booking-stat-sub">per unit / ${escapeHtml(metrics.rentalUnit)}</span>
            </div>
            <div class="owner-booking-date-stat-card">
                <span class="owner-booking-stat-label">🚜 Machinery Rental Amount</span>
                <span class="owner-booking-stat-val">${formatInr(metrics.machineryAmount)}</span>
                <span class="owner-booking-stat-sub">${metrics.quantity} unit${metrics.quantity === 1 ? "" : "s"} · ${escapeHtml(metrics.durationText)}</span>
            </div>
            <div class="owner-booking-date-stat-card">
                <span class="owner-booking-stat-label">👷 Operator Requested</span>
                <span class="owner-booking-stat-val">${metrics.operatorSelected ? "Yes" : "No"}</span>
                <span class="owner-booking-stat-sub">${metrics.operatorSelected && metrics.operatorPriceSnapshot != null ? `Rate: ${formatInr(metrics.operatorPriceSnapshot)}/${escapeHtml(metrics.operatorPriceUnit)}` : "Machinery only"}</span>
            </div>
            <div class="owner-booking-date-stat-card">
                <span class="owner-booking-stat-label">📅 Operator Schedule</span>
                <span class="owner-booking-stat-val" style="font-size:0.86rem;">${escapeHtml(metrics.operatorScheduleText)}</span>
                <span class="owner-booking-stat-sub">${metrics.operatorSelected ? "Booked shift window" : "Machinery only"}</span>
            </div>
            <div class="owner-booking-date-stat-card">
                <span class="owner-booking-stat-label">🧾 Operator Amount</span>
                <span class="owner-booking-stat-val">${formatInr(metrics.operatorAmount)}</span>
                <span class="owner-booking-stat-sub">${metrics.operatorSelected && metrics.operatorPriceSnapshot != null ? `${formatInr(metrics.operatorPriceSnapshot)} / ${escapeHtml(metrics.operatorPriceUnit)}` : "No operator charge"}</span>
            </div>
            <div class="owner-booking-date-stat-card">
                <span class="owner-booking-stat-label">🚚 Delivery / Pickup</span>
                <span class="owner-booking-stat-val">${escapeHtml(metrics.deliveryMethodLabel)}</span>
                <span class="owner-booking-stat-sub">${metrics.deliveryMethod === "delivery" ? `Charge: ${formatInr(metrics.deliveryCharge)} · ${escapeHtml(metrics.deliveryAddress || "See farmer location")}` : `Pickup: ${escapeHtml(metrics.pickupLoc)}`}</span>
            </div>
            <div class="owner-booking-date-stat-card is-highlight">
                <span class="owner-booking-stat-label">💰 Total Booking Amount</span>
                <span class="owner-booking-stat-val" style="color:#087F5B;">${formatInr(metrics.totalAmount)}</span>
                <span class="owner-booking-stat-sub">Machinery + Operator + Delivery for ${escapeHtml(metrics.durationText)}</span>
            </div>
        </div>
    `;
    scrollBody.append(datesSection);

    // 2C. Farmer Information & Permitted Location
    const farmerSection = document.createElement("div");
    farmerSection.className = "owner-inline-section";
    farmerSection.innerHTML = `
        <h4 class="owner-inline-section-title">👤 Farmer Information</h4>
        <div class="owner-booking-specs-grid">
            <div class="owner-booking-spec-item">
                <span>Farmer Name</span>
                <strong>${escapeHtml(booking.farmer_name || "Registered Farmer")}</strong>
            </div>
            <div class="owner-booking-spec-item">
                <span>Contact Phone</span>
                <strong>${booking.farmer_phone
                    ? `<a class="owner-card-focusable" href="tel:${escapeHtml(booking.farmer_phone)}" style="color:#087F5B;text-decoration:underline;">📞 ${escapeHtml(booking.farmer_phone)}</a>`
                    : "Not available"}</strong>
            </div>
            ${booking.farmer_email ? `
            <div class="owner-booking-spec-item">
                <span>Email Address</span>
                <strong><a class="owner-card-focusable" href="mailto:${escapeHtml(booking.farmer_email)}" style="color:#087F5B;text-decoration:underline;">✉️ ${escapeHtml(booking.farmer_email)}</a></strong>
            </div>` : ""}
            <div class="owner-booking-spec-item">
                <span>Farmer Location</span>
                <strong>${booking.farmer_location ? `📍 ${escapeHtml(booking.farmer_location)}` : "Not shared / not available"}</strong>
            </div>
        </div>
    `;
    scrollBody.append(farmerSection);

    // 2D. Pickup Address & Interactive Pickup Coordinates Map
    const mapSection = document.createElement("div");
    mapSection.className = "owner-inline-section";
    const mapsUrl = buildGoogleMapsUrl(metrics.pickupLat, metrics.pickupLng, metrics.pickupLoc);

    let mapBodyHtml = "";
    if (!metrics.hasPickupCoords && !metrics.hasFarmerCoords) {
        mapBodyHtml = `<p class="owner-inline-map-fallback">Saved GPS coordinates are not available for this booking yet. Refer to the pickup address below or open Google Maps to view the location.</p>`;
    } else if (!window.L) {
        mapBodyHtml = `<p class="owner-inline-map-fallback">Interactive map tiles could not be loaded right now. Use Google Maps below to inspect the saved coordinates.</p>`;
    } else {
        mapBodyHtml = `<div class="owner-booking-inline-map" id="bookingInlineMap-${escapeHtml(booking.id)}" aria-label="Interactive pickup map for booking #${escapeHtml(booking.id)}"></div>`;
    }

    const legendItems = [];
    if (metrics.hasPickupCoords) {
        legendItems.push(`<span class="owner-map-legend-item"><span class="owner-map-dot owner-map-dot--pickup" aria-hidden="true"></span>Machinery Pickup Point</span>`);
    }
    if (metrics.hasFarmerCoords) {
        legendItems.push(`<span class="owner-map-legend-item"><span class="owner-map-dot owner-map-dot--farmer" aria-hidden="true"></span>Farmer Location</span>`);
    }

    mapSection.innerHTML = `
        <h4 class="owner-inline-section-title">📍 Pickup Address &amp; Interactive Map</h4>
        <div class="owner-booking-specs-grid" style="margin-bottom:10px;">
            <div class="owner-booking-spec-item" style="grid-column: 1 / -1;">
                <span>Pickup Address</span>
                <strong>📍 ${escapeHtml(metrics.pickupLoc)}</strong>
            </div>
        </div>
        ${legendItems.length ? `<div class="owner-inline-map-legend">${legendItems.join("")}</div>` : ""}
        ${mapBodyHtml}
        <div class="owner-inline-map-actions">
            <span class="owner-inline-coords-note">
                ${metrics.hasPickupCoords
                    ? `Pickup GPS: ${metrics.pickupLat.toFixed(5)}, ${metrics.pickupLng.toFixed(5)}`
                    : `Address: ${escapeHtml(metrics.pickupLoc)}`}
            </span>
            ${mapsUrl ? `<a href="${mapsUrl}" target="_blank" rel="noopener noreferrer" class="owner-gmaps-btn owner-card-focusable">🗺️ Open Pickup in Google Maps ↗</a>` : ""}
        </div>
    `;
    scrollBody.append(mapSection);

    // 2E. Booking Status & Progress Timeline
    const timelineSection = document.createElement("div");
    timelineSection.className = "owner-inline-section";
    timelineSection.innerHTML = buildBookingTimelineMarkup(booking, metrics.startDate, metrics.endDate);
    scrollBody.append(timelineSection);

    backFace.append(scrollBody);

    // 3. Fixed Back Face Action Footer
    const backFooter = document.createElement("div");
    backFooter.className = "owner-flip-back-footer";

    const backSummaryBtn = document.createElement("button");
    backSummaryBtn.type = "button";
    backSummaryBtn.className = "btn btn-outline owner-back-summary-btn owner-card-focusable";
    backSummaryBtn.setAttribute("aria-expanded", "true");
    backSummaryBtn.setAttribute("aria-controls", `bookingFront-${booking.id}`);
    backSummaryBtn.textContent = "↩ Back to Summary";
    backSummaryBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        onBackToSummary();
    });
    backFooter.append(backSummaryBtn);

    appendDecisionAndChatControls(backFooter, booking);
    backFace.append(backFooter);

    const mapEl = mapSection.querySelector(".owner-booking-inline-map");
    if (mapEl) {
        initInlineBookingMap(mapEl, booking, metrics);
    }
}

// ==========================================================================
// 3D Flip Booking Card Rendering
// ==========================================================================

function createBookingCard(booking) {
    const card = document.createElement("article");
    card.className = "owner-booking-card owner-flip-card";
    card.dataset.bookingId = booking.id;

    const flipInner = document.createElement("div");
    flipInner.className = "owner-flip-inner";

    const frontFace = document.createElement("section");
    frontFace.className = "owner-flip-face owner-flip-front";
    frontFace.id = `bookingFront-${booking.id}`;

    const backFace = document.createElement("section");
    backFace.className = "owner-flip-face owner-flip-back";
    backFace.id = `bookingBack-${booking.id}`;
    backFace.setAttribute("aria-label", `Full booking details for #${booking.id}`);

    const catInfo = bookingCategory(booking.machinery_type);
    const metrics = getBookingComputedMetrics(booking);
    const dateRangeStr = formatDateRangeCard(metrics.startDate, metrics.endDate);
    const statusLabels = getBookingCardStatusLabels();
    const statusText = statusLabels[booking.status] || booking.status;

    // Front 1. Machinery Photo Media Container (with badges overlay)
    const mediaWrap = document.createElement("div");
    mediaWrap.className = "owner-booking-card-media";

    const images = getBookingImages(booking);
    const mainImg = document.createElement("img");
    mainImg.src = images[0];
    mainImg.alt = booking.machinery_name || "Machinery";
    mainImg.className = "owner-booking-card-img";
    mainImg.loading = "lazy";
    mainImg.onerror = () => {
        mainImg.src = catInfo.defaultImage;
        mainImg.onerror = null;
    };
    mediaWrap.append(mainImg);

    const badgesOverlay = document.createElement("div");
    badgesOverlay.className = "owner-booking-card-badges";
    badgesOverlay.innerHTML = `
        <span class="owner-card-cat-badge">${catInfo.icon} ${escapeHtml(catInfo.label)}</span>
        <span class="booking-status-chip status-${escapeHtml(booking.status)}">${escapeHtml(statusText)}</span>
    `;
    mediaWrap.append(badgesOverlay);

    // Front 2. Header with Title & Request ID
    const header = document.createElement("div");
    header.className = "owner-booking-card-header";
    header.innerHTML = `
        <div>
            <h3 class="owner-booking-machine-title">${escapeHtml(booking.machinery_name || "Machinery")}</h3>
            <span class="owner-booking-req-id">Request #${escapeHtml(booking.id)} · Farmer: ${escapeHtml(booking.farmer_name || "Registered Farmer")}</span>
        </div>
    `;

    // Front 3. Booking Date, Time & Duration Box
    const dateBox = document.createElement("div");
    dateBox.className = "owner-booking-date-box";
    dateBox.innerHTML = `
        <div class="owner-booking-date-row">
            <span aria-hidden="true">📅</span>
            <span>${escapeHtml(dateRangeStr || "Dates pending")}</span>
        </div>
        ${metrics.timeRangeStr ? `
        <div class="owner-booking-time-row">
            <span aria-hidden="true">🕒</span>
            <span>${escapeHtml(metrics.timeRangeStr)}</span>
        </div>` : ""}
        <span class="owner-booking-duration-pill">Duration: ${escapeHtml(metrics.durationText)}</span>
    `;

    // Front 4. Pricing & Operator Service Breakdown Box (Requirement G)
    const pricingBox = document.createElement("div");
    pricingBox.className = "owner-booking-pricing-box owner-booking-pricing-box--detailed";
    const opRateText = metrics.operatorSelected && metrics.operatorPriceSnapshot != null
        ? `${formatInr(metrics.operatorPriceSnapshot)}/${escapeHtml(metrics.operatorPriceUnit)}`
        : "Not requested";
    pricingBox.innerHTML = `
        <div class="owner-booking-pricing-row">
            <span class="owner-booking-daily-price">Machinery (${metrics.quantity} × ${formatInr(metrics.rentalRate)}/${escapeHtml(metrics.rentalUnit)}):</span>
            <strong>${formatInr(metrics.machineryAmount)}</strong>
        </div>
        <div class="owner-booking-pricing-row">
            <span class="owner-booking-daily-price">
                Operator Requested:
                <span class="owner-op-chip ${metrics.operatorSelected ? "is-yes" : "is-no"}">${metrics.operatorSelected ? "Yes" : "No"}</span>
                ${metrics.operatorSelected && metrics.operatorPriceSnapshot != null ? `<small class="owner-op-rate-inline">(${opRateText})</small>` : ""}
            </span>
            <strong>${formatInr(metrics.operatorAmount)}</strong>
        </div>
        ${metrics.operatorSelected ? `
        <div class="owner-booking-pricing-row">
            <span class="owner-booking-daily-price">Operator Schedule:</span>
            <strong>${escapeHtml(metrics.operatorScheduleText)}</strong>
        </div>` : ""}
        <div class="owner-booking-pricing-row">
            <span class="owner-booking-daily-price">
                Delivery Option:
                <span class="owner-op-chip ${metrics.deliveryMethod === "delivery" ? "is-yes" : "is-no"}">${escapeHtml(metrics.deliveryMethodLabel)}</span>
            </span>
            <strong>${formatInr(metrics.deliveryCharge)}</strong>
        </div>
        ${metrics.deliveryMethod === "delivery" && metrics.deliveryAddress ? `
        <div class="owner-booking-pricing-row">
            <span class="owner-booking-daily-price">Delivery Address:</span>
            <strong>${escapeHtml(metrics.deliveryAddress)}</strong>
        </div>` : ""}
        <div class="owner-booking-pricing-row owner-booking-pricing-total-row">
            <span>Total Booking Amount</span>
            <span class="owner-booking-total-amount">${formatInr(metrics.totalAmount)}</span>
        </div>
    `;

    // Front 5. Farmer & Pickup Summary
    const metaList = document.createElement("div");
    metaList.className = "owner-booking-meta-list";
    metaList.innerHTML = `
        <div class="owner-booking-meta-row">
            <strong>Farmer:</strong> <span>${escapeHtml(booking.farmer_name || "Registered Farmer")}</span>
        </div>
        ${booking.farmer_phone ? `
        <div class="owner-booking-meta-row">
            <strong>Phone:</strong> <span>${escapeHtml(booking.farmer_phone)}</span>
        </div>` : ""}
        <div class="owner-booking-meta-row">
            <strong>Pickup:</strong> <span>📍 ${escapeHtml(metrics.pickupLoc)}</span>
        </div>
    `;

    // Front 6. Action Buttons
    const actions = document.createElement("div");
    actions.className = "owner-booking-actions";

    const viewDetailsBtn = document.createElement("button");
    viewDetailsBtn.type = "button";
    viewDetailsBtn.className = "btn btn-outline owner-view-details-btn owner-card-focusable";
    viewDetailsBtn.setAttribute("aria-expanded", "false");
    viewDetailsBtn.setAttribute("aria-controls", backFace.id);
    viewDetailsBtn.textContent = "👁️ View Details";

    function setCardFlipped(flip, { focusTarget = true } = {}) {
        const key = String(booking.id);
        clearBookingFlipTimers(key);

        if (flip) {
            flippedBookingIds.add(key);
            populateBookingBackDetails(backFace, booking, () => setCardFlipped(false, { focusTarget: true }));
            card.classList.add("is-flipped");
            viewDetailsBtn.setAttribute("aria-expanded", "true");
            setFaceInteractivity(frontFace, false);
            setFaceInteractivity(backFace, true);
            if (focusTarget) {
                const summaryBtn = backFace.querySelector(".owner-back-summary-btn");
                summaryBtn?.focus?.({ preventScroll: true });
            }
        } else {
            flippedBookingIds.delete(key);
            card.classList.remove("is-flipped");
            viewDetailsBtn.setAttribute("aria-expanded", "false");
            setFaceInteractivity(frontFace, true);
            setFaceInteractivity(backFace, false);

            const prefersReduced = Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
            const cleanupDelay = prefersReduced ? 0 : 380;
            const cleanupTimer = window.setTimeout(() => {
                flipMapCleanupTimers.delete(key);
                if (!flippedBookingIds.has(key)) {
                    destroyInlineBookingMap(key);
                    backFace.replaceChildren();
                }
            }, cleanupDelay);
            flipMapCleanupTimers.set(key, cleanupTimer);

            if (focusTarget) {
                viewDetailsBtn.focus?.({ preventScroll: true });
            }
        }
    }

    viewDetailsBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        setCardFlipped(true, { focusTarget: true });
    });

    actions.append(viewDetailsBtn);
    appendDecisionAndChatControls(actions, booking);

    frontFace.append(mediaWrap, header, dateBox, pricingBox, metaList, actions);
    flipInner.append(frontFace, backFace);
    card.append(flipInner);

    flipInner.addEventListener("transitionend", (e) => {
        if (e.propertyName === "transform" && card.classList.contains("is-flipped")) {
            inlineBookingMaps.get(String(booking.id))?.invalidateSize?.();
        }
    });

    card.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && card.classList.contains("is-flipped")) {
            e.preventDefault();
            setCardFlipped(false, { focusTarget: true });
        }
    });

    if (flippedBookingIds.has(String(booking.id))) {
        setCardFlipped(true, { focusTarget: false });
    } else {
        setFaceInteractivity(frontFace, true);
        setFaceInteractivity(backFace, false);
    }

    return card;
}

function updateOwnerBookingCounters(bookings) {
    const pendingCount = bookings.filter(b => b.status === "pending").length;
    const summaryCount = document.getElementById("ownerBookingCount");
    const pendingBadge = document.getElementById("ownerPendingBadge");
    const navCount = document.getElementById("ownerPendingNavCount");

    if (summaryCount) {
        if (typeof window.animateOwnerStatCount === "function") {
            window.animateOwnerStatCount(summaryCount, pendingCount);
        } else {
            summaryCount.textContent = String(pendingCount);
        }
    }
    if (pendingBadge) {
        pendingBadge.hidden = pendingCount === 0;
        pendingBadge.textContent = `${pendingCount} pending`;
    }
    if (navCount) {
        navCount.hidden = pendingCount === 0;
        navCount.textContent = String(pendingCount);
    }
}

function renderOwnerBookings(bookings, forceRender = false) {
    currentBookingsCache = bookings;
    updateOwnerBookingCounters(bookings);

    if (!container) return;

    const nextSignature = JSON.stringify(bookings);
    if (!forceRender && nextSignature === lastBookingsSignature && container.children.length > 0) {
        return;
    }
    lastBookingsSignature = nextSignature;

    cleanupInlineBookingMaps();
    container.replaceChildren();

    if (!bookings.length) {
        const empty = document.createElement("p");
        empty.className = "feature-card";
        empty.textContent = "No real booking requests have been made for your machinery yet.";
        container.append(empty);
        return;
    }

    bookings.forEach(booking => {
        container.append(createBookingCard(booking));
    });
}

function closeDetailsModalSmoothly(afterClose) {
    if (typeof window.closeOwnerDialogAnimated === "function") {
        window.closeOwnerDialogAnimated(detailsModal, afterClose);
    } else if (detailsModal) {
        if (detailsModal.open) detailsModal.close();
        if (typeof afterClose === "function") afterClose();
    }
}

if (modalCloseBtn && detailsModal) {
    modalCloseBtn.addEventListener("click", () => closeDetailsModalSmoothly());
}
if (modalBottomCloseBtn && detailsModal) {
    modalBottomCloseBtn.addEventListener("click", () => closeDetailsModalSmoothly());
}
if (detailsModal) {
    detailsModal.addEventListener("click", (event) => {
        if (event.target === detailsModal) closeDetailsModalSmoothly();
    });
    detailsModal.addEventListener("cancel", (event) => {
        event.preventDefault();
        closeDetailsModalSmoothly();
    });
}

// ==========================================================================
// API Handlers & Lifecycle
// ==========================================================================

async function loadOwnerBookings(forceRender = false) {
    let user;
    try {
        user = JSON.parse(localStorage.getItem("user") || "null");
    } catch (error) {
        console.error("Saved booking-request session could not be read:", error);
    }
    const activeToken = localStorage.getItem("token") || token;
    if (!activeToken || user?.role !== "owner") {
        const pendingEl = document.getElementById("ownerBookingCount");
        if (pendingEl) {
            pendingEl.classList?.remove("is-stat-loading");
            pendingEl.setAttribute?.("aria-busy", "false");
        }
        showOwnerMessage("Sign in and choose Machinery Owner access to view booking requests.", true);
        return;
    }
    const isInitialEmpty = container && container.children.length === 0;
    if (isInitialEmpty && window.AgriMachNetwork?.renderSkeleton) {
        window.AgriMachNetwork.renderSkeleton(container, "bookings", 2);
    }
    try {
        let list;
        if (typeof AgriMachApi.requestCached === "function") {
            const res = await AgriMachApi.requestCached("/bookings/owner", {
                headers: ownerHeaders(),
                cacheKey: "/bookings/owner"
            });
            list = Array.isArray(res.data) ? res.data : [];
            if (container?.parentElement) {
                if (res.fromCache) {
                    window.AgriMachNetwork?.showStaleBadge?.(container.parentElement, res.cachedAt, () => loadOwnerBookings(true));
                } else {
                    window.AgriMachNetwork?.clearStaleBadge?.(container.parentElement);
                }
            }
        } else {
            const result = await AgriMachApi.request("/bookings/owner", { headers: ownerHeaders() });
            list = Array.isArray(result) ? result : [];
        }
        if (container) window.AgriMachNetwork?.clearSkeleton?.(container);
        renderOwnerBookings(list, forceRender);
        if (message) message.textContent = "";
    } catch (error) {
        console.error("Owner booking request failed:", error);
        const pendingEl = document.getElementById("ownerBookingCount");
        if (pendingEl) {
            pendingEl.classList?.remove("is-stat-loading");
            pendingEl.setAttribute?.("aria-busy", "false");
        }
        if (container) window.AgriMachNetwork?.clearSkeleton?.(container);
        const errText = error?.status === 403
            ? "This session does not have active Machinery Owner access. Log out and sign in again, then choose Machinery Owner."
            : error.message || "Could not load booking requests.";
        showOwnerMessage(errText, true);
        if (container && isInitialEmpty && window.AgriMachNetwork?.createErrorCard) {
            container.replaceChildren(
                window.AgriMachNetwork.createErrorCard({
                    title: "Could not load booking requests",
                    message: errText,
                    onRetry: () => loadOwnerBookings(true)
                })
            );
        }
    }
}

let bookingStatusUpdateInFlight = false;
async function updateBooking(id, status) {
    if (bookingStatusUpdateInFlight) return;
    const action = status === "accepted" ? "accept" : "reject";
    if (!window.confirm(`Are you sure you want to ${action} this booking request?`)) return;
    bookingStatusUpdateInFlight = true;
    try {
        const result = await AgriMachApi.request(`/bookings/${id}/status`, {
            method: "PUT",
            headers: ownerHeaders(true),
            body: JSON.stringify({ status })
        });
        showOwnerMessage(result.message || (status === "accepted" ? "Booking Successfully Accepted" : "Booking declined."));
        
        // Instant cross-tab synchronization for open farmer dashboard tabs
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
        await loadOwnerBookings(true);
        if (typeof loadListings === "function") {
            await loadListings();
        }
    } catch (error) {
        console.error("Booking status update failed:", error);
        showOwnerMessage(error.message || "Could not update this booking.", true);
    } finally {
        bookingStatusUpdateInFlight = false;
    }
}

// Initial load & Polling
loadOwnerBookings();
window.AgriMachNetwork?.registerRefresh?.("owner-bookings", () => loadOwnerBookings(true));
const requestRefreshTimer = window.setInterval(() => loadOwnerBookings(false), 30000);
window.addEventListener("beforeunload", () => {
    window.clearInterval(requestRefreshTimer);
    cleanupInlineBookingMaps();
});

window.addEventListener("languageChanged", () => {
    if (typeof loadOwnerBookings === "function") loadOwnerBookings(true);
});
