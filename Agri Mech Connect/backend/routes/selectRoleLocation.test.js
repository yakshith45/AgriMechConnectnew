const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");

const scriptPath = path.resolve(__dirname, "../../frontend/select-role-location.js");

test("select-role-location.js has valid syntax, closed IIFE, and no undefined/mismatched identifiers", () => {
    const code = fs.readFileSync(scriptPath, "utf8");

    assert.doesNotMatch(code, /\bvillageSearchInput\b/, "Deprecated undefined identifier villageSearchInput must not remain");
    assert.doesNotMatch(code, /\bphotoQueue\b/, "Mismatched queue name photoQueue must not exist");
    assert.doesNotMatch(code, /\blocationQueue\b/, "Mismatched queue name locationQueue must not exist");
    assert.match(code, /let\s+photonQueue\s*=\s*Promise\.resolve\(\)/, "photonQueue must be declared");
    assert.match(code, /const\s+request\s*=\s*photonQueue\.then\(/, "request must be declared inside photonRequest");
    assert.match(code, /photonQueue\s*=\s*request\.catch\(\(\)\s*=>\s*\{\s*\}\)/, "photonQueue must attach recovery .catch()");
    assert.match(code.trimEnd(), /\}\)\(\);\s*$/, "No executable code may sit outside the IIFE closure");
});

