const assert = require("node:assert/strict");
const Module = require("node:module");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const express = require("express");
const vm = require("node:vm");

const backendDir = path.resolve(__dirname, "..");
const frontendDir = path.resolve(backendDir, "../frontend");

test("Public machinery catalog API supports unauthenticated browsing & filters while guarding PII and protected APIs", async () => {
    const dbPath = path.resolve(backendDir, "config/db.js");
    const origDb = require.cache[dbPath];
    let capturedSql = "";
    let capturedParams = null;

    const mockDb = new Module(dbPath);
    mockDb.filename = dbPath;
    mockDb.loaded = true;
    mockDb.exports = {
        async query(sql, params) {
            capturedSql = sql;
            capturedParams = params;
            if (sql.includes("FROM nearby_public")) {
                return {
                    rows: [
                        {
                            id: 101,
                            owner_id: 9,
                            name: "John Deere 5050D Tractor",
                            type: "Tractor",
                            brand: "John Deere",
                            model: "5050D",
                            description: "50 HP reliable farm tractor",
                            price: 1400,
                            price_unit: "day",
                            specifications: { horsepower_hp: 50 },
                            location: "Bellare, Sullia",
                            latitude: 12.565,
                            longitude: 75.39,
                            image_url: "images/Mahindra Tractor in Sunny Fields.png",
                            availability: true,
                            availability_start_date: null,
                            availability_end_date: null,
                            availability_start_time: "07:00",
                            availability_end_time: "18:00",
                            owner_name: "Raghavendra Gowda",
                            completed_rentals_count: 5,
                            accepted_bookings: [],
                            distance_km: 2.1
                        }
                    ]
                };
            }
            if (sql.includes("WHERE m.id = $1")) {
                return {
                    rows: [
                        {
                            id: 101,
                            owner_id: 9,
                            name: "John Deere 5050D Tractor",
                            type: "Tractor",
                            brand: "John Deere",
                            model: "5050D",
                            description: "50 HP reliable farm tractor",
                            price: 1400,
                            price_unit: "day",
                            specifications: { horsepower_hp: 50 },
                            location: "Bellare, Sullia",
                            latitude: 12.565,
                            longitude: 75.39,
                            image_url: "images/Mahindra Tractor in Sunny Fields.png",
                            availability: true,
                            availability_start_date: null,
                            availability_end_date: null,
                            availability_start_time: "07:00",
                            availability_end_time: "18:00",
                            owner_name: "Raghavendra Gowda",
                            completed_rentals_count: 5,
                            accepted_bookings: [],
                            distance_km: 2.1
                        }
                    ]
                };
            }
            return { rows: [] };
        }
    };

    require.cache[dbPath] = mockDb;
    const machineryRoutesPath = require.resolve("./machineryRoutes");
    const bookingRoutesPath = require.resolve("./bookingRoutes");
    const chatRoutesPath = require.resolve("./chatRoutes");
    [machineryRoutesPath, bookingRoutesPath, chatRoutesPath].forEach(p => {
        delete require.cache[p];
    });

    const machineryRoutes = require("./machineryRoutes");
    const bookingRoutes = require("./bookingRoutes");
    const chatRoutes = require("./chatRoutes");

    const app = express();
    app.use(express.json());
    app.use("/api/machinery", machineryRoutes);
    app.use("/api/bookings", bookingRoutes);
    app.use("/api/chat", chatRoutes);

    let server;
    await new Promise(resolve => {
        server = app.listen(0, "127.0.0.1", resolve);
    });

    try {
        const base = `http://127.0.0.1:${server.address().port}`;

        // 1. Public list with filters succeeds without auth
        const listRes = await fetch(`${base}/api/machinery/public?radius=20&category=tractor&minPrice=1000&maxPrice=2000&horsepower_range=41-50`);
        assert.equal(listRes.status, 200);
        const items = await listRes.json();
        assert.equal(items.length, 1);
        assert.equal(items[0].name, "John Deere 5050D Tractor");
        assert.equal(items[0].owner_name, "Raghavendra Gowda");
        assert.equal(items[0].owner_phone, undefined, "Public list must never expose owner_phone");
        assert.equal(items[0].phone, undefined, "Public list must never expose phone");
        assert.equal(items[0].email, undefined, "Public list must never expose email");
        assert.ok(capturedSql.includes("FROM nearby_public"));
        assert.equal(capturedParams[2], 20);
        assert.equal(capturedParams[3], "tractor");

        // 2. Public item endpoint succeeds without auth & guards PII
        const detailRes = await fetch(`${base}/api/machinery/public/101`);
        assert.equal(detailRes.status, 200);
        const detail = await detailRes.json();
        assert.equal(detail.id, 101);
        assert.equal(detail.owner_phone, undefined);
        assert.equal(detail.email, undefined);

        // 3. Invalid filter rejected on /public
        const badFilterRes = await fetch(`${base}/api/machinery/public?radius=99`);
        assert.equal(badFilterRes.status, 400);

        // 4. Protected endpoints reject logged-out requests with 401
        const privSearchRes = await fetch(`${base}/api/machinery?radius=25`);
        assert.equal(privSearchRes.status, 401);

        const privBookPostRes = await fetch(`${base}/api/bookings`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ machinery_id: 101, booking_date: "2026-12-01" })
        });
        assert.equal(privBookPostRes.status, 401);

        const privBookGetRes = await fetch(`${base}/api/bookings/farmer`);
        assert.equal(privBookGetRes.status, 401);

        const privOwnerContactRes = await fetch(`${base}/api/bookings/1/owner-contact`);
        assert.equal(privOwnerContactRes.status, 401);

        const privChatRes = await fetch(`${base}/api/chat/conversations`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ machinery_id: 101 })
        });
        assert.equal(privChatRes.status, 401);
    } finally {
        await new Promise(resolve => server.close(resolve));
        [machineryRoutesPath, bookingRoutesPath, chatRoutesPath].forEach(p => {
            delete require.cache[p];
        });
        if (origDb) {
            require.cache[dbPath] = origDb;
        } else {
            delete require.cache[dbPath];
        }
    }
});

