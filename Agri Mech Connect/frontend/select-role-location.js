/**
 * AgriMachConnect - Farmer Set Location Controller
 * Exclusively for Farmers to set and confirm their farming location within 25 km of Sullia.
 * Supports English, Kannada, and Hindi with real-time translation and Leaflet map integration.
 */

(function () {
    "use strict";

    const DEFAULT_CENTER = { latitude: 12.561, longitude: 75.387 };
    const DEFAULT_RADIUS_KM = 25;
    const PHOTON_API_URL = "https://photon.komoot.io/api/";
    const PHOTON_REVERSE_URL = "https://photon.komoot.io/reverse";
    const GOOGLE_MAPS_API_KEY = window.AGRIMACHCONNECT_MAP_CONFIG?.googleMapsApiKey?.trim() || "";

    // DOM Elements
    const form = document.getElementById("roleLocationForm");
    const message = document.getElementById("roleLocationMessage");
    const submitButton = document.getElementById("confirmRoleLocation");
    const btnSpinner = submitButton?.querySelector(".btn-spinner");
    const btnTextContent = submitButton?.querySelector(".btn-text-content");
    const mapElement = document.getElementById("locationMap");
    const mapProvider = document.getElementById("mapProvider");
    const searchInput = document.getElementById("locationSearch");
    const clearSearchBtn = document.getElementById("clearLocationSearch");
    const resultsContainer = document.getElementById("locationSearchResults");
    const currentLocationButton = document.getElementById("useCurrentLocation");
    const recenterMapBtn = document.getElementById("recenterMapBtn");

    // Selected location card elements
    const selectedLocationName = document.getElementById("selectedLocationName");
    const selectedVillage = document.getElementById("selectedVillage");
    const selectedTalukDistrict = document.getElementById("selectedTalukDistrict");
    const selectedStateCountry = document.getElementById("selectedStateCountry");
    const selectedDistanceKm = document.getElementById("selectedDistanceKm");
    const radiusStatusBadge = document.getElementById("radiusStatusBadge");
    const radiusStatusBadgeText = document.getElementById("radiusStatusBadgeText");
    const radiusStatus = document.getElementById("radiusStatus");
    const latitudeOutput = document.getElementById("selectedLatitude");
    const longitudeOutput = document.getElementById("selectedLongitude");
    const mapAttribution = document.getElementById("mapAttribution");
    const mapMessage = document.getElementById("mapMessage");
    const logoutLink = document.getElementById("logoutLink");

    // Success Modal elements
    const successModal = document.getElementById("locationSuccessModal");
    const modalSummaryVillage = document.getElementById("modalSummaryVillage");
    const modalSummaryDistance = document.getElementById("modalSummaryDistance");
    const modalSummaryCoords = document.getElementById("modalSummaryCoords");
    const continueToDashboardBtn = document.getElementById("continueToDashboardBtn");

    // State Variables
    let currentUser = null;
    let selectedRole = "farmer";
    let selectedLocation = "Sullia, Dakshina Kannada, Karnataka, India";
    let locationParts = {
        village: "Sullia",
        talukDistrict: "Sullia, Dakshina Kannada",
        stateCountry: "Karnataka, India"
    };
    let selectedCoordinates = { ...DEFAULT_CENTER };
    let mapCenter = { ...DEFAULT_CENTER };
    let radiusKm = DEFAULT_RADIUS_KM;
    let activeMap = null;
    let mapMarker = null;
    let radiusCircle = null;
    let activeProvider = "";
    let mapResizeObserver = null;
    let leafletFallbackPromise = null;
    let searchTimer = null;
    let reverseTimer = null;
    let mapTileErrorTimer = null;
    let lastPhotonRequestAt = 0;
    let searchRequestId = 0;
    let reverseRequestId = 0;
    let inFlightReversePromise = null;
    let isSavingLocation = false;
    let highlightedResultIndex = -1;
    let currentSearchItems = [];
    let photonQueue = Promise.resolve();

    /**
     * Internationalization helper
     */
    function t(key, fallback = "", params = {}) {
        if (window.AgriMachI18n && typeof window.AgriMachI18n.t === "function") {
            return window.AgriMachI18n.t(key, fallback, params);
        }
        return fallback || key;
    }

    /**
     * Great-circle distance between two coordinates in kilometers (Haversine formula)
     */
    function distanceKm(first, second) {
        const radians = degrees => degrees * Math.PI / 180;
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

    function showMessage(text, variant = "error") {
        if (!message) return;
        const cleanText = typeof text === "string" ? text.trim() : "";
        message.textContent = cleanText;
        if (!cleanText) {
            message.className = "form-feedback role-location-feedback";
            return;
        }
        const resolvedVariant = variant === false ? "success" : variant === true ? "error" : variant;
        message.className = `form-feedback role-location-feedback ${resolvedVariant}`;
    }

    function clearMessage() {
        showMessage("", "");
    }

    function cleanAdminText(value) {
        return typeof value === "string"
            ? value.replace(/\s+(taluk|taluka|tahsil|tehsil|district)$/i, "").trim()
            : "";
    }

    function validCoordinates(latitude, longitude) {
        return Number.isFinite(latitude) &&
            Number.isFinite(longitude) &&
            latitude >= -90 &&
            latitude <= 90 &&
            longitude >= -180 &&
            longitude <= 180;
    }

    /**
     * Parse structured components from Nominatim/Photon properties or formatted address string
     */
    function parseAddressComponents(rawAddress, properties = null) {
        if (properties && typeof properties === "object") {
            const addr = properties.address && typeof properties.address === "object"
                ? properties.address
                : properties;
            const villageName = (
                addr.village ||
                addr.hamlet ||
                addr.village_district ||
                addr.suburb ||
                addr.neighbourhood ||
                addr.locality ||
                addr.town ||
                addr.name ||
                properties.name ||
                addr.city ||
                ""
            ).trim();
            const taluk = cleanAdminText(addr.taluk || addr.county || addr.subdistrict || addr.municipality || "");
            const district = cleanAdminText(addr.state_district || addr.district || (addr.city && addr.city !== villageName ? addr.city : "") || "");
            const talukDistrictList = [taluk, district]
                .filter(Boolean)
                .filter((v, i, a) => a.findIndex(item => item.toLowerCase() === v.toLowerCase()) === i);
            const talukDistrictStr = talukDistrictList.length
                ? talukDistrictList.join(", ")
                : (rawAddress ? parseAddressComponents(rawAddress, null).talukDistrict : "Dakshina Kannada");
            const state = addr.state || "Karnataka";
            const country = addr.country || "India";

            return {
                village: villageName || (rawAddress ? rawAddress.split(",")[0].trim() : "Sullia"),
                talukDistrict: talukDistrictStr,
                stateCountry: [state, country].filter(Boolean).join(", ")
            };
        }

        const segments = (rawAddress || "")
            .split(",")
            .map(s => s.trim())
            .filter(part => part && !/^\d{5,6}$/.test(part));

        if (!segments.length) {
            return {
                village: "Sullia",
                talukDistrict: "Sullia, Dakshina Kannada",
                stateCountry: "Karnataka, India"
            };
        }

        const village = segments[0] || "Sullia";
        if (segments.length <= 2) {
            return {
                village,
                talukDistrict: segments[1] || "Dakshina Kannada",
                stateCountry: "Karnataka, India"
            };
        }
        if (segments.length === 3) {
            return {
                village,
                talukDistrict: segments[1],
                stateCountry: `${segments[2]}, India`
            };
        }

        const country = segments[segments.length - 1];
        const state = segments[segments.length - 2];
        const midSegments = segments
            .slice(1, segments.length - 2)
            .map(cleanAdminText)
            .filter(Boolean)
            .filter((v, i, a) => a.findIndex(item => item.toLowerCase() === v.toLowerCase()) === i);

        return {
            village,
            talukDistrict: midSegments.slice(-2).join(", ") || "Dakshina Kannada",
            stateCountry: `${state}, ${country}`
        };
    }

    function locationPartsFromGeo(geo) {
        const fallback = parseAddressComponents(geo?.displayName || "");
        const taluk = cleanAdminText(geo?.taluk || "");
        const district = cleanAdminText(geo?.district || "");
        const talukDistrictList = [taluk, district]
            .filter(Boolean)
            .filter((v, i, a) => a.findIndex(item => item.toLowerCase() === v.toLowerCase()) === i);
        const stateCountryList = [geo?.state, geo?.country].filter(Boolean);
        return {
            village: geo?.village || fallback.village,
            talukDistrict: talukDistrictList.join(", ") || fallback.talukDistrict,
            stateCountry: stateCountryList.join(", ") || fallback.stateCountry
        };
    }

    function applyRoleBadgeForUser(role) {
        const titleEl = document.getElementById("roleBadgeTitle");
        const descEl = document.getElementById("roleBadgeDescription");
        const iconEl = document.querySelector?.(".farmer-account-badge-card .badge-icon-box");
        if (role === "owner") {
            if (iconEl) iconEl.textContent = "🚜";
            if (titleEl) titleEl.textContent = t("location.ownerAccount", "Machinery Owner Account");
            if (descEl) descEl.textContent = t("location.ownerBadgeDesc", "Your Machinery Owner role is permanent. Confirm your base service location within 25 km of Sullia.");
        } else {
            if (iconEl) iconEl.textContent = "🌾";
            if (titleEl) titleEl.textContent = t("location.farmerAccount", "Farmer Account");
            if (descEl) descEl.textContent = t("location.farmerBadgeDesc", "Your Farmer role is permanent and cannot be modified.");
        }
    }

    function savedLocationFromUser(user) {
        const latitudeValue = user.selected_latitude ?? user.farm_latitude;
        const longitudeValue = user.selected_longitude ?? user.farm_longitude;
        if (latitudeValue == null || longitudeValue == null) return;

        const latitude = Number(latitudeValue);
        const longitude = Number(longitudeValue);
        if (validCoordinates(latitude, longitude)) {
            selectedCoordinates = { latitude, longitude };
            selectedLocation = user.selected_location || user.farm_location || selectedLocation;
            locationParts = parseAddressComponents(selectedLocation);
        }
    }

    function updateOsmMapLocation() {
        if (activeProvider !== "osm" || !activeMap) return;
        radiusCircle?.setLatLng([mapCenter.latitude, mapCenter.longitude]);
        radiusCircle?.setRadius(radiusKm * 1000);
        mapMarker?.setLatLng([selectedCoordinates.latitude, selectedCoordinates.longitude]);
        activeMap.setView([selectedCoordinates.latitude, selectedCoordinates.longitude], 12);
        invalidateOsmMap();
    }

    /**
     * Render the selected location card, status badges, distance, and submit button state
     */
    function renderSelection(options = {}) {
        const { syncWarning = true } = options;
        if (selectedLocationName) selectedLocationName.textContent = selectedLocation;
        if (selectedVillage) selectedVillage.textContent = locationParts.village || "Sullia";
        if (selectedTalukDistrict) selectedTalukDistrict.textContent = locationParts.talukDistrict || "Dakshina Kannada";
        if (selectedStateCountry) selectedStateCountry.textContent = locationParts.stateCountry || "Karnataka, India";

        if (latitudeOutput) latitudeOutput.textContent = selectedCoordinates.latitude.toFixed(6);
        if (longitudeOutput) longitudeOutput.textContent = selectedCoordinates.longitude.toFixed(6);

        const hasValidLocation = typeof selectedLocation === "string" &&
            selectedLocation.trim().length > 0 &&
            validCoordinates(selectedCoordinates.latitude, selectedCoordinates.longitude);

        const distance = hasValidLocation
            ? distanceKm(mapCenter, selectedCoordinates)
            : Number.POSITIVE_INFINITY;
        const insideRadius = hasValidLocation && distance <= radiusKm;

        if (selectedDistanceKm) {
            selectedDistanceKm.textContent = Number.isFinite(distance) ? `${distance.toFixed(1)} km` : "—";
        }

        // Update radius status badge (Green inside vs Red outside)
        if (radiusStatusBadge) {
            radiusStatusBadge.className = `radius-status-badge ${insideRadius ? "inside" : "outside"}`;
            const iconEl = radiusStatusBadge.querySelector(".status-badge-icon");
            if (iconEl) iconEl.textContent = insideRadius ? "✓" : "⚠";
        }
        if (radiusStatusBadgeText) {
            radiusStatusBadgeText.textContent = insideRadius
                ? t("location.insideServiceArea", "Within 25 km Sullia service area")
                : t("location.outsideServiceArea", "Outside 25 km Sullia service area");
        }

        // Detailed distance status line
        if (radiusStatus) {
            radiusStatus.textContent = insideRadius
                ? t("location.withinDistance", `${distance.toFixed(1)} km from Sullia · within the 25 km area`, { distance: distance.toFixed(1) })
                : hasValidLocation
                    ? t("location.outsideDistance", `${distance.toFixed(1)} km from Sullia · outside the 25 km area`, { distance: distance.toFixed(1) })
                    : t("location.selectValidPrompt", "Select a valid location within the service area.");
            radiusStatus.classList.toggle("radius-status-outside", !insideRadius);
        }

        // Disable Save & Continue if outside service area or coordinates invalid
        if (submitButton) {
            submitButton.disabled = isSavingLocation || !insideRadius;
        }

        // Surface clear out-of-radius warning banner when outside 25 km and clear stale warning when valid
        if (syncWarning && !isSavingLocation) {
            if (hasValidLocation && !insideRadius) {
                showMessage(
                    t(
                        "location.errorOutsideRadiusDetailed",
                        `${locationParts.village || "Selected location"} is ${distance.toFixed(1)} km from Sullia (outside the ${radiusKm} km service area). Choose a village or move the pin within ${radiusKm} km of Sullia to enable Save & Continue.`
                    ),
                    "warning"
                );
            } else if (insideRadius && message?.className?.includes("warning")) {
                clearMessage();
            }
        }

        // Toggle clear search button visibility
        if (clearSearchBtn && searchInput) {
            clearSearchBtn.hidden = searchInput.value.trim().length === 0;
        }
    }

    function updateMarker(latitude, longitude) {
        if (activeProvider === "osm" && mapMarker) {
            mapMarker.setLatLng([latitude, longitude]);
        } else if (activeProvider === "google" && mapMarker) {
            mapMarker.setPosition({ lat: latitude, lng: longitude });
        }
    }

    function selectCoordinates(latitude, longitude, label, reverseGeocode = false, zoom, properties = null, options = {}) {
        const { panOnly = false, clearOldFeedback = true } = options;
        if (!validCoordinates(latitude, longitude)) {
            showMessage(t("location.errorInvalidLocation", "The selected map location has invalid coordinates. Choose another location."), "error");
            return;
        }
        selectedCoordinates = { latitude, longitude };
        if (clearOldFeedback) {
            clearMessage();
        }
        if (reverseGeocode) {
            selectedLocation = t("location.lookingUpAddress", `Pinned location (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`);
            locationParts = {
                village: t("location.lookingUpVillage", "Looking up village…"),
                talukDistrict: t("location.lookingUpDistrict", "Updating Taluk & District…"),
                stateCountry: "Karnataka, India"
            };
        } else if (label) {
            selectedLocation = label;
            locationParts = parseAddressComponents(label, properties);
        }
        updateMarker(latitude, longitude);
        renderSelection();

        if (activeProvider === "osm" && activeMap) {
            if (panOnly && typeof activeMap.panTo === "function") {
                activeMap.panTo([latitude, longitude]);
            } else {
                activeMap.setView([latitude, longitude], zoom ?? activeMap.getZoom());
            }
        } else if (activeProvider === "google" && activeMap) {
            activeMap.setCenter({ lat: latitude, lng: longitude });
            if (zoom != null && !panOnly) activeMap.setZoom(zoom);
        }
        if (reverseGeocode) {
            scheduleReverseGeocode(latitude, longitude);
        }
    }

    function invalidateOsmMap() {
        if (activeProvider === "osm" && typeof activeMap?.invalidateSize === "function") {
            activeMap.invalidateSize({ pan: false });
        }
    }

    function loadLeafletFallback() {
        if (window.L) return Promise.resolve();
        if (!leafletFallbackPromise) {
            leafletFallbackPromise = new Promise((resolve, reject) => {
                const script = document.createElement("script");
                script.src = "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js";
                script.onload = () => {
                    if (window.L) {
                        resolve();
                    } else {
                        leafletFallbackPromise = null;
                        reject(new Error("The Leaflet map library did not initialize."));
                    }
                };
                script.onerror = () => {
                    leafletFallbackPromise = null;
                    reject(new Error("Leaflet could not load from either configured CDN."));
                };
                document.head.append(script);
            });
        }
        return leafletFallbackPromise;
    }

    function initializeOsmMap() {
        if (!window.L) {
            loadLeafletFallback()
                .then(initializeOsmMap)
                .catch(error => {
                    console.error("Leaflet could not be loaded:", error);
                    showMessage("The map library could not load. Check your internet connection and reload this page.");
                });
            return;
        }
        if (activeMap && activeProvider === "osm") return;
        if (activeProvider === "osm" && activeMap) activeMap.remove();
        mapElement.replaceChildren();

        const center = [mapCenter.latitude, mapCenter.longitude];
        activeMap = window.L.map(mapElement, {
            zoomControl: true,
            scrollWheelZoom: true
        }).setView(
            [selectedCoordinates.latitude, selectedCoordinates.longitude],
            12
        );

        const tileLayer = window.L.tileLayer("https://tile.openstreetmap.de/{z}/{x}/{y}.png", {
            maxZoom: 19,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> · Tiles by OpenStreetMap.de / OpenStreetMap'
        }).addTo(activeMap);

        let loadedTiles = 0;
        const tileErrors = new Set();
        let triedFallbackTiles = false;

        tileLayer.on("loading", () => {
            loadedTiles = 0;
            tileErrors.clear();
            clearTimeout(mapTileErrorTimer);
            mapMessage.hidden = true;
        });

        tileLayer.on("tileload", event => {
            loadedTiles += 1;
            tileErrors.delete(event.coords.x + ":" + event.coords.y + ":" + event.coords.z);
            clearTimeout(mapTileErrorTimer);
            mapMessage.hidden = true;
        });

        tileLayer.on("tileerror", event => {
            tileErrors.add(event.coords.x + ":" + event.coords.y + ":" + event.coords.z);
            clearTimeout(mapTileErrorTimer);
            mapTileErrorTimer = window.setTimeout(() => {
                if (loadedTiles === 0 && tileErrors.size > 0) {
                    if (!triedFallbackTiles) {
                        triedFallbackTiles = true;
                        mapMessage.textContent = "OpenStreetMap.de tiles are unavailable; switching to default OpenStreetMap service…";
                        mapMessage.hidden = false;
                        tileLayer.setUrl("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png");
                    } else {
                        mapMessage.textContent = "Map tiles could not load. Check your internet connection; you can still search for a village.";
                        mapMessage.hidden = false;
                    }
                }
            }, 1400);
        });

        // 25 km Service Area Circle (gold/amber styling)
        radiusCircle = window.L.circle(center, {
            radius: radiusKm * 1000,
            color: "#d97706",
            weight: 2.5,
            dashArray: "6, 6",
            fillColor: "#fbbf24",
            fillOpacity: 0.12
        }).addTo(activeMap);

        // Custom draggable pin icon
        const markerIcon = window.L.divIcon({
            className: "location-marker-shell",
            html: '<span class="location-marker-pin" aria-hidden="true"></span>',
            iconSize: [34, 44],
            iconAnchor: [17, 42]
        });

        mapMarker = window.L.marker(
            [selectedCoordinates.latitude, selectedCoordinates.longitude],
            { draggable: true, icon: markerIcon, title: "Farming Location" }
        ).addTo(activeMap);

        // Click to place marker
        activeMap.on("click", event => {
            selectCoordinates(event.latlng.lat, event.latlng.lng, "", true, undefined, null, { panOnly: true });
        });

        // Update coordinates & radius live while dragging marker
        mapMarker.on("drag", event => {
            const point = event.target.getLatLng();
            if (validCoordinates(point.lat, point.lng)) {
                selectedCoordinates = { latitude: point.lat, longitude: point.lng };
                renderSelection();
            }
        });

        // Drag to place marker and resolve village/taluk/district
        mapMarker.on("dragend", event => {
            const point = event.target.getLatLng();
            selectCoordinates(point.lat, point.lng, "", true, undefined, null, { panOnly: true });
        });

        activeProvider = "osm";
        if (mapAttribution) {
            mapAttribution.innerHTML = 'Map data &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>. Search by <a href="https://photon.komoot.io/" target="_blank" rel="noreferrer">Photon</a>.';
        }

        mapResizeObserver?.disconnect();
        if ("ResizeObserver" in window) {
            mapResizeObserver = new ResizeObserver(invalidateOsmMap);
            mapResizeObserver.observe(mapElement);
        }
        requestAnimationFrame(invalidateOsmMap);
        window.setTimeout(invalidateOsmMap, 250);
        renderSelection();
    }

    function loadGoogleMaps() {
        if (window.google?.maps) return Promise.resolve();
        return new Promise((resolve, reject) => {
            const script = document.createElement("script");
            window.initAgriMachGoogleMap = resolve;
            window.gm_authFailure = () => reject(new Error("Google Maps rejected the configured key."));
            script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(GOOGLE_MAPS_API_KEY)}&callback=initAgriMachGoogleMap`;
            script.async = true;
            script.onerror = () => reject(new Error("Google Maps could not be loaded."));
            document.head.append(script);
        });
    }

    async function initializeGoogleMap() {
        if (!GOOGLE_MAPS_API_KEY) {
            throw new Error("Add a browser-restricted Google Maps JavaScript API key to frontend/map-config.js to enable Google Maps.");
        }
        await loadGoogleMaps();
        if (activeProvider === "osm" && activeMap) activeMap.remove();
        mapElement.replaceChildren();

        const center = { lat: mapCenter.latitude, lng: mapCenter.longitude };
        activeMap = new window.google.maps.Map(mapElement, {
            center: { lat: selectedCoordinates.latitude, lng: selectedCoordinates.longitude },
            zoom: 12,
            mapTypeControl: false,
            streetViewControl: false
        });

        radiusCircle = new window.google.maps.Circle({
            map: activeMap,
            center,
            radius: radiusKm * 1000,
            strokeColor: "#d97706",
            strokeOpacity: 0.9,
            strokeWeight: 2,
            fillColor: "#fbbf24",
            fillOpacity: 0.12
        });

        mapMarker = new window.google.maps.Marker({
            map: activeMap,
            position: { lat: selectedCoordinates.latitude, lng: selectedCoordinates.longitude },
            draggable: true
        });

        activeMap.addListener("click", event => {
            selectCoordinates(event.latLng.lat(), event.latLng.lng(), "", true, undefined, null, { panOnly: true });
        });

        mapMarker.addListener("dragend", event => {
            selectCoordinates(event.latLng.lat(), event.latLng.lng(), "", true, undefined, null, { panOnly: true });
        });

        activeProvider = "google";
        if (mapAttribution) {
            mapAttribution.textContent = "Map © Google Maps. Location search by Photon.";
        }
    }

    async function changeMapProvider() {
        try {
            if (mapProvider.value === "google") {
                await initializeGoogleMap();
            } else {
                initializeOsmMap();
            }
            renderSelection();
        } catch (error) {
            mapProvider.value = "osm";
            initializeOsmMap();
            showMessage(`${error.message} OpenStreetMap is still available.`);
        }
    }

    function photonRequest(url) {
        const request = photonQueue.then(async () => {
            const wait = Math.max(0, 1100 - (Date.now() - lastPhotonRequestAt));
            if (wait) await new Promise(resolve => setTimeout(resolve, wait));
            const response = await fetch(url);
            lastPhotonRequestAt = Date.now();
            if (!response.ok) {
                throw new Error(`Location search service returned HTTP ${response.status}.`);
            }
            return response.json();
        });
        photonQueue = request.catch(() => { });
        return request;
    }

    function photonLabel(properties) {
        const locality = properties.name || properties.locality || properties.street;
        const area = properties.district || properties.county || properties.city;
        const state = properties.state;
        return [locality, area, state, properties.country].filter((part, index, parts) =>
            part && parts.indexOf(part) === index
        ).join(", ");
    }

    function searchQueries(query) {
        const normalized = query.toLowerCase().replace(/[^a-z]/g, "");
        if (normalized === "aivarnadu" || normalized === "ivarnadu") {
            return ["Aivarnadu", "Ivarnadu", "Ivar Nadu"];
        }
        if (normalized === "sullia") {
            return ["Sullia", "Sulya"];
        }
        return [query];
    }

    function matchesSearchQuery(feature, query) {
        const searchableText = Object.values(feature.properties || {})
            .filter(value => typeof value === "string")
            .join(" ")
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-z0-9]/g, "");
        return searchQueries(query).some(variant => {
            const needle = variant.toLowerCase()
                .normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "")
                .replace(/[^a-z0-9]/g, "");
            return needle.length > 1 && searchableText.includes(needle);
        });
    }

    function normalizeSearchCandidate(rawItem) {
        if (!rawItem || typeof rawItem !== "object") return null;
        if (rawItem.geometry && Array.isArray(rawItem.geometry.coordinates)) {
            const [lng, lat] = rawItem.geometry.coordinates;
            if (!validCoordinates(Number(lat), Number(lng))) return null;
            const props = rawItem.properties || {};
            const parsed = parseAddressComponents(photonLabel(props), props);
            const displayName = photonLabel(props) || [parsed.village, parsed.talukDistrict, parsed.stateCountry].filter(Boolean).join(", ");
            const dist = distanceKm(mapCenter, { latitude: Number(lat), longitude: Number(lng) });
            return {
                displayName,
                village: parsed.village,
                talukDistrict: parsed.talukDistrict,
                stateCountry: parsed.stateCountry,
                latitude: Number(lat),
                longitude: Number(lng),
                distanceKm: dist,
                withinServiceArea: dist <= radiusKm,
                properties: props
            };
        }

        const lat = Number(rawItem.latitude ?? rawItem.lat);
        const lng = Number(rawItem.longitude ?? rawItem.lng ?? rawItem.lon);
        if (!validCoordinates(lat, lng)) return null;
        const props = rawItem.address || rawItem;
        const parsed = (rawItem.village || rawItem.taluk || rawItem.district)
            ? locationPartsFromGeo({
                displayName: rawItem.displayName || rawItem.name || "",
                village: rawItem.village || rawItem.name,
                taluk: rawItem.taluk,
                district: rawItem.district,
                state: rawItem.state,
                country: rawItem.country
            })
            : parseAddressComponents(rawItem.displayName || rawItem.name || "", props);
        const dist = distanceKm(mapCenter, { latitude: lat, longitude: lng });
        return {
            displayName: rawItem.displayName || [parsed.village, parsed.talukDistrict, parsed.stateCountry].filter(Boolean).join(", "),
            village: parsed.village,
            talukDistrict: parsed.talukDistrict,
            stateCountry: parsed.stateCountry,
            latitude: lat,
            longitude: lng,
            distanceKm: dist,
            withinServiceArea: dist <= radiusKm,
            properties: props
        };
    }

    function applySelectedCandidate(candidate) {
        if (!candidate) return;
        resultsContainer.hidden = true;
        highlightedResultIndex = -1;
        if (searchInput) searchInput.value = candidate.village || candidate.displayName.split(",")[0].trim();
        selectCoordinates(
            candidate.latitude,
            candidate.longitude,
            candidate.displayName,
            false,
            14,
            candidate.properties,
            { clearOldFeedback: true }
        );
        // Enrich missing Taluk/District asynchronously if needed without overwriting user's chosen village
        if (!candidate.properties?.taluk && !candidate.properties?.county && !candidate.properties?.state_district) {
            scheduleReverseGeocode(candidate.latitude, candidate.longitude, { preserveVillage: candidate.village });
        }
    }

    function renderSearchResults(candidates) {
        resultsContainer.replaceChildren();
        currentSearchItems = candidates;
        highlightedResultIndex = -1;

        if (!candidates.length) {
            const empty = document.createElement("p");
            empty.className = "location-search-empty";
            empty.textContent = t("location.noPlacesFound", "No matching villages or towns were found. Try another spelling or pin your location directly on the map.");
            resultsContainer.append(empty);
            resultsContainer.hidden = false;
            return;
        }

        candidates.forEach((candidate, idx) => {
            const result = document.createElement("button");
            result.type = "button";
            result.className = "location-search-result";
            result.setAttribute("role", "option");
            result.setAttribute("aria-selected", "false");

            const mainWrap = document.createElement("span");
            mainWrap.className = "res-main";

            const iconSpan = document.createElement("span");
            iconSpan.className = "res-pin-icon";
            iconSpan.setAttribute("aria-hidden", "true");
            iconSpan.textContent = "📍";

            const textGroup = document.createElement("span");
            textGroup.className = "res-text-group";

            const titleSpan = document.createElement("span");
            titleSpan.className = "res-title";
            titleSpan.textContent = candidate.village;

            const subSpan = document.createElement("span");
            subSpan.className = "res-label";
            subSpan.textContent = [candidate.talukDistrict, candidate.stateCountry].filter(Boolean).join(" · ") || candidate.displayName;

            textGroup.append(titleSpan, subSpan);
            mainWrap.append(iconSpan, textGroup);

            const badgeSpan = document.createElement("span");
            badgeSpan.className = `res-distance-pill ${candidate.withinServiceArea ? "inside" : "outside"}`;
            badgeSpan.textContent = candidate.withinServiceArea
                ? `${candidate.distanceKm.toFixed(1)} km · Within ${radiusKm} km`
                : `${candidate.distanceKm.toFixed(1)} km · Outside ${radiusKm} km`;

            result.append(mainWrap, badgeSpan);
            result.addEventListener("click", () => {
                applySelectedCandidate(candidates[idx]);
            });
            resultsContainer.append(result);
        });
        resultsContainer.hidden = resultsContainer.childElementCount === 0;
    }

    function showSearchStatus(text, isLoading = false) {
        resultsContainer.replaceChildren();
        currentSearchItems = [];
        highlightedResultIndex = -1;
        const status = document.createElement("p");
        status.className = isLoading
            ? "location-search-empty location-search-loading"
            : "location-search-empty";
        if (isLoading) {
            const spinner = document.createElement("span");
            spinner.className = "location-search-spinner";
            spinner.setAttribute("aria-hidden", "true");
            status.append(spinner);
        }
        const label = document.createElement("span");
        label.textContent = text;
        status.append(label);
        resultsContainer.append(status);
        resultsContainer.hidden = false;
    }

    async function searchLocations(query) {
        const requestId = ++searchRequestId;
        const currentLang = window.AgriMachI18n?.getLanguage ? window.AgriMachI18n.getLanguage() : "en";
        let rawCandidates = [];

        try {
            // 1. Prefer unified backend + map-config localized search (handles Nominatim User-Agent & real OSM data)
            if (window.AGRIMACHCONNECT_MAP_CONFIG?.searchLocalized) {
                const localized = await window.AGRIMACHCONNECT_MAP_CONFIG.searchLocalized(query, currentLang);
                if (Array.isArray(localized) && localized.length) {
                    rawCandidates.push(...localized);
                }
            } else if (window.AgriMachApi?.request) {
                const backendSearch = await window.AgriMachApi.request(
                    `/auth/location-search?q=${encodeURIComponent(query)}&lang=${encodeURIComponent(currentLang)}`,
                    { noRetry: true, timeoutMs: 7000, quietNetworkUi: true }
                );
                if (Array.isArray(backendSearch?.results) && backendSearch.results.length) {
                    rawCandidates.push(...backendSearch.results);
                }
            }

            if (requestId !== searchRequestId || (searchInput && searchInput.value.trim() !== query)) return;

            // 2. Fallback to Photon direct query if localized helper returned 0 items
            if (rawCandidates.length === 0) {
                const variants = searchQueries(query);
                for (const variant of variants) {
                    const url = new URL(PHOTON_API_URL);
                    url.searchParams.set("q", variant);
                    url.searchParams.set("lat", String(mapCenter.latitude));
                    url.searchParams.set("lon", String(mapCenter.longitude));
                    url.searchParams.set("limit", "10");
                    url.searchParams.set("lang", "en");
                    const result = await photonRequest(url);
                    if (requestId !== searchRequestId || (searchInput && searchInput.value.trim() !== query)) return;
                    const matched = (result.features || []).filter(feature => {
                        const coords = feature?.geometry?.coordinates;
                        return Array.isArray(coords) &&
                            validCoordinates(Number(coords[1]), Number(coords[0])) &&
                            matchesSearchQuery(feature, query);
                    });
                    rawCandidates.push(...matched);
                    if (matched.length) break;
                }
            }

            if (requestId !== searchRequestId || (searchInput && searchInput.value.trim() !== query)) return;

            const unique = new Map();
            rawCandidates
                .map(normalizeSearchCandidate)
                .filter(Boolean)
                .forEach(candidate => {
                    const key = `${candidate.village.toLowerCase()}|${candidate.latitude.toFixed(3)}|${candidate.longitude.toFixed(3)}`;
                    if (!unique.has(key)) unique.set(key, candidate);
                });

            const sorted = Array.from(unique.values()).sort((a, b) => {
                if (a.withinServiceArea !== b.withinServiceArea) {
                    return a.withinServiceArea ? -1 : 1;
                }
                return a.distanceKm - b.distanceKm;
            });

            renderSearchResults(sorted);
        } catch (error) {
            if (requestId !== searchRequestId || (searchInput && searchInput.value.trim() !== query)) return;
            showSearchStatus(t("location.searchUnavailable", "Location search is temporarily unavailable. Check your internet connection or select your location directly on the map."), false);
            console.error("Village search failed:", error);
        }
    }

    function scheduleReverseGeocode(latitude, longitude, options = {}) {
        const { preserveVillage = "" } = options;
        clearTimeout(reverseTimer);
        const requestId = ++reverseRequestId;

        inFlightReversePromise = new Promise((resolve) => {
            reverseTimer = setTimeout(async () => {
                const currentLang = window.AgriMachI18n?.getLanguage ? window.AgriMachI18n.getLanguage() : "en";
                try {
                    let resolvedGeo = null;
                    if (window.AGRIMACHCONNECT_MAP_CONFIG?.reverseGeocodeLocalized) {
                        try {
                            resolvedGeo = await window.AGRIMACHCONNECT_MAP_CONFIG.reverseGeocodeLocalized(latitude, longitude, currentLang);
                        } catch (e) {
                            console.warn("Localized reverse geocode fallback:", e);
                        }
                    }

                    if (!resolvedGeo?.displayName) {
                        try {
                            const url = new URL(PHOTON_REVERSE_URL);
                            url.searchParams.set("lat", String(latitude));
                            url.searchParams.set("lon", String(longitude));
                            url.searchParams.set("lang", "en");
                            const result = await photonRequest(url);
                            const feature = result.features?.[0];
                            if (feature) {
                                const label = photonLabel(feature.properties);
                                if (label) {
                                    const parsed = parseAddressComponents(label, feature.properties);
                                    resolvedGeo = {
                                        displayName: label,
                                        village: parsed.village,
                                        talukDistrict: parsed.talukDistrict,
                                        stateCountry: parsed.stateCountry,
                                        fromPhoton: true
                                    };
                                }
                            }
                        } catch (err) {
                            console.warn("Could not look up the selected address:", err.message);
                        }
                    }

                    if (requestId !== reverseRequestId) {
                        resolve();
                        return;
                    }

                    if (resolvedGeo?.displayName) {
                        const nextParts = resolvedGeo.fromPhoton
                            ? {
                                village: resolvedGeo.village,
                                talukDistrict: resolvedGeo.talukDistrict,
                                stateCountry: resolvedGeo.stateCountry
                            }
                            : locationPartsFromGeo(resolvedGeo);
                        if (preserveVillage) {
                            nextParts.village = preserveVillage;
                        }
                        locationParts = nextParts;
                        selectedLocation = preserveVillage && resolvedGeo.displayName && !resolvedGeo.displayName.toLowerCase().includes(preserveVillage.toLowerCase())
                            ? `${preserveVillage}, ${nextParts.talukDistrict}, ${nextParts.stateCountry}`
                            : resolvedGeo.displayName;
                    } else if (!preserveVillage) {
                        selectedLocation = `Pinned location (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`;
                        locationParts = {
                            village: `Pinned (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`,
                            talukDistrict: "Dakshina Kannada",
                            stateCountry: "Karnataka, India"
                        };
                    }
                    renderSelection();
                } finally {
                    resolve();
                }
            }, 200);
        });
        return inFlightReversePromise;
    }

    async function loadLocationConfig() {
        const config = await AgriMachApi.request("/auth/location-config");
        if (
            !Number.isFinite(config.center?.latitude) ||
            !Number.isFinite(config.center?.longitude) ||
            !Number.isFinite(config.radiusKm) ||
            config.radiusKm <= 0
        ) {
            throw new Error("The server returned invalid location settings.");
        }
        mapCenter = config.center;
        radiusKm = config.radiusKm;
        if (
            currentUser?.farm_latitude == null &&
            currentUser?.selected_latitude == null
        ) {
            selectedCoordinates = { ...mapCenter };
        }
        if (mapProvider) {
            const googleOpt = mapProvider.querySelector('option[value="google"]');
            if (googleOpt) {
                googleOpt.disabled = !GOOGLE_MAPS_API_KEY;
                if (GOOGLE_MAPS_API_KEY) googleOpt.textContent = "Google Maps";
            }
        }
        updateOsmMapLocation();
        renderSelection();
    }

    async function initializePage() {
        const urlParams = new URLSearchParams(window.location.search);
        const isPreview = urlParams.get("preview") === "1" || window.location.protocol === "file:";
        if (isPreview && !localStorage.getItem("token")) {
            localStorage.setItem("token", "preview-farmer-token");
            localStorage.setItem("user", JSON.stringify({
                id: 999,
                name: "Ramesh Farmer",
                role: "farmer",
                permitted_roles: ["farmer"],
                farm_location: "Sullia, Dakshina Kannada, Karnataka, India",
                farm_latitude: 12.561,
                farm_longitude: 75.387
            }));
        }

        const token = localStorage.getItem("token");
        if (!token) {
            window.location.replace("login.html");
            return;
        }

        try {
            const session = await AgriMachApi.request("/auth/session", {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (typeof session?.token !== "string" || !session.token) {
                throw new Error("The server could not refresh your session. Please log in again.");
            }
            currentUser = session?.user;
            localStorage.setItem("token", session.token);
            localStorage.setItem("user", JSON.stringify(currentUser));
        } catch (error) {
            if (error?.status !== 404) {
                console.warn("Could not refresh session from server; using cached credentials:", error);
            }
            try {
                currentUser = JSON.parse(localStorage.getItem("user") || "null");
            } catch (_) { }
            if (!currentUser && !isPreview) {
                window.location.replace("login.html");
                return;
            }
        }

        if (currentUser) {
            if (currentUser.role === "owner" || currentUser.role === "farmer") {
                selectedRole = currentUser.role;
            }
            applyRoleBadgeForUser(selectedRole);
            savedLocationFromUser(currentUser);
        }
        updateOsmMapLocation();
        renderSelection();

        try {
            await loadLocationConfig();
        } catch (error) {
            renderSelection();
            console.warn("Location config load fallback:", error.message);
        }
    }

    // Clear Search Input Handler
    clearSearchBtn?.addEventListener("click", () => {
        if (searchInput) {
            searchInput.value = "";
            clearSearchBtn.hidden = true;
            resultsContainer.hidden = true;
            resultsContainer.replaceChildren();
            searchInput.focus();
        }
    });

    // Logout
    logoutLink?.addEventListener("click", () => {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        localStorage.removeItem("rolePermissionsToken");
    });

    // Search Input debounce + Enter/Keyboard support
    searchInput?.addEventListener("input", () => {
        clearTimeout(searchTimer);
        searchRequestId += 1;
        const query = searchInput.value.trim();
        if (clearSearchBtn) {
            clearSearchBtn.hidden = query.length === 0;
        }
        if (message?.className?.includes("error")) {
            clearMessage();
        }
        if (query.length < 2) {
            resultsContainer.hidden = true;
            resultsContainer.replaceChildren();
            currentSearchItems = [];
            return;
        }
        searchTimer = setTimeout(() => {
            showSearchStatus(t("location.searchingVillages", "Searching villages and Gram Panchayats…"), true);
            searchLocations(query).catch(error => {
                console.warn("Village search aborted or failed:", error);
            });
        }, 350);
    });

    searchInput?.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
            resultsContainer.hidden = true;
            highlightedResultIndex = -1;
            return;
        }
        if (event.key === "ArrowDown" && currentSearchItems.length) {
            event.preventDefault();
            highlightedResultIndex = (highlightedResultIndex + 1) % currentSearchItems.length;
            Array.from(resultsContainer.querySelectorAll(".location-search-result")).forEach((node, idx) => {
                const active = idx === highlightedResultIndex;
                node.classList.toggle("is-highlighted", active);
                node.setAttribute("aria-selected", String(active));
            });
            return;
        }
        if (event.key === "ArrowUp" && currentSearchItems.length) {
            event.preventDefault();
            highlightedResultIndex = highlightedResultIndex <= 0 ? currentSearchItems.length - 1 : highlightedResultIndex - 1;
            Array.from(resultsContainer.querySelectorAll(".location-search-result")).forEach((node, idx) => {
                const active = idx === highlightedResultIndex;
                node.classList.toggle("is-highlighted", active);
                node.setAttribute("aria-selected", String(active));
            });
            return;
        }
        if (event.key === "Enter") {
            event.preventDefault();
            if (highlightedResultIndex >= 0 && currentSearchItems[highlightedResultIndex]) {
                applySelectedCandidate(currentSearchItems[highlightedResultIndex]);
                return;
            }
            const query = searchInput.value.trim();
            if (query.length >= 2) {
                clearTimeout(searchTimer);
                searchRequestId += 1;
                showSearchStatus(t("location.searchingVillages", "Searching villages and Gram Panchayats…"), true);
                searchLocations(query).catch(error => {
                    console.warn("Village search failed:", error);
                });
            }
        }
    });

    // Close search dropdown on click outside
    document.addEventListener("click", event => {
        if (resultsContainer && !resultsContainer.contains(event.target) && event.target !== searchInput) {
            resultsContainer.hidden = true;
        }
    });

    // Recenter Map on active pin
    recenterMapBtn?.addEventListener("click", () => {
        if (activeProvider === "osm" && activeMap) {
            activeMap.setView([selectedCoordinates.latitude, selectedCoordinates.longitude], 13, { animate: true });
        } else if (activeProvider === "google" && activeMap) {
            activeMap.panTo({ lat: selectedCoordinates.latitude, lng: selectedCoordinates.longitude });
            activeMap.setZoom(13);
        }
    });

    // Use Current Location (strictly optional — permission denial never blocks manual search/map/save)
    currentLocationButton?.addEventListener("click", () => {
        if (!navigator.geolocation) {
            showMessage(
                t("location.errorGeoUnavailable", "Your browser does not support location access. Search for your village or click/drag on the map — GPS is not required."),
                "warning"
            );
            return;
        }
        currentLocationButton.disabled = true;
        const origLabel = currentLocationButton.querySelector(".btn-curr-loc-label");
        if (origLabel) origLabel.textContent = t("location.findingLocation", "Finding location...");

        navigator.geolocation.getCurrentPosition(
            position => {
                const { latitude, longitude } = position.coords;
                selectCoordinates(latitude, longitude, "", true, 15, null, { clearOldFeedback: false });
                const dist = distanceKm(mapCenter, { latitude, longitude });
                if (dist > radiusKm) {
                    showMessage(
                        t("location.errorOutsideRadius", `Your current location (${dist.toFixed(1)} km) is outside the ${radiusKm} km area around Sullia. Search for a nearby village or move the pin within ${radiusKm} km.`),
                        "warning"
                    );
                } else {
                    showMessage(
                        t("location.withinDistance", `Current location selected (${dist.toFixed(1)} km from Sullia · within ${radiusKm} km).`, { distance: dist.toFixed(1) }),
                        "success"
                    );
                }
                currentLocationButton.disabled = false;
                if (origLabel) origLabel.textContent = t("location.useCurrentLocation", "Use My Current Location");
            },
            error => {
                const reason = error?.code === 1
                    ? t("location.errorPermissionDenied", "Location permission was denied. No problem — you can still search for your village above or click/drag on the map.")
                    : error?.code === 2
                        ? t("location.errorPositionUnavailable", "Your GPS position is unavailable right now. Search for your village above or click/drag on the map.")
                        : t("location.errorTimeout", "Location request timed out. Search for your village above or place your pin on the map.");
                showMessage(reason, "warning");
                currentLocationButton.disabled = false;
                if (origLabel) origLabel.textContent = t("location.useCurrentLocation", "Use My Current Location");
            },
            { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
        );
    });

    mapProvider?.addEventListener("change", changeMapProvider);

    // Form Submit: Save & Continue
    form?.addEventListener("submit", async event => {
        event.preventDefault();
        if (isSavingLocation) return;

        if (inFlightReversePromise) {
            await Promise.race([
                inFlightReversePromise,
                new Promise(resolve => setTimeout(resolve, 2000))
            ]);
        }

        const latNum = Number(selectedCoordinates.latitude);
        const lngNum = Number(selectedCoordinates.longitude);

        if (
            typeof selectedLocation !== "string" ||
            !selectedLocation.trim() ||
            !validCoordinates(latNum, lngNum)
        ) {
            showMessage(t("location.errorInvalidLocation", "Select a valid village or address before continuing."), "error");
            return;
        }
        const dist = distanceKm(mapCenter, { latitude: latNum, longitude: lngNum });
        if (dist > radiusKm) {
            showMessage(t("location.errorOutsideRadius", `Choose a location within ${radiusKm} km of Sullia, Karnataka.`), "warning");
            return;
        }

        const token = localStorage.getItem("token");
        if (!token) {
            showMessage("Your session is missing or expired. Please log in again.", "error");
            return;
        }

        // Animated saving state
        isSavingLocation = true;
        submitButton.disabled = true;
        if (btnSpinner) btnSpinner.hidden = false;
        if (btnTextContent) btnTextContent.textContent = t("location.savingLocation", "Saving Location...");
        clearMessage();

        try {
            const data = await AgriMachApi.request("/auth/confirm-location", {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify({
                    role: selectedRole,
                    location: selectedLocation.trim(),
                    latitude: latNum,
                    longitude: lngNum
                })
            });

            // Persist updated token & user details
            if (data.token) localStorage.setItem("token", data.token);
            if (data.user) localStorage.setItem("user", JSON.stringify(data.user));

            // Populate and display Success Confirmation Modal
            if (modalSummaryVillage) modalSummaryVillage.textContent = locationParts.village || selectedLocation.split(",")[0].trim();
            if (modalSummaryDistance) modalSummaryDistance.textContent = `${dist.toFixed(1)} km from Sullia`;
            if (modalSummaryCoords) modalSummaryCoords.textContent = `${latNum.toFixed(6)}, ${lngNum.toFixed(6)}`;

            const getPostConfirmRedirect = () => {
                const safeTarget = window.AgriMachApi?.getSafeRedirectTarget?.();
                if (safeTarget) return safeTarget;
                return selectedRole === "owner" ? "owner-dashboard.html" : "farmer-dashboard.html";
            };

            if (successModal) {
                successModal.hidden = false;
                successModal.classList.add("is-visible");
                continueToDashboardBtn?.focus();
            } else {
                // Fallback redirect if modal element missing
                window.location.assign(getPostConfirmRedirect());
            }
        } catch (error) {
            console.error("Farmer location confirmation failed:", error);
            showMessage(error instanceof Error ? error.message : "Location could not be saved. Please try again.", "error");
        } finally {
            isSavingLocation = false;
            if (btnSpinner) btnSpinner.hidden = true;
            if (btnTextContent) btnTextContent.textContent = t("location.saveAndContinue", "Save & Continue");
            renderSelection({ syncWarning: false });
        }
    });

    // Continue to Dashboard button click
    continueToDashboardBtn?.addEventListener("click", () => {
        const safeTarget = window.AgriMachApi?.getSafeRedirectTarget?.();
        window.location.assign(safeTarget || (selectedRole === "owner" ? "owner-dashboard.html" : "farmer-dashboard.html"));
    });

    // Close success modal on Escape or background click
    document.addEventListener("keydown", event => {
        if (event.key === "Enter" && successModal && !successModal.hidden) {
            const safeTarget = window.AgriMachApi?.getSafeRedirectTarget?.();
            window.location.assign(safeTarget || (selectedRole === "owner" ? "owner-dashboard.html" : "farmer-dashboard.html"));
        }
    });

    // Re-render strings and refresh localized address when language changes
    window.addEventListener("languageChanged", async (e) => {
        renderSelection();
        const newLang = e?.detail?.language || "en";
        if (searchInput) {
            searchInput.placeholder = t("location.searchPlaceholder", "Search village or Gram Panchayat");
        }
        if (validCoordinates(selectedCoordinates?.latitude, selectedCoordinates?.longitude) &&
            window.AGRIMACHCONNECT_MAP_CONFIG?.reverseGeocodeLocalized) {
            try {
                const geo = await window.AGRIMACHCONNECT_MAP_CONFIG.reverseGeocodeLocalized(
                    selectedCoordinates.latitude,
                    selectedCoordinates.longitude,
                    newLang
                );
                if (geo && geo.displayName) {
                    selectedLocation = geo.displayName;
                    locationParts = locationPartsFromGeo(geo);
                    renderSelection();
                }
            } catch (err) {
                console.warn("Language changed geocode refresh failed:", err);
            }
        }
    });

    // Initialize map and page state
    window.AgriMachNetwork?.registerRefresh?.("select-role-location", () => loadLocationConfig().catch(() => {}));
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () => {
            initializeOsmMap();
            initializePage().catch(error => {
                console.error("Failed to initialize farming location page:", error);
            });
        }, { once: true });
    } else {
        initializeOsmMap();
        initializePage().catch(error => {
            console.error("Failed to initialize farming location page:", error);
        });
    }
})();
