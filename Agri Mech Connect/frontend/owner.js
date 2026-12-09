const machineryForm = document.getElementById("machineryForm");
const ownerToken = localStorage.getItem("token");
const submitButton = document.getElementById("submitListing");
const messageElement = document.getElementById("machineMessage");
const ownerFormToast = document.getElementById("ownerFormToast");
const listingsContainer = document.getElementById("ownerListings");
const listingStatus = document.getElementById("ownerListingStatus");
const cancelEditButton = document.getElementById("cancelEdit");
const imageInput = document.getElementById("machinePhoto");
const removeMachinePhotoButton = document.getElementById("removeMachinePhoto");
const categoryInput = document.getElementById("type");
const specificationFields = document.getElementById("categorySpecificationFields");
const pickupAddressInput = document.getElementById("location");
const pickupSearchResults = document.getElementById("pickupSearchResults");
const pickupLocationMessage = document.getElementById("pickupLocationMessage");
const useCurrentPickupLocationButton = document.getElementById("useCurrentPickupLocation");
const chatDialog = document.getElementById("ownerChatDialog");
const chatHistory = document.getElementById("ownerChatHistory");
const chatStatus = document.getElementById("ownerChatStatus");
const chatForm = document.getElementById("ownerChatForm");
const ownerStatDialog = document.getElementById("ownerStatDialog");
const ownerStatDialogTitle = document.getElementById("ownerStatDialogTitle");
const ownerStatDialogContent = document.getElementById("ownerStatDialogContent");
const ownerStatDialogClose = document.getElementById("ownerStatDialogClose");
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
const SPECIFICATION_FIELDS = {
    Tractor: [["horsepower_hp", "Horsepower (HP)", "number"], ["tractor_type", "Tractor type", "text"]],
    "Mini Tractor": [["horsepower_hp", "Horsepower (HP)", "number"], ["tractor_type", "Tractor type", "text"]],
    Harvester: [["harvesting_type", "Harvesting type", "text"], ["capacity", "Capacity and unit", "text"]],
    "Rice Harvester": [["harvesting_type", "Harvesting type", "text"], ["capacity", "Capacity and unit", "text"]],
    "Tiller / Rotavator": [["tiller_type", "Tiller / rotavator type", "text"], ["working_width_cm", "Working width (cm)", "number"], ["compatible_power_hp", "Compatible power (HP)", "number"]],
    Rotavator: [["tiller_type", "Rotavator type", "text"], ["working_width_cm", "Working width (cm)", "number"], ["compatible_power_hp", "Compatible power (HP)", "number"]],
    "Power Tiller": [["engine_power_hp", "Engine power (HP)", "number"], ["working_width_cm", "Working width (cm)", "number"]],
    "Grass Cutter": [["engine_power_hp", "Engine capacity (CC/HP)", "text"], ["condition", "Condition", "text"]],
    "Water Pump": [["capacity", "Discharge / head", "text"], ["condition", "Condition", "text"]],
    "Power Sprayer": [["sprayer_type", "Sprayer type", "text"], ["tank_capacity_l", "Tank capacity (litres)", "number"]],
    "Adike (Arecanut) Sprayer": [["sprayer_type", "Sprayer type", "text"], ["tank_capacity_l", "Tank capacity (litres)", "number"]],
    "Agricultural Drone": [["payload_capacity_kg", "Payload capacity (kg)", "number"], ["tank_capacity_l", "Spraying tank capacity (litres)", "number"], ["battery_endurance_minutes", "Battery endurance (minutes)", "number"], ["battery_details", "Battery details", "text"]],
    "Seed Drill": [["working_width_cm", "Working width (cm)", "number"], ["capacity", "Rows / tines", "text"]],
    Trailer: [["trailer_type", "Trailer type", "text"], ["load_capacity_t", "Load capacity (tonnes)", "number"], ["dimensions", "Dimensions", "text"]],
    "Other Machinery": [["equipment_type", "Equipment Type / Custom Category", "text"], ["condition", "Condition", "text"]]
};
let signedInOwner = null;
let editingListingId = null;
let editingLegacyCategory = false;
let ownerMap;
let pickupMap;
let ownerListingLayer;
let pickupMarker;
let photoPreviewUrl;
let activeEditingListing = null;
let pickupSearchTimer;
let pickupSearchController;
let reverseLookupController;
let lastPhotonRequestAt = 0;
let activeConversationId = null;
const SULLIA_CENTER = [12.561, 75.387];

try {
    signedInOwner = JSON.parse(localStorage.getItem("user") || "null");
} catch (error) {
    console.error("Saved owner session could not be read:", error);
}

function authHeaders(json = false) {
    return {
        ...(json ? { "Content-Type": "application/json" } : {}),
        Authorization: `Bearer ${localStorage.getItem("token") || ownerToken}`
    };
}

function setMessage(element, text, isError = false) {
    element.className = `form-feedback ${isError ? "error" : "success"}`;
    element.textContent = text;
}

function setSubmitButtonLabel(label, loading = false) {
    const labelElement = submitButton?.querySelector("span");
    if (labelElement) labelElement.textContent = label;
    else if (submitButton) submitButton.textContent = label;
    submitButton?.classList.toggle("is-loading", loading);
}

function showOwnerFormToast(text, isError = false) {
    if (!ownerFormToast) return;
    ownerFormToast.hidden = false;
    ownerFormToast.className = `owner-form-toast${isError ? " is-error" : " is-success"}`;
    ownerFormToast.textContent = text;
    window.clearTimeout(showOwnerFormToast.timer);
    showOwnerFormToast.timer = window.setTimeout(() => {
        ownerFormToast.hidden = true;
    }, 5000);
}

const OWNER_STAT_CONFIG = {
    machinery: {
        title: "My Machinery",
        endpoint: "/machinery-owner",
        empty: "You have not published any machinery listings yet."
    },
    pending: {
        title: "Pending Bookings",
        endpoint: "/bookings/owner",
        empty: "There are no booking requests waiting for your response."
    },
    available: {
        title: "Available Machinery",
        endpoint: "/machinery-owner",
        empty: "No machinery is currently marked as available."
    },
    messages: {
        title: "Unread Messages",
        endpoint: "/chat/conversations",
        empty: "You have no unread conversations."
    }
};

function ownerStatLoading() {
    ownerStatDialogContent.replaceChildren();
    if (window.AgriMachNetwork?.createSkeletonMarkup) {
        ownerStatDialogContent.innerHTML = window.AgriMachNetwork.createSkeletonMarkup("table", 3);
        return;
    }
    const loading = document.createElement("p");
    loading.className = "owner-stat-state is-loading";
    loading.textContent = "Loading live dashboard data…";
    ownerStatDialogContent.append(loading);
}

function ownerStatState(text, isError = false) {
    ownerStatDialogContent.replaceChildren();
    const state = document.createElement("p");
    state.className = `owner-stat-state${isError ? " is-error" : ""}`;
    state.textContent = text;
    ownerStatDialogContent.append(state);
}

function ownerStatRow(title, details) {
    const row = document.createElement("article");
    row.className = "owner-stat-row";
    const heading = document.createElement("h3");
    heading.textContent = title;
    row.append(heading);
    if (details) {
        const detail = document.createElement("p");
        detail.textContent = details;
        row.append(detail);
    }
    return row;
}

function renderOwnerStatRows(type, data) {
    const config = OWNER_STAT_CONFIG[type];
    let rows = [];
    if (type === "machinery" || type === "available") {
        const listings = Array.isArray(data) ? data : [];
        rows = listings
            .filter(listing => type !== "available" || listing.availability)
            .map(listing => ownerStatRow(
                listing.name || "Machinery listing",
                [listing.type, listing.location, `₹${listing.price}/${listing.price_unit || "day"}`].filter(Boolean).join(" · ")
            ));
    } else if (type === "pending") {
        const bookings = Array.isArray(data) ? data : [];
        rows = bookings
            .filter(booking => booking.status === "pending")
            .map(booking => ownerStatRow(
                `${booking.machinery_name || "Machinery"} · Request #${booking.id}`,
                [booking.farmer_name, booking.booking_date, booking.farmer_location].filter(Boolean).join(" · ")
            ));
    } else {
        const conversations = Array.isArray(data) ? data : [];
        rows = conversations
            .filter(conversation => Number(conversation.unread_count) > 0)
            .map(conversation => ownerStatRow(
                conversation.other_user?.name || "Farmer",
                `${conversation.machinery?.name || "Machinery conversation"} · ${conversation.unread_count} unread`
            ));
    }
    ownerStatDialogContent.replaceChildren();
    if (!rows.length) {
        ownerStatState(config.empty);
        return;
    }
    const count = document.createElement("p");
    count.className = "owner-stat-result-count";
    count.textContent = `${rows.length} ${rows.length === 1 ? "result" : "results"}`;
    ownerStatDialogContent.append(count, ...rows);
}

async function openOwnerStatDialog(type) {
    const config = OWNER_STAT_CONFIG[type];
    if (!config || !ownerStatDialog || !ownerStatDialogContent) return;
    ownerStatDialogTitle.textContent = config.title;
    ownerStatLoading();
    if (!ownerStatDialog.open) ownerStatDialog.showModal();
    try {
        const result = await AgriMachApi.request(config.endpoint, { headers: authHeaders() });
        const data = type === "messages" ? result?.conversations : result;
        if (type !== "messages" && !Array.isArray(data)) {
            throw new Error("The dashboard returned an invalid response.");
        }
        if (type === "messages" && !Array.isArray(data)) {
            throw new Error("The chat service returned an invalid conversations response.");
        }
        renderOwnerStatRows(type, data);
    } catch (error) {
        console.error(`Owner ${type} summary request failed:`, error);
        ownerStatState(error.message || "Could not load this dashboard summary.", true);
    }
}

function setOwnerStatLoadingState(element, loading, fallbackText = "—") {
    if (!element) return;
    element.classList?.toggle("is-stat-loading", Boolean(loading));
    element.setAttribute?.("aria-busy", loading ? "true" : "false");
    if (!loading && element.textContent === "—") {
        element.textContent = fallbackText;
    }
}

function animateOwnerStatCount(element, targetValue, options = {}) {
    if (!element) return;
    element.classList?.remove("is-stat-loading");
    element.setAttribute?.("aria-busy", "false");

    const target = Number(targetValue);
    if (!Number.isFinite(target) || target < 0) {
        element.textContent = String(targetValue ?? "—");
        delete element.dataset.animatedTarget;
        return;
    }

    const prevTarget = element.dataset.animatedTarget;
    const isInitialReveal = element.dataset.hasAnimated !== "true" || options.fromZero === true;
    if (!isInitialReveal && prevTarget === String(target) && element.textContent === String(target)) {
        return;
    }

    element.dataset.animatedTarget = String(target);
    element.dataset.hasAnimated = "true";

    const reduceMotion = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) {
        if (element._countRaf) {
            window.cancelAnimationFrame(element._countRaf);
            element._countRaf = null;
        }
        element.textContent = String(target);
        return;
    }

    const triggerPulse = () => {
        if (!element.classList) return;
        element.classList.remove("is-stat-updated");
        void element.offsetWidth;
        element.classList.add("is-stat-updated");
    };

    const startVal = isInitialReveal
        ? 0
        : (Number.isFinite(Number(element.textContent)) ? Number(element.textContent) : 0);

    element.textContent = String(startVal);
    element.dataset.countStart = String(startVal);

    if (startVal === target) {
        triggerPulse();
        return;
    }

    if (element._countRaf) window.cancelAnimationFrame(element._countRaf);
    const startTime = typeof performance !== "undefined" && typeof performance.now === "function"
        ? performance.now()
        : Date.now();
    const duration = Number.isFinite(options.duration)
        ? Math.max(250, options.duration)
        : (isInitialReveal ? 1350 : 750);

    const step = (now) => {
        const currentNow = typeof now === "number" ? now : Date.now();
        const elapsed = Math.min(1, Math.max(0, (currentNow - startTime) / duration));
        const eased = 1 - Math.pow(1 - elapsed, 3);
        const current = Math.round(startVal + (target - startVal) * eased);
        element.textContent = String(current);
        if (elapsed < 1) {
            element._countRaf = window.requestAnimationFrame(step);
        } else {
            element.textContent = String(target);
            element._countRaf = null;
            triggerPulse();
        }
    };
    element._countRaf = window.requestAnimationFrame(step);
}
window.animateOwnerStatCount = animateOwnerStatCount;

function closeOwnerDialogAnimated(dialog, afterClose) {
    if (!dialog || !dialog.open) return;
    const reduceMotion = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion || dialog.classList.contains("is-closing")) {
        dialog.classList.remove("is-closing");
        dialog.close();
        if (typeof afterClose === "function") afterClose();
        return;
    }
    dialog.classList.add("is-closing");
    window.setTimeout(() => {
        dialog.classList.remove("is-closing");
        if (dialog.open) dialog.close();
        if (typeof afterClose === "function") afterClose();
    }, 185);
}
window.closeOwnerDialogAnimated = closeOwnerDialogAnimated;

function setupOwnerStatDialog() {
    document.querySelectorAll("[data-owner-stat]").forEach(card => {
        card.addEventListener("click", () => openOwnerStatDialog(card.dataset.ownerStat));
    });
    ownerStatDialogClose?.addEventListener("click", () => closeOwnerDialogAnimated(ownerStatDialog));
    ownerStatDialog?.addEventListener("click", event => {
        if (event.target === ownerStatDialog) closeOwnerDialogAnimated(ownerStatDialog);
    });
    ownerStatDialog?.addEventListener("cancel", event => {
        event.preventDefault();
        closeOwnerDialogAnimated(ownerStatDialog);
    });
}

