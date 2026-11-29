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
            addEventListener: () => {},
            removeEventListener: () => {}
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

    // Owner accepts booking -> View Details STILL hides owner phone number, while authorized booking workflow (#farmerBookingList) unlocks it
    bookingState = "accepted";
    await farmerContext.openMachineDetailsModal({ ...machinePending, completed_rentals_count: 3 });
    await new Promise(r => setTimeout(r, 20));
    const acceptedText = collectText(bodyEl);
    assert.match(acceptedText, /Completed Rentals\s+3/, "Must display updated completed rentals count");
    assert.doesNotMatch(acceptedText, /9876501234/, "View Details must never display owner phone number even when accepted");
    assert.match(acceptedText, /Contact details available after booking acceptance/);
    assert.equal(chatBtn.hidden, false);

    // Authorized booking workflow (#farmerBookingList) unlocks phone when accepted & hides it again when cancelled/rejected
    assert.ok(ownerContactCalls >= 1, "Authorized booking workflow fetches /owner-contact for accepted booking");
    assert.match(collectText(ids.get("farmerBookingList")), /\+91 9876501234/, "Accepted booking card reveals owner phone");

    bookingState = "cancelled";
    await farmerContext.loadFarmerBookings();
    await new Promise(r => setTimeout(r, 20));
    const cancelledText = collectText(bodyEl);
    assert.match(cancelledText, /Owner Contact\s+Contact details available after booking acceptance/, "Must hide phone again after cancellation/rejection");
    assert.doesNotMatch(cancelledText, /9876501234/, "Must NOT keep stale phone after cancellation/rejection");
    assert.doesNotMatch(collectText(ids.get("farmerBookingList")), /9876501234/, "Cancelled booking card revokes owner phone");
    assert.equal(chatBtn.hidden, true);
});

