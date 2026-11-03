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
const conditionFilterInput = document.getElementById("conditionFilter");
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
const detailsBookNowButton = document.getElementById("detailsBookNowButton");
const machineryDetailsBody = document.getElementById("machineryDetailsBody");

const categoryCards = Array.from(document.querySelectorAll(".market-category-card"));
const showAllCategoriesButton = document.getElementById("showAllCategories");
const radiusButtons = Array.from(document.querySelectorAll(".radius-button"));
const DEFAULT_RADIUS_KM = 25;
const DEFAULT_CENTER = { latitude: 12.561, longitude: 75.387 };
const CATEGORIES = {
    tractor: { title: "Tractor", icon: "🚜", image: "images/Mahindra%20Tractor%20in%20Sunny%20Fields.png" },
    harvester: { title: "Harvester", icon: "🌾", image: "images/8.%20Combine%20Harvester%20Working%2C%20Uses%2C%20and%20Importance-min%20(1)_0.jpg.jpeg" },
    rotavator: { title: "Tiller / Rotavator", icon: "⚙️", image: "images/Tractor-Mounted-Rotavator.jpg" },
    "power-tiller": { title: "Power Tiller", icon: "⚙️", image: "images/Walk-Behind-Power-Tiller.jpg" },
    "adike-sprayer": { title: "Adike (Arecanut) Sprayer", icon: "🌴", image: "images/Areca%20Palm%20Orchard%20Sprayer%20in%20Mist.png" },
    drone: { title: "Agricultural Drone", icon: "🛸", image: "images/Agricultural%20Drone%20Spraying%20Green%20Crops.png" },
    trailer: { title: "Trailer", icon: "🚛", image: "images/trailer.jpg" },
    other: { title: "Other Machinery", icon: "🛠️", image: "images/plough.jpg" }
};

let signedInUser = null;
let token = localStorage.getItem("token");
let farmerCoordinates = null;
let radiusKm = DEFAULT_RADIUS_KM;
let category = "all";
let machinery = [];
let selectedMachine = null;
let map = null;
let mapMarkers = null;
let farmerMarker = null;
let searchTerm = "";
let searchTimer = null;
let resultView = "list";
let refreshTimer = null;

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
    }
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
        radiusKm = DEFAULT_RADIUS_KM;
        radiusButtons.forEach(button => {
            const active = Number(button.dataset.radius) === radiusKm;
            button.classList.toggle("active", active);
            button.setAttribute("aria-pressed", String(active));
        });
    } else if (key === "category") {
        category = "all";
        categoryCards.forEach(button => {
            button.classList.remove("active");
            button.setAttribute("aria-pressed", "false");
        });
        showAllCategoriesButton?.setAttribute("aria-pressed", "true");
        updateSpecificationFilterVisibility();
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
}