function ownerPhotoCategory(type) {
    const normalized = String(type || "").toLowerCase();
    if (normalized.includes("tractor")) return { key: "tractor", icon: "🚜", title: "Tractor", image: "Mahindra Tractor in Sunny Fields.png" };
    if (normalized.includes("harvester") || normalized.includes("combine")) return { key: "harvester", icon: "🌾", title: "Harvester", image: "8. Combine Harvester Working, Uses, and Importance-min (1)_0.jpg.jpeg" };
    if (normalized.includes("power tiller") || normalized.includes("powertiller")) return { key: "power-tiller", icon: "⚙️", title: "Power Tiller", image: "Walk-Behind-Power-Tiller.jpg" };
    if (normalized.includes("tiller") || normalized.includes("rotavator") || normalized.includes("cultivator")) return { key: "rotavator", icon: "⚙️", title: "Tiller / Rotavator", image: "Tractor-Mounted-Rotavator.jpg" };
    if (normalized.includes("adike") || normalized.includes("arecanut") || normalized.includes("areca")) return { key: "adike-sprayer", icon: "🌴", title: "Adike (Arecanut) Sprayer", image: "Areca Palm Orchard Sprayer in Mist.png" };
    if (normalized.includes("drone")) return { key: "drone", icon: "🛸", title: "Agricultural Drone", image: "Agricultural Drone Spraying Green Crops.png" };
    if (normalized.includes("trailer")) return { key: "trailer", icon: "🚛", title: "Trailer", image: "trailer.jpg" };
    return { key: "legacy", icon: "🧰", title: "Legacy machinery", image: "All Machinery_ Modern Farm Lineup.png" };
}

function createOwnerPhotoPlaceholder(type) {
    const category = ownerPhotoCategory(type);
    const placeholder = document.createElement("div");
    placeholder.className = "owner-listing-photo-placeholder";
    placeholder.dataset.category = category.key;
    const icon = document.createElement("span");
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = category.icon;
    const title = document.createElement("strong");
    title.textContent = category.title;
    const label = document.createElement("small");
    label.textContent = "Owner photo not provided";
    placeholder.append(icon, title, label);
    return placeholder;
}

function createOwnerPhoto(listing) {
    const wrapper = document.createElement("div");
    wrapper.className = "owner-listing-photo-wrap";
    if (!listing.image_url) {
        wrapper.append(createCategoryPhoto(listing.type));
        return wrapper;
    }
    const photo = document.createElement("img");
    photo.className = "owner-listing-photo";
    photo.src = listing.image_url;
    photo.alt = `${listing.name} owner photo`;
    photo.loading = "lazy";
    photo.addEventListener("error", () => {
        wrapper.replaceChildren(createCategoryPhoto(listing.type));
    }, { once: true });
    wrapper.append(photo);
    return wrapper;
}

function createCategoryPhoto(type) {
    const category = ownerPhotoCategory(type);
    const photo = document.createElement("img");
    photo.className = "owner-listing-photo";
    photo.src = encodeURI(`images/${category.image}`);
    photo.alt = `${category.title} category photo`;
    photo.loading = "lazy";
    photo.addEventListener("error", () => {
        photo.replaceWith(createOwnerPhotoPlaceholder(type));
    }, { once: true });
    return photo;
}

function renderMachineryPhotoPreview(type, imageSource = "") {
    const preview = document.getElementById("machineryPhotoPreview");
    if (!preview) return;
    if (removeMachinePhotoButton) removeMachinePhotoButton.hidden = !imageSource;
    preview.replaceChildren();
    if (!imageSource) {
        if (type) {
            const photo = createCategoryPhoto(type);
            photo.classList.add("owner-preview-category-image");
            const caption = document.createElement("small");
            caption.className = "owner-photo-preview-caption";
            caption.textContent = "Example category photo · Upload your own machinery photo";
            preview.append(photo, caption);
        } else {
            preview.append(createOwnerPhotoPlaceholder(type));
        }
        return;
    }
    const image = document.createElement("img");
    image.className = "owner-listing-photo owner-preview-upload-image";
    image.alt = `${type || "Machinery"} photo preview`;
    image.src = imageSource;
    preview.append(image);
}

function applyOwnerLocationDefaults() {
    if (!signedInOwner) return;
    const locationInput = document.getElementById("location");
    const latitudeInput = document.getElementById("latitude");
    const longitudeInput = document.getElementById("longitude");
    if (signedInOwner.selected_location) locationInput.value = signedInOwner.selected_location;
    if (signedInOwner.selected_latitude != null) latitudeInput.value = signedInOwner.selected_latitude;
    if (signedInOwner.selected_longitude != null) longitudeInput.value = signedInOwner.selected_longitude;
}

function isWithinOwnerServiceArea(latitude, longitude) {
    const radians = degrees => degrees * Math.PI / 180;
    const [centerLatitude, centerLongitude] = SULLIA_CENTER;
    const latitudeDelta = radians(latitude - centerLatitude);
    const longitudeDelta = radians(longitude - centerLongitude);
    const angle = 2 * Math.asin(Math.sqrt(
        Math.sin(latitudeDelta / 2) ** 2 +
        Math.cos(radians(centerLatitude)) * Math.cos(radians(latitude)) *
        Math.sin(longitudeDelta / 2) ** 2
    ));
    return 6371 * angle <= 25;
}

function createOwnerMap(element, center, zoom = 12) {
    if (!element) return null;
    if (!window.L) {
        element.textContent = "The OpenStreetMap map could not be loaded. You can still enter your pickup coordinates.";
        return null;
    }
    const map = window.L.map(element).setView(center, zoom);
    const tiles = window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
    }).addTo(map);
    let tilesLoaded = false;
    tiles.on("tileload", () => {
        tilesLoaded = true;
        setPickupLocationStatus("Map ready. Select a point or search for its address.");
    });
    tiles.on("tileerror", () => {
        if (!tilesLoaded) {
            setPickupLocationStatus("Map tiles could not be loaded. Check your internet connection; address search may still work.", true);
        }
    });
    window.L.circle(SULLIA_CENTER, {
        radius: 25000,
        color: "#087F5B",
        fillColor: "#F2C14E",
        fillOpacity: 0.06,
        weight: 1.5,
        dashArray: "6 5"
    }).addTo(map);
    return map;
}

function createOwnerMapIcon(variant = "available") {
    if (!window.L || typeof window.L.divIcon !== "function") return null;
    const isOwner = variant === "owner";
    const isAvailable = variant === "available";
    const bg = isOwner ? "#103D30" : (isAvailable ? "#087F5B" : "#64748B");
    const ring = isOwner ? "#F2C14E" : "#FFFFFF";
    const inner = isOwner
        ? '<circle cx="12" cy="12" r="4.5" fill="#F2C14E"></circle>'
        : '<path d="M7 14h8l2-4H9l-2 4Z" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linejoin="round"></path><circle cx="9.5" cy="15.5" r="1.5" fill="#FFFFFF"></circle><circle cx="14.5" cy="15.5" r="1.5" fill="#FFFFFF"></circle>';
    return window.L.divIcon({
        className: `owner-map-div-icon is-${variant}`,
        html: `<span class="owner-map-pin-badge" style="background:${bg};border-color:${ring};"><svg viewBox="0 0 24 24" aria-hidden="true">${inner}</svg></span>`,
        iconSize: [34, 34],
        iconAnchor: [17, 17],
        popupAnchor: [0, -16]
    });
}

function fitOwnerDashboardMap(points = [], fallbackCenter = SULLIA_CENTER) {
    if (!ownerMap || !ownerListingLayer) return;
    if (points.length && typeof ownerListingLayer.getBounds === "function") {
        ownerMap.fitBounds(ownerListingLayer.getBounds().pad(0.18), { maxZoom: 13 });
    } else {
        ownerMap.setView(fallbackCenter, 12);
    }
}

function renderOwnerMap(listings) {
    const mapElement = document.getElementById("ownerMap");
    if (!mapElement || !window.L) return;
    const savedLatitude = Number(signedInOwner?.selected_latitude);
    const savedLongitude = Number(signedInOwner?.selected_longitude);
    const center = Number.isFinite(savedLatitude) && Number.isFinite(savedLongitude)
        ? [savedLatitude, savedLongitude]
        : SULLIA_CENTER;
    if (!ownerMap) {
        ownerMap = createOwnerMap(mapElement, center);
        if (!ownerMap) return;
        ownerListingLayer = window.L.featureGroup().addTo(ownerMap);
        document.getElementById("ownerFitMapBtn")?.addEventListener("click", () => {
            fitOwnerDashboardMap(ownerMap._lastPoints || [], center);
        });
    }
    ownerListingLayer.clearLayers();
    const points = [];
    if (Number.isFinite(savedLatitude) && Number.isFinite(savedLongitude)) {
        const ownerIcon = createOwnerMapIcon("owner");
        const selectedLocationMarker = window.L.marker(
            [savedLatitude, savedLongitude],
            ownerIcon ? { icon: ownerIcon } : undefined
        ).bindPopup(`<strong>Your Confirmed Owner Base</strong><br>${escapeMapText(signedInOwner?.selected_location || "Sullia Service Zone")}`);
        ownerListingLayer.addLayer(selectedLocationMarker);
        points.push([savedLatitude, savedLongitude]);
    }
    for (const listing of listings) {
        const latitude = Number(listing.latitude);
        const longitude = Number(listing.longitude);
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) continue;
        const statusKey = getListingStatus(listing);
        const variant = statusKey === "active" ? "available" : "inactive";
        const listingIcon = createOwnerMapIcon(variant);
        const rateLabel = listing.price != null ? `₹${escapeMapText(listing.price)}/${escapeMapText(listing.price_unit || "day")}` : "";
        const marker = window.L.marker(
            [latitude, longitude],
            listingIcon ? { icon: listingIcon } : undefined
        ).bindPopup(
            `<strong>${escapeMapText(listing.name)}</strong><br>${escapeMapText(listing.location || "Pickup location")}<br><span>${rateLabel}${rateLabel ? " · " : ""}${listing.availability ? "Available" : "Unavailable"}</span>`
        );
        ownerListingLayer.addLayer(marker);
        points.push([latitude, longitude]);
    }
    ownerMap._lastPoints = points;
    fitOwnerDashboardMap(points, center);
    window.setTimeout(() => ownerMap.invalidateSize(), 0);
}