test("select-role-location.js executes cleanly in VM and handles languageChanged and rejected promises without ReferenceError", async () => {
    const code = fs.readFileSync(scriptPath, "utf8");
    const listeners = {};
    const elements = {};
    const makeEl = (id) => {
        const el = {
            id,
            textContent: "",
            value: "",
            placeholder: "",
            disabled: false,
            hidden: false,
            className: "",
            innerHTML: "",
            children: [],
            childElementCount: 0,
            classList: {
                _set: new Set(),
                toggle(cls, force) {
                    if (force === undefined) {
                        if (this._set.has(cls)) this._set.delete(cls);
                        else this._set.add(cls);
                    } else if (force) this._set.add(cls);
                    else this._set.delete(cls);
                },
                add(cls) { this._set.add(cls); }
            },
            querySelector: () => null,
            setAttribute: () => {},
            addEventListener: (evt, fn) => {
                (listeners[`${id}:${evt}`] ||= []).push(fn);
            },
            replaceChildren: (...nodes) => {
                el.children = nodes;
                el.childElementCount = nodes.length;
            },
            append: (...nodes) => {
                el.children.push(...nodes);
                el.childElementCount = el.children.length;
            },
            contains: () => false,
            focus: () => {}
        };
        elements[id] = el;
        return el;
    };

    [
        "roleLocationForm", "roleLocationMessage", "confirmRoleLocation", "locationMap",
        "mapProvider", "locationSearch", "clearLocationSearch", "locationSearchResults",
        "useCurrentLocation", "recenterMapBtn", "selectedLocationName", "selectedVillage",
        "selectedTalukDistrict", "selectedStateCountry", "selectedDistanceKm",
        "radiusStatusBadge", "radiusStatusBadgeText", "radiusStatus",
        "selectedLatitude", "selectedLongitude", "mapAttribution", "mapMessage",
        "logoutLink", "locationSuccessModal", "modalSummaryVillage",
        "modalSummaryDistance", "modalSummaryCoords", "continueToDashboardBtn"
    ].forEach(makeEl);

    const windowListeners = {};
    const unhandled = [];
    const onUnhandled = (reason) => unhandled.push(reason);
    process.on("unhandledRejection", onUnhandled);

    try {
        const consoleErrors = [];
        const context = vm.createContext({
            console: {
                log: () => {},
                warn: (...args) => consoleErrors.push({ level: "warn", args }),
                error: (...args) => consoleErrors.push({ level: "error", args })
            },
            URL,
            URLSearchParams,
            Promise,
            Math,
            Number,
            String,
            Array,
            Set,
            Map,
            Error,
            Date,
            JSON,
            setTimeout,
            clearTimeout,
            requestAnimationFrame: () => 0,
            ResizeObserver: class { observe() {} disconnect() {} },
            navigator: {},
            fetch: async () => ({ ok: false, status: 503, json: async () => ({}) }),
            localStorage: {
                getItem: (k) => (k === "token" ? "mock-token" : JSON.stringify({ role: "farmer", farm_latitude: 12.561, farm_longitude: 75.387 })),
                setItem: () => {},
                removeItem: () => {}
            },
            document: {
                readyState: "complete",
                head: { append: () => {} },
                createElement: () => makeEl("dynamic"),
                getElementById: (id) => elements[id] || null,
                addEventListener: () => {}
            },
            AgriMachApi: {
                request: async (apiPath) => apiPath === "/auth/session"
                    ? { token: "mock-token", user: { role: "farmer", farm_latitude: 12.561, farm_longitude: 75.387 } }
                    : { center: { latitude: 12.561, longitude: 75.387 }, radiusKm: 25 },
                getSafeRedirectTarget: () => "farmer-dashboard.html"
            },
            AgriMachI18n: {
                t: (_k, fb) => fb,
                getLanguage: () => "kn"
            },
            AGRIMACHCONNECT_MAP_CONFIG: {
                reverseGeocodeLocalized: async () => ({
                    displayName: "Aivarnadu, Sullia, Dakshina Kannada, Karnataka, India",
                    village: "Aivarnadu",
                    taluk: "Sullia",
                    district: "Dakshina Kannada",
                    state: "Karnataka",
                    country: "India"
                })
            },
            L: {
                map: () => ({ setView() { return this; }, getZoom: () => 12, on() {}, invalidateSize() {}, remove() {} }),
                tileLayer: () => ({ addTo() { return this; }, on() {}, setUrl() {} }),
                circle: () => ({ addTo() { return this; }, setLatLng() {}, setRadius() {} }),
                divIcon: () => ({}),
                marker: () => ({ addTo() { return this; }, on() {}, setLatLng() {} })
            },
            addEventListener: (evt, fn) => {
                (windowListeners[evt] ||= []).push(fn);
            },
            location: { search: "", protocol: "http:", replace: () => {}, assign: () => {} }
        });
        context.window = context;

        vm.runInContext(code, context, { filename: "select-role-location.js" });
        await new Promise((r) => setTimeout(r, 20));
        assert.equal(consoleErrors.filter(e => e.level === "error").length, 0, "Initialization must not log runtime errors");

        const langHandlers = windowListeners.languageChanged || [];
        assert.ok(langHandlers.length >= 1, "languageChanged listener must register cleanly inside IIFE");
        for (const handler of langHandlers) {
            await handler({ detail: { language: "kn" } });
        }

        assert.equal(elements.locationSearch.placeholder, "Search village or Gram Panchayat");
        assert.equal(elements.selectedVillage.textContent, "Aivarnadu");
        assert.equal(elements.selectedTalukDistrict.textContent, "Sullia, Dakshina Kannada");
        assert.equal(elements.selectedStateCountry.textContent, "Karnataka, India");

        // Ensure error handling in languageChanged rejects cleanly without unhandledRejection
        context.AGRIMACHCONNECT_MAP_CONFIG.reverseGeocodeLocalized = async () => {
            throw new Error("Simulated network error");
        };
        for (const handler of langHandlers) {
            await handler({ detail: { language: "hi" } });
        }

        await new Promise((r) => setTimeout(r, 30));
        assert.equal(unhandled.length, 0, "No unhandled promise rejections may occur");
    } finally {
        process.off("unhandledRejection", onUnhandled);
    }
});

