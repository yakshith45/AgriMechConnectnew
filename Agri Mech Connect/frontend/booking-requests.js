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

// Modal Elements
const detailsModal = document.getElementById("ownerBookingDetailsModal");
const modalCloseBtn = document.getElementById("closeOwnerBookingModal");
const modalBottomCloseBtn = document.getElementById("ownerBookingModalCloseBtn");
const modalStatus = document.getElementById("modalBookingStatus");
const modalCategory = document.getElementById("modalBookingCategory");
const modalTitle = document.getElementById("ownerBookingModalTitle");
const modalSubtitle = document.getElementById("ownerBookingModalSubtitle");
const modalBody = document.getElementById("ownerBookingModalBody");
const modalActions = document.getElementById("ownerBookingModalActions");

let modalLeafletMap = null;
let currentBookingsCache = [];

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
// Booking Card Rendering
// ==========================================================================

function createBookingCard(booking) {
    const card = document.createElement("article");
    card.className = "owner-booking-card";
    card.dataset.bookingId = booking.id;

    const catInfo = bookingCategory(booking.machinery_type);
    const startDate = booking.booking_date;
    const endDate = booking.booking_end_date || booking.booking_date;
    const inclusiveDays = calculateInclusiveDays(startDate, endDate);
    const dateRangeStr = formatDateRangeCard(startDate, endDate);
    const timeStr = `${formatTime12h(booking.start_time)} – ${formatTime12h(booking.end_time)}`;
    const durationLabel = `${inclusiveDays} ${inclusiveDays === 1 ? "day" : "days"}`;

    const rentalRate = booking.rental_rate != null ? Number(booking.rental_rate) : Number(booking.price || 0);
    const rentalUnit = booking.rental_unit || booking.price_unit || "day";
    const totalAmount = booking.estimated_total != null ? Number(booking.estimated_total) : (rentalRate * (rentalUnit === "hour" ? inclusiveDays * 8 : inclusiveDays));

    const tSt = window.AgriMachI18n ? AgriMachI18n.t : (k, fb) => fb;
    const statusLabels = {
        pending: tSt("status.pending", "Pending"),
        accepted: tSt("status.accepted", "Accepted"),
        rejected: tSt("status.rejected", "Rejected"),
        cancelled: tSt("status.cancelled", "Cancelled"),
        completed: tSt("status.completed", "Completed")
    };
    const statusText = statusLabels[booking.status] || booking.status;

    // 1. Machinery Photo Media Container (with badges overlay)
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
        <span class="booking-status-chip status-${booking.status}">${escapeHtml(statusText)}</span>
    `;
    mediaWrap.append(badgesOverlay);

    // 2. Header with Title & Request ID
    const header = document.createElement("div");
    header.className = "owner-booking-card-header";
    header.innerHTML = `
        <div>
            <h3 class="owner-booking-machine-title">${escapeHtml(booking.machinery_name || "Machinery")}</h3>
            <span class="owner-booking-req-id">Request #${booking.id} · Farmer: ${escapeHtml(booking.farmer_name || "Registered Farmer")}</span>
        </div>
    `;

    // 3. Complete Booking Dates Box (Calendar and Clock Icons)
    const dateBox = document.createElement("div");
    dateBox.className = "owner-booking-date-box";
    dateBox.innerHTML = `
        <div class="owner-booking-date-row">
            <span aria-hidden="true">📅</span>
            <span>${escapeHtml(dateRangeStr)}</span>
        </div>
        <div class="owner-booking-time-row">
            <span aria-hidden="true">🕒</span>
            <span>${escapeHtml(timeStr)}</span>
        </div>
        <span class="owner-booking-duration-pill">Duration: ${escapeHtml(durationLabel)}</span>
    `;

    // 4. Pricing Box
    const pricingBox = document.createElement("div");
    pricingBox.className = "owner-booking-pricing-box";
    pricingBox.innerHTML = `
        <div class="owner-booking-daily-price">
            Rate: <strong>${formatInr(rentalRate)}</strong> / ${escapeHtml(rentalUnit)}
        </div>
        <div class="owner-booking-total-amount">
            Total: ${formatInr(totalAmount)}
        </div>
    `;

    // 5. Farmer & Pickup Details
    const metaList = document.createElement("div");
    metaList.className = "owner-booking-meta-list";
    const pickupLoc = booking.pickup_location || booking.location || "Sullia, Dakshina Kannada";
    metaList.innerHTML = `
        <div class="owner-booking-meta-row">
            <strong>Farmer:</strong> <span>${escapeHtml(booking.farmer_name || "Registered Farmer")}</span>
        </div>
        ${booking.farmer_phone ? `
        <div class="owner-booking-meta-row">
            <strong>Phone:</strong> <span>${escapeHtml(booking.farmer_phone)}</span>
        </div>` : ""}
        <div class="owner-booking-meta-row">
            <strong>Pickup:</strong> <span>📍 ${escapeHtml(pickupLoc)}</span>
        </div>
    `;

    // 6. Action Buttons
    const actions = document.createElement("div");
    actions.className = "owner-booking-actions";

    const viewDetailsBtn = document.createElement("button");
    viewDetailsBtn.type = "button";
    viewDetailsBtn.className = "btn btn-outline";
    viewDetailsBtn.textContent = "👁️ View Details";
    viewDetailsBtn.addEventListener("click", () => openBookingDetailsModal(booking));
    actions.append(viewDetailsBtn);

    if (booking.status === "pending") {
        const acceptBtn = document.createElement("button");
        acceptBtn.type = "button";
        acceptBtn.className = "btn btn-accent";
        acceptBtn.textContent = window.AgriMachI18n ? AgriMachI18n.t("ownerDashboard.acceptBtn", "Accept") : "Accept";
        acceptBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            updateBooking(booking.id, "accepted");
        });

        const rejectBtn = document.createElement("button");
        rejectBtn.type = "button";
        rejectBtn.className = "btn btn-outline owner-reject-button";
        rejectBtn.textContent = window.AgriMachI18n ? AgriMachI18n.t("ownerDashboard.rejectBtn", "Decline") : "Decline";
        rejectBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            updateBooking(booking.id, "rejected");
        });

        actions.append(acceptBtn, rejectBtn);
    }

    if (booking.machinery_id && booking.farmer_id) {
        const chatLink = document.createElement("a");
        chatLink.className = "btn btn-outline";
        chatLink.href = `messages.html?machinery_id=${encodeURIComponent(booking.machinery_id)}&farmer_id=${encodeURIComponent(booking.farmer_id)}&booking_id=${encodeURIComponent(booking.id)}`;
        chatLink.textContent = "💬 Message Farmer";
        actions.append(chatLink);
    }

    card.append(mediaWrap, header, dateBox, pricingBox, metaList, actions);
    return card;
}

function renderOwnerBookings(bookings) {
    if (!container) return;
    currentBookingsCache = bookings;
    container.replaceChildren();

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

// ==========================================================================
// Expanded Booking Details Modal View
// ==========================================================================

function openBookingDetailsModal(booking) {
    if (!detailsModal || !modalBody) return;

    const catInfo = bookingCategory(booking.machinery_type);
    const startDate = booking.booking_date;
    const endDate = booking.booking_end_date || booking.booking_date;
    const inclusiveDays = calculateInclusiveDays(startDate, endDate);
    const formattedFromDate = formatDateLong(startDate);
    const formattedToDate = formatDateLong(endDate);
    const formattedStartTime = formatTime12h(booking.start_time);
    const formattedEndTime = formatTime12h(booking.end_time);
    const durationText = `${inclusiveDays} ${inclusiveDays === 1 ? "day" : "days"}`;

    const rentalRate = booking.rental_rate != null ? Number(booking.rental_rate) : Number(booking.price || 0);
    const rentalUnit = booking.rental_unit || booking.price_unit || "day";
    const totalAmount = booking.estimated_total != null ? Number(booking.estimated_total) : (rentalRate * (rentalUnit === "hour" ? inclusiveDays * 8 : inclusiveDays));
    const pickupLoc = booking.pickup_location || booking.location || "Sullia, Dakshina Kannada";

    const tSt = window.AgriMachI18n ? AgriMachI18n.t : (k, fb) => fb;
    const statusLabels = {
        pending: tSt("status.pending", "Pending Confirmation"),
        accepted: tSt("status.accepted", "Booking Accepted"),
        rejected: tSt("status.rejected", "Booking Rejected"),
        cancelled: tSt("status.cancelled", "Cancelled by Farmer"),
        completed: tSt("status.completed", "Completed")
    };

    if (modalStatus) {
        modalStatus.textContent = statusLabels[booking.status] || booking.status;
        modalStatus.className = `owner-booking-modal-badge status-${booking.status}`;
    }
    if (modalCategory) {
        modalCategory.textContent = `${catInfo.icon} ${catInfo.label}`;
    }
    if (modalTitle) {
        modalTitle.textContent = booking.machinery_name || "Machinery Booking";
    }
    if (modalSubtitle) {
        modalSubtitle.textContent = `Booking Request #${booking.id} · Requested on ${formatDateLong(booking.created_at || startDate)}`;
    }

    modalBody.replaceChildren();

    // 1. Premium Machinery Photo Gallery (Hero Image + Thumbnail Strip)
    const gallerySection = document.createElement("div");
    gallerySection.className = "owner-modal-gallery-sec";

    const heroFrame = document.createElement("div");
    heroFrame.className = "owner-gallery-hero";

    const images = getBookingImages(booking);
    const heroImg = document.createElement("img");
    heroImg.src = images[0];
    heroImg.alt = booking.machinery_name || "Machinery";
    heroImg.className = "owner-gallery-hero-img";
    heroImg.onerror = () => {
        heroImg.src = catInfo.defaultImage;
        heroImg.onerror = null;
    };
    heroFrame.append(heroImg);

    const heroBadges = document.createElement("div");
    heroBadges.className = "owner-gallery-badges-overlay";
    heroBadges.innerHTML = `
        <span class="owner-gallery-cat-chip">${catInfo.icon} ${escapeHtml(catInfo.label)}</span>
        <span class="booking-status-chip status-${booking.status}">${escapeHtml(statusLabels[booking.status] || booking.status)}</span>
    `;
    heroFrame.append(heroBadges);
    gallerySection.append(heroFrame);

    // Thumbnail strip if multiple photos exist
    if (images.length > 1) {
        const thumbStrip = document.createElement("div");
        thumbStrip.className = "owner-gallery-thumbnails";

        images.forEach((imgSrc, idx) => {
            const thumbBtn = document.createElement("button");
            thumbBtn.type = "button";
            thumbBtn.className = `owner-gallery-thumb-btn ${idx === 0 ? "is-active" : ""}`;
            thumbBtn.setAttribute("aria-label", `View photo ${idx + 1}`);

            const thumbImg = document.createElement("img");
            thumbImg.src = imgSrc;
            thumbImg.alt = `Thumbnail ${idx + 1}`;
            thumbImg.loading = "lazy";
            thumbImg.onerror = () => { thumbImg.src = catInfo.defaultImage; };
            thumbBtn.append(thumbImg);

            thumbBtn.addEventListener("click", () => {
                thumbStrip.querySelectorAll(".owner-gallery-thumb-btn").forEach(b => b.classList.remove("is-active"));
                thumbBtn.classList.add("is-active");

                // Smooth crossfade transition
                heroImg.classList.add("fade-out");
                setTimeout(() => {
                    heroImg.src = imgSrc;
                    heroImg.classList.remove("fade-out");
                }, 180);
            });

            thumbStrip.append(thumbBtn);
        });

        gallerySection.append(thumbStrip);
    }

    modalBody.append(gallerySection);

    // 2. Booking Status Timeline Component
    const timelineSection = document.createElement("div");
    timelineSection.className = "owner-modal-timeline-sec";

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

    timelineSection.innerHTML = `
        <h4 class="owner-booking-modal-sec-title">⏱️ Booking Status Timeline</h4>
        <div class="owner-booking-timeline">
            <div class="owner-timeline-progress" style="width: ${progressWidth};"></div>
            
            <div class="owner-timeline-step is-completed">
                <div class="owner-timeline-node">✓</div>
                <span class="owner-timeline-title">Submitted</span>
                <span class="owner-timeline-desc">${formatDateMedium(booking.created_at || startDate)}</span>
            </div>

            <div class="owner-timeline-step ${step2Status}">
                <div class="owner-timeline-node">${step2Status === "is-completed" ? "✓" : "2"}</div>
                <span class="owner-timeline-title">Owner Review</span>
                <span class="owner-timeline-desc">${step2Desc}</span>
            </div>

            <div class="owner-timeline-step ${step3Status}">
                <div class="owner-timeline-node">${step3Status === "is-rejected" ? "✕" : (step3Status === "is-completed" ? "✓" : "3")}</div>
                <span class="owner-timeline-title">${step3Label}</span>
                <span class="owner-timeline-desc">${step3Desc}</span>
            </div>

            <div class="owner-timeline-step ${booking.status === "completed" ? "is-completed" : ""}">
                <div class="owner-timeline-node">${booking.status === "completed" ? "✓" : "📅"}</div>
                <span class="owner-timeline-title">Rental Period</span>
                <span class="owner-timeline-desc">${formatDateMedium(startDate)} – ${formatDateMedium(endDate)}</span>
            </div>
        </div>
    `;
    modalBody.append(timelineSection);

    // 3. Separate Visual Labels for From Date, To Date & Duration (Grid)
    const datesGrid = document.createElement("div");
    datesGrid.className = "owner-booking-dates-grid";
    datesGrid.innerHTML = `
        <div class="owner-booking-date-stat-card is-highlight">
            <span class="owner-booking-stat-label">📅 Booking Start Date (From)</span>
            <span class="owner-booking-stat-val">${escapeHtml(formattedFromDate)}</span>
            <span class="owner-booking-stat-sub">From ${escapeHtml(formattedStartTime)}</span>
        </div>
        <div class="owner-booking-date-stat-card is-highlight">
            <span class="owner-booking-stat-label">📅 Booking End Date (To)</span>
            <span class="owner-booking-stat-val">${escapeHtml(formattedToDate)}</span>
            <span class="owner-booking-stat-sub">Until ${escapeHtml(formattedEndTime)}</span>
        </div>
        <div class="owner-booking-date-stat-card">
            <span class="owner-booking-stat-label">🕒 Daily Operating Hours</span>
            <span class="owner-booking-stat-val">${escapeHtml(formattedStartTime)} – ${escapeHtml(formattedEndTime)}</span>
            <span class="owner-booking-stat-sub">Farmer scheduled daily window</span>
        </div>
        <div class="owner-booking-date-stat-card">
            <span class="owner-booking-stat-label">⏳ Total Booking Duration</span>
            <span class="owner-booking-stat-val">${escapeHtml(durationText)}</span>
            <span class="owner-booking-stat-sub">Inclusive rental days</span>
        </div>
        <div class="owner-booking-date-stat-card">
            <span class="owner-booking-stat-label">🏷️ Daily Rental Rate</span>
            <span class="owner-booking-stat-val">${formatInr(rentalRate)}</span>
            <span class="owner-booking-stat-sub">per ${escapeHtml(rentalUnit)}</span>
        </div>
        <div class="owner-booking-date-stat-card is-highlight">
            <span class="owner-booking-stat-label">💰 Total Rental Amount</span>
            <span class="owner-booking-stat-val" style="color:#078A55;">${formatInr(totalAmount)}</span>
            <span class="owner-booking-stat-sub">Estimated for ${escapeHtml(durationText)}</span>
        </div>
    `;
    modalBody.append(datesGrid);

    // 4. Machinery Specifications Section
    let specs = booking.specifications;
    if (typeof specs === "string") {
        try { specs = JSON.parse(specs); } catch (e) {}
    }
    const machineSection = document.createElement("div");
    machineSection.className = "owner-booking-modal-section";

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
            <span>Current Status</span>
            <strong style="text-transform:capitalize;">${escapeHtml(booking.status)}</strong>
        </div>
    `;

    if (specs && typeof specs === "object") {
        if (specs.tank_capacity_l != null) {
            specsHtml += `
            <div class="owner-booking-spec-item">
                <span>Tank Capacity</span>
                <strong>${escapeHtml(specs.tank_capacity_l)} Litres</strong>
            </div>`;
        }
        if (specs.battery_endurance_minutes != null) {
            specsHtml += `
            <div class="owner-booking-spec-item">
                <span>Battery Endurance</span>
                <strong>${escapeHtml(specs.battery_endurance_minutes)} minutes</strong>
            </div>`;
        }
        if (specs.payload_capacity_kg != null) {
            specsHtml += `
            <div class="owner-booking-spec-item">
                <span>Payload Capacity</span>
                <strong>${escapeHtml(specs.payload_capacity_kg)} kg</strong>
            </div>`;
        }
        if (specs.condition != null) {
            specsHtml += `
            <div class="owner-booking-spec-item">
                <span>Condition</span>
                <strong>${escapeHtml(specs.condition)}</strong>
            </div>`;
        }
    }

    machineSection.innerHTML = `
        <h4 class="owner-booking-modal-sec-title">🚜 Machinery Specifications</h4>
        <div class="owner-booking-specs-grid">
            ${specsHtml}
        </div>
    `;
    modalBody.append(machineSection);

    // 5. Farmer Contact Information Section
    const farmerSection = document.createElement("div");
    farmerSection.className = "owner-booking-modal-section";
    farmerSection.innerHTML = `
        <h4 class="owner-booking-modal-sec-title">👤 Farmer Information</h4>
        <div class="owner-booking-specs-grid">
            <div class="owner-booking-spec-item">
                <span>Farmer Name</span>
                <strong>${escapeHtml(booking.farmer_name || "Registered Farmer")}</strong>
            </div>
            ${booking.farmer_phone ? `
            <div class="owner-booking-spec-item">
                <span>Contact Phone</span>
                <strong><a href="tel:${escapeHtml(booking.farmer_phone)}" style="color:#078A55;text-decoration:underline;">📞 ${escapeHtml(booking.farmer_phone)}</a></strong>
            </div>` : ""}
            ${booking.farmer_email ? `
            <div class="owner-booking-spec-item">
                <span>Email Address</span>
                <strong><a href="mailto:${escapeHtml(booking.farmer_email)}" style="color:#078A55;text-decoration:underline;">✉️ ${escapeHtml(booking.farmer_email)}</a></strong>
            </div>` : ""}
            ${booking.farmer_location ? `
            <div class="owner-booking-spec-item">
                <span>Farmer Confirmed Location</span>
                <strong>📍 ${escapeHtml(booking.farmer_location)}</strong>
            </div>` : ""}
        </div>
    `;
    modalBody.append(farmerSection);

    // 6. Large Interactive Leaflet Map Displaying Pickup Coordinates & Location
    const pickupLat = Number(booking.pickup_latitude);
    const pickupLng = Number(booking.pickup_longitude);
    const farmerLat = Number(booking.farmer_latitude);
    const farmerLng = Number(booking.farmer_longitude);

    const hasPickupCoords = Number.isFinite(pickupLat) && Number.isFinite(pickupLng);
    const hasFarmerCoords = Number.isFinite(farmerLat) && Number.isFinite(farmerLng);

    if ((hasPickupCoords || hasFarmerCoords) && window.L) {
        const mapSection = document.createElement("div");
        mapSection.className = "owner-booking-modal-section";
        mapSection.innerHTML = `
            <h4 class="owner-booking-modal-sec-title">📍 Equipment Pickup & Location Map</h4>
            <p style="font-size:0.86rem;color:#52635B;margin:0 0 8px 0;">
                <strong>Pickup Point:</strong> ${escapeHtml(pickupLoc)}
            </p>
            <div id="modalInteractiveMap" class="owner-booking-modal-map"></div>
        `;
        modalBody.append(mapSection);

        window.setTimeout(() => {
            const mapContainer = document.getElementById("modalInteractiveMap");
            if (mapContainer) {
                if (modalLeafletMap) {
                    modalLeafletMap.remove();
                    modalLeafletMap = null;
                }

                const initialCenter = hasPickupCoords ? [pickupLat, pickupLng] : [farmerLat, farmerLng];
                modalLeafletMap = window.L.map(mapContainer, { scrollWheelZoom: false }).setView(initialCenter, 13);

                window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
                    maxZoom: 19,
                    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
                }).addTo(modalLeafletMap);

                // Service Radius 25km Circle around Sullia
                window.L.circle([12.561, 75.387], {
                    radius: 25000,
                    color: "#059669",
                    fillColor: "#10B981",
                    fillOpacity: 0.08,
                    weight: 1.5
                }).addTo(modalLeafletMap);

                const latLngBounds = [];

                if (hasPickupCoords) {
                    window.L.marker([pickupLat, pickupLng])
                        .addTo(modalLeafletMap)
                        .bindPopup(`<strong>🚜 Equipment Pickup Point</strong><br>${escapeHtml(booking.machinery_name || "Machinery")}<br>📍 ${escapeHtml(pickupLoc)}`)
                        .openPopup();
                    latLngBounds.push([pickupLat, pickupLng]);
                }

                if (hasFarmerCoords) {
                    window.L.marker([farmerLat, farmerLng])
                        .addTo(modalLeafletMap)
                        .bindPopup(`<strong>👤 Farmer Location</strong><br>${escapeHtml(booking.farmer_name || "Farmer")}<br>📍 ${escapeHtml(booking.farmer_location || "Location")}`);
                    latLngBounds.push([farmerLat, farmerLng]);
                }

                if (latLngBounds.length > 1) {
                    modalLeafletMap.fitBounds(latLngBounds, { padding: [40, 40] });
                }

                window.setTimeout(() => modalLeafletMap?.invalidateSize(), 200);
            }
        }, 120);
    }

    // Modal Actions
    if (modalActions) {
        modalActions.replaceChildren();

        if (booking.status === "pending") {
            const acceptBtn = document.createElement("button");
            acceptBtn.type = "button";
            acceptBtn.className = "btn btn-accent";
            acceptBtn.textContent = "✓ Accept Booking Request";
            acceptBtn.addEventListener("click", async () => {
                closeDetailsModalSmoothly(() => updateBooking(booking.id, "accepted"));
            });

            const rejectBtn = document.createElement("button");
            rejectBtn.type = "button";
            rejectBtn.className = "btn btn-outline owner-reject-button";
            rejectBtn.textContent = "✕ Decline Request";
            rejectBtn.addEventListener("click", async () => {
                closeDetailsModalSmoothly(() => updateBooking(booking.id, "rejected"));
            });

            modalActions.append(acceptBtn, rejectBtn);
        }

        if (booking.machinery_id && booking.farmer_id) {
            const chatLink = document.createElement("a");
            chatLink.className = "btn btn-outline";
            chatLink.href = `messages.html?machinery_id=${encodeURIComponent(booking.machinery_id)}&farmer_id=${encodeURIComponent(booking.farmer_id)}&booking_id=${encodeURIComponent(booking.id)}`;
            chatLink.textContent = "💬 Message Farmer";
            modalActions.append(chatLink);
        }

        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "btn btn-outline";
        closeBtn.textContent = "Close";
        closeBtn.addEventListener("click", () => closeDetailsModalSmoothly());
        modalActions.append(closeBtn);
    }

    detailsModal.showModal();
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

async function loadOwnerBookings() {
    let user;
    try {
        user = JSON.parse(localStorage.getItem("user") || "null");
    } catch (error) {
        console.error("Saved booking-request session could not be read:", error);
    }
    if (!token || user?.role !== "owner") {
        showOwnerMessage("Sign in and choose Machinery Owner access to view booking requests.", true);
        return;
    }
    const isInitialEmpty = bookingContainer && bookingContainer.children.length === 0;
    if (isInitialEmpty && window.AgriMachNetwork?.renderSkeleton) {
        window.AgriMachNetwork.renderSkeleton(bookingContainer, "bookings", 2);
    }
    try {
        let list;
        if (typeof AgriMachApi.requestCached === "function") {
            const res = await AgriMachApi.requestCached("/bookings/owner", {
                headers: ownerHeaders(),
                cacheKey: "/bookings/owner"
            });
            list = Array.isArray(res.data) ? res.data : [];
            if (res.fromCache) {
                window.AgriMachNetwork?.showStaleBadge?.(bookingContainer?.parentElement, res.cachedAt, loadOwnerBookings);
            } else {
                window.AgriMachNetwork?.clearStaleBadge?.(bookingContainer?.parentElement);
            }
        } else {
            const result = await AgriMachApi.request("/bookings/owner", { headers: ownerHeaders() });
            list = Array.isArray(result) ? result : [];
        }
        window.AgriMachNetwork?.clearSkeleton?.(bookingContainer);
        renderOwnerBookings(list);
        if (message) message.textContent = "";
    } catch (error) {
        console.error("Owner booking request failed:", error);
        window.AgriMachNetwork?.clearSkeleton?.(bookingContainer);
        const errText = error?.status === 403
            ? "This session does not have active Machinery Owner access. Log out and sign in again, then choose Machinery Owner."
            : error.message || "Could not load booking requests.";
        showOwnerMessage(errText, true);
        if (bookingContainer && isInitialEmpty && window.AgriMachNetwork?.createErrorCard) {
            bookingContainer.replaceChildren(
                window.AgriMachNetwork.createErrorCard({
                    title: "Could not load booking requests",
                    message: errText,
                    onRetry: loadOwnerBookings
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
        await loadOwnerBookings();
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
window.AgriMachNetwork?.registerRefresh?.("owner-bookings", loadOwnerBookings);
const requestRefreshTimer = window.setInterval(loadOwnerBookings, 30000);
window.addEventListener("beforeunload", () => window.clearInterval(requestRefreshTimer));

window.addEventListener("languageChanged", () => {
    if (typeof loadOwnerBookings === "function") loadOwnerBookings();
});