function escapeMapText(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

function updatePickupMarker({ centerMap = true } = {}) {
    if (!pickupMap || !window.L) return;
    const latitudeValue = document.getElementById("latitude").value;
    const longitudeValue = document.getElementById("longitude").value;
    if (!latitudeValue || !longitudeValue) return;
    const latitude = Number(latitudeValue);
    const longitude = Number(longitudeValue);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
        latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return;
    if (!pickupMarker) {
        pickupMarker = window.L.marker([latitude, longitude], { draggable: true }).addTo(pickupMap);
        pickupMarker.on("dragend", () => {
            const point = pickupMarker.getLatLng();
            setPickupCoordinates(point.lat, point.lng, { reverseGeocode: true });
        });
    } else {
        pickupMarker.setLatLng([latitude, longitude]);
    }
    if (centerMap) pickupMap.setView([latitude, longitude], Math.max(pickupMap.getZoom(), 12));
}

function handlePickupCoordinateChange() {
    updatePickupMarker();
    const latitudeInput = document.getElementById("latitude");
    const longitudeInput = document.getElementById("longitude");
    const latitude = Number(latitudeInput.value);
    const longitude = Number(longitudeInput.value);
    if (latitudeInput.value && longitudeInput.value && Number.isFinite(latitude) && Number.isFinite(longitude)) {
        void reverseGeocodePickupAddress(latitude, longitude);
    }
}

function setPickupLocationStatus(text, isError = false) {
    if (!pickupLocationMessage) return;
    pickupLocationMessage.textContent = text;
    pickupLocationMessage.classList.toggle("error", isError);
}

function distanceFromSulliaKm(latitude, longitude) {
    const radians = degrees => degrees * Math.PI / 180;
    const [centerLatitude, centerLongitude] = SULLIA_CENTER;
    const latitudeDelta = radians(latitude - centerLatitude);
    const longitudeDelta = radians(longitude - centerLongitude);
    const angle = 2 * Math.asin(Math.sqrt(
        Math.sin(latitudeDelta / 2) ** 2 +
        Math.cos(radians(centerLatitude)) * Math.cos(radians(latitude)) *
        Math.sin(longitudeDelta / 2) ** 2
    ));
    return 6371 * angle;
}

function setPickupCoordinates(latitude, longitude, { address = "", reverseGeocode = false } = {}) {
    document.getElementById("latitude").value = latitude.toFixed(6);
    document.getElementById("longitude").value = longitude.toFixed(6);
    updatePickupMarker();
    if (!isWithinOwnerServiceArea(latitude, longitude)) {
        setPickupLocationStatus("Choose a pickup point within 25 km of Sullia.", true);
    } else {
        setPickupLocationStatus(`Pickup point selected ${distanceFromSulliaKm(latitude, longitude).toFixed(1)} km from Sullia.`);
    }
    if (address && pickupAddressInput) pickupAddressInput.value = address;
    if (reverseGeocode) void reverseGeocodePickupAddress(latitude, longitude);
    window.dispatchEvent(new CustomEvent("owner-location-updated", { detail: { latitude, longitude, address: pickupAddressInput?.value || address || "" } }));
}

function photonPlaceLabel(properties = {}) {
    return [
        properties.name || properties.locality || properties.street,
        properties.district || properties.county || properties.city,
        properties.state,
        properties.country
    ].filter((part, index, parts) => part && parts.indexOf(part) === index).join(", ");
}

function showPickupSearchMessage(text) {
    if (!pickupSearchResults) return;
    const message = document.createElement("p");
    message.className = "location-search-empty";
    message.textContent = text;
    pickupSearchResults.replaceChildren(message);
    pickupSearchResults.hidden = false;
}

async function requestPhoton(url, signal) {
    const wait = Math.max(0, 1100 - (Date.now() - lastPhotonRequestAt));
    if (wait) await new Promise(resolve => window.setTimeout(resolve, wait));
    if (signal.aborted) throw new DOMException("Location lookup was cancelled.", "AbortError");
    let response;
    try {
        lastPhotonRequestAt = Date.now();
        response = await fetch(url, { signal, headers: { Accept: "application/geo+json" } });
    } catch (error) {
        if (error.name === "AbortError") throw error;
        throw new Error("Location search is unavailable. Check your internet connection and try again.");
    }
    if (!response.ok) {
        throw new Error(`Location search returned HTTP ${response.status}. Try again shortly.`);
    }
    try {
        return await response.json();
    } catch {
        throw new Error("Location search returned an unreadable response. Try again.");
    }
}

function renderPickupSearchResults(features) {
    if (!pickupSearchResults) return;
    pickupSearchResults.replaceChildren();
    const matching = features.filter(feature => {
        const coordinates = feature.geometry?.coordinates;
        if (!Array.isArray(coordinates) || coordinates.length < 2) return false;
        const [longitude, latitude] = coordinates.map(Number);
        return Number.isFinite(latitude) && Number.isFinite(longitude) &&
            isWithinOwnerServiceArea(latitude, longitude) &&
            photonPlaceLabel(feature.properties);
    });
    if (!matching.length) {
        showPickupSearchMessage("No matching places were found within 25 km of Sullia. Try another village or spelling.");
        return;
    }
    matching.forEach(feature => {
        const [longitude, latitude] = feature.geometry.coordinates.map(Number);
        const label = photonPlaceLabel(feature.properties);
        const result = document.createElement("button");
        result.type = "button";
        result.className = "location-search-result";
        result.setAttribute("role", "option");
        result.textContent = label;
        result.addEventListener("click", () => {
            if (pickupAddressInput) pickupAddressInput.value = label;
            pickupSearchResults.hidden = true;
            setPickupCoordinates(latitude, longitude, { address: label });
        });
        pickupSearchResults.append(result);
    });
    pickupSearchResults.hidden = false;
}

async function searchPickupLocations(query) {
    if (!pickupSearchResults || query.length < 2) {
        if (pickupSearchResults) pickupSearchResults.hidden = true;
        return;
    }
    pickupSearchController?.abort();
    pickupSearchController = new AbortController();
    showPickupSearchMessage("Searching nearby places…");
    const params = new URLSearchParams({
        q: query,
        lat: String(SULLIA_CENTER[0]),
        lon: String(SULLIA_CENTER[1]),
        limit: "20",
        lang: "en"
    });
    try {
        const data = await requestPhoton(`https://photon.komoot.io/api/?${params}`, pickupSearchController.signal);
        renderPickupSearchResults(Array.isArray(data.features) ? data.features : []);
    } catch (error) {
        if (error.name !== "AbortError") showPickupSearchMessage(error.message);
    }
}

async function reverseGeocodePickupAddress(latitude, longitude) {
    if (!pickupAddressInput) return;
    reverseLookupController?.abort();
    reverseLookupController = new AbortController();
    const activeController = reverseLookupController;
    pickupAddressInput.value = "";
    setPickupLocationStatus("Finding the pickup address…");
    const params = new URLSearchParams({
        lat: String(latitude),
        lon: String(longitude),
        lang: "en"
    });
    try {
        const data = await requestPhoton(`https://photon.komoot.io/reverse?${params}`, activeController.signal);
        if (activeController.signal.aborted) return;
        const label = photonPlaceLabel(data.features?.[0]?.properties);
        if (!label) {
            setPickupLocationStatus("No address was found for this point. Search for a village or choose a nearby map point.", true);
            return;
        }
        pickupAddressInput.value = label;
        const distance = distanceFromSulliaKm(latitude, longitude);
        setPickupLocationStatus(
            distance <= 25
                ? `Pickup address selected ${distance.toFixed(1)} km from Sullia.`
                : "Choose a pickup point within 25 km of Sullia.",
            distance > 25
        );
        window.dispatchEvent(new CustomEvent("owner-location-updated", { detail: { latitude, longitude, address: label } }));
    } catch (error) {
        if (error.name !== "AbortError") {
            setPickupLocationStatus(`${error.message} Search for the pickup village or address to complete the location.`, true);
        }
    }
}

function handlePickupSearchInput() {
    if (!pickupAddressInput || !pickupSearchResults) return;
    window.clearTimeout(pickupSearchTimer);
    pickupSearchController?.abort();
    reverseLookupController?.abort();
    if (pickupAddressInput.value.trim()) {
        document.getElementById("latitude").value = "";
        document.getElementById("longitude").value = "";
        pickupMarker?.remove();
        pickupMarker = null;
        setPickupLocationStatus("Choose a result or select the pickup point on the map to set its coordinates.");
        pickupSearchTimer = window.setTimeout(
            () => searchPickupLocations(pickupAddressInput.value.trim()),
            450
        );
    } else {
        pickupSearchResults.hidden = true;
        setPickupLocationStatus("Search for a pickup address or select a point on the map.");
    }
}

function useCurrentPickupLocation() {
    if (!navigator.geolocation) {
        setPickupLocationStatus("This browser does not support location access. Search for your pickup address instead.", true);
        return;
    }
    useCurrentPickupLocationButton.disabled = true;
    setPickupLocationStatus("Waiting for browser location permission…");
    try {
        navigator.geolocation.getCurrentPosition(
            position => {
                const { latitude, longitude } = position.coords;
                setPickupCoordinates(latitude, longitude, { reverseGeocode: true });
                if (pickupMap) pickupMap.setView([latitude, longitude], 15);
                useCurrentPickupLocationButton.disabled = false;
            },
            error => {
                const message = error.code === error.PERMISSION_DENIED
                    ? "Location permission was denied. Allow location access in your browser or search for an address."
                    : error.code === error.TIMEOUT
                        ? "Browser location lookup timed out. Try again or search for an address."
                        : "Your current location is unavailable. Try again or search for an address.";
                setPickupLocationStatus(message, true);
                useCurrentPickupLocationButton.disabled = false;
            },
            { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
        );
    } catch (error) {
        console.error("Browser geolocation request could not start:", error);
        useCurrentPickupLocationButton.disabled = false;
        setPickupLocationStatus("Browser location lookup could not start. Allow location access or search for an address.", true);
    }
}

function initializeOwnerMaps() {
    pickupMap = createOwnerMap(document.getElementById("ownerPickupMap"), SULLIA_CENTER, 12);
    window.pickupMap = pickupMap;
    window.setPickupCoordinates = setPickupCoordinates;
    window.updatePickupMarker = updatePickupMarker;
    window.refreshPickupMap = () => {
        if (!pickupMap) return;
        pickupMap.invalidateSize();
        updatePickupMarker({ centerMap: false });
    };
    if (pickupMap) {
        pickupMap.on("click", event => setPickupCoordinates(event.latlng.lat, event.latlng.lng, { reverseGeocode: true }));
        updatePickupMarker({ centerMap: false });
    } else {
        setPickupLocationStatus("The OpenStreetMap map could not be loaded. Check your connection and use the pickup search when available.", true);
    }
}

function setFormValue(id, value) {
    document.getElementById(id).value = value == null ? "" : String(value);
}

function formatAvailabilityTime(value) {
    if (value == null || value === "") return "";
    const text = String(value).trim();
    const match = text.match(/^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d(?:\.\d+)?)?$/);
    return match ? `${match[1]}:${match[2]}` : "";
}

function formatOperatorUnitLabel(unit) {
    const normalized = String(unit || "day").trim().toLowerCase();
    if (normalized === "hour") return "Per Hour";
    if (normalized === "week") return "Per Week";
    return "Per Day";
}

function syncOperatorServiceFieldsUI() {
    const checkbox = document.getElementById("operatorAvailable");
    const fieldsWrap = document.getElementById("operatorServiceFields");
    const priceInput = document.getElementById("operatorPrice");
    const unitSelect = document.getElementById("operatorPriceUnit");
    const descInput = document.getElementById("operatorDescription");
    const hintEl = document.getElementById("operatorAvailabilityHint");
    const insightEl = document.getElementById("operatorPricingInsight");
    if (!checkbox) return;

    const enabled = checkbox.checked === true;
    if (fieldsWrap) fieldsWrap.hidden = !enabled;
    if (priceInput) {
        priceInput.disabled = !enabled;
        priceInput.required = enabled;
    }
    if (unitSelect) {
        unitSelect.disabled = !enabled;
        if (enabled && !["hour", "day", "week"].includes(unitSelect.value)) {
            unitSelect.value = "day";
        }
    }
    if (descInput) {
        descInput.disabled = !enabled;
    }
    if (hintEl) {
        if (enabled) {
            const pVal = Number(priceInput?.value);
            const uVal = unitSelect?.value || "day";
            hintEl.textContent = Number.isFinite(pVal) && pVal > 0
                ? `Operator Offered: ₹${pVal.toLocaleString("en-IN")} (${formatOperatorUnitLabel(uVal)})`
                : "Operator offered — enter your daily rate and select available dates below.";
        } else {
            hintEl.textContent = "No operator service offered. Farmers will book machinery only.";
        }
    }
    if (insightEl && enabled) {
        const pVal = Number(priceInput?.value);
        if (Number.isFinite(pVal) && pVal > 0) {
            insightEl.textContent = `Daily operator rate ₹${pVal.toLocaleString("en-IN")}/day applies across inclusive booking days when the farmer chooses With Operator on your selected available dates.`;
        } else {
            insightEl.textContent = "Operator charges apply only on dates you select as available and when the farmer chooses With Operator.";
        }
    }
    if (typeof window.syncOperatorFormCalendarBounds === "function") {
        window.syncOperatorFormCalendarBounds();
    }
}

function syncDeliveryServiceFieldsUI() {
    const checkbox = document.getElementById("deliveryAvailable");
    const fieldsWrap = document.getElementById("deliveryServiceFields");
    const priceInput = document.getElementById("deliveryPrice");
    const distInput = document.getElementById("deliveryMaxDistanceKm");
    const areaInput = document.getElementById("deliveryServiceArea");
    const hintEl = document.getElementById("deliveryAvailabilityHint");
    const badgeEl = document.getElementById("deliveryModeBadge");
    if (!checkbox || !fieldsWrap) return;

    const enabled = checkbox.checked === true;
    fieldsWrap.hidden = !enabled;
    if (priceInput) priceInput.required = enabled;

    if (badgeEl) {
        badgeEl.className = `booking-operator-badge ${enabled ? "is-available" : "is-unavailable"}`;
        badgeEl.textContent = enabled ? "Delivery Available" : "Self-Pickup Only";
    }
    if (hintEl) {
        if (enabled) {
            const pVal = priceInput?.value;
            const dVal = distInput?.value;
            const hasPrice = pVal !== "" && pVal != null && Number.isFinite(Number(pVal)) && Number(pVal) >= 0;
            const distText = dVal ? ` within ${dVal} km` : "";
            hintEl.textContent = hasPrice
                ? `Delivery Available (+₹${Number(pVal).toLocaleString("en-IN")}${distText}) & Self-Pickup.`
                : "Delivery enabled — set delivery charge in ₹ and service distance.";
        } else {
            hintEl.textContent = "Self-Pickup Only. Farmers must collect machinery from your pickup location.";
        }
    }
    if (!enabled) {
        document.getElementById("deliveryPriceError")?.classList.remove("is-visible");
        if (distInput) distInput.setCustomValidity?.("");
        if (areaInput) areaInput.setCustomValidity?.("");
    }
}

function resetListingForm() {
    editingListingId = null;
    editingLegacyCategory = false;
    activeEditingListing = null;
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    photoPreviewUrl = null;
    machineryForm.reset();
    categoryInput.required = true;
    document.getElementById("priceUnit").value = "day";
    document.getElementById("availability").checked = true;
    if (document.getElementById("operatorAvailable")) document.getElementById("operatorAvailable").checked = false;
    if (document.getElementById("operatorPrice")) document.getElementById("operatorPrice").value = "";
    if (document.getElementById("operatorPriceUnit")) document.getElementById("operatorPriceUnit").value = "day";
    if (document.getElementById("operatorExperience")) document.getElementById("operatorExperience").value = "";
    if (document.getElementById("operatorDescription")) document.getElementById("operatorDescription").value = "";
    if (document.getElementById("totalQuantity")) document.getElementById("totalQuantity").value = "1";
    if (typeof window.setOperatorWeeklyScheduleState === "function") {
        window.setOperatorWeeklyScheduleState(null);
    }
    if (typeof window.setOperatorSchedulesState === "function") {
        window.setOperatorSchedulesState([], [], null);
    }
    syncOperatorServiceFieldsUI();
    window.dispatchEvent(new Event("owner-operator-sync"));
    if (document.getElementById("deliveryAvailable")) document.getElementById("deliveryAvailable").checked = false;
    if (document.getElementById("deliveryPrice")) document.getElementById("deliveryPrice").value = "";
    if (document.getElementById("deliveryMaxDistanceKm")) document.getElementById("deliveryMaxDistanceKm").value = "";
    if (document.getElementById("deliveryServiceArea")) document.getElementById("deliveryServiceArea").value = "";
    if (document.getElementById("pickupLocation")) document.getElementById("pickupLocation").value = "";
    if (document.getElementById("pickupInstructions")) document.getElementById("pickupInstructions").value = "";
    if (document.getElementById("deliveryInstructions")) document.getElementById("deliveryInstructions").value = "";
    if (document.getElementById("securityDeposit")) document.getElementById("securityDeposit").value = "";
    if (typeof window.setMachineryBlockedDatesState === "function") {
        window.setMachineryBlockedDatesState([]);
    }
    syncDeliveryServiceFieldsUI();
    document.getElementById("formTitle").textContent = "Add Machinery";
    setSubmitButtonLabel("Publish Machinery Listing");
    cancelEditButton.hidden = true;
    imageInput.value = "";
    renderMachineryPhotoPreview(categoryInput.value);
    renderSpecificationFields("", {});
    applyOwnerLocationDefaults();
    if (pickupMap) {
        if (document.getElementById("latitude").value && document.getElementById("longitude").value) {
            updatePickupMarker({ centerMap: false });
        } else if (pickupMarker) {
            pickupMarker.remove();
            pickupMarker = null;
        }
    }
}

function editListing(listing) {
    const addSection = document.getElementById("addMachinery");
    if (addSection) addSection.hidden = false;
    editingListingId = listing.id;
    editingLegacyCategory = !MACHINERY_CATEGORIES.includes(listing.type);
    activeEditingListing = listing;
    for (const [field, value] of Object.entries({
        name: listing.name,
        type: editingLegacyCategory ? "" : listing.type,
        brand: listing.brand,
        model: listing.model,
        description: listing.description,
        condition: listing.specifications?.condition,
        price: listing.price,
        priceUnit: listing.price_unit || "day",
        totalQuantity: listing.total_quantity ?? 1,
        location: listing.location,
        latitude: listing.latitude,
        longitude: listing.longitude
    })) setFormValue(field, value);
    categoryInput.required = !editingLegacyCategory;

    if (typeof window.setOperatorWeeklyScheduleState === "function") {
        window.setOperatorWeeklyScheduleState(listing.operator_weekly_schedule || null);
    }

    const opCheckbox = document.getElementById("operatorAvailable");
    if (opCheckbox) opCheckbox.checked = listing.operator_available === true;
    if (document.getElementById("operatorPrice")) {
        document.getElementById("operatorPrice").value = listing.operator_available && listing.operator_price != null ? String(listing.operator_price) : "";
    }
    if (document.getElementById("operatorPriceUnit")) {
        document.getElementById("operatorPriceUnit").value = listing.operator_price_unit || "day";
    }
    if (document.getElementById("operatorExperience")) {
        document.getElementById("operatorExperience").value = listing.operator_experience || "";
    }
    if (document.getElementById("operatorDescription")) {
        document.getElementById("operatorDescription").value = listing.operator_description || "";
    }
    if (typeof window.setOperatorSchedulesState === "function") {
        window.setOperatorSchedulesState(
            Array.isArray(listing.operator_schedules) ? listing.operator_schedules : [],
            Array.isArray(listing.active_bookings) ? listing.active_bookings : [],
            {
                hasExplicitDates: Boolean(listing.availability_start_date && listing.availability_end_date),
                startDate: listing.availability_start_date ? String(listing.availability_start_date).slice(0, 10) : undefined,
                endDate: listing.availability_end_date ? String(listing.availability_end_date).slice(0, 10) : undefined,
                defaultStartTime: formatAvailabilityTime(listing.availability_start_time) || "08:00",
                defaultEndTime: formatAvailabilityTime(listing.availability_end_time) || "18:00"
            }
        );
    }
    syncOperatorServiceFieldsUI();
    window.dispatchEvent(new Event("owner-operator-sync"));

    const delivCheckbox = document.getElementById("deliveryAvailable");
    if (delivCheckbox) delivCheckbox.checked = listing.delivery_available === true;
    if (document.getElementById("deliveryPrice")) {
        document.getElementById("deliveryPrice").value = listing.delivery_available && listing.delivery_price != null ? String(listing.delivery_price) : "";
    }
    if (document.getElementById("deliveryMaxDistanceKm")) {
        document.getElementById("deliveryMaxDistanceKm").value = listing.delivery_available && listing.delivery_max_distance_km != null ? String(listing.delivery_max_distance_km) : "";
    }
    if (document.getElementById("deliveryServiceArea")) {
        document.getElementById("deliveryServiceArea").value = listing.delivery_service_area || "";
    }
    if (document.getElementById("pickupLocation")) {
        document.getElementById("pickupLocation").value = listing.pickup_location || listing.location || "";
    }
    if (document.getElementById("pickupInstructions")) {
        document.getElementById("pickupInstructions").value = listing.pickup_instructions || "";
    }
    if (document.getElementById("deliveryInstructions")) {
        document.getElementById("deliveryInstructions").value = listing.delivery_instructions || "";
    }
    if (document.getElementById("securityDeposit")) {
        document.getElementById("securityDeposit").value = listing.security_deposit != null ? String(listing.security_deposit) : "";
    }
    if (typeof window.setMachineryBlockedDatesState === "function") {
        window.setMachineryBlockedDatesState(Array.isArray(listing.blocked_dates) ? listing.blocked_dates : []);
    }
    syncDeliveryServiceFieldsUI();

    const specifications = listing.specifications || {};
    renderSpecificationFields(listing.type, specifications);
    setFormValue("supportedFeatures", Array.isArray(specifications.supported_features) ? specifications.supported_features.join(", ") : "");
    setFormValue("availabilityStartDate", listing.availability_start_date ? String(listing.availability_start_date).slice(0, 10) : "");
    setFormValue("availabilityEndDate", listing.availability_end_date ? String(listing.availability_end_date).slice(0, 10) : "");
    setFormValue("availabilityStartTime", formatAvailabilityTime(listing.availability_start_time));
    setFormValue("availabilityEndTime", formatAvailabilityTime(listing.availability_end_time));
    document.getElementById("availability").checked = listing.availability === true;
    updatePickupMarker();
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    photoPreviewUrl = null;
    imageInput.value = "";
    renderMachineryPhotoPreview(listing.type, listing.image_url || "");
    const formTitleEl = document.getElementById("formTitle");
    if (formTitleEl) {
        formTitleEl.textContent = String(listing.listing_status || "published") === "draft"
            ? `Resume Draft: ${listing.name || "Machinery"}`
            : `Edit ${listing.name}`;
    }
    setSubmitButtonLabel(
        String(listing.listing_status || "published") === "draft" ? "Publish Machinery Listing" : "Save Listing Changes"
    );
    cancelEditButton.hidden = false;
    messageElement.textContent = String(listing.listing_status || "published") === "draft"
        ? "Saved draft restored. Continue editing or publish when ready."
        : "Choose a new photo only if you want to replace the current one.";
    machineryForm.scrollIntoView({ behavior: "smooth", block: "start" });
    window.dispatchEvent(new Event("owner-add-section-open"));
    window.dispatchEvent(new CustomEvent("owner-edit-loaded", { detail: listing }));
}

function renderSpecificationFields(type, values = {}) {
    specificationFields.replaceChildren();
    for (const [key, label, inputType] of SPECIFICATION_FIELDS[type] || []) {
        const wrapper = document.createElement("label");
        wrapper.className = "form-group";
        wrapper.textContent = label;
        const input = document.createElement("input");
        input.dataset.specification = key;
        input.type = inputType;
        input.step = inputType === "number" ? "any" : "";
        input.min = inputType === "number" ? "0" : "";
        input.value = values[key] == null ? "" : String(values[key]);
        wrapper.append(input);
        specificationFields.append(wrapper);
    }
}

let allOwnerListings = [];
let currentListingTab = "active";
let renewingListing = null;

const renewModal = document.getElementById("renewListingModal");
const renewForm = document.getElementById("renewListingForm");
const renewStartDate = document.getElementById("renewStartDate");
const renewEndDate = document.getElementById("renewEndDate");
const renewStartTime = document.getElementById("renewStartTime");
const renewEndTime = document.getElementById("renewEndTime");
const renewMessage = document.getElementById("renewMessage");
const renewMachineSummary = document.getElementById("renewMachineSummary");
const closeRenewListingModal = document.getElementById("closeRenewListingModal");
const cancelRenewListing = document.getElementById("cancelRenewListing");

function getListingStatus(listing) {
    if (String(listing.listing_status || "published").toLowerCase() === "draft") return "draft";
    if (listing.is_paused === true) return "paused";
    if (listing.status) return listing.status;
    if (listing.availability === false || listing.admin_active === false) return "draft";
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
    const availEnd = listing.availability_end_date ? String(listing.availability_end_date).slice(0, 10) : null;
    if (availEnd && availEnd < today) return "expired";
    if (listing.available_quantity !== undefined && listing.available_quantity !== null && Number(listing.available_quantity) <= 0) {
        return "fully_booked";
    }
    return "active";
}

function updateCategoryCounts() {
    const counts = {
        active: 0,
        fully_booked: 0,
        expired: 0,
        paused: 0,
        draft: 0
    };
    let totalUnits = 0;
    let availUnits = 0;
    let bookedUnits = 0;
    for (const listing of allOwnerListings) {
        const cat = getListingStatus(listing);
        if (counts[cat] !== undefined) counts[cat]++;
        const tQty = Math.max(1, Number(listing.total_quantity ?? 1));
        const bQty = Math.max(0, Number(listing.booked_quantity ?? 0));
        const aQty = listing.available_quantity != null ? Math.max(0, Number(listing.available_quantity)) : Math.max(0, tQty - bQty);
        totalUnits += tQty;
        availUnits += aQty;
        bookedUnits += bQty;
    }
    const cActive = document.getElementById("countActive");
    const cBooked = document.getElementById("countFullyBooked");
    const cExpired = document.getElementById("countExpired");
    const cPaused = document.getElementById("countPaused");
    const cDraft = document.getElementById("countDraft");
    if (cActive) cActive.textContent = String(counts.active);
    if (cBooked) cBooked.textContent = String(counts.fully_booked);
    if (cExpired) cExpired.textContent = String(counts.expired);
    if (cPaused) cPaused.textContent = String(counts.paused);
    if (cDraft) cDraft.textContent = String(counts.draft);

    const setMetricText = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = String(val);
    };
    setMetricText("ownerMetricTotalListings", allOwnerListings.length);
    setMetricText("ownerMetricActiveListings", counts.active);
    setMetricText("ownerMetricTotalUnits", totalUnits);
    setMetricText("ownerMetricAvailableUnits", availUnits);
    setMetricText("ownerMetricBookedUnits", bookedUnits);
    setMetricText("ownerMetricFullyBookedListings", counts.fully_booked);
    setMetricText("ownerMetricExpiredListings", counts.expired);
    setMetricText("ownerMetricPausedListings", counts.paused);
}