function setFiltersOpen(open) {
    if (!machineryFilters || !openFiltersBtn) return;
    machineryFilters.hidden = !open;
    machineryFilters.classList.toggle("is-open", open);
    machineryFilters.setAttribute("aria-hidden", String(!open));
    openFiltersBtn.setAttribute("aria-expanded", String(open));
    if (open) {
        window.setTimeout(() => closeFiltersBtn?.focus(), 0);
    } else {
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
    availabilityBadge.className = "nearby-availability-badge";
    availabilityBadge.textContent = availabilityBadgeText;
    photo.append(categoryBadge, availabilityBadge);

    const content = document.createElement("div");
    content.className = "nearby-machinery-content";

    // Machinery name
    const title = document.createElement("h3");
    title.textContent = machine.name;

    // Rental price per day
    const price = document.createElement("div");
    price.className = "nearby-machinery-price";
    const priceAmount = document.createElement("strong");
    priceAmount.textContent = money(machine.price);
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

    content.append(title, price, facts);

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
    bookButton.textContent = tBtn("machinery.bookNow", "Book Now");
    bookButton.addEventListener("click", () => openBookingDialog(machine));

    actions.append(detailsButton, bookButton);
    content.append(actions);

    card.append(photo, content);
    return card;
}

function renderMachinery() {
    const villageTerm = villageFilterInput.value.trim().toLowerCase();
    const activeSchedule = selectedSchedule();
    const today = localDateString(new Date());

    const filtered = machinery.filter(machine => {
        const reasons = [];
        if (!matchesSearch(machine)) reasons.push("search");
        if (villageTerm && !String(machine.location || "").toLowerCase().includes(villageTerm)) reasons.push("pickup location");
        const machineCategory = categoryInfoFor(machine.type)?.key;
        if (!machineCategory) reasons.push("unknown category");
        if (machineCategory && category !== "all" && machineCategory !== category) reasons.push("category");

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
    }
    updateFilterSummary();

    if (!filtered.length && !errorElement.hidden) return;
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
    const content = document.createElement("div");
    content.className = "machinery-map-popup";
    const title = document.createElement("strong");
    title.textContent = machine.name;
    const type = document.createElement("span");
    type.textContent = machine.type;
    const price = document.createElement("span");
    price.textContent = `${money(machine.price)} / ${machine.price_unit || "day"}`;
    const distance = document.createElement("span");
    distance.textContent = `${distanceFromFarmer(machine).toFixed(1)} km from you`;
    const details = document.createElement("button");
    details.type = "button";
    details.className = "map-popup-details";
    details.textContent = "View details";
    details.addEventListener("click", () => openMachineDetailsModal(machine));
    content.append(title, type, price, distance, details);
    return content;
}

function renderMachineryMap(listings) {
    if (!map || !mapMarkers) return;
    mapMarkers.clearLayers();
    listings.forEach(machine => {
        const latitude = Number(machine.latitude);
        const longitude = Number(machine.longitude);
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;
        window.L.marker([latitude, longitude], {
            title: machine.name,
            icon: window.L.divIcon({
                className: "machinery-map-marker-shell",
                html: `<span class="machinery-map-marker" aria-hidden="true">${categoryInfoFor(machine.type).icon}</span>`,
                iconSize: [34, 38],
                iconAnchor: [17, 34]
            })
        }).bindPopup(popupContent(machine)).addTo(mapMarkers);
    });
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
    window.L.circle(center, {
        radius: 25000,
        color: "#d97706",
        weight: 2,
        fillColor: "#fbbf24",
        fillOpacity: 0.08
    }).addTo(map);
    farmerMarker = window.L.circleMarker(center, {
        radius: 8,
        color: "#fff",
        weight: 3,
        fillColor: "#087847",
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
        return { ok: false, message: `Booking date cannot be earlier than owner's start date (${availStartDate}).` };
    }
    if (availEndDate && endDate && endDate > availEndDate) {
        return { ok: false, message: `Booking date cannot be later than owner's end date (${availEndDate}).` };
    }
    if (availStartTime && startTime && startTime < availStartTime) {
        return { ok: false, message: `Start time cannot be earlier than owner's listed start time (${availStartTime}).` };
    }
    if (availEndTime && endTime && endTime > availEndTime) {
        return { ok: false, message: `End time cannot be later than owner's listed end time (${availEndTime}).` };
    }

    // Check overlap with accepted bookings
    const bookings = Array.isArray(machine.accepted_bookings) ? machine.accepted_bookings : [];
    for (const ab of bookings) {
        const abStart = String(ab.booking_date).slice(0, 10);
        const abEnd = String(ab.booking_end_date || ab.booking_date).slice(0, 10);
        const abStartT = String(ab.start_time).slice(0, 5);
        const abEndT = String(ab.end_time).slice(0, 5);

        // Date interval overlap: startDate <= abEnd && endDate >= abStart
        const dateOverlap = startDate <= abEnd && endDate >= abStart;
        if (dateOverlap) {
            const timeOverlap = !startTime || !endTime || (startTime < abEndT && endTime > abStartT);
            if (timeOverlap) {
                const rangeLabel = abStart === abEnd ? abStart : `${abStart} to ${abEnd}`;
                return {
                    ok: false,
                    message: `This machine is already BOOKED for ${rangeLabel} (${abStartT}–${abEndT}). Please choose other available dates.`
                };
            }
        }
    }
    return { ok: true };
}

function createSpecItem(label, value) {
    const item = document.createElement("div");
    item.className = "details-spec-item";
    const lbl = document.createElement("span");
    lbl.className = "details-spec-label";
    lbl.textContent = label;
    const val = document.createElement("strong");
    val.className = "details-spec-value";
    val.textContent = String(value);
    item.append(lbl, val);
    return item;
}

function getRelevantSpecifications(machine, specs) {
    const list = [];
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
        list.push({ label: "Condition", value: specs.condition });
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
        "dimensions", "condition", "supported_features"
    ]);

    Object.entries(specs).forEach(([key, val]) => {
        if (!knownKeys.has(key) && val != null && val !== "") {
            const formattedVal = Array.isArray(val) ? val.join(", ") : String(val);
            list.push({ label: specificationLabel(key), value: formattedVal });
        }
    });

    return list;
}

function openMachineDetailsModal(machine) {
    selectedMachine = machine;
    machineryDetailsBody.replaceChildren();

    // Large machinery image
    const photoWrap = createPhoto(machine, "details-machinery-photo");
    photoWrap.className = "details-machinery-photo-wrap";

    // Header: Category badge & Full machinery name
    const header = document.createElement("div");
    header.className = "details-header";
    
    const categoryInfo = categoryInfoFor(machine.type) || { icon: "🚜", title: machine.type || "Machinery" };
    const categoryBadge = document.createElement("span");
    categoryBadge.className = "details-category-badge";
    categoryBadge.textContent = `${categoryInfo.icon} ${machine.type}`;

    const title = document.createElement("h2");
    title.id = "detailsTitle";
    title.className = "details-title";
    title.textContent = machine.name;

    const brandModel = [machine.brand, machine.model].filter(Boolean).join(" · ");
    let subtitle = null;
    if (brandModel) {
        subtitle = document.createElement("p");
        subtitle.className = "details-subtitle";
        subtitle.textContent = brandModel;
    }

    const priceBox = document.createElement("div");
    priceBox.className = "details-price-tag";
    priceBox.innerHTML = `<span>Rental Rate:</span> <strong>${money(machine.price)}</strong> / ${machine.price_unit || "day"}`;

    header.append(categoryBadge, title);
    if (subtitle) header.append(subtitle);
    header.append(priceBox);

    // Description section (if available)
    let descSection = null;
    if (machine.description && machine.description.trim()) {
        descSection = document.createElement("div");
        descSection.className = "details-section";
        const descTitle = document.createElement("h4");
        descTitle.textContent = "Description";
        const descText = document.createElement("p");
        descText.className = "details-description-text";
        descText.textContent = machine.description.trim();
        descSection.append(descTitle, descText);
    }

    // Key Listing Information (Pickup, Distance, Availability)
    const keyInfoSection = document.createElement("div");
    keyInfoSection.className = "details-section";
    const keyInfoTitle = document.createElement("h4");
    keyInfoTitle.textContent = "Location & Availability";
    const keyInfoGrid = document.createElement("div");
    keyInfoGrid.className = "details-specs-grid";

    if (machine.location) {
        keyInfoGrid.append(createSpecItem("Pickup Location", machine.location));
    }
    const dist = distanceFromFarmer(machine);
    if (Number.isFinite(dist)) {
        keyInfoGrid.append(createSpecItem("Distance", `${dist.toFixed(1)} km from your confirmed location`));
    }
    const activeSchedule = selectedSchedule();
    const today = localDateString(new Date());
    const availEndDate = machine.availability_end_date ? String(machine.availability_end_date).slice(0, 10) : null;
    const availStartDate = machine.availability_start_date ? String(machine.availability_start_date).slice(0, 10) : null;
    let isAvail = machine.availability === true;
    if (availEndDate && availEndDate < today) isAvail = false;
    if (activeSchedule.booking_date) {
        if (availStartDate && activeSchedule.booking_date < availStartDate) isAvail = false;
        if (availEndDate && activeSchedule.booking_date > availEndDate) isAvail = false;
    }
    const availStatusLabel = isAvail
        ? (activeSchedule.booking_date ? (activeSchedule.start_time && activeSchedule.end_time ? "Available for selected time" : "Available for selected date") : "Available for rent")
        : (availEndDate && availEndDate < today ? "Availability period ended" : "Currently Unavailable");
    keyInfoGrid.append(createSpecItem("Availability", availStatusLabel));
    
    if (machine.availability_start_date || machine.availability_end_date) {
        const dates = [machine.availability_start_date, machine.availability_end_date].filter(Boolean).join(" to ");
        keyInfoGrid.append(createSpecItem("Listed Dates", dates));
    }
    if (machine.availability_start_time || machine.availability_end_time) {
        const hours = [machine.availability_start_time, machine.availability_end_time].filter(Boolean)
            .map(t => String(t).slice(0, 5)).join(" to ");
        keyInfoGrid.append(createSpecItem("Listed Hours", hours));
    }
    if (Array.isArray(machine.accepted_bookings) && machine.accepted_bookings.length > 0) {
        const bookedList = machine.accepted_bookings
            .map(b => `${String(b.booking_date).slice(0, 10)} (${String(b.start_time).slice(0, 5)}–${String(b.end_time).slice(0, 5)})`)
            .join(", ");
        keyInfoGrid.append(createSpecItem("Reserved Slots", bookedList));
    }
    keyInfoSection.append(keyInfoTitle, keyInfoGrid);

    // Specifications section
    const specs = specificationsFor(machine);
    const relevantSpecs = getRelevantSpecifications(machine, specs);
    
    let specsSection = null;
    if (relevantSpecs.length > 0) {
        specsSection = document.createElement("div");
        specsSection.className = "details-section";
        const specsTitle = document.createElement("h4");
        specsTitle.textContent = "Machinery Specifications";
        const specsGrid = document.createElement("div");
        specsGrid.className = "details-specs-grid";

        relevantSpecs.forEach(({ label, value }) => {
            specsGrid.append(createSpecItem(label, value));
        });
        specsSection.append(specsTitle, specsGrid);
    }

    machineryDetailsBody.append(photoWrap, header);
    if (descSection) machineryDetailsBody.append(descSection);
    machineryDetailsBody.append(keyInfoSection);
    if (specsSection) machineryDetailsBody.append(specsSection);

    detailsModal.showModal();
}

function openBookingDialog(machine) {
    selectedMachine = machine;
    dialogMachineDetails.replaceChildren();

    const summaryCard = document.createElement("div");
    summaryCard.className = "booking-dialog-summary";
    const categoryInfo = categoryInfoFor(machine.type) || { icon: "🚜", title: machine.type || "Machinery" };
    
    summaryCard.innerHTML = `
        <span class="booking-category-pill">${categoryInfo.icon} ${machine.type}</span>
        <h3 class="booking-machine-title">${machine.name}</h3>
        <div class="booking-rate-display"><strong>${money(machine.price)}</strong> / ${machine.price_unit || "day"}</div>
    `;
    dialogMachineDetails.append(summaryCard);

    const bookingDateInput = document.getElementById("bookingDate");
    const bookingEndDateInput = document.getElementById("bookingEndDate");
    const bookingStartTimeInput = document.getElementById("bookingStartTime");
    const bookingEndTimeInput = document.getElementById("bookingEndTime");
    const notice = document.getElementById("bookingAvailabilityNotice");
    const scheduleBox = document.getElementById("dialogAvailabilitySchedule");

    const availStartDate = machine.availability_start_date ? String(machine.availability_start_date).slice(0, 10) : null;
    const availEndDate = machine.availability_end_date ? String(machine.availability_end_date).slice(0, 10) : null;
    const availStartTime = machine.availability_start_time ? String(machine.availability_start_time).slice(0, 5) : null;
    const availEndTime = machine.availability_end_time ? String(machine.availability_end_time).slice(0, 5) : null;

    // Constrain dates
    const today = localDateString(new Date());
    const isExpired = Boolean(availEndDate && availEndDate < today);
    const minAllowedDate = availStartDate && availStartDate > today ? availStartDate : today;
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

    // Visual Availability Schedule
    if (scheduleBox) {
        scheduleBox.innerHTML = "";
        const schedTitle = document.createElement("div");
        schedTitle.className = "dialog-sched-title";
        schedTitle.innerHTML = `<strong>📅 Date Availability & Schedule:</strong>`;
        scheduleBox.append(schedTitle);

        const tagsContainer = document.createElement("div");
        tagsContainer.className = "dialog-sched-tags";

        if (Array.isArray(machine.remaining_available_ranges) && machine.remaining_available_ranges.length > 0) {
            for (const r of machine.remaining_available_ranges) {
                const badge = document.createElement("span");
                badge.className = "sched-badge is-available";
                const text = r.start === r.end ? r.start : `${r.start} to ${r.end}`;
                badge.innerHTML = `🟢 <strong>AVAILABLE:</strong> ${text}`;
                tagsContainer.append(badge);
            }
        } else if (machine.availability_start_date && machine.availability_end_date) {
            const badge = document.createElement("span");
            badge.className = "sched-badge is-available";
            badge.innerHTML = `🟢 <strong>AVAILABLE:</strong> ${machine.availability_start_date} to ${machine.availability_end_date}`;
            tagsContainer.append(badge);
        }

        const accepted = Array.isArray(machine.accepted_bookings) ? machine.accepted_bookings : [];
        for (const ab of accepted) {
            const abStart = String(ab.booking_date).slice(0, 10);
            const abEnd = String(ab.booking_end_date || ab.booking_date).slice(0, 10);
            const badge = document.createElement("span");
            badge.className = "sched-badge is-booked";
            const dateText = abStart === abEnd ? abStart : `${abStart} to ${abEnd}`;
            badge.innerHTML = `🔴 <strong>BOOKED:</strong> ${dateText}`;
            tagsContainer.append(badge);
        }
        scheduleBox.append(tagsContainer);
    }

    // Display availability notice
    if (notice) {
        const hasLimits = Boolean(availStartTime || availEndTime || availStartDate || availEndDate);
        notice.hidden = !hasLimits;
        if (hasLimits) {
            const timeDesc = (availStartTime && availEndTime)
                ? `Daily hours: ${availStartTime} to ${availEndTime}`
                : (availStartTime ? `Daily start: ${availStartTime}` : (availEndTime ? `Daily end: ${availEndTime}` : "No daily time limits"));
            const dateDesc = (availStartDate && availEndDate)
                ? ` · Dates: ${availStartDate} to ${availEndDate}`
                : (availStartDate ? ` · From date: ${availStartDate}` : (availEndDate ? ` · Until date: ${availEndDate}` : ""));
            notice.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path></svg> <span>Owner availability: <strong>${timeDesc}${dateDesc}</strong></span>`;
        }
    }

    // Default dates and times
    const currentSchedule = selectedSchedule();
    let initialDate = "";
    if (!isExpired) {
        initialDate = currentSchedule.booking_date;
        if (!initialDate || initialDate < minAllowedDate || (availEndDate && initialDate > availEndDate)) {
            initialDate = minAllowedDate;
        }
    }
    bookingDateInput.value = initialDate;
    if (bookingEndDateInput) {
        bookingEndDateInput.min = initialDate;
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

    // Attach real-time update listeners
    bookingDateInput.oninput = () => {
        if (bookingEndDateInput) {
            bookingEndDateInput.min = bookingDateInput.value;
            if (bookingEndDateInput.value < bookingDateInput.value) {
                bookingEndDateInput.value = bookingDateInput.value;
            }
        }
        updateBookingEstimate();
    };
    if (bookingEndDateInput) {
        bookingEndDateInput.oninput = updateBookingEstimate;
    }
    bookingStartTimeInput.oninput = updateBookingEstimate;
    bookingEndTimeInput.oninput = updateBookingEstimate;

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
        bookingMessage.textContent = `This machinery's availability ended on ${availEndDate} and is no longer available for booking.`;
        bookingMessage.className = "form-feedback error";
        bookingSubmit.disabled = true;
    } else {
        bookingSubmit.disabled = false;
        updateBookingEstimate();
    }
    dialog.showModal();
}

function updateBookingEstimate() {
    if (!selectedMachine) return;
    const startDate = document.getElementById("bookingDate").value;
    const endDateInput = document.getElementById("bookingEndDate");
    const endDate = (endDateInput && endDateInput.value) ? endDateInput.value : startDate;
    const start = document.getElementById("bookingStartTime").value;
    const end = document.getElementById("bookingEndTime").value;

    if (!startDate || !endDate || !start || !end || end <= start || endDate < startDate) {
        bookingEstimate.textContent = "Choose valid dates & times";
        bookingSummary.textContent = "Choose booking start/end dates and daily times.";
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
    const durationHours = ((endHour * 60 + endMinute) - (startHour * 60 + startMinute)) / 60;
    const days = Math.max(1, daysBetweenDates(startDate, endDate));
    const units = selectedMachine.price_unit === "hour"
        ? (durationHours * days)
        : days;
    const total = Number(selectedMachine.price) * units;

    const daysText = days > 1 ? ` (${days} days)` : "";
    const rangeText = startDate === endDate ? startDate : `${startDate} to ${endDate}`;
    bookingEstimate.textContent = `${money(total)} (estimate: ${units} ${selectedMachine.price_unit || "day"}${units === 1 ? "" : "s"}${daysText})`;
    bookingSummary.textContent = `${selectedMachine.name} · ${rangeText} · ${start}–${end} · ${money(selectedMachine.price)} per ${selectedMachine.price_unit || "day"}`;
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
    if (tankCapacityInput) tankCapacityInput.value = "";
    if (horsepowerRangeInput) horsepowerRangeInput.value = "";
    if (brandFilterInput) brandFilterInput.value = "";
    if (conditionFilterInput) conditionFilterInput.value = "";
    if (availabilityFilterInput) availabilityFilterInput.value = "any";
    radiusKm = DEFAULT_RADIUS_KM;
    radiusButtons.forEach(button => {
        const active = Number(button.dataset.radius) === radiusKm;
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
    });
    categoryCards.forEach(button => {
        button.classList.remove("active");
        button.setAttribute("aria-pressed", "false");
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
    if (loadingIndicator) loadingIndicator.hidden = false;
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
        const data = await AgriMachApi.request(`/machinery?${params}`, {
            headers: apiHeaders(),
            signal
        });
        if (!Array.isArray(data)) throw new Error("The machinery service returned an invalid response.");
        machinery = data;
        renderMachinery();
    } catch (error) {
        if (error.name === "AbortError" || signal.aborted) {
            return;
        }
        console.error("Nearby machinery request failed:", error);
        machinery = [];
        machineryContainer.replaceChildren();
        setError(error instanceof Error ? error.message : "Nearby machinery could not be loaded.");
        resultsSummary.textContent = "Listings could not be loaded.";
        renderMachineryMap([]);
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

async function loadFarmerBookings() {
    try {
        const data = await AgriMachApi.request("/bookings/farmer", { headers: apiHeaders() });
        bookingContainer.replaceChildren();
        if (!Array.isArray(data) || !data.length) {
            const empty = document.createElement("p");
            empty.className = "farmer-booking-empty";
            empty.textContent = "You have not sent any machinery booking requests yet.";
            bookingContainer.append(empty);
            return;
        }
        data.slice(0, 10).forEach(booking => {
            const item = document.createElement("article");
            item.className = "farmer-booking-item";
            item.dataset.bookingId = booking.id;

            const summary = document.createElement("div");
            summary.className = "farmer-booking-summary";

            const name = document.createElement("strong");
            name.className = "farmer-booking-name";
            name.textContent = booking.machinery_name || "Machinery";

            const time = document.createElement("span");
            time.className = "farmer-booking-time";
            const dateStr = readableBookingDate(booking.booking_date);
            const startStr = String(booking.start_time || "").slice(0, 5);
            const endStr = String(booking.end_time || "").slice(0, 5);
            time.textContent = `📅 ${dateStr} · 🕒 ${startStr}–${endStr}`;

            const rateInfo = document.createElement("span");
            rateInfo.className = "farmer-booking-rate";
            const rentalRate = booking.rental_rate != null ? money(booking.rental_rate) : (booking.price != null ? money(booking.price) : null);
            const rentalUnit = booking.rental_unit || booking.price_unit || "day";
            if (rentalRate) {
                const tRate = window.AgriMachI18n ? AgriMachI18n.t("addMachinery.rate", "Rental rate") : "Rental rate";
    rateInfo.textContent = `${tRate}: ${rentalRate} / ${rentalUnit}`;
                summary.append(name, time, rateInfo);
            } else {
                summary.append(name, time);
            }

            const badge = statusBadgeInfo(booking.status);
            const statusBadge = document.createElement("span");
            statusBadge.className = `farmer-booking-status ${badge.className}`;
            statusBadge.textContent = badge.text;

            const amount = document.createElement("span");
            amount.className = "farmer-booking-total";
            const tEst = window.AgriMachI18n ? AgriMachI18n.t("farmerDashboard.estRentalTotal", "estimated total") : "estimated total";
    amount.textContent = `${money(booking.estimated_total)} ${tEst}`;

            item.append(summary, statusBadge, amount);

            // Display owner phone number ONLY after booking acceptance
            if (booking.status === "accepted" && booking.owner_phone) {
                const ownerContact = document.createElement("div");
                ownerContact.className = "farmer-booking-contact-card";
                ownerContact.innerHTML = `
                    <span class="booking-contact-label">Owner Contact:</span>
                    <a href="tel:${String(booking.owner_phone).replace(/[^\d+]/g, '')}" class="booking-owner-phone-link">
                        📞 <strong>${booking.owner_phone}</strong>
                    </a>
                `;
                item.append(ownerContact);
            }

            const cancellationDeadline = Date.parse(booking.cancellation_deadline);
            if (["pending", "accepted"].includes(booking.status)) {
                const remaining = cancellationDeadline - Date.now();
                const countdown = document.createElement("span");
                countdown.className = "cancellation-countdown";
                countdown.textContent = booking.cancellation_allowed && remaining > 0
                    ? `${formatRemaining(remaining)} left to cancel`
                    : "Cancellation period expired";
                item.append(countdown);
                const cancelButton = document.createElement("button");
                cancelButton.type = "button";
                cancelButton.className = "booking-cancel-button";
                cancelButton.textContent = window.AgriMachI18n ? AgriMachI18n.t("myBookings.cancelRequest", "Cancel booking") : "Cancel booking";
                cancelButton.disabled = booking.cancellation_allowed !== true || remaining <= 0;
                cancelButton.addEventListener("click", () => updateBookingStatus(booking.id, "cancelled"));
                item.append(cancelButton);
            }
            bookingContainer.append(item);
        });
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
    const bookingDate = document.getElementById("bookingDate").value;
    const bookingEndDateInput = document.getElementById("bookingEndDate");
    const bookingEndDate = (bookingEndDateInput && bookingEndDateInput.value) ? bookingEndDateInput.value : bookingDate;
    const startTime = document.getElementById("bookingStartTime").value;
    const endTime = document.getElementById("bookingEndTime").value;

    const schedule = {
        booking_date: bookingDate,
        booking_end_date: bookingEndDate,
        start_time: startTime,
        end_time: endTime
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
        bookingMessage.textContent = `${result.message} Server-calculated estimate: ${money(result.booking.estimated_total)}.`;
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
        bookingMessage.textContent = error instanceof Error ? error.message : "Booking failed. Your request was not saved.";
        bookingMessage.className = "form-feedback error";
        bookingSubmit.disabled = false;
        bookingSubmit.textContent = "Confirm Booking";
    }
});

document.getElementById("closeMachineryDialog").addEventListener("click", () => dialog.close());

if (closeMachineryDetailsModal) {
    closeMachineryDetailsModal.addEventListener("click", () => detailsModal.close());
}
if (closeDetailsButton) {
    closeDetailsButton.addEventListener("click", () => detailsModal.close());
}
if (detailsBookNowButton) {
    detailsBookNowButton.addEventListener("click", () => {
        detailsModal.close();
        if (selectedMachine) {
            openBookingDialog(selectedMachine);
        }
    });
}
if (detailsModal) {
    detailsModal.addEventListener("click", event => {
        if (event.target === detailsModal) detailsModal.close();
    });
}
dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
});
["bookingDate", "bookingStartTime", "bookingEndTime"].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
        el.addEventListener("input", updateBookingEstimate);
        el.addEventListener("change", updateBookingEstimate);
    }
});

radiusButtons.forEach(button => {
    button.addEventListener("click", () => {
        radiusKm = Number(button.dataset.radius);
        radiusButtons.forEach(candidate => {
            const active = candidate === button;
            candidate.classList.toggle("active", active);
            candidate.setAttribute("aria-pressed", String(active));
        });
        updateFilterSummary();
    });
});

categoryCards.forEach(button => {
    button.addEventListener("click", () => {
        category = button.dataset.category;
        categoryCards.forEach(candidate => {
            const selected = candidate === button;
            candidate.classList.toggle("active", selected);
            candidate.setAttribute("aria-pressed", String(selected));
        });
        showAllCategoriesButton.setAttribute("aria-pressed", "false");
        updateSpecificationFilterVisibility();
        updateFilterSummary();
    });
});

showAllCategoriesButton.addEventListener("click", () => {
    category = "all";
    categoryCards.forEach(candidate => {
        candidate.classList.remove("active");
        candidate.setAttribute("aria-pressed", "false");
    });
    showAllCategoriesButton.setAttribute("aria-pressed", "true");
    updateSpecificationFilterVisibility();
    updateFilterSummary();
});

if (clearKeywordSearch && searchInput) {
    clearKeywordSearch.hidden = !searchInput.value;
    searchInput.addEventListener("input", () => {
        clearKeywordSearch.hidden = !searchInput.value;
        clearTimeout(searchTimer);
        searchTerm = searchInput.value.trim();
        searchTimer = window.setTimeout(updateFilterSummary, 180);
    });
    clearKeywordSearch.addEventListener("click", () => {
        searchInput.value = "";
        searchTerm = "";
        clearKeywordSearch.hidden = true;
        updateFilterSummary();
    });
} else if (searchInput) {
    searchInput.addEventListener("input", () => {
        clearTimeout(searchTimer);
        searchTerm = searchInput.value.trim();
        searchTimer = window.setTimeout(updateFilterSummary, 180);
    });
}

villageFilterInput.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = window.setTimeout(updateFilterSummary, 180);
});