test("Frontend public browsing allows guest exploration on farmer-dashboard.html and guards protected actions with login redirect", () => {
    const indexHtml = fs.readFileSync(path.join(frontendDir, "index.html"), "utf8");
    const farmerHtml = fs.readFileSync(path.join(frontendDir, "farmer-dashboard.html"), "utf8");
    const farmerJs = fs.readFileSync(path.join(frontendDir, "farmer.js"), "utf8");
    const apiJs = fs.readFileSync(path.join(frontendDir, "api.js"), "utf8");
    const loginJs = fs.readFileSync(path.join(frontendDir, "login.js"), "utf8");
    const registerHtml = fs.readFileSync(path.join(frontendDir, "register.html"), "utf8");
    const googleAuthJs = fs.readFileSync(path.join(frontendDir, "google-auth.js"), "utf8");
    const roleLocJs = fs.readFileSync(path.join(frontendDir, "select-role-location.js"), "utf8");
    const messagesJs = fs.readFileSync(path.join(frontendDir, "messages.js"), "utf8");
    const myBookingsJs = fs.readFileSync(path.join(frontendDir, "my-bookings.js"), "utf8");

    // 1. farmer-dashboard.html public entry link remains intact in homepage footer (hero/navbar simplified cleanly)
    assert.match(indexHtml, /<footer class="home-footer">[\s\S]*href="farmer-dashboard\.html"/);

    // 2. farmer-dashboard.html provides auth modal & guest nav links
    assert.match(farmerHtml, /id="authPromptModal"/);
    assert.match(farmerHtml, /id="authPromptLoginLink"/);
    assert.match(farmerHtml, /id="authPromptRegisterLink"/);
    assert.match(farmerHtml, /id="detailsChatOwnerButton"/);
    assert.match(farmerHtml, /id="navLoginLink"/);
    assert.match(farmerHtml, /id="navRegisterLink"/);

    // 3. farmer.js does not auto-redirect logged-out users away from farmer-dashboard.html
    const initSection = farmerJs.slice(farmerJs.indexOf("async function initializeFarmerDashboard"));
    assert.doesNotMatch(initSection, /if\s*\(\s*!token\s*\|\|\s*!signedInUser\s*\)\s*\{\s*window\.location\.replace\("login\.html"\)/);
    assert.match(farmerJs, /\/machinery\/public\?/, "Must fetch public non-PII machinery API for guests");
    assert.match(farmerJs, /guardProtectedAction/, "Must gate booking/chat/personal actions behind auth prompt modal");
    assert.match(farmerJs, /handlePendingDeepLinkAction/, "Must resume deep-linked booking/chat/details action after login");

    // 4. Shared safe redirect sanitization and preservation across login/register/location
    assert.match(apiJs, /function getSafeRedirectTarget/);
    assert.match(loginJs, /getSafeRedirectTarget/);
    assert.match(registerHtml, /getSafeRedirectTarget/);
    assert.match(googleAuthJs, /getSafeRedirectTarget/);
    assert.match(roleLocJs, /getSafeRedirectTarget/);

    // 5. Personal pages still enforce authentication
    assert.match(messagesJs, /window\.location\.replace\(.*login\.html/);
    assert.match(myBookingsJs, /window\.location\.replace\("login\.html\?redirect=my-bookings\.html"\)/);
});

test("Farmer Dashboard View Details modal matches Nearby Machinery card design, real images, two-column facts, and chat rules", () => {
    const farmerHtml = fs.readFileSync(path.join(frontendDir, "farmer-dashboard.html"), "utf8");
    const farmerJs = fs.readFileSync(path.join(frontendDir, "farmer.js"), "utf8");
    const marketplaceCss = fs.readFileSync(path.join(frontendDir, "css", "marketplace.css"), "utf8");

    // 1. Fixed dark forest-green header, scrollable body, fixed footer, and hidden-by-default Chat with Owner
    assert.match(farmerHtml, /id="machineryDetailsModal"[^>]*class="[^"]*machinery-details-modal/);
    assert.match(farmerHtml, /<header class="details-modal-header">/);
    assert.match(farmerHtml, /id="detailsCategoryBadge"/);
    assert.match(farmerHtml, /id="detailsHeaderAvailabilityBadge"/);
    assert.match(farmerHtml, /id="detailsTitle"/);
    assert.match(farmerHtml, /id="closeMachineryDetailsModal"/);
    assert.match(farmerHtml, /<footer class="machinery-details-actions">/);
    assert.match(farmerHtml, /id="detailsChatOwnerButton"[^>]*hidden/);
    assert.match(farmerHtml, /id="detailsBookNowButton"/);

    // 2. CSS styling: 850-950px desktop modal width (900px), forest-green header, emerald border, object-fit: contain, gold CTA
    assert.match(marketplaceCss, /\.machinery-dialog\.machinery-details-modal\s*\{[\s\S]*max-width:\s*min\(94vw,\s*900px\)/);
    assert.match(marketplaceCss, /@keyframes detailsModalClose/);
    assert.match(marketplaceCss, /\.machinery-details-body\s*\{[\s\S]*scrollbar-color/);
    assert.match(marketplaceCss, /\.details-modal-header\s*\{[\s\S]*#063B2E/);
    assert.match(marketplaceCss, /\.details-hero-img\s*\{[\s\S]*object-fit:\s*contain/);
    assert.match(marketplaceCss, /\.details-rental-card\s*\{/);
    assert.match(marketplaceCss, /\.details-specs-cards\s*\{/);
    assert.match(marketplaceCss, /\.details-owner-section\s*\{/);
    assert.match(marketplaceCss, /\.details-info-row\s*\{[\s\S]*justify-content:\s*space-between/);
    assert.match(marketplaceCss, /\.details-book-btn\s*\{[\s\S]*#EAB308/);
    assert.match(marketplaceCss, /\.details-owner-chat-btn\[hidden\]\s*\{[\s\S]*display:\s*none\s*!important/);

    // 3. JS rendering uses real listing images only (no generic "Category Sample" injection), two-column info, live fetch by ID, and accepted-booking chat gating
    assert.doesNotMatch(farmerJs, /Category Sample/);
    assert.match(farmerJs, /function extractListingImages/);
    assert.match(farmerJs, /function acceptedBookingForMachine/);
    assert.match(farmerJs, /function renderDetailsModalContent/);
    assert.match(farmerJs, /function closeDetailsModalWithAnimation/);
    assert.match(farmerJs, /Owner Information/);
    assert.match(farmerJs, /detailsChatOwnerButton\.hidden\s*=\s*!acceptedBooking/);
    assert.match(farmerJs, /\/machinery\/public\/\$\{encodeURIComponent\(machine\.id\)\}/);

    // 4. Available Machinery page UI/UX & animation enhancements
    assert.match(marketplaceCss, /@keyframes marketNavBeam/);
    assert.match(marketplaceCss, /@keyframes marketHeroBeamSweep/);
    assert.match(marketplaceCss, /@keyframes marketCardReveal/);
    assert.match(marketplaceCss, /\.market-empty-state\s*\{/);
    assert.match(marketplaceCss, /\.results-count-badge\s*\{/);
    assert.match(marketplaceCss, /\.nearby-machinery-card:hover\s*\{[\s\S]*translateY\(-8px\)/);
    assert.match(marketplaceCss, /\.nearby-machinery-card:hover \.nearby-machinery-photo[\s\S]*scale\(1\.08\)/);
    assert.match(marketplaceCss, /\.nearby-book-button\s*\{[\s\S]*#059669/);
    assert.match(marketplaceCss, /\.machinery-photo-placeholder\s*\{/);
});

test("Owner Information section enforces real DB data, zero HTML/storage phone leakage, and authorized backend contact fetch", async () => {
    const farmerHtml = fs.readFileSync(path.join(frontendDir, "farmer-dashboard.html"), "utf8");
    const farmerMarketplaceHtml = fs.readFileSync(path.join(frontendDir, "farmer-marketplace.html"), "utf8");
    const myBookingsHtml = fs.readFileSync(path.join(frontendDir, "my-bookings.html"), "utf8");
    const farmerJs = fs.readFileSync(path.join(frontendDir, "farmer.js"), "utf8");
    const myBookingsJs = fs.readFileSync(path.join(frontendDir, "my-bookings.js"), "utf8");
    const apiJs = fs.readFileSync(path.join(frontendDir, "api.js"), "utf8");

    // 1. No hardcoded phone numbers in HTML source
    assert.doesNotMatch(farmerHtml, /\+91\s*\d{5}\s*\d{5}/, "farmer-dashboard.html must not contain phone numbers");
    assert.doesNotMatch(myBookingsHtml, /\+91\s*\d{5}\s*\d{5}/, "my-bookings.html must not contain phone numbers");
    assert.doesNotMatch(farmerMarketplaceHtml, /\+91\s*\d{5}\s*\d{5}/, "farmer-marketplace.html must not contain phone numbers");
    assert.doesNotMatch(farmerMarketplaceHtml, /ownerPhone:/, "farmer-marketplace.html must not hardcode ownerPhone");

    // 2. Nearby Machinery View Details, Machinery Details modal (SmartFarm), and My Bookings enforce "Contact details available after booking acceptance" and backend /owner-contact fetch
    const sfModalJs = fs.readFileSync(path.resolve(backendDir, "../smartfarm/src/components/MachineryDetailModal.jsx"), "utf8");
    const sfDataJs = fs.readFileSync(path.resolve(backendDir, "../smartfarm/src/data/machineryData.js"), "utf8");
    const sfApiJs = fs.readFileSync(path.resolve(backendDir, "../smartfarm/src/services/api.js"), "utf8");
    assert.match(farmerJs, /Owner Contact/);
    assert.match(farmerJs, /Contact details available after booking acceptance/);
    assert.match(farmerJs, /\/bookings\/\$\{encodeURIComponent\(key\)\}\/owner-contact/);
    assert.match(myBookingsJs, /Contact details available after booking acceptance/);
    assert.match(myBookingsJs, /\/bookings\/\$\{encodeURIComponent\(key\)\}\/owner-contact/);
    assert.match(sfModalJs, /Contact details available after booking acceptance/);
    assert.match(sfModalJs, /Completed Rentals/);
    assert.match(sfApiJs, /\/owner-contact/);
    assert.doesNotMatch(sfDataJs, /completed_rentals_count\)\s*\|\|\s*12/);

    // 3. Browser storage cache sanitizer strips phone numbers from cached API payloads
    const localMap = new Map();
    const sessionMap = new Map();
    const apiContext = vm.createContext({
        window: null,
        URL,
        URLSearchParams,
        JSON,
        Date,
        Set,
        Map,
        Object,
        Array,
        String,
        Number,
        Boolean,
        Math,
        localStorage: {
            getItem: (k) => (localMap.has(k) ? localMap.get(k) : null),
            setItem: (k, v) => localMap.set(k, String(v)),
            removeItem: (k) => localMap.delete(k),
            get length() { return localMap.size; },
            key: (i) => Array.from(localMap.keys())[i] || null
        },
        sessionStorage: {
            getItem: (k) => (sessionMap.has(k) ? sessionMap.get(k) : null),
            setItem: (k, v) => sessionMap.set(k, String(v)),
            removeItem: (k) => sessionMap.delete(k),
            get length() { return sessionMap.size; },
            key: (i) => Array.from(sessionMap.keys())[i] || null
        }
    });
    apiContext.window = Object.assign(apiContext, {
        location: { hostname: "127.0.0.1", protocol: "http:", href: "http://127.0.0.1:5500/farmer-dashboard.html", origin: "http://127.0.0.1:5500", pathname: "/farmer-dashboard.html", search: "" }
    });
    vm.runInContext(apiJs, apiContext, { filename: "api.js" });

    apiContext.AgriMachApi.writeCache("/bookings/farmer", [
        { id: 11, status: "accepted", owner_name: "Mahesh Gowda", owner_phone: "+91 9845011223", phone: "+91 9845011223" }
    ]);
    for (const stored of [...localMap.values(), ...sessionMap.values()]) {
        assert.doesNotMatch(stored, /9845011223/, "Browser storage cache must never retain phone numbers");
        assert.doesNotMatch(stored, /owner_phone/, "Browser storage cache must strip owner_phone key");
    }

    // 4. Execute View Details modal rendering logic across pending, accepted, rejected/cancelled, and completed rentals = 0
    function makeEl(tagName = "div") {
        const listeners = {};
        const el = {
            tagName: tagName.toUpperCase(),
            id: "",
            className: "",
            textContent: "",
            _innerHTML: "",
            href: "",
            value: "",
            min: "",
            hidden: false,
            disabled: false,
            open: false,
            checked: false,
            scrollTop: 0,
            children: [],
            dataset: {},
            style: { setProperty() {} },
            attributes: {},
            classList: {
                _set: new Set(),
                add(...c) { c.forEach(x => this._set.add(x)); },
                remove(...c) { c.forEach(x => this._set.delete(x)); },
                toggle(c, f) {
                    if (f === undefined) {
                        if (this._set.has(c)) { this._set.delete(c); return false; }
                        this._set.add(c);
                        return true;
                    }
                    if (f) this._set.add(c);
                    else this._set.delete(c);
                    return Boolean(f);
                },
                contains(c) { return this._set.has(c); }
            },
            setAttribute(k, v) { this.attributes[k] = String(v); },
            getAttribute(k) { return this.attributes[k] ?? null; },
            append(...nodes) {
                for (const n of nodes) {
                    if (n != null) this.children.push(typeof n === "string" ? { textContent: n, children: [], innerHTML: "" } : n);
                }
            },
            replaceChildren(...nodes) { this.children = []; this.append(...nodes); },
            addEventListener(evt, fn) { (listeners[evt] ||= []).push(fn); },
            querySelectorAll: () => [],
            querySelector: () => null,
            closest: () => null,
            scrollIntoView: () => {},
            contains: () => false,
            showModal() { this.open = true; },
            close() { this.open = false; },
            focus() {},
            set innerHTML(val) { this._innerHTML = String(val); },
            get innerHTML() { return this._innerHTML; }
        };
        return el;
    }

    function collectText(node) {
        if (!node) return "";
        const own = [node.textContent, node._innerHTML ? node._innerHTML.replace(/<[^>]+>/g, " ") : ""].filter(Boolean).join(" ");
        const kids = Array.isArray(node.children) ? node.children.map(collectText).join(" ") : "";
        return `${own} ${kids}`.replace(/\s+/g, " ").trim();
    }

    const ids = new Map();
    const registerEl = (id, tag = "div") => {
        const el = makeEl(tag);
        el.id = id;
        ids.set(id, el);
        return el;
    };
    const bodyEl = registerEl("machineryDetailsBody");
    registerEl("machineryDetailsModal", "dialog");
    const chatBtn = registerEl("detailsChatOwnerButton", "button");

    let ownerContactCalls = 0;
    let bookingState = "pending";
    const farmerContext = vm.createContext({
        window: null,
        document: {
            hidden: false,
            getElementById: (id) => ids.get(id) || registerEl(id),
            querySelectorAll: () => [],
            querySelector: () => null,
            createElement: (tag) => makeEl(tag),
            addEventListener: () => {}
        },
        localStorage: {
            getItem: (k) => (k === "token" ? "farmer-jwt" : k === "user" ? JSON.stringify({ id: 1, role: "farmer", selected_latitude: 12.561, selected_longitude: 75.387, selected_location: "Sullia" }) : null),
            setItem: () => {},
            removeItem: () => {}
        },
        navigator: { onLine: true },
        location: { search: "", pathname: "/farmer-dashboard.html", protocol: "http:", replace: () => {}, assign: () => {} },
        URLSearchParams,
        Promise,
        Set,
        Map,
        Date,
        Math,
        Number,
        String,
        Array,
        Object,
        JSON,
        Intl,
        AbortController,
        encodeURIComponent,
        setInterval: () => 1,
        clearInterval: () => {},
        setTimeout: (fn) => { return 1; },
        clearTimeout: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        matchMedia: () => ({ matches: false }),
        L: {
            map: () => ({ setView() { return this; }, fitBounds() {}, invalidateSize() {}, on() { return this; } }),
            tileLayer: () => ({ addTo() { return this; }, on() { return this; } }),
            layerGroup: () => ({ addTo() { return this; }, clearLayers() {} }),
            circle: () => ({ addTo() { return this; }, setLatLng() {}, setRadius() {} }),
            circleMarker: () => ({ addTo() { return this; }, bindPopup() { return this; }, setLatLng() {} }),
            marker: () => ({ addTo() { return this; }, bindPopup() { return this; }, setLatLng() {} }),
            divIcon: () => ({})
        },
        console: { log: () => {}, warn: () => {}, error: () => {}, debug: () => {} },
        AgriMachApi: {
            request: async (route) => {
                if (route.startsWith("/bookings/") && route.endsWith("/owner-contact")) {
                    ownerContactCalls++;
                    if (bookingState !== "accepted") {
                        const err = new Error("Forbidden");
                        err.status = 403;
                        throw err;
                    }
                    return { booking_id: 501, owner_name: "Suresh Gowda", owner_phone: "+91 9876501234" };
                }
                if (route === "/bookings/farmer") {
                    return [{
                        id: 501,
                        machinery_id: 77,
                        status: bookingState,
                        owner_name: "Suresh Gowda",
                        machinery_name: "Mahindra Tractor",
                        booking_date: "2026-12-01",
                        booking_end_date: "2026-12-01",
                        start_time: "08:00",
                        end_time: "17:00",
                        estimated_total: 1500
                    }];
                }
                if (route.startsWith("/machinery/public/77")) {
                    return {
                        id: 77, owner_id: 9, name: "Mahindra Tractor", type: "Tractor",
                        price: 1500, price_unit: "day", location: "Sullia", latitude: 12.561, longitude: 75.387,
                        availability: true, owner_name: "Suresh Gowda", completed_rentals_count: bookingState === "accepted" ? 3 : 0,
                        accepted_bookings: []
                    };
                }
                return [];
            }
        }
    });
    farmerContext.window = farmerContext;
    vm.runInContext(farmerJs, farmerContext, { filename: "farmer.js" });
    await new Promise(r => setTimeout(r, 20));

    // Pending booking: shows real owner name, Completed Rentals = 0, Owner Contact = "Contact details available after booking acceptance", and does NOT call /owner-contact
    const machinePending = {
        id: 77, owner_id: 9, name: "Mahindra Tractor", type: "Tractor",
        price: 1500, price_unit: "day", location: "Sullia", latitude: 12.561, longitude: 75.387,
        availability: true, owner_name: "Suresh Gowda", completed_rentals_count: 0, accepted_bookings: []
    };
    await farmerContext.openMachineDetailsModal(machinePending);
    await new Promise(r => setTimeout(r, 20));
    const pendingText = collectText(bodyEl);
    assert.match(pendingText, /Suresh Gowda/, "Must show real DB owner name");
    assert.match(pendingText, /Completed Rentals\s+0/, "Must display real DB Completed Rentals even when 0");
    assert.match(pendingText, /Owner Contact\s+Contact details available after booking acceptance/, "Must show 'Contact details available after booking acceptance' before acceptance");
    assert.doesNotMatch(pendingText, /9876501234/, "Must NOT reveal owner phone on pending booking");
    assert.equal(ownerContactCalls, 0, "Must NOT fetch /owner-contact while booking is pending");
    assert.equal(chatBtn.hidden, true);

    // Owner accepts booking -> opens View Details -> calls backend /owner-contact and renders phone number
    bookingState = "accepted";
    await farmerContext.openMachineDetailsModal({ ...machinePending, completed_rentals_count: 3 });
    await new Promise(r => setTimeout(r, 20));
    const acceptedText = collectText(bodyEl);
    assert.ok(ownerContactCalls >= 1, "Must fetch authorized phone from /api/bookings/:id/owner-contact when accepted");
    assert.match(acceptedText, /Completed Rentals\s+3/, "Must display updated completed rentals count");
    assert.match(acceptedText, /Owner Contact\s+\+91 9876501234/, "Must reveal owner's registered phone number after acceptance");
    assert.equal(chatBtn.hidden, false);

    // Booking is rejected or cancelled -> immediately hides owner phone number again
    bookingState = "cancelled";
    await farmerContext.loadFarmerBookings();
    await new Promise(r => setTimeout(r, 20));
    const cancelledText = collectText(bodyEl);
    assert.match(cancelledText, /Owner Contact\s+Contact details available after booking acceptance/, "Must hide phone again after cancellation/rejection");
    assert.doesNotMatch(cancelledText, /9876501234/, "Must NOT keep stale phone after cancellation/rejection");
    assert.equal(chatBtn.hidden, true);
});