function renderListings(listings) {
    allOwnerListings = Array.isArray(listings) ? listings : [];
    updateCategoryCounts();
    renderFilteredListings();
}

function ownerCardSvg(pathMarkup) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    svg.classList.add("owner-card-inline-icon");
    svg.innerHTML = pathMarkup;
    return svg;
}

function renderFilteredListings() {
    listingsContainer.replaceChildren();
    const machineryCount = document.getElementById("ownerMachineryCount");
    const availableCount = document.getElementById("ownerAvailableCount");
    animateOwnerStatCount(machineryCount, allOwnerListings.length);
    animateOwnerStatCount(availableCount, allOwnerListings.filter(l => getListingStatus(l) === "active").length);

    const selectedLocEl = document.getElementById("ownerSelectedLocation");
    if (selectedLocEl) {
        selectedLocEl.textContent =
            signedInOwner?.selected_location ||
            allOwnerListings.find(l => l.location)?.location ||
            "Sullia service zone (25 km)";
    }

    renderOwnerMap(allOwnerListings);

    const filtered = allOwnerListings.filter(l => getListingStatus(l) === currentListingTab);

    const hasQueueItems = () => {
        const procCount = allOwnerListings.filter(l => String(l.verification_status || "").toLowerCase() === "processing").length;
        const failCount = allOwnerListings.filter(l => String(l.verification_status || "").toLowerCase() === "failed").length;
        const revCount = allOwnerListings.filter(l => ["pending_review", "manual_review"].includes(String(l.verification_status || "").toLowerCase())).length;
        return { procCount, failCount, revCount };
    };

    if (!filtered.length) {
        const messages = {
            active: "No active listings found. Once you publish or renew a listing with upcoming available dates, it will appear here.",
            fully_booked: "No fully booked listings. Machinery where all units or dates are booked by farmers will appear here.",
            expired: "No expired listings. Machinery whose availability end date has passed will appear here ready for renewal.",
            paused: "No paused listings. You can pause any listing anytime and activate it again without losing history.",
            draft: "No draft listings. Listings marked unavailable or awaiting verification will appear here."
        };
        const { procCount, failCount, revCount } = hasQueueItems();
        if (listingStatus && currentListingTab !== "draft" && (procCount > 0 || failCount > 0 || revCount > 0)) {
            const parts = [];
            if (procCount > 0) parts.push(`${procCount} verifying`);
            if (revCount > 0) parts.push(`${revCount} pending admin review`);
            if (failCount > 0) parts.push(`${failCount} failed`);
            listingStatus.textContent = `Verification Queue (${parts.join(" · ")}) — Open "Draft Listings" tab to view live status.`;
        } else if (listingStatus) {
            listingStatus.textContent = "";
        }
        const emptyCard = document.createElement("div");
        emptyCard.className = "owner-empty-state";
        const iconWrap = document.createElement("div");
        iconWrap.className = "owner-empty-icon";
        iconWrap.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 17h11a3 3 0 0 0 3-3v-3h-5l-2-4H8l-2 4H4a2 2 0 0 0-2 2v1a3 3 0 0 0 3 3Zm1-7h4l1 2H5l1-2Zm-2 7a2 2 0 1 1 0-4 2 2 0 0 1 0 4Zm13 0a2 2 0 1 1 0-4 2 2 0 0 1 0 4Z"></path><path d="M17 8h3l2 3"></path></svg>`;
        const msg = document.createElement("p");
        msg.textContent = messages[currentListingTab] || "No machinery found in this category.";
        emptyCard.append(iconWrap, msg);
        if (currentListingTab === "active" || currentListingTab === "draft") {
            const cta = document.createElement("a");
            cta.href = "add-machinery.html";
            cta.className = "owner-section-cta-btn";
            cta.textContent = "+ Add New Machinery";
            emptyCard.append(cta);
        }
        listingsContainer.append(emptyCard);
        return;
    }

    if (listingStatus) {
        const { procCount, failCount, revCount } = hasQueueItems();
        if (currentListingTab !== "draft" && (procCount > 0 || failCount > 0 || revCount > 0)) {
            const parts = [];
            if (procCount > 0) parts.push(`${procCount} verifying`);
            if (revCount > 0) parts.push(`${revCount} pending admin review`);
            if (failCount > 0) parts.push(`${failCount} failed`);
            listingStatus.textContent = `Verification Queue (${parts.join(" · ")}) — Open "Draft Listings" tab to inspect items awaiting verification.`;
        } else {
            listingStatus.textContent = "";
        }
    }

    for (const listing of filtered) {
        const card = document.createElement("article");
        const statusKey = getListingStatus(listing);
        card.className = `machinery-card owner-machinery-card is-status-${statusKey}`;

        const categoryInfo = ownerPhotoCategory(listing.type);
        const photoWrap = createOwnerPhoto(listing);
        const mediaOverlay = document.createElement("div");
        mediaOverlay.className = "owner-card-media-overlay";

        const typePill = document.createElement("span");
        typePill.className = "owner-card-type-pill";
        const categoryLabel = MACHINERY_CATEGORIES.includes(listing.type) ? listing.type : "Legacy machinery";
        typePill.textContent = `${categoryInfo.icon} ${categoryLabel}`;

        const verStatus = String(listing.verification_status || "approved").toLowerCase();
        const elapsedMs = listing.verification_elapsed_ms != null
            ? Number(listing.verification_elapsed_ms)
            : (listing.verification_duration_ms != null ? Number(listing.verification_duration_ms) : null);
        const over60s = Boolean(listing.verification_over_60s || (verStatus === "processing" && elapsedMs != null && elapsedMs >= 60000));
        const formatDur = ms => {
            if (ms == null || !Number.isFinite(Number(ms))) return "";
            const totalSec = Math.max(0, Number(ms) / 1000);
            if (totalSec < 10) return `${totalSec.toFixed(1)}s`;
            const rounded = Math.round(totalSec);
            if (rounded < 60) return `${rounded}s`;
            return `${Math.floor(rounded / 60)}m ${rounded % 60}s`;
        };
        const isSavedDraft = String(listing.listing_status || "published").toLowerCase() === "draft";
        const statusBadge = document.createElement("span");
        if (isSavedDraft) {
            statusBadge.className = "owner-availability-badge is-draft is-unavailable";
            statusBadge.textContent = `Saved Draft (Step ${Number(listing.draft_step || 1)}/6)`;
        } else if (verStatus === "processing") {
            statusBadge.className = over60s
                ? "owner-availability-badge is-processing is-processing-slow"
                : "owner-availability-badge is-processing";
            statusBadge.textContent = over60s ? "Processing (>60s)…" : "AI Verifying…";
        } else if (verStatus === "failed") {
            statusBadge.className = "owner-availability-badge is-failed";
            statusBadge.textContent = "Verification Failed";
        } else if (verStatus === "rejected") {
            statusBadge.className = "owner-availability-badge is-rejected";
            statusBadge.textContent = "Rejected (Non-Agricultural)";
        } else if (verStatus === "manual_review" || verStatus === "pending_review") {
            statusBadge.className = "owner-availability-badge is-pending-review";
            statusBadge.textContent = "Pending Admin Review";
        } else if (statusKey === "active") {
            statusBadge.className = "owner-availability-badge is-available is-active";
            statusBadge.textContent = "Active Listing";
        } else if (statusKey === "fully_booked") {
            statusBadge.className = "owner-availability-badge is-fully-booked";
            statusBadge.textContent = "Fully Booked";
        } else if (statusKey === "expired") {
            statusBadge.className = "owner-availability-badge is-expired";
            statusBadge.textContent = `Expired (${listing.availability_end_date || "Past date"})`;
        } else {
            statusBadge.className = "owner-availability-badge is-draft is-unavailable";
            statusBadge.textContent = "Draft / Inactive";
        }

        mediaOverlay.append(typePill, statusBadge);
        photoWrap.append(mediaOverlay);

        const content = document.createElement("div");
        content.className = "owner-machinery-card-content";

        const headerRow = document.createElement("div");
        headerRow.className = "owner-card-header-row";
        const titleBlock = document.createElement("div");
        const title = document.createElement("h3");
        title.textContent = listing.name;
        title.className = "owner-machinery-card-title";
        titleBlock.append(title);
        const brandModel = [listing.brand, listing.model].filter(Boolean).join(" ");
        if (brandModel) {
            const brandLine = document.createElement("p");
            brandLine.className = "owner-card-brand-line";
            brandLine.textContent = brandModel;
            titleBlock.append(brandLine);
        }

        const priceTag = document.createElement("div");
        priceTag.className = "owner-card-price-tag";
        priceTag.append(document.createTextNode(`₹${listing.price}`));
        const priceUnitEl = document.createElement("small");
        priceUnitEl.textContent = `/${listing.price_unit || "day"}`;
        priceTag.append(priceUnitEl);
        headerRow.append(titleBlock, priceTag);

        const badgesContainer = document.createElement("div");
        badgesContainer.className = "owner-card-badges";

        const operatorPill = document.createElement("span");
        if (listing.operator_available && listing.operator_price != null) {
            operatorPill.className = "owner-operator-pill";
            operatorPill.textContent = `Operator Available: ₹${Number(listing.operator_price).toLocaleString("en-IN")}/${listing.operator_price_unit || "day"}`;
        } else {
            operatorPill.className = "owner-operator-pill is-none";
            operatorPill.textContent = "No Operator Service";
        }
        badgesContainer.append(operatorPill);

        const deliveryPill = document.createElement("span");
        if (listing.delivery_available && listing.delivery_price != null) {
            deliveryPill.className = "owner-operator-pill";
            const distSuffix = listing.delivery_max_distance_km != null ? ` (≤${listing.delivery_max_distance_km} km)` : "";
            deliveryPill.textContent = `Delivery: ₹${Number(listing.delivery_price).toLocaleString("en-IN")}${distSuffix}`;
        } else {
            deliveryPill.className = "owner-operator-pill is-none";
            deliveryPill.textContent = "Self-Pickup Only";
        }
        badgesContainer.append(deliveryPill);

        const totalUnitsNum = Math.max(1, Number(listing.total_quantity ?? 1));
        const bookedUnitsNum = Math.max(0, Number(listing.booked_quantity ?? 0));
        const availUnitsNum = listing.available_quantity != null ? Math.max(0, Number(listing.available_quantity)) : Math.max(0, totalUnitsNum - bookedUnitsNum);
        const qtyBadge = document.createElement("span");
        qtyBadge.className = `owner-quantity-badge${availUnitsNum <= 0 ? " is-out" : ""}`;
        qtyBadge.textContent = `Stock: ${availUnitsNum}/${totalUnitsNum} available${bookedUnitsNum > 0 ? ` (${bookedUnitsNum} booked)` : ""}`;
        badgesContainer.append(qtyBadge);

        if (verStatus === "approved" && listing.verification_confidence != null) {
            const aiBadge = document.createElement("span");
            aiBadge.className = "owner-ai-verified-pill";
            const pct = Math.round(Number(listing.verification_confidence) * 100);
            const durText = elapsedMs != null ? ` · ${formatDur(elapsedMs)}` : "";
            aiBadge.textContent = `✓ AI Verified (${pct}%${durText})`;
            badgesContainer.append(aiBadge);
        } else if (verStatus === "processing") {
            const procBadge = document.createElement("span");
            procBadge.className = `owner-ai-processing-pill${over60s ? " is-over-60s" : ""}`;
            const secStr = formatDur(elapsedMs ?? 0) || "0s";
            procBadge.textContent = over60s
                ? `⏱ Still Processing (${secStr} elapsed > 60s)`
                : `⏳ Automatic AI Check (${secStr} / 60s target)`;
            badgesContainer.append(procBadge);
        } else if ((verStatus === "pending_review" || verStatus === "manual_review") && elapsedMs != null) {
            const revBadge = document.createElement("span");
            revBadge.className = "owner-ai-processing-pill is-over-60s";
            revBadge.textContent = `Pending Admin Review · AI ran in ${formatDur(elapsedMs)}`;
            badgesContainer.append(revBadge);
        }

        if (statusKey === "active" && Array.isArray(listing.remaining_available_ranges) && listing.remaining_available_ranges.length > 0) {
            const availBadge = document.createElement("span");
            availBadge.className = "owner-avail-dates-badge";
            const rangeStrs = listing.remaining_available_ranges.map(r => r.start === r.end ? r.start : `${r.start} to ${r.end}`).join(", ");
            availBadge.textContent = `🗓 Available: ${rangeStrs}`;
            badgesContainer.append(availBadge);
        }

        const acceptedCount = Number(listing.accepted_bookings_count || 0);
        const pendingCount = Number(listing.pending_bookings_count || 0);
        if (acceptedCount > 0) {
            const bookedBadge = document.createElement("span");
            bookedBadge.className = "owner-booking-badge is-booked";
            bookedBadge.textContent = `Booked (${acceptedCount} accepted)`;
            badgesContainer.append(bookedBadge);
        } else if (pendingCount > 0) {
            const pendingBadge = document.createElement("span");
            pendingBadge.className = "owner-booking-badge is-pending";
            pendingBadge.textContent = `${pendingCount} pending request${pendingCount > 1 ? "s" : ""}`;
            badgesContainer.append(pendingBadge);
        }

        const metaStack = document.createElement("div");
        metaStack.className = "owner-card-meta-stack";
        const locationRow = document.createElement("div");
        locationRow.className = "owner-card-location-row";
        locationRow.append(
            ownerCardSvg('<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"></path><circle cx="12" cy="10" r="2.5"></circle>'),
            document.createTextNode(listing.location || "Pickup location set")
        );
        metaStack.append(locationRow);

        const specs = listing.specifications || {};
        const specEntries = Object.entries(specs)
            .filter(([key, value]) => key !== "supported_features" && value != null && value !== "");
        if (specEntries.length > 0) {
            const specRow = document.createElement("div");
            specRow.className = "owner-card-specs-chips";
            for (const [key, value] of specEntries.slice(0, 4)) {
                const chip = document.createElement("span");
                chip.className = "owner-spec-chip";
                chip.textContent = `${key.replaceAll("_", " ")}: ${value}`;
                specRow.append(chip);
            }
            metaStack.append(specRow);
        }

        let aiNoteEl = null;
        if (verStatus !== "approved" && (listing.admin_verification_note || listing.correction_note || listing.verification_reason || listing.verification_last_error)) {
            aiNoteEl = document.createElement("p");
            const noteVariant = verStatus === "rejected"
                ? "is-rejected"
                : verStatus === "failed"
                    ? "is-failed"
                    : verStatus === "processing"
                        ? "is-processing"
                        : "is-pending-review";
            aiNoteEl.className = `owner-ai-note ${noteVariant}`;
            aiNoteEl.textContent = listing.admin_verification_note || listing.correction_note || listing.verification_reason || listing.verification_last_error;
        }

        const actions = document.createElement("div");
        actions.className = "owner-machinery-card-actions";

        if (statusKey === "expired" || currentListingTab === "expired") {
            const renewBtn = document.createElement("button");
            renewBtn.type = "button";
            renewBtn.className = "btn btn-sm btn-accent owner-renew-btn";
            renewBtn.innerHTML = `🔄 <strong>Renew Listing</strong>`;
            renewBtn.addEventListener("click", () => openRenewModal(listing));
            actions.append(renewBtn);
        }

        if (verStatus === "failed") {
            const retryAiBtn = document.createElement("button");
            retryAiBtn.type = "button";
            retryAiBtn.className = "btn btn-sm btn-accent";
            retryAiBtn.textContent = "↻ Retry AI Check";
            retryAiBtn.addEventListener("click", async () => {
                retryAiBtn.disabled = true;
                try {
                    await AgriMachApi.request(`/machinery-owner/${encodeURIComponent(listing.id)}/reverify`, {
                        method: "POST",
                        headers: authHeaders(true)
                    });
                    if (typeof showOwnerFormToast === "function") {
                        showOwnerFormToast("Re-verification started in background.");
                    }
                    await loadListings();
                } catch (err) {
                    if (typeof showOwnerFormToast === "function") {
                        showOwnerFormToast(err.message || "Could not restart verification.", true);
                    }
                } finally {
                    retryAiBtn.disabled = false;
                }
            });
            actions.append(retryAiBtn);
        }

        const editButton = document.createElement("button");
        editButton.type = "button";
        editButton.className = isSavedDraft ? "btn btn-sm btn-accent" : "btn btn-sm btn-outline";
        editButton.textContent = isSavedDraft
            ? "Resume in Wizard"
            : (window.AgriMachI18n ? AgriMachI18n.t("ownerDashboard.editBtn", "Edit Machinery") : "Edit Machinery");
        editButton.addEventListener("click", () => {
            if (isSavedDraft && !document.body.classList.contains("add-machinery-page")) {
                window.location.href = `add-machinery.html?draft=${encodeURIComponent(listing.id)}`;
                return;
            }
            editListing(listing);
        });

        if (listing.operator_available && document.getElementById("ownerOperatorSchedulePanel")) {
            const scheduleButton = document.createElement("button");
            scheduleButton.type = "button";
            scheduleButton.className = "btn btn-sm btn-outline";
            scheduleButton.textContent = "Operator Schedule";
            scheduleButton.addEventListener("click", () => {
                if (typeof window.refreshOwnerOperatorScheduleDashboard === "function") {
                    window.refreshOwnerOperatorScheduleDashboard(listing.id);
                }
            });
            actions.append(scheduleButton);
        }

        const availabilityButton = document.createElement("button");
        availabilityButton.type = "button";
        availabilityButton.className = "btn btn-sm btn-outline";
        const isCurrentlyPaused = listing.is_paused === true;
        availabilityButton.textContent = isCurrentlyPaused ? "Activate Listing" : (listing.availability ? "Pause Listing" : "Activate Listing");
        availabilityButton.addEventListener("click", async () => {
            availabilityButton.disabled = true;
            try {
                await AgriMachApi.request(`/machinery-owner/${encodeURIComponent(listing.id)}/status`, {
                    method: "PATCH",
                    headers: authHeaders(true),
                    body: JSON.stringify({
                        is_paused: !isCurrentlyPaused && listing.availability !== false
                    })
                });
                if (typeof showOwnerFormToast === "function") {
                    showOwnerFormToast(isCurrentlyPaused ? "Listing activated." : "Listing paused.");
                }
                await loadListings();
            } catch (err) {
                if (typeof showOwnerFormToast === "function") {
                    showOwnerFormToast(err.message || "Could not update listing status.", true);
                } else {
                    alert(err.message || "Could not update listing status.");
                }
                availabilityButton.disabled = false;
            }
        });

        const viewBookingsBtn = document.createElement("button");
        viewBookingsBtn.type = "button";
        viewBookingsBtn.className = "btn btn-sm btn-outline";
        viewBookingsBtn.textContent = `Bookings (${Number(listing.total_bookings_count || 0)})`;
        viewBookingsBtn.addEventListener("click", () => {
            const bookingsSec = document.getElementById("ownerBookingsSection") || document.getElementById("bookingRequestsList");
            if (bookingsSec) bookingsSec.scrollIntoView({ behavior: "smooth" });
        });

        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.className = "btn btn-sm btn-outline owner-delete-button";
        deleteButton.textContent = window.AgriMachI18n ? AgriMachI18n.t("ownerDashboard.deleteBtn", "Delete Machinery") : "Delete Machinery";
        deleteButton.addEventListener("click", () => deleteListing(listing));

        if (isSavedDraft) {
            const discardDraftBtn = document.createElement("button");
            discardDraftBtn.type = "button";
            discardDraftBtn.className = "btn btn-sm btn-outline owner-delete-button";
            discardDraftBtn.textContent = "Discard Draft";
            discardDraftBtn.addEventListener("click", async () => {
                if (!window.confirm(`Discard saved draft "${listing.name || "Untitled"}"?`)) return;
                discardDraftBtn.disabled = true;
                try {
                    await AgriMachApi.request(`/machinery-owner/drafts/${encodeURIComponent(listing.id)}`, {
                        method: "DELETE",
                        headers: authHeaders()
                    });
                    if (typeof showOwnerFormToast === "function") showOwnerFormToast("Saved draft discarded.");
                    await loadListings();
                } catch (err) {
                    if (typeof showOwnerFormToast === "function") showOwnerFormToast(err.message || "Could not discard draft.", true);
                    discardDraftBtn.disabled = false;
                }
            });
            actions.append(editButton, discardDraftBtn);
        } else {
            actions.append(editButton, availabilityButton, viewBookingsBtn, deleteButton);
        }

        let bookingInfo = null;
        if (Array.isArray(listing.active_bookings) && listing.active_bookings.length > 0) {
            const acceptedBookings = listing.active_bookings.filter(b => b.status === "accepted");
            if (acceptedBookings.length > 0) {
                bookingInfo = document.createElement("div");
                bookingInfo.className = "owner-machinery-booking-schedule";
                const scheduleTitle = document.createElement("strong");
                scheduleTitle.textContent = "📅 Confirmed Bookings: ";
                bookingInfo.append(scheduleTitle);
                const scheduleList = acceptedBookings.map(b => {
                    const dateStr = b.booking_end_date && b.booking_end_date !== b.booking_date
                        ? `${b.booking_date} to ${b.booking_end_date}`
                        : b.booking_date;
                    return `${dateStr} (${String(b.start_time).slice(0, 5)}–${String(b.end_time).slice(0, 5)} · ${b.farmer_name || "Booked"})`;
                }).join(" | ");
                bookingInfo.append(document.createTextNode(scheduleList));
            }
        }

        content.append(headerRow);
        if (badgesContainer.children.length > 0) content.append(badgesContainer);
        content.append(metaStack);
        if (aiNoteEl) content.append(aiNoteEl);
        if (bookingInfo) content.append(bookingInfo);
        content.append(actions);

        card.append(photoWrap, content);
        listingsContainer.append(card);
    }
}