if (brandFilterInput) {
    brandFilterInput.addEventListener("input", () => {
        clearTimeout(searchTimer);
        searchTimer = window.setTimeout(updateFilterSummary, 180);
    });
}
if (conditionFilterInput) {
    conditionFilterInput.addEventListener("change", updateFilterSummary);
}

[minPriceInput, maxPriceInput, tankCapacityInput, horsepowerRangeInput, dateInput, startInput, endInput, availabilityFilterInput].forEach(input => {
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
        if (preferences.radius && [5, 10, 25].includes(Number(preferences.radius))) {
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
    openFiltersBtn.addEventListener("click", () => setFiltersOpen(true));
}
if (closeFiltersBtn) {
    closeFiltersBtn.addEventListener("click", () => setFiltersOpen(false));
}
document.addEventListener("keydown", event => {
    if (event.key === "Escape" && machineryFilters?.classList.contains("is-open")) {
        setFiltersOpen(false);
    }
});

document.getElementById("showListView").addEventListener("click", () => setResultView("list"));
document.getElementById("showMapView").addEventListener("click", () => setResultView("map"));

// Real-time synchronization across tabs, windows, and visibility changes
if (typeof BroadcastChannel !== "undefined") {
    try {
        const channel = new BroadcastChannel("agri_mech_bookings");
        channel.onmessage = () => {
            loadFarmerBookings();
            loadMachinery();
        };
    } catch (e) {
        console.debug("BroadcastChannel not available:", e);
    }
}

window.addEventListener("storage", (event) => {
    if (event.key === "agri_mech_booking_sync") {
        loadFarmerBookings();
        loadMachinery();
    }
});

document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
        loadFarmerBookings();
        loadMachinery();
    }
});

