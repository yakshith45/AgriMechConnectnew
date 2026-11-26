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

    function showMessage(text, isError = true) {
        if (!message) return;
        message.textContent = text;
        message.className = `form-feedback ${isError ? "error" : "success"}`;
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
     * Parse structured components from reverse geocode properties or raw address string
     */
    function parseAddressComponents(rawAddress, properties = null) {
        if (properties && typeof properties === "object") {
            const villageName = properties.name || properties.locality || properties.village || properties.hamlet || properties.town || "";
            const county = properties.county || "";
            const district = properties.district || properties.city || "";
            const talukDistrictList = [county, district].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i);
            const talukDistrictStr = talukDistrictList.length ? talukDistrictList.join(", ") : "Dakshina Kannada";
            const state = properties.state || "Karnataka";
            const country = properties.country || "India";

            return {
                village: villageName || (rawAddress ? rawAddress.split(",")[0].trim() : "Sullia"),
                talukDistrict: talukDistrictStr,
                stateCountry: `${state}, ${country}`
            };
        }

        const segments = (rawAddress || "").split(",").map(s => s.trim()).filter(Boolean);
        const village = segments[0] || "Sullia";
        const talukDistrict = segments.length > 2 ? segments[1] : (segments[1] || "Dakshina Kannada");
        const stateCountry = segments.length > 2 ? segments.slice(2).join(", ") : "Karnataka, India";

        return { village, talukDistrict, stateCountry };
    }

    function locationPartsFromGeo(geo) {
        const fallback = parseAddressComponents(geo?.displayName || "");
        const talukDistrictList = [geo?.taluk, geo?.district]
            .filter(Boolean)
            .filter((v, i, a) => a.indexOf(v) === i);
        const stateCountryList = [geo?.state, geo?.country].filter(Boolean);
        return {
            village: geo?.village || fallback.village,
            talukDistrict: talukDistrictList.join(", ") || fallback.talukDistrict,
            stateCountry: stateCountryList.join(", ") || fallback.stateCountry
        };
    }

    function savedLocationFromUser(user) {
        const latitudeValue = user.farm_latitude ?? user.selected_latitude;
        const longitudeValue = user.farm_longitude ?? user.selected_longitude;
        if (latitudeValue == null || longitudeValue == null) return;

        const latitude = Number(latitudeValue);
        const longitude = Number(longitudeValue);
        if (validCoordinates(latitude, longitude)) {
            selectedCoordinates = { latitude, longitude };
            selectedLocation = user.farm_location || user.selected_location || selectedLocation;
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
    function renderSelection() {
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
            selectedDistanceKm.textContent = `${distance.toFixed(1)} km`;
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
            submitButton.disabled = !insideRadius;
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

    function selectCoordinates(latitude, longitude, label, reverseGeocode = false, zoom, properties = null) {
        if (!validCoordinates(latitude, longitude)) {
            showMessage(t("location.errorInvalidLocation", "The selected map location has invalid coordinates. Choose another location."));
            return;
        }
        selectedCoordinates = { latitude, longitude };
        if (label) {
            selectedLocation = label;
            locationParts = parseAddressComponents(label, properties);
        }
        updateMarker(latitude, longitude);
        renderSelection();

        if (activeProvider === "osm" && activeMap) {
            activeMap.setView([latitude, longitude], zoom ?? activeMap.getZoom());
        } else if (activeProvider === "google" && activeMap) {
            activeMap.setCenter({ lat: latitude, lng: longitude });
            if (zoom != null) activeMap.setZoom(zoom);
        }
        if (reverseGeocode) scheduleReverseGeocode(latitude, longitude);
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
            selectCoordinates(event.latlng.lat, event.latlng.lng, "Selected map location", true);
        });

        // Drag to place marker
        mapMarker.on("dragend", event => {
            const point = event.target.getLatLng();
            selectCoordinates(point.lat, point.lng, selectedLocation, true);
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
            selectCoordinates(event.latLng.lat(), event.latLng.lng(), "Selected map location", true);
        });

        mapMarker.addListener("dragend", event => {
            selectCoordinates(event.latLng.lat(), event.latLng.lng(), selectedLocation, true);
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

    function renderSearchResults(features) {
        resultsContainer.replaceChildren();
        if (!features.length) {
            const empty = document.createElement("p");
            empty.className = "location-search-empty";
            empty.textContent = t("location.noPlacesFound", "No matching places were found within 25 km. Try another spelling or refine your search.");
            resultsContainer.append(empty);
            resultsContainer.hidden = false;
            return;
        }

        features.forEach(feature => {
            const [longitude, latitude] = feature.geometry.coordinates;
            const label = photonLabel(feature.properties);
            if (!label || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return;
            const result = document.createElement("button");
            result.type = "button";
            result.className = "location-search-result";
            result.setAttribute("role", "option");
            result.innerHTML = `<span class="res-pin-icon" aria-hidden="true">📍</span> <span class="res-label">${label}</span>`;
            result.addEventListener("click", () => {
                resultsContainer.hidden = true;
                if (searchInput) searchInput.value = feature.properties.name || label.split(",")[0].trim();
                selectCoordinates(latitude, longitude, label, false, 15, feature.properties);
            });
            resultsContainer.append(result);
        });
        resultsContainer.hidden = resultsContainer.childElementCount === 0;
    }

    function showSearchStatus(text) {
        resultsContainer.replaceChildren();
        const status = document.createElement("p");
        status.className = "location-search-empty";
        status.textContent = text;
        resultsContainer.append(status);
        resultsContainer.hidden = false;
    }

    async function searchLocations(query) {
        const requestId = ++searchRequestId;
        const variants = searchQueries(query);
        const allFeatures = [];
        try {
            for (const variant of variants) {
                const url = new URL(PHOTON_API_URL);
                url.searchParams.set("q", `${variant} Sullia Dakshina Kannada Karnataka India`);
                url.searchParams.set("lat", String(mapCenter.latitude));
                url.searchParams.set("lon", String(mapCenter.longitude));
                url.searchParams.set("limit", "10");
                url.searchParams.set("lang", "en");
                const result = await photonRequest(url);
                if (requestId !== searchRequestId || searchInput.value.trim() !== query) return;
                const nearbyFeatures = (result.features || []).filter(feature => {
                    const [longitude, latitude] = feature.geometry.coordinates;
                    return Number.isFinite(latitude) &&
                        Number.isFinite(longitude) &&
                        distanceKm(mapCenter, { latitude, longitude }) <= radiusKm &&
                        matchesSearchQuery(feature, query);
                });
                allFeatures.push(...nearbyFeatures);
                if (nearbyFeatures.length) break;
            }
            if (requestId !== searchRequestId || searchInput.value.trim() !== query) return;
            const unique = new Map();
            allFeatures.forEach(feature => {
                const [longitude, latitude] = feature.geometry.coordinates;
                if (
                    Number.isFinite(latitude) &&
                    Number.isFinite(longitude) &&
                    distanceKm(mapCenter, { latitude, longitude }) <= radiusKm
                ) {
                    const label = photonLabel(feature.properties);
                    if (label) unique.set(`${latitude},${longitude},${label}`, feature);
                }
            });
            renderSearchResults(Array.from(unique.values()));
        } catch (error) {
            if (requestId !== searchRequestId || searchInput.value.trim() !== query) return;
            resultsContainer.replaceChildren();
            const failure = document.createElement("p");
            failure.className = "location-search-empty";
            failure.textContent = t("location.searchUnavailable", "Location search is temporarily unavailable. Check your connection and try again.");
            resultsContainer.append(failure);
            resultsContainer.hidden = false;
            console.error("Village search failed:", error);
        }
    }

    function scheduleReverseGeocode(latitude, longitude) {
        clearTimeout(reverseTimer);
        reverseTimer = setTimeout(async () => {
            const currentLang = window.AgriMachI18n?.getLanguage ? window.AgriMachI18n.getLanguage() : "en";
            if (window.AGRIMACHCONNECT_MAP_CONFIG?.reverseGeocodeLocalized) {
                try {
                    const geo = await window.AGRIMACHCONNECT_MAP_CONFIG.reverseGeocodeLocalized(latitude, longitude, currentLang);
                    if (geo && geo.displayName) {
                        selectedLocation = geo.displayName;
                        locationParts = locationPartsFromGeo(geo);
                        renderSelection();
                        return;
                    }
                } catch (e) {
                    console.warn("Localized reverse geocode fallback:", e);
                }
            }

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
                        selectedLocation = label;
                        locationParts = parseAddressComponents(label, feature.properties);
                        renderSelection();
                    }
                }
            } catch (error) {
                console.warn("Could not look up the selected address:", error.message);
            }
        }, 350);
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

    // Search Input debounce
    searchInput?.addEventListener("input", () => {
        clearTimeout(searchTimer);
        searchRequestId += 1;
        const query = searchInput.value.trim();
        if (clearSearchBtn) {
            clearSearchBtn.hidden = query.length === 0;
        }
        if (query.length < 2) {
            resultsContainer.hidden = true;
            resultsContainer.replaceChildren();
            return;
        }
        searchTimer = setTimeout(() => {
            showSearchStatus(t("location.searchingVillages", "Searching nearby villages…"));
            searchLocations(query).catch(error => {
                console.warn("Village search aborted or failed:", error);
            });
        }, 450);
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

    // Use Current Location
    currentLocationButton?.addEventListener("click", () => {
        if (!navigator.geolocation) {
            showMessage(t("location.errorGeoUnavailable", "Your browser does not support location access. Search for your village or place a pin on the map."));
            return;
        }
        currentLocationButton.disabled = true;
        const origLabel = currentLocationButton.querySelector(".btn-curr-loc-label");
        const origText = origLabel ? origLabel.textContent : currentLocationButton.textContent;
        if (origLabel) origLabel.textContent = t("location.findingLocation", "Finding location...");

        navigator.geolocation.getCurrentPosition(
            position => {
                const { latitude, longitude } = position.coords;
                selectCoordinates(latitude, longitude, "Current location", true);
                if (distanceKm(mapCenter, { latitude, longitude }) > radiusKm) {
                    showMessage(t("location.errorOutsideRadius", `Your current location is outside the ${radiusKm} km area around Sullia. Move the pin or choose a nearby result.`));
                } else {
                    showMessage(t("location.withinDistance", `Current location selected within ${radiusKm} km of Sullia.`, { distance: distanceKm(mapCenter, { latitude, longitude }).toFixed(1) }), false);
                }
                currentLocationButton.disabled = false;
                if (origLabel) origLabel.textContent = t("location.useCurrentLocation", "Use My Current Location");
            },
            error => {
                const reason = error.code === error.PERMISSION_DENIED
                    ? t("location.errorPermissionDenied", "Location permission was denied. Allow location access or search for your village.")
                    : error.code === error.POSITION_UNAVAILABLE
                        ? t("location.errorPositionUnavailable", "Your current location is unavailable. Search for your village or place a pin on the map.")
                        : t("location.errorTimeout", "Location request timed out. Try again or search for your village.");
                showMessage(reason);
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
        if (
            typeof selectedLocation !== "string" ||
            !selectedLocation.trim() ||
            !validCoordinates(selectedCoordinates.latitude, selectedCoordinates.longitude)
        ) {
            showMessage(t("location.errorInvalidLocation", "Select a valid village or address before continuing."));
            return;
        }
        const dist = distanceKm(mapCenter, selectedCoordinates);
        if (dist > radiusKm) {
            showMessage(t("location.errorOutsideRadius", `Choose a location within ${radiusKm} km of Sullia, Karnataka.`));
            return;
        }

        // Animated saving state
        submitButton.disabled = true;
        if (btnSpinner) btnSpinner.hidden = false;
        if (btnTextContent) btnTextContent.textContent = t("location.savingLocation", "Saving Location...");
        if (message) message.textContent = "";

        try {
            const data = await AgriMachApi.request("/auth/confirm-location", {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${localStorage.getItem("token")}`
                },
                body: JSON.stringify({
                    role: selectedRole,
                    location: selectedLocation,
                    latitude: selectedCoordinates.latitude,
                    longitude: selectedCoordinates.longitude
                })
            });

            // Persist updated token & user details
            if (data.token) localStorage.setItem("token", data.token);
            if (data.user) localStorage.setItem("user", JSON.stringify(data.user));

            // Populate and display Success Confirmation Modal
            if (modalSummaryVillage) modalSummaryVillage.textContent = locationParts.village || selectedLocation.split(",")[0].trim();
            if (modalSummaryDistance) modalSummaryDistance.textContent = `${dist.toFixed(1)} km from Sullia`;
            if (modalSummaryCoords) modalSummaryCoords.textContent = `${selectedCoordinates.latitude.toFixed(6)}, ${selectedCoordinates.longitude.toFixed(6)}`;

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
            showMessage(error instanceof Error ? error.message : "Location could not be saved. Please try again.");
            submitButton.disabled = false;
        } finally {
            if (btnSpinner) btnSpinner.hidden = true;
            if (btnTextContent) btnTextContent.textContent = t("location.saveAndContinue", "Save & Continue");
            renderSelection();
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