function openRenewModal(listing) {
    if (!renewModal) return;
    renewingListing = listing;
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

    // 30 days in future
    const [y, m, d] = today.split("-").map(Number);
    const future = new Date(Date.UTC(y, m - 1, d + 30));
    const futureDateStr = `${future.getUTCFullYear()}-${String(future.getUTCMonth() + 1).padStart(2, "0")}-${String(future.getUTCDate()).padStart(2, "0")}`;

    if (renewStartDate) {
        renewStartDate.min = today;
        renewStartDate.value = today;
    }
    if (renewEndDate) {
        renewEndDate.min = today;
        renewEndDate.value = futureDateStr;
    }
    if (renewStartTime) {
        renewStartTime.value = listing.availability_start_time ? String(listing.availability_start_time).slice(0, 5) : "08:00";
    }
    if (renewEndTime) {
        renewEndTime.value = listing.availability_end_time ? String(listing.availability_end_time).slice(0, 5) : "18:00";
    }
    if (renewMessage) {
        renewMessage.textContent = "";
        renewMessage.className = "form-feedback";
    }
    if (renewMachineSummary) {
        renewMachineSummary.innerHTML = `
            <div class="renew-machine-card" style="padding:12px; background:#f0fdf4; border:1px solid #bbf7d0; border-radius:8px; margin-bottom:12px;">
                <div style="font-weight:700; color:#14532d; font-size:1.05rem;">${escapeHtml(listing.name)}</div>
                <div style="color:#059669; font-size:0.9rem;">${escapeHtml(listing.type || "Machinery")} · ₹${listing.price}/${listing.price_unit || "day"}</div>
                <div style="color:#4b5563; font-size:0.85rem; margin-top:4px;">Previous availability ended on: <strong style="color:#b91c1c;">${listing.availability_end_date || "Past date"}</strong>. All specifications and photos are preserved.</div>
            </div>
        `;
    }
    renewModal.showModal();
}

