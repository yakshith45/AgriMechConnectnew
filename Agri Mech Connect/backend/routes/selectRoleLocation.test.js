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