window.addEventListener("focus", () => {
    loadFarmerBookings();
    loadMachinery();
});

const refreshFarmerBookingsBtn = document.getElementById("refreshFarmerBookingsBtn");
if (refreshFarmerBookingsBtn) {
    refreshFarmerBookingsBtn.addEventListener("click", async () => {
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
    if (!token || !signedInUser) {
        window.location.replace("login.html");
        return;
    }
    if (signedInUser.role === "owner") {
        window.location.replace("owner-dashboard.html");
        return;
    }
    if (signedInUser.role !== "farmer") {
        window.location.replace("login.html");
        return;
    }
    const latitude = Number(signedInUser.selected_latitude ?? signedInUser.farm_latitude);
    const longitude = Number(signedInUser.selected_longitude ?? signedInUser.farm_longitude);
    if (
        !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
        !Number.isFinite(longitude) || longitude < -180 || longitude > 180
    ) {
        window.location.replace("select-role-location.html");
        return;
    }
    farmerCoordinates = { latitude, longitude };
    farmerLocationName.textContent =
        signedInUser.selected_location ||
        signedInUser.farm_location ||
        `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
    dateInput.min = localDateString(new Date());
    dateInput.value = "";
    document.getElementById("bookingDate").min = dateInput.min;
    initializeMap();
    await loadMachinery();
    await loadFarmerBookings();
    // Fast 4-second polling interval while dashboard is active
    refreshTimer = window.setInterval(() => {
        if (!document.hidden) {
            loadFarmerBookings();
            loadMachinery();
        }
    }, 4000);
}

window.addEventListener("beforeunload", () => clearInterval(refreshTimer));
initializeFarmerDashboard();


// Re-render when language changes
window.addEventListener("languageChanged", () => {
    renderMachinery();
    loadFarmerBookings();
});