if (closeRenewListingModal) closeRenewListingModal.addEventListener("click", () => closeOwnerDialogAnimated(renewModal));
if (cancelRenewListing) cancelRenewListing.addEventListener("click", () => closeOwnerDialogAnimated(renewModal));
if (renewModal) {
    renewModal.addEventListener("click", event => {
        if (event.target === renewModal) closeOwnerDialogAnimated(renewModal);
    });
    renewModal.addEventListener("cancel", event => {
        event.preventDefault();
        closeOwnerDialogAnimated(renewModal);
    });
}

if (renewStartDate) {
    renewStartDate.addEventListener("input", () => {
        if (renewEndDate && renewEndDate.value < renewStartDate.value) {
            renewEndDate.value = renewStartDate.value;
        }
        if (renewEndDate) renewEndDate.min = renewStartDate.value;
    });
}

if (renewForm) {
    renewForm.addEventListener("submit", async event => {
        event.preventDefault();
        if (!renewingListing) return;
        const startDate = renewStartDate.value;
        const endDate = renewEndDate.value;
        const startTime = renewStartTime.value || null;
        const endTime = renewEndTime.value || null;

        if (!startDate || !endDate || endDate < startDate) {
            setMessage(renewMessage, "Choose a valid end date on or after the start date.", true);
            return;
        }
        if (startTime && endTime && startTime >= endTime) {
            setMessage(renewMessage, "Daily end time must be later than start time.", true);
            return;
        }

        const submitBtn = document.getElementById("submitRenewListing");
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = "Publishing renewal…";
        }
        try {
            await AgriMachApi.request(`/machinery-owner/${encodeURIComponent(renewingListing.id)}/renew`, {
                method: "POST",
                headers: authHeaders(true),
                body: JSON.stringify({
                    availability_start_date: startDate,
                    availability_end_date: endDate,
                    availability_start_time: startTime,
                    availability_end_time: endTime
                })
            });
            showOwnerFormToast("Listing renewed successfully and republished as active!");
            closeOwnerDialogAnimated(renewModal);
            // Switch to Active Listings tab
            currentListingTab = "active";
            document.querySelectorAll(".owner-tab-btn").forEach(btn => {
                const isActive = btn.dataset.tab === "active";
                btn.classList.toggle("active", isActive);
                btn.setAttribute("aria-selected", String(isActive));
            });
            await loadListings();
        } catch (error) {
            console.error("Renewal failed:", error);
            setMessage(renewMessage, error.message || "Failed to renew listing.", true);
        } finally {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = "Renew & Publish Listing";
            }
        }
    });
}

function initOwnerTabs() {
    document.querySelectorAll(".owner-tab-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            document.querySelectorAll(".owner-tab-btn").forEach(b => {
                b.classList.remove("active");
                b.setAttribute("aria-selected", "false");
            });
            btn.classList.add("active");
            btn.setAttribute("aria-selected", "true");
            currentListingTab = btn.dataset.tab;
            if (listingsContainer) {
                listingsContainer.classList.remove("is-tab-switching");
                void listingsContainer.offsetWidth;
                listingsContainer.classList.add("is-tab-switching");
            }
            renderFilteredListings();
        });
    });
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initOwnerTabs);
} else {
    initOwnerTabs();
}

async function loadListings() {
    const isInitialEmpty = listingsContainer && listingsContainer.children.length === 0;
    if (isInitialEmpty && window.AgriMachNetwork?.renderSkeleton) {
        window.AgriMachNetwork.renderSkeleton(listingsContainer, "machinery", 2);
    } else if (listingStatus) {
        listingStatus.textContent = "Loading your listings…";
    }
    try {
        const sp = new URLSearchParams(window.location.search);
        const bypassCache = sp.has("edit") || sp.has("draft");
        let list;
        if (!bypassCache && typeof AgriMachApi.requestCached === "function") {
            const res = await AgriMachApi.requestCached("/machinery-owner", {
                headers: authHeaders(),
                cacheKey: "/machinery-owner"
            });
            list = Array.isArray(res.data) ? res.data : [];
            if (res.fromCache) {
                window.AgriMachNetwork?.showStaleBadge?.(listingsContainer?.parentElement, res.cachedAt, loadListings);
            } else {
                window.AgriMachNetwork?.clearStaleBadge?.(listingsContainer?.parentElement);
            }
        } else {
            const result = await AgriMachApi.request("/machinery-owner", { headers: authHeaders() });
            list = Array.isArray(result) ? result : [];
        }
        window.AgriMachNetwork?.clearSkeleton?.(listingsContainer);
        renderListings(list);
        const searchParams = new URLSearchParams(window.location.search);
        const editParam = searchParams.get("edit");
        const draftParam = searchParams.get("draft");
        if ((editParam || draftParam) && list.length) {
            const targetId = editParam || draftParam;
            const match = list.find(l => String(l.id) === String(targetId));
            if (match) editListing(match);
        }
    } catch (error) {
        console.error("Owner listings request failed:", error);
        setOwnerStatLoadingState(document.getElementById("ownerMachineryCount"), false);
        setOwnerStatLoadingState(document.getElementById("ownerAvailableCount"), false);
        window.AgriMachNetwork?.clearSkeleton?.(listingsContainer);
        setMessage(listingStatus, error.message || "Could not load your listings.", true);
        if (listingsContainer && isInitialEmpty && window.AgriMachNetwork?.createErrorCard) {
            listingsContainer.replaceChildren(
                window.AgriMachNetwork.createErrorCard({
                    title: "Could not load machinery listings",
                    message: error.message || "Check your connection and retry.",
                    onRetry: loadListings
                })
            );
        }
    }
}

function formatMessageDate(dateValue) {
    const date = new Date(dateValue);
    if (Number.isNaN(date.getTime())) return "Date unavailable";
    return new Intl.DateTimeFormat("en-IN", {
        dateStyle: "medium",
        timeStyle: "short"
    }).format(date);
}

async function loadOwnerMessages() {
    const unreadCount = document.getElementById("ownerUnreadCount");
    const unreadNavCount = document.getElementById("ownerUnreadNavCount");
    if (!ownerToken || signedInOwner?.role !== "owner") {
        setOwnerStatLoadingState(unreadCount, false);
        return;
    }

    try {
        const result = await AgriMachApi.request("/chat/unread-count", { headers: authHeaders() });
        const count = Number(result?.total_unread);
        if (Number.isInteger(count) && count >= 0) {
            if (unreadCount) animateOwnerStatCount(unreadCount, count);
            if (unreadNavCount) {
                unreadNavCount.textContent = String(count);
                unreadNavCount.hidden = count === 0;
            }
        } else {
            setOwnerStatLoadingState(unreadCount, false);
            if (unreadNavCount) unreadNavCount.hidden = true;
        }
    } catch (error) {
        console.error("Owner unread message count request failed:", error);
        setOwnerStatLoadingState(unreadCount, false);
        if (unreadNavCount) unreadNavCount.hidden = true;
    }
}

function renderOwnerChatMessages(messages) {
    chatHistory.replaceChildren();
    if (!messages.length) {
        const empty = document.createElement("p");
        empty.className = "owner-chat-empty";
        empty.textContent = "Start the conversation by sending a message.";
        chatHistory.append(empty);
        return;
    }
    const signedInUserId = String(signedInOwner?.id || "");
    for (const message of messages) {
        const item = document.createElement("article");
        const ownMessage = String(message.sender_id) === signedInUserId;
        item.className = `owner-chat-message ${ownMessage ? "is-mine" : "is-theirs"}`;
        const sender = document.createElement("strong");
        sender.textContent = ownMessage ? "You" : (message.sender_name || "Farmer");
        const body = document.createElement("p");
        body.textContent = message.message_text || "";
        const timestamp = document.createElement("small");
        timestamp.textContent = formatMessageDate(message.created_at);
        item.append(sender, body, timestamp);
        chatHistory.append(item);
    }
    chatHistory.scrollTop = chatHistory.scrollHeight;
}