test("Farming Location scenarios: GPS denial recovery, manual search (<25km & >25km), drag/click reverse geocode, Save & Continue, and responsive CSS", async () => {
    const code = fs.readFileSync(scriptPath, "utf8");
    const html = fs.readFileSync(path.resolve(__dirname, "../../frontend/select-role-location.html"), "utf8");
    const css = fs.readFileSync(path.resolve(__dirname, "../../frontend/css/style.css"), "utf8");

    // Responsive search bar & mobile containment checks
    assert.match(html, /<div class="search-field-box">[\s\S]*id="locationSearch"[\s\S]*id="clearLocationSearch"/);
    assert.match(css, /\.search-field-box\s*\{/);
    assert.doesNotMatch(css, /\.btn-search-clear\s*\{[^}]*right:\s*232px/, "Clear button must not use broken hardcoded right: 232px");
    assert.match(css, /@media\s*\(max-width:\s*768px\)[\s\S]*\.search-input-wrapper\s*\{[\s\S]*flex-direction:\s*column/);

    const listeners = {};
    const markerListeners = {};
    const mapListeners = {};
    const elements = {};
    const makeEl = (id) => {
        const el = {
            id,
            textContent: "",
            value: "",
            placeholder: "",
            disabled: false,
            hidden: id === "clearLocationSearch" || id === "locationSearchResults" || id === "locationSuccessModal" || id === "mapMessage",
            className: id === "roleLocationMessage" ? "form-feedback role-location-feedback" : "",
            innerHTML: "",
            children: [],
            childElementCount: 0,
            classList: {
                _set: new Set(),
                toggle(cls, force) {
                    if (force === undefined) {
                        if (this._set.has(cls)) this._set.delete(cls);
                        else this._set.add(cls);
                    } else if (force) this._set.add(cls);
                    else this._set.delete(cls);
                },
                add(cls) { this._set.add(cls); }
            },
            querySelector(sel) {
                if (id === "useCurrentLocation" && sel === ".btn-curr-loc-label") return elements._currLocLabel;
                if (id === "confirmRoleLocation" && sel === ".btn-spinner") return elements._spinner;
                if (id === "confirmRoleLocation" && sel === ".btn-text-content") return elements._btnText;
                if (id === "radiusStatusBadge" && sel === ".status-badge-icon") return elements._badgeIcon;
                return null;
            },
            querySelectorAll(sel) {
                if (id === "locationSearchResults" && sel === ".location-search-result") return el.children;
                return [];
            },
            setAttribute() {},
            addEventListener(evt, fn) {
                (listeners[`${id}:${evt}`] ||= []).push(fn);
            },
            replaceChildren(...nodes) {
                el.children = nodes;
                el.childElementCount = nodes.length;
            },
            append(...nodes) {
                el.children.push(...nodes);
                el.childElementCount = el.children.length;
            },
            contains: () => false,
            focus() {}
        };
        elements[id] = el;
        return el;
    };

    [
        "roleLocationForm", "roleLocationMessage", "confirmRoleLocation", "locationMap",
        "mapProvider", "locationSearch", "clearLocationSearch", "locationSearchResults",
        "useCurrentLocation", "recenterMapBtn", "selectedLocationName", "selectedVillage",
        "selectedTalukDistrict", "selectedStateCountry", "selectedDistanceKm",
        "radiusStatusBadge", "radiusStatusBadgeText", "radiusStatus",
        "selectedLatitude", "selectedLongitude", "mapAttribution", "mapMessage",
        "logoutLink", "locationSuccessModal", "modalSummaryVillage",
        "modalSummaryDistance", "modalSummaryCoords", "continueToDashboardBtn",
        "roleBadgeTitle", "roleBadgeDescription"
    ].forEach(makeEl);
    elements._currLocLabel = makeEl("_currLocLabel");
    elements._spinner = makeEl("_spinner");
    elements._btnText = makeEl("_btnText");
    elements._badgeIcon = makeEl("_badgeIcon");

    const markerCoords = { lat: 12.561, lng: 75.387 };
    const mapViewHistory = [];
    const confirmRequests = [];
    const storage = new Map([
        ["token", "mock-farmer-token"],
        ["user", JSON.stringify({ id: 7, role: "farmer", farm_latitude: 12.561, farm_longitude: 75.387 })]
    ]);
    let nextGeoCallback = null;
    let searchMode = "mixed";

    const createDomNode = (tag) => {
        const nodeListeners = {};
        const node = {
            tagName: String(tag).toUpperCase(),
            className: "",
            textContent: "",
            children: [],
            classList: {
                _set: new Set(),
                toggle(cls, force) {
                    if (force) this._set.add(cls);
                    else this._set.delete(cls);
                }
            },
            setAttribute() {},
            append(...kids) { node.children.push(...kids); },
            addEventListener(evt, fn) { (nodeListeners[evt] ||= []).push(fn); },
            click() { (nodeListeners.click || []).forEach(fn => fn()); }
        };
        return node;
    };

    const context = vm.createContext({
        console: { log: () => {}, warn: () => {}, error: () => {} },
        URL,
        URLSearchParams,
        Promise,
        Math,
        Number,
        String,
        Array,
        Set,
        Map,
        Error,
        Date,
        JSON,
        setTimeout,
        clearTimeout,
        requestAnimationFrame: () => 0,
        ResizeObserver: class { observe() {} disconnect() {} },
        navigator: {
            geolocation: {
                getCurrentPosition(success, err) {
                    if (nextGeoCallback) nextGeoCallback(success, err);
                }
            }
        },
        fetch: async () => ({ ok: false, status: 503, json: async () => ({}) }),
        localStorage: {
            getItem: k => storage.get(k) || null,
            setItem: (k, v) => storage.set(k, String(v)),
            removeItem: k => storage.delete(k)
        },
        document: {
            readyState: "complete",
            head: { append: () => {} },
            createElement: createDomNode,
            getElementById: id => elements[id] || null,
            querySelector: () => null,
            addEventListener: () => {}
        },
        AgriMachApi: {
            request: async (apiPath, opts = {}) => {
                if (apiPath === "/auth/session") {
                    return { token: "mock-farmer-token", user: { id: 7, role: "farmer", farm_latitude: 12.561, farm_longitude: 75.387 } };
                }
                if (apiPath === "/auth/location-config") {
                    return { center: { latitude: 12.561, longitude: 75.387 }, radiusKm: 25 };
                }
                if (apiPath.startsWith("/auth/confirm-location")) {
                    const body = JSON.parse(opts.body);
                    confirmRequests.push(body);
                    return {
                        message: "Location confirmed",
                        token: "confirmed-token",
                        user: {
                            id: 7,
                            role: "farmer",
                            selected_location: body.location,
                            selected_latitude: body.latitude,
                            selected_longitude: body.longitude,
                            farm_location: body.location,
                            farm_latitude: body.latitude,
                            farm_longitude: body.longitude
                        }
                    };
                }
                throw new Error(`Unexpected path: ${apiPath}`);
            },
            getSafeRedirectTarget: () => "farmer-dashboard.html"
        },
        AgriMachI18n: { t: (_k, fb) => fb, getLanguage: () => "en" },
        AGRIMACHCONNECT_MAP_CONFIG: {
            async searchLocalized(query) {
                if (searchMode === "mixed" && /bellare|madikeri/i.test(query)) {
                    return [
                        {
                            name: "Bellare",
                            village: "Bellare",
                            taluk: "Sullia",
                            district: "Dakshina Kannada",
                            state: "Karnataka",
                            country: "India",
                            displayName: "Bellare, Sullia, Dakshina Kannada, Karnataka, India",
                            lat: 12.6604,
                            lng: 75.4408
                        },
                        {
                            name: "Madikeri",
                            village: "Madikeri",
                            taluk: "Madikeri",
                            district: "Kodagu",
                            state: "Karnataka",
                            country: "India",
                            displayName: "Madikeri, Kodagu, Karnataka, India",
                            lat: 12.4244,
                            lng: 75.7382
                        }
                    ];
                }
                return [];
            },
            async reverseGeocodeLocalized(lat, lng) {
                if (lat > 12.6) {
                    return {
                        displayName: "Jalsoor, Sullia, Dakshina Kannada, Karnataka, India",
                        village: "Jalsoor",
                        taluk: "Sullia",
                        district: "Dakshina Kannada",
                        state: "Karnataka",
                        country: "India"
                    };
                }
                return {
                    displayName: "Guthigar, Sullia, Dakshina Kannada, Karnataka, India",
                    village: "Guthigar",
                    taluk: "Sullia",
                    district: "Dakshina Kannada",
                    state: "Karnataka",
                    country: "India"
                };
            }
        },
        L: {
            map: () => ({
                setView(coords, zoom) { mapViewHistory.push({ coords, zoom }); return this; },
                panTo(coords) { mapViewHistory.push({ coords, panOnly: true }); return this; },
                getZoom: () => 12,
                on(evt, fn) { (mapListeners[evt] ||= []).push(fn); },
                invalidateSize() {},
                remove() {}
            }),
            tileLayer: () => ({ addTo() { return this; }, on() {}, setUrl() {} }),
            circle: () => ({ addTo() { return this; }, setLatLng() {}, setRadius() {} }),
            divIcon: () => ({}),
            marker: () => ({
                addTo() { return this; },
                on(evt, fn) { (markerListeners[evt] ||= []).push(fn); },
                setLatLng(coords) { markerCoords.lat = coords[0]; markerCoords.lng = coords[1]; },
                getLatLng: () => ({ lat: markerCoords.lat, lng: markerCoords.lng })
            })
        },
        addEventListener: () => {},
        location: { search: "", protocol: "http:", replace: () => {}, assign: () => {} }
    });
    context.window = context;
    vm.runInContext(code, context, { filename: "select-role-location.js" });
    await new Promise(r => setTimeout(r, 25));

    // 1. User denies GPS permission -> clear guidance shown, button restored, search NOT blocked
    nextGeoCallback = (_ok, err) => err({ code: 1 });
    listeners["useCurrentLocation:click"].forEach(fn => fn());
    assert.equal(elements.useCurrentLocation.disabled, false);
    assert.match(elements.roleLocationMessage.textContent, /denied/i);
    assert.match(elements.roleLocationMessage.className, /warning/);

    // 2. Manual search triggers on Enter & returns both within-25km (Bellare) and outside-25km (Madikeri)
    elements.locationSearch.value = "Bellare";
    listeners["locationSearch:keydown"].forEach(fn => fn({ key: "Enter", preventDefault() {} }));
    await new Promise(r => setTimeout(r, 25));
    assert.equal(elements.locationSearchResults.hidden, false);
    assert.equal(elements.locationSearchResults.children.length, 2);

    // 3. Select out-of-radius location (Madikeri ~41 km) -> shows warning & disables Save & Continue
    elements.locationSearchResults.children[1].click();
    assert.equal(elements.selectedVillage.textContent, "Madikeri");
    assert.equal(elements.selectedTalukDistrict.textContent, "Madikeri, Kodagu");
    assert.equal(elements.confirmRoleLocation.disabled, true);
    assert.match(elements.radiusStatusBadge.className, /outside/);
    assert.match(elements.roleLocationMessage.textContent, /outside/i);

    // Attempting submit while outside 25 km is rejected cleanly
    for (const fn of listeners["roleLocationForm:submit"]) {
        await fn({ preventDefault() {} });
    }
    assert.equal(confirmRequests.length, 0);

    // 4. Select within-25km village (Bellare) -> updates pin, card, distance, clears warning, enables Save & Continue
    elements.locationSearchResults.children[0].click();
    assert.equal(elements.selectedVillage.textContent, "Bellare");
    assert.equal(elements.selectedTalukDistrict.textContent, "Sullia, Dakshina Kannada");
    assert.equal(elements.selectedStateCountry.textContent, "Karnataka, India");
    assert.equal(elements.selectedLatitude.textContent, "12.660400");
    assert.equal(elements.selectedLongitude.textContent, "75.440800");
    assert.equal(markerCoords.lat, 12.6604);
    assert.equal(elements.confirmRoleLocation.disabled, false);
    assert.match(elements.radiusStatusBadge.className, /inside/);
    assert.equal(elements.roleLocationMessage.textContent, "");

    // 5. Drag marker -> updates coordinates live & resolves reverse geocode address (Jalsoor)
    markerCoords.lat = 12.63;
    markerCoords.lng = 75.36;
    markerListeners.dragend.forEach(fn => fn({ target: { getLatLng: () => ({ lat: 12.63, lng: 75.36 }) } }));
    await new Promise(r => setTimeout(r, 260));
    assert.equal(elements.selectedVillage.textContent, "Jalsoor");
    assert.equal(elements.confirmRoleLocation.disabled, false);

    // 6. Save & Continue saves confirmed location & displays success modal
    for (const fn of listeners["roleLocationForm:submit"]) {
        await fn({ preventDefault() {} });
    }
    assert.equal(confirmRequests.length, 1);
    assert.equal(confirmRequests[0].latitude, 12.63);
    assert.equal(confirmRequests[0].longitude, 75.36);
    assert.match(confirmRequests[0].location, /Jalsoor/);
    assert.equal(storage.get("token"), "confirmed-token");
    assert.equal(elements.locationSuccessModal.hidden, false);
    assert.equal(elements.modalSummaryVillage.textContent, "Jalsoor");
});