test("Farmer Dashboard 2.0 UI: hero CTA, collapsible filters, price range, branded map coordinates, booking tabs, and full expandable booking history", () => {
    const farmerHtml = fs.readFileSync(path.join(frontendDir, "farmer-dashboard.html"), "utf8");
    const farmerJs = fs.readFileSync(path.join(frontendDir, "farmer.js"), "utf8");
    const marketplaceCss = fs.readFileSync(path.join(frontendDir, "css", "marketplace.css"), "utf8");

    // 1. Split Hero Banner, Champagne Gold Highlight, Curved Divider, Tractor Photo & Confirmed Location Card
    assert.match(farmerHtml, /class="nearby-hero nearby-hero--split"/);
    assert.match(farmerHtml, /class="hero-highlight-gold"[^>]*data-i18n="farmerDashboard\.headingHighlight"[^>]*>Machinery</);
    assert.match(farmerHtml, /class="nearby-hero-curve-desktop"/);
    assert.match(farmerHtml, /src="images\/hero-tractor-farmland\.jpg"[^>]*class="nearby-hero-photo"/);
    assert.match(farmerHtml, /id="heroBrowseMachineryBtn"/);
    assert.match(farmerHtml, /id="heroBookingsJumpBtn"[^>]*>Your Booking Requests</);
    assert.match(farmerHtml, /id="farmerLocationName"/);
    const themeCss = fs.readFileSync(path.join(frontendDir, "css", "theme-system.css"), "utf8");
    assert.doesNotMatch(themeCss, /\.nearby-hero[^{]*\{/, "theme-system.css must not override the Farmer Dashboard split hero background");

    // 2. Collapsible Search & Filters + 1-25 km Distance + Explicit Min/Max Price Controls
    assert.match(farmerHtml, /id="openFiltersBtn"[^>]*aria-expanded="false"/);
    assert.match(farmerHtml, /id="machineryFilters"[^>]*hidden/);
    assert.match(farmerHtml, /id="distanceRangeSlider"[^>]*min="1"[^>]*max="25"/);
    assert.match(farmerHtml, /id="minPrice"/);
    assert.match(farmerHtml, /id="maxPrice"/);
    assert.match(farmerHtml, /id="priceRangeSlider"/);
    assert.match(farmerHtml, /id="activeFilterChips"/);
    assert.match(farmerHtml, /id="resetFiltersBtn"/);
    assert.match(farmerJs, /function syncPriceInputsToUI/);

    // 3. Map Toolbar, Actual Coordinates & Preview Markers
    assert.match(farmerHtml, /id="mapListingsCountBadge"/);
    assert.match(farmerHtml, /id="fitMapBoundsBtn"/);
    assert.match(farmerJs, /function fitAllMapPins/);
    assert.match(farmerJs, /Pickup GPS:/);
    assert.match(marketplaceCss, /\.machinery-map-marker\s*\{/);

    // 4. Your Booking Requests: 5 Status Tabs (All, Pending, Accepted, Rejected, Cancelled), All History, Expandable Details, Accepted-Only Contact & Chat
    assert.match(farmerHtml, /id="farmerBookingTabs"/);
    for (const st of ["all", "pending", "accepted", "rejected", "cancelled"]) {
        assert.match(farmerHtml, new RegExp(`data-status="${st}"`), `Booking tabs missing status "${st}"`);
    }
    assert.match(farmerJs, /function renderFarmerBookingsList/);
    assert.match(farmerJs, /expandedFarmerBookingIds/);
    assert.match(farmerJs, /farmer-booking-expand-btn/);
    assert.match(farmerJs, /farmer-booking-details-panel/);
    assert.doesNotMatch(farmerJs, /data\.slice\(0,\s*10\)/, "Must allow accessing all farmer booking history without 10-card truncation");

    // 5. Visual Design Tokens (#103D30, #087F5B, #F2C14E, #F6F8F5)
    assert.match(marketplaceCss, /#103D30/);
    assert.match(marketplaceCss, /#087F5B/);
    assert.match(marketplaceCss, /#F2C14E/);
    assert.match(marketplaceCss, /#F6F8F5/);

    // 6. Filter Section Lucide Icons & Zero Oversized Black SVGs
    const filterSectionMatch = farmerHtml.match(/<section class="farmer-marketplace-filter-card"[\s\S]*?<\/section>/);
    assert.ok(filterSectionMatch, "farmer-dashboard.html must contain farmer-marketplace-filter-card");
    const filterMarkup = filterSectionMatch[0];
    for (const iconName of [
        "calendar-check",
        "gauge",
        "package",
        "calendar-days",
        "clock",
        "clock-arrow-right",
        "map-pin",
        "indian-rupee",
        "tractor",
        "sliders-horizontal"
    ]) {
        assert.ok(filterMarkup.includes(`data-lucide="${iconName}"`), `Filter section missing Lucide icon: ${iconName}`);
    }
    const filterSvgs = filterMarkup.match(/<svg\b[^>]*>/g) || [];
    assert.ok(filterSvgs.length >= 10, "Expected explicit Lucide SVG icons in filter card");
    for (const svgTag of filterSvgs) {
        assert.match(svgTag, /\bwidth="\d+"/, `Filter SVG must declare explicit width: ${svgTag}`);
        assert.match(svgTag, /\bheight="\d+"/, `Filter SVG must declare explicit height: ${svgTag}`);
        assert.match(svgTag, /\bfill="none"/, `Filter SVG must set fill="none" to prevent black blobs: ${svgTag}`);
        assert.match(svgTag, /\bstroke="[^"]+"/, `Filter SVG must declare stroke color: ${svgTag}`);
    }
    assert.doesNotMatch(filterMarkup, /📍|🚜|🌾|⚙️|🌴|🛸|🚛|🛠️|✨/, "Filter section must use Lucide SVGs instead of emojis");
    assert.match(marketplaceCss, /\.filter-label-icon-box\s*\{/);
    assert.match(marketplaceCss, /\.farmer-marketplace-filter-card\s+\.filter-field-icon\s*\{[\s\S]*stroke:\s*#087F5B;/);
});

test("Farmer Dashboard 2.0 runtime behavior: booking status tabs, >10 booking history, expandable details, and strict accepted-only owner phone/chat gating", async () => {
    const farmerJs = fs.readFileSync(path.join(frontendDir, "farmer.js"), "utf8");
    const makeEl = (tagName = "div", id = "") => {
        const listeners = {};
        const classes = new Set();
        const attrs = {};
        const el = {
            tagName: tagName.toUpperCase(),
            id,
            className: "",
            textContent: "",
            _innerHTML: "",
            href: "",
            value: "",
            min: "",
            max: "",
            step: "",
            hidden: false,
            disabled: false,
            open: false,
            children: [],
            dataset: {},
            style: { setProperty() {} },
            classList: {
                add: (...c) => c.forEach(x => classes.add(x)),
                remove: (...c) => c.forEach(x => classes.delete(x)),
                toggle: (c, f) => {
                    if (f === undefined) {
                        if (classes.has(c)) { classes.delete(c); return false; }
                        classes.add(c); return true;
                    }
                    if (f) classes.add(c); else classes.delete(c);
                    return Boolean(f);
                },
                contains: c => classes.has(c)
            },
            setAttribute(k, v) { attrs[k] = String(v); },
            getAttribute(k) { return attrs[k] ?? null; },
            append(...nodes) {
                nodes.forEach(n => { if (n && typeof n === "object") el.children.push(n); });
            },
            replaceChildren(...nodes) { el.children = []; el.append(...nodes); },
            addEventListener(evt, fn) { (listeners[evt] ||= []).push(fn); },
            dispatchClick() { (listeners.click || []).forEach(fn => fn({ target: el })); },
            querySelectorAll: () => [],
            querySelector: () => null,
            closest: () => null,
            scrollIntoView: () => {},
            contains: () => false,
            showModal() { el.open = true; },
            close() { el.open = false; },
            focus() {},
            set innerHTML(v) { el._innerHTML = String(v); },
            get innerHTML() { return el._innerHTML; }
        };
        return el;
    };

    const collectText = (node) => {
        if (!node) return "";
        const own = [node.textContent, node._innerHTML ? node._innerHTML.replace(/<[^>]+>/g, " ") : ""].filter(Boolean).join(" ");
        const kids = Array.isArray(node.children) ? node.children.map(collectText).join(" ") : "";
        return `${own} ${kids}`.replace(/\s+/g, " ").trim();
    };

    const findByClass = (root, cls, acc = []) => {
        if (!root) return acc;
        if (String(root.className || "").split(/\s+/).includes(cls)) acc.push(root);
        if (Array.isArray(root.children)) root.children.forEach(ch => findByClass(ch, cls, acc));
        return acc;
    };

    const ids = new Map();
    const reg = (id, tag = "div") => {
        const el = makeEl(tag, id);
        ids.set(id, el);
        return el;
    };
    const bookingListEl = reg("farmerBookingList");
    const countAll = reg("farmerBookingCountAll", "span");
    const countPending = reg("farmerBookingCountPending", "span");
    const countAccepted = reg("farmerBookingCountAccepted", "span");
    const countRejected = reg("farmerBookingCountRejected", "span");
    const countCancelled = reg("farmerBookingCountCancelled", "span");

    const tabBtns = ["all", "pending", "accepted", "rejected", "cancelled"].map(st => {
        const b = makeEl("button");
        b.dataset.status = st;
        return b;
    });
    const tabsContainer = reg("farmerBookingTabs");
    tabsContainer.querySelectorAll = () => tabBtns;

    // 12 bookings spanning all statuses to prove >10 history access & tab counts
    const sampleBookings = [
        ...Array.from({ length: 8 }, (_, idx) => ({
            id: 100 + idx,
            machinery_id: 1,
            status: "pending",
            machinery_name: `Tractor #${idx + 1}`,
            machinery_type: "Tractor",
            booking_date: "2026-12-05",
            booking_end_date: "2026-12-06",
            start_time: "08:00",
            end_time: "17:00",
            estimated_total: 2400,
            owner_name: "Mahesh",
            pickup_location: "Sullia",
            pickup_latitude: 12.562,
            pickup_longitude: 75.388
        })),
        {
            id: 201,
            machinery_id: 2,
            status: "accepted",
            machinery_name: "Accepted Harvester",
            machinery_type: "Harvester",
            booking_date: "2026-12-08",
            booking_end_date: "2026-12-09",
            start_time: "07:00",
            end_time: "18:00",
            estimated_total: 5200,
            owner_name: "Raghav",
            pickup_location: "Bellare",
            pickup_latitude: 12.571,
            pickup_longitude: 75.394
        },
        {
            id: 202,
            machinery_id: 3,
            status: "rejected",
            machinery_name: "Rejected Sprayer",
            machinery_type: "Adike (Arecanut) Sprayer",
            booking_date: "2026-12-10",
            booking_end_date: "2026-12-10",
            start_time: "08:00",
            end_time: "12:00",
            estimated_total: 900,
            owner_name: "Kiran",
            pickup_location: "Jalsoor"
        },
        {
            id: 203,
            machinery_id: 4,
            status: "cancelled",
            machinery_name: "Cancelled Tiller",
            machinery_type: "Power Tiller",
            booking_date: "2026-12-11",
            booking_end_date: "2026-12-11",
            start_time: "09:00",
            end_time: "13:00",
            estimated_total: 1100,
            owner_name: "Arjun",
            pickup_location: "KVG"
        },
        {
            id: 204,
            machinery_id: 5,
            status: "pending",
            machinery_name: "Drone 12",
            machinery_type: "Agricultural Drone",
            booking_date: "2026-12-12",
            booking_end_date: "2026-12-12",
            start_time: "08:00",
            end_time: "10:00",
            estimated_total: 1800,
            owner_name: "Vikas",
            pickup_location: "Subrahmanya"
        }
    ];

    const ctx = vm.createContext({
        window: null,
        document: {
            hidden: false,
            activeElement: null,
            getElementById: (id) => ids.get(id) || reg(id),
            querySelectorAll: () => [],
            querySelector: () => null,
            createElement: (tag) => makeEl(tag),
            addEventListener: () => {},
            removeEventListener: () => {}
        },
        localStorage: {
            getItem: (k) => (k === "token" ? "farmer-jwt" : k === "user" ? JSON.stringify({ id: 7, role: "farmer", selected_latitude: 12.561, selected_longitude: 75.387, selected_location: "Sullia" }) : null),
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
        setTimeout: () => 1,
        clearTimeout: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        matchMedia: () => ({ matches: false }),
        L: {
            map: () => ({ setView() { return this; }, fitBounds() {}, invalidateSize() {}, panTo() {}, on() { return this; } }),
            tileLayer: () => ({ addTo() { return this; }, on() { return this; } }),
            layerGroup: () => ({ addTo() { return this; }, clearLayers() {}, eachLayer() {} }),
            circle: () => ({ addTo() { return this; }, setLatLng() {}, setRadius() {} }),
            circleMarker: () => ({ addTo() { return this; }, bindPopup() { return this; }, setLatLng() {} }),
            marker: () => ({ addTo() { return this; }, bindPopup() { return this; }, on() { return this; }, setLatLng() {} }),
            divIcon: () => ({})
        },
        console: { log: () => {}, warn: () => {}, error: () => {}, debug: () => {} },
        AgriMachApi: {
            request: async (route) => {
                if (route === "/bookings/farmer") return sampleBookings;
                if (route === "/bookings/201/owner-contact") return { booking_id: 201, owner_name: "Raghav", owner_phone: "+91 9988776655" };
                return [];
            }
        }
    });
    ctx.window = ctx;
    vm.runInContext(farmerJs, ctx, { filename: "farmer.js" });
    await new Promise(r => setTimeout(r, 25));

    // All 12 bookings rendered (no 10-card limit) + accurate status counts
    assert.equal(countAll.textContent, "12");
    assert.equal(countPending.textContent, "9");
    assert.equal(countAccepted.textContent, "1");
    assert.equal(countRejected.textContent, "1");
    assert.equal(countCancelled.textContent, "1");
    assert.equal(bookingListEl.children.length, 12, "Must render full booking history (>10 bookings)");

    // Filter via "Accepted" tab -> shows only Accepted booking with authorized phone + Chat with Owner
    tabBtns[2].dispatchClick();
    assert.equal(bookingListEl.children.length, 1);
    const acceptedText = collectText(bookingListEl.children[0]);
    assert.match(acceptedText, /Accepted Harvester/);
    assert.match(acceptedText, /\+91 9988776655/, "Accepted booking must show verified owner phone");
    assert.match(acceptedText, /Chat with Owner/, "Accepted booking must allow Chat with Owner");

    // Expand booking details panel
    const expandBtn = findByClass(bookingListEl.children[0], "farmer-booking-expand-btn")[0];
    const detailsPanel = findByClass(bookingListEl.children[0], "farmer-booking-details-panel")[0];
    assert.equal(detailsPanel.hidden, true);
    expandBtn.dispatchClick();
    assert.equal(detailsPanel.hidden, false);
    assert.equal(expandBtn.getAttribute("aria-expanded"), "true");
    assert.match(collectText(detailsPanel), /Bellare/);
    assert.match(collectText(detailsPanel), /12\.5710, 75\.3940/);

    // Filter via "Pending" tab -> strictly hides owner phone & Chat with Owner
    tabBtns[1].dispatchClick();
    assert.equal(bookingListEl.children.length, 9);
    const pendingCardText = collectText(bookingListEl.children[0]);
    assert.doesNotMatch(pendingCardText, /Chat with Owner/, "Pending booking must NOT show Chat with Owner");
    assert.doesNotMatch(pendingCardText, /9988776655/, "Pending booking must NOT reveal owner phone");
    assert.match(pendingCardText, /Contact details available after booking acceptance/);
});

test("View Details 2.0: multi-listing gallery Prev/Next, availability preview, pickup map GPS, Back to Machinery navigation, and strict backend+UI PII redaction", async () => {
    const farmerHtml = fs.readFileSync(path.join(frontendDir, "farmer-dashboard.html"), "utf8");
    const farmerJs = fs.readFileSync(path.join(frontendDir, "farmer.js"), "utf8");
    const marketplaceCss = fs.readFileSync(path.join(frontendDir, "css", "marketplace.css"), "utf8");

    // 1. Markup & CSS assertions for gallery navigation, pickup map, schedule strip, clean light image framing & emerald Condition icon
    assert.match(farmerHtml, /id="backToMachineryHeaderBtn"/);
    assert.match(farmerHtml, /id="closeDetailsButton"[\s\S]*Back to Machinery/);
    assert.match(farmerHtml, /id="detailsBookNowButton"/);
    assert.match(farmerJs, /data-lucide="settings"[^>]*class="details-row-icon"|class="details-row-icon"\s+data-lucide="settings"/);
    assert.match(marketplaceCss, /\.details-hero-img-wrap[\s\S]*background:\s*#F6F8F5/);
    assert.doesNotMatch(marketplaceCss, /\.details-hero-img-wrap\s*\{[^}]*(#03170f|#06281b|#071F18|#0B2C22|radial-gradient)/i);
    assert.doesNotMatch(marketplaceCss, /\.details-thumb-btn\s*\{[^}]*(#03170f|#06281b|#071F18|#0B2C22)/i);
    assert.match(marketplaceCss, /\.details-hero-img[\s\S]*object-fit:\s*contain/);
    assert.doesNotMatch(marketplaceCss, /\.details-hero-img\s*\{[^}]*drop-shadow/i);
    assert.match(marketplaceCss, /\.details-row-icon[^{]*\{[\s\S]*#087F5B/);
    assert.match(marketplaceCss, /\.details-gallery-nav-btn/);
    assert.match(marketplaceCss, /\.details-pickup-map/);
    assert.match(marketplaceCss, /\.details-cal-day-pill\.is-booked/);
    assert.match(marketplaceCss, /@keyframes gallerySlideNext/);

    // 2. Backend defensive PII stripping guarantees zero phone/email leak even if extra fields appear in DB rows
    const dbPath = path.resolve(backendDir, "config/db.js");
    const origDb = require.cache[dbPath];
    const mockDb = new Module(dbPath);
    mockDb.filename = dbPath;
    mockDb.loaded = true;
    mockDb.exports = {
        async query(sql) {
            if (sql.includes("FROM nearby_public") || sql.includes("WHERE m.id = $1")) {
                return {
                    rows: [{
                        id: 301,
                        owner_id: 14,
                        name: "Kubota MU4501",
                        type: "Tractor",
                        brand: "Kubota",
                        model: "MU4501",
                        description: "Well-maintained 45 HP utility tractor.",
                        price: 1650,
                        price_unit: "day",
                        specifications: {
                            horsepower_hp: 45,
                            condition: "Excellent",
                            supported_features: ["4WD", "Power Steering"],
                            gallery: ["images/Mahindra Tractor in Sunny Fields.png", "images/Golden Hour Tractor in Farmland.png"]
                        },
                        location: "Bellare Main Road, Sullia",
                        latitude: 12.5742,
                        longitude: 75.3981,
                        image_url: "images/Mahindra Tractor in Sunny Fields.png",
                        availability: true,
                        availability_start_date: "2026-12-01",
                        availability_end_date: "2026-12-20",
                        availability_start_time: "07:00",
                        availability_end_time: "18:00",
                        owner_name: "Prakash Rai",
                        owner_phone: "+91 9000011111",
                        phone: "+91 9000011111",
                        email: "prakash@example.com",
                        completed_rentals_count: 8,
                        accepted_bookings: [],
                        distance_km: 3.4
                    }]
                };
            }
            return { rows: [] };
        }
    };
    require.cache[dbPath] = mockDb;
    const machineryRoutesPath = require.resolve("./machineryRoutes");
    delete require.cache[machineryRoutesPath];
    const machineryRoutes = require("./machineryRoutes");
    const app = express();
    app.use("/api/machinery", machineryRoutes);
    let server;
    await new Promise(resolve => { server = app.listen(0, "127.0.0.1", resolve); });
    try {
        const base = `http://127.0.0.1:${server.address().port}`;
        const listRes = await fetch(`${base}/api/machinery/public`);
        const detailRes = await fetch(`${base}/api/machinery/public/301`);
        const listJson = await listRes.json();
        const detailJson = await detailRes.json();
        for (const payload of [listJson[0], detailJson]) {
            assert.equal(payload.owner_name, "Prakash Rai");
            assert.equal(payload.owner_phone, undefined);
            assert.equal(payload.phone, undefined);
            assert.equal(payload.email, undefined);
            assert.doesNotMatch(JSON.stringify(payload), /9000011111|prakash@example\.com/);
        }
    } finally {
        await new Promise(resolve => server.close(resolve));
        delete require.cache[machineryRoutesPath];
        if (origDb) require.cache[dbPath] = origDb;
        else delete require.cache[dbPath];
    }

    // 3. Open multiple distinct listings in View Details VM context and test gallery cycling, coordinates map, booked dates, and zero phone exposure
    const makeEl = (tagName = "div", id = "") => {
        const listeners = {};
        const classes = new Set();
        const attrs = {};
        const el = {
            tagName: tagName.toUpperCase(),
            id,
            className: "",
            textContent: "",
            _innerHTML: "",
            src: "",
            alt: "",
            title: "",
            href: "",
            value: "",
            min: "",
            max: "",
            hidden: false,
            disabled: false,
            open: false,
            scrollTop: 0,
            children: [],
            dataset: {},
            style: { setProperty() {} },
            classList: {
                add: (...c) => c.forEach(x => classes.add(x)),
                remove: (...c) => c.forEach(x => classes.delete(x)),
                toggle: (c, f) => {
                    if (f === undefined) {
                        if (classes.has(c)) { classes.delete(c); return false; }
                        classes.add(c); return true;
                    }
                    if (f) classes.add(c); else classes.delete(c);
                    return Boolean(f);
                },
                contains: c => classes.has(c)
            },
            setAttribute(k, v) { attrs[k] = String(v); },
            getAttribute(k) { return attrs[k] ?? null; },
            append(...nodes) {
                nodes.forEach(n => { if (n && typeof n === "object") el.children.push(n); });
            },
            appendChild(n) { if (n && typeof n === "object") el.children.push(n); return n; },
            replaceChildren(...nodes) { el.children = []; el.append(...nodes); },
            addEventListener(evt, fn) { (listeners[evt] ||= []).push(fn); },
            dispatchClick() { (listeners.click || []).forEach(fn => fn({ target: el })); },
            querySelectorAll: () => [],
            querySelector: () => null,
            closest: () => null,
            scrollIntoView: () => {},
            contains: (c) => el.children.includes(c),
            showModal() { el.open = true; },
            close() { el.open = false; },
            focus() {},
            set innerHTML(v) { el._innerHTML = String(v); },
            get innerHTML() { return el._innerHTML; }
        };
        return el;
    };

    const collectText = (node) => {
        if (!node) return "";
        const own = [node.textContent, node._innerHTML ? node._innerHTML.replace(/<[^>]+>/g, " ") : ""].filter(Boolean).join(" ");
        const kids = Array.isArray(node.children) ? node.children.map(collectText).join(" ") : "";
        return `${own} ${kids}`.replace(/\s+/g, " ").trim();
    };

    const findById = (root, targetId) => {
        if (!root) return null;
        if (root.id === targetId) return root;
        for (const ch of root.children || []) {
            const match = findById(ch, targetId);
            if (match) return match;
        }
        return null;
    };

    const findByClass = (root, cls, acc = []) => {
        if (!root) return acc;
        if (String(root.className || "").split(/\s+/).includes(cls)) acc.push(root);
        for (const ch of root.children || []) findByClass(ch, cls, acc);
        return acc;
    };

    const ids = new Map();
    const reg = (id, tag = "div") => {
        const el = makeEl(tag, id);
        ids.set(id, el);
        return el;
    };
    const bodyEl = reg("machineryDetailsBody");
    const modalEl = reg("machineryDetailsModal", "dialog");
    const backHeaderBtn = reg("backToMachineryHeaderBtn", "button");
    let mapInitCoords = null;

    const multiListings = [
        {
            id: 401,
            name: "Mahindra Novo 605 Tractor",
            type: "Tractor",
            brand: "Mahindra",
            model: "Novo 605",
            description: "Heavy duty tractor with rotavator hitch.",
            price: 1900,
            price_unit: "day",
            location: "Subrahmanya Cross, Sullia",
            latitude: 12.6123,
            longitude: 75.4412,
            distance_km: 5.2,
            availability: true,
            availability_start_date: "2026-12-01",
            availability_end_date: "2026-12-30",
            image_url: "images/Mahindra Tractor in Sunny Fields.png",
            specifications: {
                horsepower_hp: 57,
                condition: "Excellent",
                supported_features: ["4WD", "Live PTO"],
                gallery: ["images/Golden Hour Tractor in Farmland.png"]
            },
            owner_name: "Devdas Bhat",
            owner_phone: "+91 9111122222",
            completed_rentals_count: 11,
            accepted_bookings: [{ booking_date: "2026-12-03", booking_end_date: "2026-12-04", start_time: "08:00", end_time: "17:00" }]
        },
        {
            id: 402,
            name: "Kaveri Adike Mist Sprayer",
            type: "Adike (Arecanut) Sprayer",
            brand: "Kaveri",
            model: "25L Pro",
            description: "High-reach jet mist sprayer for tall areca palms.",
            price: 750,
            price_unit: "day",
            location: "Jalsoor, Sullia",
            latitude: 12.5511,
            longitude: 75.3318,
            distance_km: 4.1,
            availability: true,
            availability_start_date: "2026-12-01",
            availability_end_date: "2026-12-15",
            image_url: "images/Areca Palm Orchard Sprayer in Mist.png",
            specifications: {
                tank_capacity_l: 25,
                condition: "Good",
                supported_features: ["Copper Lance", "Brass Nozzle"]
            },
            owner_name: "Shankara Gowda",
            phone: "+91 9333344444",
            completed_rentals_count: 4,
            accepted_bookings: []
        }
    ];

    const ctx = vm.createContext({
        window: null,
        document: {
            hidden: false,
            activeElement: null,
            getElementById: (id) => ids.get(id) || findById(bodyEl, id) || reg(id),
            querySelectorAll: () => [],
            querySelector: () => null,
            createElement: (tag) => makeEl(tag),
            addEventListener: () => {},
            removeEventListener: () => {}
        },
        localStorage: {
            getItem: () => null,
            setItem: () => {},
            removeItem: () => {}
        },
        navigator: { onLine: true },
        location: { search: "", pathname: "/farmer-dashboard.html", protocol: "http:", replace: () => {}, assign: () => {} },
        URLSearchParams,
        Promise, Set, Map, Date, Math, Number, String, Array, Object, JSON, Intl, AbortController, encodeURIComponent,
        setInterval: () => 1, clearInterval: () => {}, setTimeout: () => 1, clearTimeout: () => {},
        addEventListener: () => {}, removeEventListener: () => {},
        matchMedia: () => ({ matches: true }),
        L: {
            map: () => ({
                setView(pt) { mapInitCoords = pt; return this; },
                fitBounds() {}, invalidateSize() {}, panTo() {}, remove() {}, on() { return this; }
            }),
            tileLayer: () => ({ addTo() { return this; }, on() { return this; } }),
            layerGroup: () => ({ addTo() { return this; }, clearLayers() {}, eachLayer() {} }),
            circle: () => ({ addTo() { return this; }, setLatLng() {}, setRadius() {} }),
            circleMarker: () => ({ addTo() { return this; }, bindPopup() { return this; }, setLatLng() {} }),
            marker: () => ({ addTo() { return this; }, bindPopup() { return this; }, on() { return this; }, setLatLng() {} }),
            polyline: () => ({ addTo() { return this; } }),
            latLngBounds: () => ({}),
            divIcon: () => ({})
        },
        console: { log: () => {}, warn: () => {}, error: () => {}, debug: () => {} },
        AgriMachApi: {
            request: async (route) => {
                if (route === "/machinery/public/401") return multiListings[0];
                if (route === "/machinery/public/402") return multiListings[1];
                return [];
            }
        }
    });
    ctx.window = ctx;
    vm.runInContext(farmerJs, ctx, { filename: "farmer.js" });

    // Listing 1: 2-photo Tractor with booked dates & GPS coordinates & Back/Gallery navigation
    await ctx.openMachineDetailsModal(multiListings[0]);
    const tractorText = collectText(bodyEl);
    assert.match(tractorText, /Excellent/);
    assert.match(tractorText, /57 HP/);
    assert.match(tractorText, /Live PTO/);
    assert.match(tractorText, /Subrahmanya Cross, Sullia/);
    assert.match(tractorText, /12\.6123, 75\.4412/);
    assert.match(tractorText, /Devdas Bhat/);
    assert.doesNotMatch(tractorText, /9111122222/, "Listing 1 View Details must redact accidental owner_phone");
    assert.deepEqual([...mapInitCoords], [12.6123, 75.4412]);
    assert.ok(findById(bodyEl, "detailsPickupMap"), "Listing 1 View Details must render interactive pickup map");
    const conditionLabel = findByClass(bodyEl, "details-info-label").find(lbl => lbl._innerHTML.includes("Condition"));
    assert.ok(conditionLabel, "Condition row label must render inside machineryDetailsBody");
    assert.match(conditionLabel._innerHTML, /data-lucide="settings"/);
    assert.match(conditionLabel._innerHTML, /class="details-row-icon"/);
    assert.match(conditionLabel._innerHTML, /width="16"\s+height="16"/);
    assert.match(conditionLabel._innerHTML, /fill="none"/);

    const heroImg = findByClass(bodyEl, "details-hero-img")[0];
    const nextBtn = findById(bodyEl, "detailsGalleryNextBtn");
    const prevBtn = findById(bodyEl, "detailsGalleryPrevBtn");
    assert.equal(heroImg.src, "images/Mahindra Tractor in Sunny Fields.png");
    nextBtn.dispatchClick();
    assert.equal(heroImg.src, "images/Golden Hour Tractor in Farmland.png");
    prevBtn.dispatchClick();
    assert.equal(heroImg.src, "images/Mahindra Tractor in Sunny Fields.png");

    // Verify booked date range pill is disabled (cannot select confirmed booked date)
    const bookedDayBtn = findByClass(bodyEl, "details-cal-day-pill").find(btn => btn.dataset.date === "2026-12-03");
    assert.ok(bookedDayBtn, "Booked date pill must appear in details availability strip");
    assert.equal(bookedDayBtn.disabled, true, "Confirmed booked date must be disabled");

    // Verify Back to Machinery closes modal
    assert.equal(modalEl.open, true);
    backHeaderBtn.dispatchClick();
    assert.equal(modalEl.open, false);

    // Listing 2: Single-photo Adike Sprayer updates modal cleanly with its own details, coordinates, capacity & hides phone
    await ctx.openMachineDetailsModal(multiListings[1]);
    const sprayerText = collectText(bodyEl);
    assert.match(sprayerText, /25 litres/);
    assert.match(sprayerText, /Good/);
    assert.match(sprayerText, /Copper Lance/);
    assert.match(sprayerText, /Jalsoor, Sullia/);
    assert.match(sprayerText, /12\.5511, 75\.3318/);
    assert.match(sprayerText, /Shankara Gowda/);
    assert.doesNotMatch(sprayerText, /9333344444/, "Listing 2 View Details must redact accidental phone");
    assert.deepEqual([...mapInitCoords], [12.5511, 75.3318]);
    assert.equal(findById(bodyEl, "detailsGalleryNextBtn").disabled, true, "Single-photo listing disables Next control");
});