async function updateAvailability(listing) {
    try {
        const result = await AgriMachApi.request(`/machinery-owner/${listing.id}`, {
            method: "PUT",
            headers: authHeaders(true),
            body: JSON.stringify({ availability: !listing.availability })
        });
        await loadListings();
    } catch (error) {
        console.error("Listing availability update failed:", error);
        setMessage(listingStatus, error.message || "Could not update availability.", true);
    }
}

async function deleteListing(listing) {
    if (!window.confirm(`Mark "${listing.name}" unavailable? Its record and existing bookings will be preserved.`)) return;
    try {
        const result = await AgriMachApi.request(`/machinery-owner/${listing.id}`, {
            method: "DELETE",
            headers: authHeaders()
        });
        setMessage(listingStatus, result.message || "Listing removed from the marketplace.");
        await loadListings();
    } catch (error) {
        console.error("Listing removal failed:", error);
        setMessage(listingStatus, error.message || "Could not remove the listing.", true);
    }
}

async function imageDataUrl() {
    if (typeof window.getPrimaryUploadedPhotoDataUrl === "function") {
        const customUrl = window.getPrimaryUploadedPhotoDataUrl();
        if (customUrl) return customUrl;
    }
    const file = imageInput?.files?.[0];
    if (!file) return null;
    const isSupported = ["image/png", "image/jpeg", "image/jpg", "image/webp"].includes(file.type.toLowerCase()) || /\.(jpe?g|png|webp)$/i.test(file.name);
    if (!isSupported || file.size > 3 * 1024 * 1024) {
        throw new Error("Select a PNG, JPEG, or WebP image no larger than 3 MB.");
    }
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.addEventListener("load", () => {
            if (typeof reader.result !== "string") reject(new Error("The selected image could not be read."));
            else resolve(reader.result);
        }, { once: true });
        reader.addEventListener("error", () => reject(new Error("The selected image could not be read.")), { once: true });
        reader.readAsDataURL(file);
    });
}

if (machineryForm) {
    window.editListing = editListing;
    window.resetListingForm = resetListingForm;
    window.getActiveEditingListingId = () => editingListingId;
    if (signedInOwner && signedInOwner.role !== "owner") {
        window.location.replace(signedInOwner.role === "farmer" ? "farmer-dashboard.html" : "login.html");
    } else {
        applyOwnerLocationDefaults();
        initializeOwnerMaps();
        if (ownerToken) {
            loadListings();
            void loadOwnerMessages();
        } else {
            setOwnerStatLoadingState(document.getElementById("ownerMachineryCount"), false);
            setOwnerStatLoadingState(document.getElementById("ownerAvailableCount"), false);
            setOwnerStatLoadingState(document.getElementById("ownerUnreadCount"), false);
            if (listingStatus) listingStatus.textContent = "Log in to view and manage your published listings.";
        }
    }
    window.addEventListener("owner-add-section-open", () => {
        window.setTimeout(() => pickupMap?.invalidateSize(), 0);
    });

    cancelEditButton.addEventListener("click", resetListingForm);
    pickupAddressInput?.addEventListener("input", handlePickupSearchInput);
    pickupAddressInput?.addEventListener("keydown", event => {
        if (event.key === "Escape" && pickupSearchResults) {
            pickupSearchResults.hidden = true;
        } else if (event.key === "Enter" && pickupSearchResults && !pickupSearchResults.hidden) {
            const firstResult = pickupSearchResults.querySelector(".location-search-result");
            if (firstResult) {
                event.preventDefault();
                firstResult.click();
            }
        }
    });
    pickupAddressInput?.addEventListener("focus", () => {
        if (pickupSearchResults && pickupAddressInput.value.trim().length >= 2) {
            void searchPickupLocations(pickupAddressInput.value.trim());
        }
    });
    useCurrentPickupLocationButton?.addEventListener("click", useCurrentPickupLocation);
    pickupSearchResults?.addEventListener("keydown", event => {
        if (event.key === "Escape") pickupSearchResults.hidden = true;
    });
    document.getElementById("latitude")?.addEventListener("change", handlePickupCoordinateChange);
    document.getElementById("longitude")?.addEventListener("change", handlePickupCoordinateChange);
    document.getElementById("operatorAvailable")?.addEventListener("change", syncOperatorServiceFieldsUI);
    document.getElementById("operatorPrice")?.addEventListener("input", syncOperatorServiceFieldsUI);
    document.getElementById("operatorPriceUnit")?.addEventListener("change", syncOperatorServiceFieldsUI);
    syncOperatorServiceFieldsUI();
    document.getElementById("deliveryAvailable")?.addEventListener("change", syncDeliveryServiceFieldsUI);
    document.getElementById("deliveryPrice")?.addEventListener("input", syncDeliveryServiceFieldsUI);
    document.getElementById("deliveryMaxDistanceKm")?.addEventListener("input", syncDeliveryServiceFieldsUI);
    syncDeliveryServiceFieldsUI();
let activeVerificationPollTimer = null;

function renderOwnerLiveVerificationBanner(statusData) {
    let box = document.getElementById("ownerVerificationLiveCard");
    if (!box && messageElement?.parentElement) {
        box = document.createElement("div");
        box.id = "ownerVerificationLiveCard";
        messageElement.insertAdjacentElement("afterend", box);
    }
    if (!box) return;

    const verStatus = String(statusData?.verification_status || "processing").toLowerCase();
    const elapsedMs = Number(statusData?.verification_elapsed_ms ?? statusData?.verification_duration_ms ?? 0);
    const secStr = elapsedMs >= 1000 ? `${Math.round(elapsedMs / 1000)}s` : `${(elapsedMs / 1000).toFixed(1)}s`;
    const over60s = Boolean(statusData?.verification_over_60s || (verStatus === "processing" && elapsedMs >= 60000));
    const listingTitle = statusData?.name || "Machinery listing";

    box.hidden = false;
    if (verStatus === "processing") {
        box.className = `owner-verification-live-card${over60s ? " is-over-60s" : ""}`;
        box.textContent = over60s
            ? `⏳ ${listingTitle}: Still processing (${secStr} elapsed > 60s target). Background AI verification continues automatically without blocking your work.`
            : `🤖 ${listingTitle}: Automatic AI verification in progress (${secStr} / 60s target)…`;
    } else if (verStatus === "approved") {
        const pct = statusData?.verification_confidence != null ? ` (${Math.round(Number(statusData.verification_confidence) * 100)}% score)` : "";
        box.className = "owner-verification-live-card is-approved";
        box.textContent = `✓ ${listingTitle}: Verified and published in ${secStr}${pct}.`;
    } else if (verStatus === "pending_review" || verStatus === "manual_review") {
        box.className = "owner-verification-live-card is-pending-review";
        box.textContent = `⚠ ${listingTitle}: Sent for Admin review (${secStr}). ${statusData?.verification_reason || ""}`.trim();
    } else if (verStatus === "rejected") {
        box.className = "owner-verification-live-card is-rejected";
        box.textContent = `✕ ${listingTitle}: Verification rejected (${secStr}). ${statusData?.verification_reason || ""} You can edit and resubmit — your photos remain saved.`.trim();
    } else if (verStatus === "failed") {
        box.className = "owner-verification-live-card is-failed";
        box.textContent = `⚠ ${listingTitle}: Automatic verification failed after retries (${secStr}). Preserved for Admin review or Retry AI Check.`;
    }
}

function startLiveVerificationTracker(machineryId, listingName) {
    if (!machineryId) return;
    if (activeVerificationPollTimer) {
        window.clearInterval(activeVerificationPollTimer);
        activeVerificationPollTimer = null;
    }

    const startedMs = Date.now();
    const initialState = {
        machinery_id: machineryId,
        name: listingName,
        verification_status: "processing",
        verification_elapsed_ms: 0,
        verification_over_60s: false
    };
    renderOwnerLiveVerificationBanner(initialState);
    window.dispatchEvent(new CustomEvent("owner-verification-update", { detail: initialState }));

    const pollOnce = async () => {
        try {
            const statusData = await AgriMachApi.request(
                `/machinery-owner/${encodeURIComponent(machineryId)}/verification-status`,
                { headers: authHeaders() }
            );
            renderOwnerLiveVerificationBanner(statusData);
            window.dispatchEvent(new CustomEvent("owner-verification-update", { detail: statusData }));

            const st = String(statusData?.verification_status || "").toLowerCase();
            if (st !== "processing") {
                window.clearInterval(activeVerificationPollTimer);
                activeVerificationPollTimer = null;
                if (st === "approved") {
                    const msg = statusData?.verification_reason || "Your agricultural machinery listing has been verified and published.";
                    setMessage(messageElement, msg);
                    if (typeof showOwnerFormToast === "function") showOwnerFormToast(msg);
                } else if (st === "pending_review" || st === "manual_review") {
                    const msg = `Your listing requires Admin review before publication. (${statusData?.verification_reason || "Pending review"})`;
                    setMessage(messageElement, msg, false);
                    if (typeof showOwnerFormToast === "function") showOwnerFormToast("Sent for Admin review.");
                } else {
                    const msg = statusData?.verification_reason || statusData?.verification_last_error || "Verification did not approve listing.";
                    setMessage(messageElement, msg, true);
                    if (typeof showOwnerFormToast === "function") showOwnerFormToast(msg, true);
                }
                await loadListings();
            } else {
                const elapsed = Date.now() - startedMs;
                if (elapsed >= 60000) {
                    setMessage(messageElement, "AI verification is still processing (>60s elapsed). Background verification continues automatically.", false);
                }
            }
        } catch (err) {
            console.warn("Live verification poll error:", err?.message || err);
        }
    };

    activeVerificationPollTimer = window.setInterval(() => {
        if (document.visibilityState === "visible") {
            void pollOnce();
        }
    }, 1500);
}

    machineryForm.addEventListener("submit", async event => {
        event.preventDefault();
        if (!ownerToken || !signedInOwner) {
            if (typeof showOwnerFormToast === "function") {
                showOwnerFormToast("Please log in as an Owner to publish your machinery listing. Draft saved.", true);
            }
            window.location.href = "login.html?redirect=add-machinery.html";
            return;
        }
        if (signedInOwner.role !== "owner") {
            setMessage(messageElement, "Only verified Machinery Owners can create or publish machinery listings.", true);
            showOwnerFormToast("Owner role required to publish machinery listings.", true);
            return;
        }
        submitButton.disabled = true;
        setSubmitButtonLabel(editingListingId ? "Saving Changes…" : "Submitting Listing…", true);
        messageElement.textContent = "";
        let serverRequestStarted = false;

        try {
            const latitude = Number(document.getElementById("latitude").value);
            const longitude = Number(document.getElementById("longitude").value);
            if (
                !document.getElementById("latitude").value ||
                !document.getElementById("longitude").value ||
                !Number.isFinite(latitude) ||
                !Number.isFinite(longitude) ||
                !isWithinOwnerServiceArea(latitude, longitude)
            ) {
                throw new Error("Select a valid pickup point within 25 km of Sullia before publishing.");
            }
            if (!pickupAddressInput.value.trim()) {
                throw new Error("Select a pickup village or address from search or the map.");
            }
            const specifications = {};
            if (editingLegacyCategory && activeEditingListing?.specifications &&
                typeof activeEditingListing.specifications === "object" &&
                !Array.isArray(activeEditingListing.specifications)) {
                Object.assign(specifications, activeEditingListing.specifications);
            }
            specificationFields.querySelectorAll("[data-specification]").forEach(input => {
                if (input.value !== "") specifications[input.dataset.specification] = input.type === "number" ? Number(input.value) : input.value.trim();
            });
            const supportedFeatures = document.getElementById("supportedFeatures").value
                .split(",").map(feature => feature.trim()).filter(Boolean);
            if (supportedFeatures.length) specifications.supported_features = supportedFeatures;
            else delete specifications.supported_features;
            if (document.getElementById("condition").value.trim()) {
                specifications.condition = document.getElementById("condition").value.trim();
            } else delete specifications.condition;
            const operatorAvailable = document.getElementById("operatorAvailable")?.checked === true;
            const operatorPriceRaw = document.getElementById("operatorPrice")?.value;
            const operatorPriceUnit = document.getElementById("operatorPriceUnit")?.value || "day";
            const operatorExperience = document.getElementById("operatorExperience")?.value.trim() || null;
            const operatorDescription = document.getElementById("operatorDescription")?.value.trim() || null;
            const operatorSchedules = operatorAvailable && typeof window.getOperatorSchedulesPayload === "function"
                ? window.getOperatorSchedulesPayload()
                : [];
            const operatorWeeklySchedule = null;
            const totalQuantityNum = Math.floor(Number(document.getElementById("totalQuantity")?.value || 1));
            if (!Number.isInteger(totalQuantityNum) || totalQuantityNum < 1) {
                throw new Error("Total quantity must be a whole number of at least 1.");
            }

            if (operatorAvailable) {
                const opNum = Number(operatorPriceRaw);
                if (!operatorPriceRaw || !Number.isFinite(opNum) || opNum <= 0) {
                    throw new Error("Enter a valid positive operator charge per day when Operator Available is checked.");
                }
                if (typeof window.getOperatorAvailableDatesPayload === "function") {
                    const sDate = document.getElementById("availabilityStartDate")?.value || "";
                    const eDate = document.getElementById("availabilityEndDate")?.value || "";
                    if (!sDate || !eDate || eDate < sDate) {
                        throw new Error("Enter your machinery listing start date and end date before selecting operator-available dates.");
                    }
                    const selectedOpDates = window.getOperatorAvailableDatesPayload();
                    if (!Array.isArray(selectedOpDates) || selectedOpDates.length === 0) {
                        throw new Error("Select at least one date when the operator is available, or uncheck Operator Available.");
                    }
                }
            }

            const deliveryAvailable = document.getElementById("deliveryAvailable")?.checked === true;
            const deliveryPriceRaw = document.getElementById("deliveryPrice")?.value;
            const deliveryMaxDistRaw = document.getElementById("deliveryMaxDistanceKm")?.value;
            const deliveryServiceArea = document.getElementById("deliveryServiceArea")?.value.trim() || null;
            const pickupLocationVal = document.getElementById("pickupLocation")?.value.trim() || null;
            const pickupInstructionsVal = document.getElementById("pickupInstructions")?.value.trim() || null;
            const deliveryInstructionsVal = document.getElementById("deliveryInstructions")?.value.trim() || null;
            const securityDepositRaw = document.getElementById("securityDeposit")?.value;
            const securityDepositNum = securityDepositRaw !== "" && securityDepositRaw != null ? Number(securityDepositRaw) : null;
            if (securityDepositNum !== null && (!Number.isFinite(securityDepositNum) || securityDepositNum < 0)) {
                throw new Error("Security deposit must be zero or a positive amount.");
            }
            const blockedDates = typeof window.getMachineryBlockedDatesPayload === "function"
                ? window.getMachineryBlockedDatesPayload()
                : undefined;

            if (deliveryAvailable) {
                const dNum = Number(deliveryPriceRaw);
                if (deliveryPriceRaw === "" || deliveryPriceRaw == null || !Number.isFinite(dNum) || dNum < 0) {
                    throw new Error("Enter a valid non-negative delivery charge when Delivery Available is checked.");
                }
                if (deliveryMaxDistRaw !== "" && deliveryMaxDistRaw != null) {
                    const distNum = Number(deliveryMaxDistRaw);
                    if (!Number.isFinite(distNum) || distNum <= 0 || distNum > 25) {
                        throw new Error("Delivery service distance must be between 1 and 25 km.");
                    }
                }
            }

            const payload = {
                name: document.getElementById("name").value.trim(),
                ...(categoryInput.value ? { type: categoryInput.value } : {}),
                brand: document.getElementById("brand").value.trim(),
                model: document.getElementById("model").value.trim(),
                description: document.getElementById("description").value.trim(),
                price: Number(document.getElementById("price").value),
                price_unit: document.getElementById("priceUnit").value,
                total_quantity: totalQuantityNum,
                operator_available: operatorAvailable,
                operator_price: operatorAvailable ? Number(operatorPriceRaw) : null,
                operator_price_unit: operatorAvailable ? operatorPriceUnit : null,
                operator_experience: operatorAvailable ? operatorExperience : null,
                operator_description: operatorAvailable ? operatorDescription : null,
                operator_weekly_schedule: operatorAvailable ? operatorWeeklySchedule : null,
                operator_schedules: operatorAvailable ? operatorSchedules : [],
                delivery_available: deliveryAvailable,
                delivery_price: deliveryAvailable ? Number(deliveryPriceRaw) : null,
                delivery_max_distance_km: deliveryAvailable && deliveryMaxDistRaw !== "" && deliveryMaxDistRaw != null ? Number(deliveryMaxDistRaw) : null,
                delivery_service_area: deliveryAvailable ? deliveryServiceArea : null,
                pickup_location: pickupLocationVal || document.getElementById("location").value.trim(),
                pickup_instructions: pickupInstructionsVal,
                delivery_instructions: deliveryInstructionsVal,
                security_deposit: securityDepositNum,
                ...(blockedDates !== undefined ? { blocked_dates: blockedDates } : {}),
                location: document.getElementById("location").value.trim(),
                latitude: Number(document.getElementById("latitude").value),
                longitude: Number(document.getElementById("longitude").value),
                availability: document.getElementById("availability").checked,
                ...(!editingLegacyCategory || categoryInput.value || Object.keys(specifications).length
                    ? { specifications }
                    : {}),
                availability_start_date: document.getElementById("availabilityStartDate").value || null,
                availability_end_date: document.getElementById("availabilityEndDate").value || null,
                availability_start_time: formatAvailabilityTime(document.getElementById("availabilityStartTime").value) || null,
                availability_end_time: formatAvailabilityTime(document.getElementById("availabilityEndTime").value) || null
            };
            const activeDraftBackendId = !editingListingId && typeof window.getActiveDraftBackendId === "function"
                ? window.getActiveDraftBackendId()
                : null;
            const targetPutId = editingListingId || activeDraftBackendId;
            if (targetPutId && (activeEditingListing?.listing_status === "draft" || activeDraftBackendId)) {
                payload.listing_status = "published";
                payload.publish_draft = true;
            }
            const photo = await imageDataUrl();
            if (photo) payload.image_url = photo;
            if (typeof window.getAllUploadedPhotosDataUrls === "function") {
                const allPhotos = window.getAllUploadedPhotosDataUrls();
                if (allPhotos.length) payload.images = allPhotos;
            }
            if (!editingListingId && !payload.image_url && !(payload.images && payload.images.length)) {
                throw new Error("Upload a clear product photo of your agricultural machinery before publishing.");
            }
            serverRequestStarted = true;
            const result = await AgriMachApi.request(
                `/machinery-owner${targetPutId ? `/${targetPutId}` : ""}`,
                {
                    method: targetPutId ? "PUT" : "POST",
                    headers: authHeaders(true),
                    body: JSON.stringify(payload),
                    timeoutMs: 20000
                }
            );
            window.dispatchEvent(new CustomEvent("owner-listing-saved", { detail: result }));
            const verStatus = String(result?.verification_status || "approved").toLowerCase();
            const savedName = result?.machinery?.name || payload.name;
            if (verStatus === "processing" && result?.machinery?.id) {
                const procMsg = result.message || "Listing submitted. Automatic AI verification is running (under 60s target)…";
                setMessage(messageElement, procMsg, false);
                showOwnerFormToast(procMsg);
                resetListingForm();
                await loadListings();
                if (typeof window.refreshOwnerOperatorScheduleDashboard === "function") {
                    window.refreshOwnerOperatorScheduleDashboard(result.machinery.id);
                }
                startLiveVerificationTracker(result.machinery.id, savedName);
            } else {
                const reasonDetail = result?.verification?.reason ? ` (${result.verification.reason})` : "";
                if (verStatus === "manual_review" || verStatus === "pending_review") {
                    const pendingMsg = `${result.message || "Your listing requires admin verification before publication."}${reasonDetail}`;
                    setMessage(messageElement, pendingMsg, false);
                    showOwnerFormToast(result.message || "Your listing requires admin verification before publication.");
                } else {
                    const okMsg = result.message || "Your agricultural machinery listing has been verified successfully.";
                    setMessage(messageElement, okMsg);
                    showOwnerFormToast(okMsg);
                }
                resetListingForm();
                await loadListings();
                if (typeof window.refreshOwnerOperatorScheduleDashboard === "function") {
                    window.refreshOwnerOperatorScheduleDashboard(result?.machinery?.id);
                }
            }
        } catch (error) {
            console.error("Machinery listing save failed:", error);
            const reasonDetail = error?.data?.verification?.reason
                ? ` — ${error.data.verification.reason}`
                : "";
            const fullMsg = `${error.message || "Could not save the machinery listing."}${reasonDetail}`;
            setMessage(messageElement, fullMsg, true);
            if (serverRequestStarted) showOwnerFormToast(error.message || "The server could not save this listing.", true);
            if (error?.status === 422) {
                await loadListings();
            }
        } finally {
            submitButton.disabled = false;
            setSubmitButtonLabel(editingListingId ? "Save Listing Changes" : "Publish Machinery Listing");
        }
    });
}

document.getElementById("ownerChatClose")?.addEventListener("click", () => chatDialog.close());
chatForm?.addEventListener("submit", async event => {
    event.preventDefault();
    const input = document.getElementById("ownerChatInput");
    const sendButton = document.getElementById("ownerChatSend");
    const messageText = input.value.trim();
    if (!activeConversationId || !messageText) return;
    sendButton.disabled = true;
    chatStatus.className = "form-feedback";
    chatStatus.textContent = "";
    try {
        await AgriMachApi.request(
            `/chat/conversations/${encodeURIComponent(activeConversationId)}/messages`,
            {
                method: "POST",
                headers: authHeaders(true),
                body: JSON.stringify({ message_text: messageText })
            }
        );
        input.value = "";
        const result = await AgriMachApi.request(
            `/chat/conversations/${encodeURIComponent(activeConversationId)}/messages`,
            { headers: authHeaders() }
        );
        if (!Array.isArray(result?.messages)) throw new Error("The chat service returned an invalid message history.");
        renderOwnerChatMessages(result.messages);
        await loadOwnerMessages();
    } catch (error) {
        console.error("Owner message send failed:", error);
        chatStatus.className = "form-feedback error";
        chatStatus.textContent = error.message || "Could not send this message.";
    } finally {
        sendButton.disabled = false;
    }
});
const ownerMessageRefreshTimer = window.setInterval(() => {
    if (!document.hidden && !chatDialog?.open) void loadOwnerMessages();
}, 30000);
window.addEventListener("beforeunload", () => window.clearInterval(ownerMessageRefreshTimer));

categoryInput?.addEventListener("change", () => {
    if (categoryInput.value) {
        editingLegacyCategory = false;
        categoryInput.required = true;
    }
    renderSpecificationFields(categoryInput.value);
    renderMachineryPhotoPreview(categoryInput.value, photoPreviewUrl || activeEditingListing?.image_url || "");
});
imageInput?.addEventListener("change", () => {
    if (typeof window.getPrimaryUploadedPhotoDataUrl === "function" && document.body.classList.contains("add-machinery-page")) {
        return;
    }
    const file = imageInput.files?.[0];
    if (!file) {
        if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
        photoPreviewUrl = null;
        renderMachineryPhotoPreview(categoryInput?.value || "", activeEditingListing?.image_url || "");
        return;
    }
    const isSupported = ["image/png", "image/jpeg", "image/jpg", "image/webp"].includes(file.type.toLowerCase()) || /\.(jpe?g|png|webp)$/i.test(file.name);
    if (!isSupported || file.size > 3 * 1024 * 1024) {
        setMessage(messageElement, "Select a PNG, JPEG, or WebP image no larger than 3 MB.", true);
        if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
        photoPreviewUrl = null;
        imageInput.value = "";
        renderMachineryPhotoPreview(categoryInput?.value || "", activeEditingListing?.image_url || "");
        return;
    }
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    photoPreviewUrl = URL.createObjectURL(file);
    renderMachineryPhotoPreview(categoryInput?.value || "", photoPreviewUrl);
});
removeMachinePhotoButton?.addEventListener("click", () => {
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    photoPreviewUrl = null;
    imageInput.value = "";
    renderMachineryPhotoPreview(categoryInput?.value || "", activeEditingListing?.image_url || "");
});
renderSpecificationFields(categoryInput?.value || "");
setupOwnerStatDialog();
window.addEventListener("owner-add-section-open", () => {
    window.setTimeout(() => {
        ownerMap?.invalidateSize();
        pickupMap?.invalidateSize();
    }, 0);
});
renderMachineryPhotoPreview(categoryInput?.value || "");

// Multi-dashboard & cross-tab real-time sync for listings and bookings
if (typeof BroadcastChannel !== "undefined") {
    try {
        const ownerBookingChannel = new BroadcastChannel("agri_mech_bookings");
        ownerBookingChannel.addEventListener("message", () => {
            loadListings();
            if (typeof loadOwnerBookings === "function") loadOwnerBookings();
        });
    } catch (e) {
        console.debug("BroadcastChannel not supported", e);
    }
}
window.addEventListener("storage", (e) => {
    if (e.key === "agri_mech_booking_sync") {
        loadListings();
        if (typeof loadOwnerBookings === "function") loadOwnerBookings();
    }
});
window.addEventListener("focus", () => {
    loadListings();
    if (typeof loadOwnerBookings === "function") loadOwnerBookings();
});
document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
        loadListings();
        if (typeof loadOwnerBookings === "function") loadOwnerBookings();
    }
});
let ownerListingsPollCounter = 0;
const ownerListingsRefreshTimer = window.setInterval(() => {
    if (document.visibilityState !== "visible") return;
    const hasProcessing = Array.isArray(allOwnerListings) &&
        allOwnerListings.some(l => String(l.verification_status || "").toLowerCase() === "processing");
    ownerListingsPollCounter = (ownerListingsPollCounter + 1) % 3;
    // Poll every ~2s while any listing is processing, else every ~6s
    if (hasProcessing || ownerListingsPollCounter === 0) {
        loadListings();
    }
}, 2000);
window.addEventListener("beforeunload", () => {
    window.clearInterval(ownerListingsRefreshTimer);
    if (activeVerificationPollTimer) {
        window.clearInterval(activeVerificationPollTimer);
        activeVerificationPollTimer = null;
    }
});


window.addEventListener("languageChanged", () => {
    if (typeof loadListings === "function") loadListings();
});

// Refresh pickup location address on language change
window.addEventListener("languageChanged", async (e) => {
    const newLang = e.detail?.language || "en";
    const lat = parseFloat(pickupLatitudeInput?.value);
    const lng = parseFloat(pickupLongitudeInput?.value);
    if (Number.isFinite(lat) && Number.isFinite(lng) && window.AGRIMACHCONNECT_MAP_CONFIG?.reverseGeocodeLocalized) {
        try {
            const geo = await window.AGRIMACHCONNECT_MAP_CONFIG.reverseGeocodeLocalized(lat, lng, newLang);
            if (geo && geo.displayName) {
                setPickupCoordinates(lat, lng, { address: geo.displayName });
            }
        } catch (err) {
            console.warn("Owner pickup location refresh error:", err);
        }
    }
});

window.AgriMachNetwork?.registerRefresh?.("owner-dashboard", async () => {
    await Promise.allSettled([
        loadListings(),
        loadOwnerMessages(),
        typeof loadOwnerBookings === "function" ? loadOwnerBookings() : Promise.resolve()
    ]);
});
