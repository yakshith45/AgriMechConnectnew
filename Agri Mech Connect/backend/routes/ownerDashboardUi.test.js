const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const frontendDir = path.resolve(__dirname, "../../frontend");

test("owner-dashboard.html uses unified owner-dashboard.css, valid markup, hero status card, and single footer", () => {
    const html = fs.readFileSync(path.join(frontendDir, "owner-dashboard.html"), "utf8");

    assert.match(html, /href="css\/owner-dashboard\.css"/, "Must load dedicated owner-dashboard.css");
    assert.match(html, /images\/agrimachconnect-logo-dark\.png/, "Header must use dark logo on forest-green navbar");
    assert.doesNotMatch(html, /class="owner-nav-icon"\s+1\s+aria-hidden/, "Stray attribute on SVG must be removed");
    assert.doesNotMatch(html, /<\/svg\s+data-i18n=/, "Malformed </svg> closing tag attribute must be fixed");

    const footerMatches = html.match(/<footer\b/g) || [];
    assert.equal(footerMatches.length, 1, "owner-dashboard.html must render exactly one footer");

    for (const id of [
        "dashboardTop",
        "ownerHeroLocation",
        "ownerMachineryCount",
        "ownerBookingCount",
        "ownerAvailableCount",
        "ownerUnreadCount",
        "ownerPendingNavCount",
        "ownerUnreadNavCount",
        "ownerMap",
        "ownerListings",
        "ownerProfileAvatar",
        "ownerProfileDetails",
        "ownerStatDialog",
        "renewListingModal"
    ]) {
        assert.match(html, new RegExp(`id="${id}"`), `Missing expected element #${id}`);
    }

    // Pending Bookings and Recent Messages dashboard sections are removed cleanly
    for (const removedId of [
        "bookingRequests",
        "bookingList",
        "ownerPendingBadge",
        "recentMessages",
        "ownerRecentMessages",
        "ownerMessagesStatus",
        "ownerMessagesUnreadSummary",
        "ownerBookingDetailsModal"
    ]) {
        assert.equal(html.includes(`id="${removedId}"`), false, `Removed element #${removedId} should not remain on owner-dashboard.html`);
    }
    assert.equal(html.includes('href="#bookingRequests"'), false, "owner-dashboard.html should link to booking-requests.html instead of #bookingRequests");
    assert.ok(html.includes('href="booking-requests.html"'), "owner-dashboard.html must keep Booking Requests navigation link");
    assert.ok(html.includes('href="messages.html"'), "owner-dashboard.html must keep Messages navigation link");

    // Preserve remaining 7 sections in exact order
    const orderedMarkers = [
        '<header class="owner-header">',
        '<section class="owner-dashboard-hero">',
        '<section class="owner-summary-grid"',
        '<section class="owner-location-panel"',
        '<section class="owner-content-section" id="myMachinery"',
        '<section class="owner-profile-panel" id="ownerProfile"',
        '<footer class="owner-footer">'
    ];
    let lastIdx = -1;
    for (const marker of orderedMarkers) {
        const idx = html.indexOf(marker);
        assert.ok(idx > lastIdx, `Section out of order or missing: ${marker}`);
        lastIdx = idx;
    }
});

test("owner-dashboard.css contains cohesive theme, animations, contain media framing, responsive rules, and reduced motion", () => {
    const css = fs.readFileSync(path.join(frontendDir, "css/owner-dashboard.css"), "utf8");

    let open = 0;
    let close = 0;
    for (const ch of css) {
        if (ch === "{") open++;
        else if (ch === "}") close++;
    }
    assert.equal(open, close, "owner-dashboard.css braces must be balanced");

    for (const selectorOrKeyframe of [
        "@keyframes ownerNavGlowFlow",
        "@keyframes ownerHeroGradientShift",
        "@keyframes ownerHeroBeamSweep",
        "@keyframes ownerHeroOrbFloat",
        "@keyframes ownerSectionFadeIn",
        "@keyframes ownerTabPanelFade",
        "@keyframes ownerDropdownReveal",
        "@keyframes ownerDialogIn",
        "@keyframes ownerDialogOut",
        "@keyframes ownerCardReveal",
        ".lang-dropdown-menu",
        ".owner-hero-status-card",
        ".owner-card-media-overlay",
        "object-fit: contain;",
        ".owner-card-price-tag",
        ".owner-card-specs-chips",
        ".owner-empty-state",
        ".owner-profile-panel",
        "@media (prefers-reduced-motion: reduce)"
    ]) {
        assert.ok(css.includes(selectorOrKeyframe), `owner-dashboard.css missing ${selectorOrKeyframe}`);
    }

    assert.equal(css.includes("#bookingRequests"), false, "owner-dashboard.css should not retain #bookingRequests rules");
    assert.equal(css.includes("#recentMessages"), false, "owner-dashboard.css should not retain #recentMessages rules");
    assert.equal(css.includes(".owner-message-card"), false, "owner-dashboard.css should not retain .owner-message-card rules");
});

test("owner.js and booking-requests.js wire stat counter, tab switch, modal close transitions, and API routes", () => {
    const js = fs.readFileSync(path.join(frontendDir, "owner.js"), "utf8");
    const bookingJs = fs.readFileSync(path.join(frontendDir, "booking-requests.js"), "utf8");

    for (const token of [
        "function animateOwnerStatCount",
        "function closeOwnerDialogAnimated",
        "is-tab-switching",
        "owner-card-media-overlay",
        "owner-card-type-pill",
        "owner-card-price-tag",
        "owner-card-specs-chips",
        "owner-empty-state",
        "/machinery-owner",
        "/chat/conversations",
        "/chat/unread-count",
        "/renew"
    ]) {
        assert.ok(js.includes(token), `owner.js missing ${token}`);
    }
    assert.equal(js.includes("ownerRecentMessages"), false, "owner.js should not reference removed #ownerRecentMessages");

    assert.ok(bookingJs.includes("animateOwnerStatCount"), "booking-requests.js must animate pending counter");
    assert.ok(bookingJs.includes("closeOwnerDialogAnimated"), "booking-requests.js must support smooth modal close");
    assert.equal(bookingJs.includes("bookingContainer"), false, "booking-requests.js must use container rather than undeclared bookingContainer");
    const navCountIdx = bookingJs.indexOf("ownerPendingNavCount");
    const guardIdx = bookingJs.indexOf("if (!container) return;");
    assert.ok(navCountIdx > -1 && guardIdx > navCountIdx, "booking-requests.js must update stat/nav counts before returning when #bookingList is absent");
});

test("add-machinery page preserves all 6 steps and applies upgraded SaaS styles and animations", () => {
    const html = fs.readFileSync(path.join(frontendDir, "add-machinery.html"), "utf8");
    const css = fs.readFileSync(path.join(frontendDir, "css/add-machinery.css"), "utf8");
    const addJs = fs.readFileSync(path.join(frontendDir, "add-machinery.js"), "utf8");

    assert.match(html, /href="css\/owner-dashboard\.css"/, "add-machinery.html must load shared owner-dashboard.css");
    assert.match(html, /href="css\/add-machinery\.css"/, "add-machinery.html must load add-machinery.css");
    assert.match(html, /images\/agrimachconnect-logo-dark\.png/, "add-machinery.html header must use dark logo on forest-green navbar");
    assert.match(html, /class="mach-svg-icon"/, "add-machinery.html must render vector SVG icons");
    assert.doesNotMatch(html, /📝|🚜|⚙️|🏷️|🔢|🛡️|✨|📸|⏱️|💡|📍|🎯|📌|📅|💾|👁️/, "add-machinery.html must replace UI emojis with SVG icons");

    for (const stepId of ["step1Section", "step2Section", "step3Section", "step4Section", "step5Section", "step6Section", "ownerListingsSection", "listingPreviewModal", "publishSuccessModal"]) {
        assert.match(html, new RegExp(`id="${stepId}"`), `add-machinery.html missing #${stepId}`);
    }

    let open = 0;
    let close = 0;
    for (const ch of css) {
        if (ch === "{") open++;
        else if (ch === "}") close++;
    }
    assert.equal(open, close, "add-machinery.css braces must be balanced");

    for (const token of ["@keyframes machPageFadeIn", "@keyframes machHeroGradientShift", "@keyframes machHeroSweep", "@keyframes machCardReveal", "nav.listing-stepper", ".btn-prominent-upload.btn-accent", "object-fit: contain;", "@media (prefers-reduced-motion: reduce)"]) {
        assert.ok(css.includes(token), `add-machinery.css missing ${token}`);
    }

    assert.ok(addJs.includes("function initScrollReveal"), "add-machinery.js must include IntersectionObserver scroll reveal");
});

test("booking-requests page supports 3D flip cards, crisp Glassmorphism faces, active yellow nav underline, lazy pickup map, and vertical scrolling", () => {
    const html = fs.readFileSync(path.join(frontendDir, "booking-requests.html"), "utf8");
    const ownerDashHtml = fs.readFileSync(path.join(frontendDir, "owner-dashboard.html"), "utf8");
    const styleCss = fs.readFileSync(path.join(frontendDir, "css/style.css"), "utf8");
    const bookingJs = fs.readFileSync(path.join(frontendDir, "booking-requests.js"), "utf8");

    assert.match(html, /<body class="booking-requests-page">/, "booking-requests.html must apply booking-requests-page body class");
    assert.match(html, /href="booking-requests\.html"[^>]*class="active"[^>]*aria-current="page"/, "Booking Requests nav link must be marked active for current page");
    assert.ok(ownerDashHtml.includes("function syncOwnerHashNavActive"), "owner-dashboard.html must keep active underline synced on #myMachinery hash navigation");
    assert.match(html, /leaflet@1\.9\.4\/dist\/leaflet\.css/, "booking-requests.html must load Leaflet CSS for back-card booking maps");
    assert.match(html, /leaflet@1\.9\.4\/dist\/leaflet\.js/, "booking-requests.html must load Leaflet JS for back-card booking maps");
    assert.match(html, /id="bookingList"[^>]*class="owner-booking-grid"/, "booking-requests.html must use #bookingList.owner-booking-grid");

    let open = 0;
    let close = 0;
    for (const ch of styleCss) {
        if (ch === "{") open++;
        else if (ch === "}") close++;
    }
    assert.equal(open, close, "style.css braces must remain balanced");

    for (const cssRule of [
        "body.booking-requests-page",
        "body.booking-requests-page > header nav a:not(.btn)::after",
        "body.booking-requests-page > header nav a:not(.btn).active::after",
        "overflow-y: visible;",
        "z-index: 1200;",
        "perspective: 1600px;",
        "transform-style: preserve-3d;",
        "backface-visibility: hidden;",
        "transform: rotateY(180deg);",
        ".owner-flip-card",
        ".owner-flip-inner",
        ".owner-flip-face::before",
        ".owner-flip-front",
        ".owner-flip-front::before",
        ".owner-flip-back",
        ".owner-flip-back-scroll",
        ".owner-back-summary-btn",
        "backdrop-filter: blur(8px);",
        "backdrop-filter: none;",
        "rgba(242, 193, 78",
        "@media (prefers-reduced-motion: reduce)"
    ]) {
        assert.ok(styleCss.includes(cssRule), `style.css missing Booking Requests rule: ${cssRule}`);
    }

    const bookingCssStart = styleCss.indexOf("body.booking-requests-page {");
    const flipBackFooterEnd = styleCss.indexOf(".owner-inline-section-title", bookingCssStart);
    const bookingCardCss = styleCss.slice(bookingCssStart, flipBackFooterEnd);
    assert.equal(bookingCardCss.includes("will-change: transform"), false, "Booking cards must not hold resting will-change: transform layer that blurs text/images");

    for (const jsToken of [
        "function parseCoordinate",
        "function hasValidCoords",
        "function initInlineBookingMap",
        "function destroyInlineBookingMap",
        "function populateBookingBackDetails",
        "function setFaceInteractivity",
        "function buildGoogleMapsUrl",
        "flippedBookingIds",
        "inlineBookingMaps",
        "scrollWheelZoom: false",
        "View Details",
        "Back to Summary",
        "Open Pickup in Google Maps",
        "messages.html?machinery_id="
    ]) {
        assert.ok(bookingJs.includes(jsToken), `booking-requests.js missing ${jsToken}`);
    }

    assert.equal(bookingJs.includes("12.561, 75.387"), false, "booking-requests.js must not plot hardcoded Sullia center coordinates instead of real booking coordinates");
});

test("booking-requests.js renders 3D flip cards, flips between front summary and back details on click/Escape, lazily initializes Leaflet maps, and preserves booking actions", async () => {
    const vm = require("node:vm");
    const bookingJs = fs.readFileSync(path.join(frontendDir, "booking-requests.js"), "utf8");

    function createMockElement(tagName, id = "") {
        const classes = new Set();
        const attrs = {};
        const listeners = {};
        let innerHTML = "";
        let textContent = "";

        const el = {
            tagName: String(tagName || "div").toUpperCase(),
            id,
            children: [],
            hidden: false,
            inert: false,
            focused: false,
            dataset: {},
            style: {},
            parentElement: null,
            classList: {
                add: (...tokens) => tokens.forEach((t) => classes.add(t)),
                remove: (...tokens) => tokens.forEach((t) => classes.delete(t)),
                contains: (t) => classes.has(t),
                toggle: (t, force) => {
                    const next = force === undefined ? !classes.has(t) : Boolean(force);
                    if (next) classes.add(t);
                    else classes.delete(t);
                    return next;
                }
            },
            set className(val) {
                classes.clear();
                String(val || "").split(/\s+/).filter(Boolean).forEach((t) => classes.add(t));
            },
            get className() {
                return Array.from(classes).join(" ");
            },
            set innerHTML(val) {
                innerHTML = String(val ?? "");
            },
            get innerHTML() {
                return innerHTML;
            },
            set textContent(val) {
                textContent = String(val ?? "");
            },
            get textContent() {
                return textContent || innerHTML.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
            },
            setAttribute: (k, v) => {
                attrs[k] = String(v);
                if (k === "id") el.id = String(v);
            },
            removeAttribute: (k) => {
                delete attrs[k];
            },
            getAttribute: (k) => (k === "id" ? el.id : (attrs[k] ?? null)),
            focus: () => {
                el.focused = true;
            },
            append: (...nodes) => {
                for (const node of nodes) {
                    if (node && typeof node === "object") {
                        node.parentElement = el;
                        el.children.push(node);
                    }
                }
            },
            replaceChildren: (...nodes) => {
                el.children = [];
                el.append(...nodes);
            },
            addEventListener: (event, fn) => {
                if (!listeners[event]) listeners[event] = [];
                listeners[event].push(fn);
            },
            dispatchEvent: async (eventObj) => {
                const list = listeners[eventObj.type] || [];
                for (const fn of list) {
                    await fn({
                        stopPropagation: () => {},
                        preventDefault: () => {},
                        target: el,
                        ...eventObj
                    });
                }
            },
            querySelector: (selector) => {
                const wantClass = selector.startsWith(".") ? selector.slice(1) : null;
                function walk(node) {
                    if (!node || typeof node !== "object") return null;
                    if (wantClass && node.classList?.contains(wantClass)) return node;
                    if (wantClass && typeof node.innerHTML === "string" && node.innerHTML.includes(`class="${wantClass}"`)) {
                        return createMockElement("div");
                    }
                    for (const child of node.children || []) {
                        const found = walk(child);
                        if (found) return found;
                    }
                    return null;
                }
                return walk(el);
            },
            querySelectorAll: (selector) => {
                const matches = [];
                const wantClass = selector.startsWith(".") ? selector.slice(1) : null;
                function walk(node) {
                    if (!node || typeof node !== "object") return;
                    if (wantClass && node.classList?.contains(wantClass)) matches.push(node);
                    for (const child of node.children || []) walk(child);
                }
                walk(el);
                return matches;
            }
        };
        return el;
    }

    const bookingListEl = createMockElement("div", "bookingList");
    const messageEl = createMockElement("p", "bookingMessage");
    const pendingNavEl = createMockElement("span", "ownerPendingNavCount");
    const statCountEl = createMockElement("strong", "ownerBookingCount");
    const elementsById = {
        bookingList: bookingListEl,
        bookingMessage: messageEl,
        ownerPendingNavCount: pendingNavEl,
        ownerBookingCount: statCountEl
    };

    const sampleBookings = [
        {
            id: 101,
            machinery_id: 11,
            farmer_id: 21,
            machinery_name: "John Deere 5050D Tractor",
            machinery_type: "Tractor",
            booking_date: "2026-12-01",
            booking_end_date: "2026-12-03",
            start_time: "08:00",
            end_time: "17:00",
            rental_rate: 1800,
            rental_unit: "day",
            estimated_total: 5400,
            status: "pending",
            created_at: "2026-11-26T10:00:00Z",
            pickup_location: "KVG Road, Sullia",
            pickup_latitude: 12.5625,
            pickup_longitude: 75.3895,
            farmer_name: "Ramesh Gowda",
            farmer_phone: "+91 9448001122",
            farmer_email: "ramesh@example.com",
            farmer_location: "Jattipalla, Sullia",
            farmer_latitude: 12.5661,
            farmer_longitude: 75.3942,
            image_url: "images/tractor-test.jpg",
            specifications: { horsepower_hp: 50 }
        },
        {
            id: 102,
            machinery_id: 12,
            farmer_id: 22,
            machinery_name: "Kubota Combine Harvester",
            machinery_type: "Harvester",
            booking_date: "2026-12-05",
            booking_end_date: "2026-12-05",
            start_time: "09:30",
            end_time: "16:30",
            rental_rate: 3200,
            rental_unit: "day",
            estimated_total: 3200,
            status: "accepted",
            created_at: "2026-11-26T09:00:00Z",
            pickup_location: "Bellare Main Junction",
            pickup_latitude: 12.631,
            pickup_longitude: 75.351,
            farmer_name: "Suresh Rai",
            farmer_phone: "+91 9448003344",
            farmer_location: "Bellare Village",
            farmer_latitude: 12.635,
            farmer_longitude: 75.359,
            image_url: "images/harvester-test.jpg"
        },
        {
            id: 103,
            machinery_id: 13,
            farmer_id: 23,
            machinery_name: "Arecanut Mist Sprayer",
            machinery_type: "Adike (Arecanut) Sprayer",
            booking_date: "2026-12-08",
            booking_end_date: "2026-12-09",
            start_time: null,
            end_time: null,
            rental_rate: 950,
            rental_unit: "day",
            estimated_total: 1900,
            status: "rejected",
            created_at: "2026-11-25T15:00:00Z",
            pickup_location: "Subramanya Cross",
            pickup_latitude: 12.662,
            pickup_longitude: 75.611,
            farmer_name: "Mahesh Bhat",
            farmer_phone: null,
            farmer_location: null,
            farmer_latitude: null,
            farmer_longitude: null
        },
        {
            id: 104,
            machinery_id: 14,
            farmer_id: 24,
            machinery_name: "Agri Drone 16L",
            machinery_type: "Agricultural Drone",
            booking_date: "2026-12-10",
            booking_end_date: "2026-12-10",
            start_time: "07:00",
            end_time: "12:00",
            rental_rate: 2500,
            rental_unit: "day",
            estimated_total: 2500,
            status: "completed",
            created_at: "2026-11-24T11:00:00Z",
            pickup_location: "Aranthodu Center",
            pickup_latitude: 12.532,
            pickup_longitude: 75.432,
            farmer_name: "Kiran Shetty",
            farmer_phone: "+91 9845011223",
            farmer_location: "Aranthodu",
            farmer_latitude: 12.534,
            farmer_longitude: 75.435
        }
    ];

    const mapInstances = [];
    const statusPutCalls = [];
    let timerSeq = 0;
    const timers = new Map();

    const mockWindow = {
        setTimeout: (fn) => {
            const id = ++timerSeq;
            timers.set(id, fn);
            return id;
        },
        clearTimeout: (id) => {
            timers.delete(id);
        },
        setInterval: () => 1,
        clearInterval: () => {},
        confirm: () => true,
        matchMedia: () => ({ matches: false }),
        addEventListener: () => {},
        L: {
            divIcon: (opts) => opts,
            tileLayer: () => ({ addTo: () => {} }),
            marker: (coords, opts) => {
                const m = {
                    coords,
                    opts,
                    tooltip: null,
                    popup: null,
                    openedPopup: false,
                    addTo: (targetMap) => {
                        targetMap.markers.push(m);
                        return m;
                    },
                    bindTooltip: (text) => {
                        m.tooltip = text;
                        return m;
                    },
                    bindPopup: (html) => {
                        m.popup = html;
                        return m;
                    },
                    openPopup: () => {
                        m.openedPopup = true;
                        return m;
                    }
                };
                return m;
            },
            map: (el, options) => {
                const mapObj = {
                    el,
                    options,
                    center: null,
                    zoom: null,
                    bounds: null,
                    markers: [],
                    removed: false,
                    invalidateCount: 0,
                    setView: (center, zoom) => {
                        mapObj.center = center;
                        mapObj.zoom = zoom;
                        return mapObj;
                    },
                    fitBounds: (bounds) => {
                        mapObj.bounds = bounds;
                        return mapObj;
                    },
                    invalidateSize: () => {
                        mapObj.invalidateCount++;
                        mapObj.invalidated = true;
                    },
                    remove: () => {
                        mapObj.removed = true;
                    }
                };
                mapInstances.push(mapObj);
                return mapObj;
            }
        },
        AgriMachNetwork: {
            renderSkeleton: () => {},
            clearSkeleton: () => {},
            registerRefresh: () => {}
        }
    };
    mockWindow.window = mockWindow;

    const sandbox = {
        ...mockWindow,
        console,
        JSON,
        Number,
        String,
        Boolean,
        Date,
        Intl,
        Math,
        Array,
        Set,
        Map,
        Promise,
        encodeURIComponent,
        document: {
            getElementById: (id) => elementsById[id] || null,
            createElement: (tag) => createMockElement(tag)
        },
        localStorage: {
            getItem: (key) => {
                if (key === "token") return "owner-jwt-token";
                if (key === "user") return JSON.stringify({ id: 5, role: "owner", name: "Owner" });
                return null;
            },
            setItem: () => {}
        },
        AgriMachApi: {
            request: async (url, opts = {}) => {
                if (url === "/bookings/owner") return sampleBookings;
                if (url.endsWith("/status") && opts.method === "PUT") {
                    statusPutCalls.push({ url, body: JSON.parse(opts.body) });
                    return { message: "Booking Successfully Accepted" };
                }
                return {};
            }
        }
    };

    vm.runInNewContext(bookingJs, sandbox);
    await new Promise((resolve) => setTimeout(resolve, 25));

    assert.equal(bookingListEl.children.length, 4, "All 4 booking flip cards should be rendered");
    assert.equal(pendingNavEl.textContent, "1", "Nav badge should reflect 1 pending booking");
    assert.equal(statCountEl.textContent, "1", "Stat card should reflect 1 pending booking");
    assert.equal(mapInstances.length, 0, "Leaflet maps must NOT load before View Details flips a card");

    const card1 = bookingListEl.children[0];
    assert.ok(card1.classList.contains("owner-flip-card"), "Card must use owner-flip-card container");
    assert.equal(card1.classList.contains("is-flipped"), false, "Card 1 must start showing the front summary");

    const frontFace1 = card1.querySelectorAll(".owner-flip-front")[0];
    const backFace1 = card1.querySelectorAll(".owner-flip-back")[0];
    assert.equal(frontFace1.getAttribute("aria-hidden"), "false");
    assert.equal(frontFace1.inert, false);
    assert.equal(backFace1.getAttribute("aria-hidden"), "true");
    assert.equal(backFace1.inert, true);
    assert.equal(backFace1.children.length, 0, "Back face details stay unmounted until flipped");

    const viewBtn1 = card1.querySelectorAll(".owner-view-details-btn")[0];
    assert.equal(viewBtn1.getAttribute("aria-expanded"), "false");

    // Flip Card 1 to Back Face
    await viewBtn1.dispatchEvent({ type: "click" });
    assert.equal(card1.classList.contains("is-flipped"), true, "Clicking View Details must flip Card 1");
    assert.equal(viewBtn1.getAttribute("aria-expanded"), "true");
    assert.equal(frontFace1.getAttribute("aria-hidden"), "true");
    assert.equal(frontFace1.inert, true);
    assert.equal(backFace1.getAttribute("aria-hidden"), "false");
    assert.equal(backFace1.inert, false);
    assert.equal(mapInstances.length, 1, "Flipping Card 1 must lazily initialize 1 Leaflet map");
    assert.equal(mapInstances[0].options.scrollWheelZoom, false, "Back-card map must not hijack scroll");
    assert.equal(mapInstances[0].markers.length, 2, "Card 1 map must render both pickup and farmer markers");
    assert.deepEqual(Array.from(mapInstances[0].markers[0].coords), [12.5625, 75.3895]);
    assert.deepEqual(Array.from(mapInstances[0].markers[1].coords), [12.5661, 75.3942]);

    // Flush queued invalidateSize timers to ensure map recalculates size after CSS 3D flip
    for (const [id, fn] of Array.from(timers.entries())) {
        timers.delete(id);
        fn();
    }
    assert.ok(mapInstances[0].invalidateCount >= 2, "Map should re-invalidate size during and after 3D flip");

    // Verify full back-side content and actions
    const backScroll1 = backFace1.querySelectorAll(".owner-flip-back-scroll")[0];
    const backHtml1 = backScroll1.children.map((c) => `${c.innerHTML}\n${c.children.map((sub) => sub.innerHTML).join("\n")}`).join("\n");
    assert.ok(backHtml1.includes("Ramesh Gowda"));
    assert.ok(backHtml1.includes("+91 9448001122"));
    assert.ok(backHtml1.includes("KVG Road, Sullia"));
    assert.ok(backHtml1.includes("Jattipalla, Sullia"));
    assert.ok(backHtml1.includes("50 HP"));
    assert.ok(backHtml1.includes("https://www.google.com/maps/search/?api=1&query=12.5625%2C75.3895"));
    assert.ok(backHtml1.includes("3 days"));

    const backSummaryBtn1 = backFace1.querySelectorAll(".owner-back-summary-btn")[0];
    assert.ok(backSummaryBtn1 && backSummaryBtn1.textContent.includes("Back to Summary"));
    assert.equal(backSummaryBtn1.focused, true, "Flipping to back should move focus cleanly to Back to Summary");
    const backChatLink1 = backFace1.querySelectorAll(".owner-flip-back-footer")[0].children.find((el) => typeof el.href === "string" && el.href.includes("messages.html"));
    assert.equal(backChatLink1.href, "messages.html?machinery_id=11&farmer_id=21&booking_id=101");

    // Other cards remain usable while Card 1 is flipped: flip Card 3 independently
    const card3 = bookingListEl.children[2];
    assert.equal(card3.classList.contains("is-flipped"), false);
    const viewBtn3 = card3.querySelectorAll(".owner-view-details-btn")[0];
    const backFace3 = card3.querySelectorAll(".owner-flip-back")[0];
    await viewBtn3.dispatchEvent({ type: "click" });
    assert.equal(card3.classList.contains("is-flipped"), true);
    assert.equal(mapInstances.length, 2, "Card 3 initializes its own lazy map independently");
    assert.equal(mapInstances[1].markers.length, 1, "Card 3 must only render pickup marker when farmer coordinates are null");
    assert.deepEqual(Array.from(mapInstances[1].markers[0].coords), [12.662, 75.611]);
    const backScroll3 = backFace3.querySelectorAll(".owner-flip-back-scroll")[0];
    const backHtml3 = backScroll3.children.map((c) => c.innerHTML).join("\n");
    assert.ok(backHtml3.includes("Not specified"), "Missing start/end times should render cleanly without fake values");

    // Click Back to Summary on Card 1 -> flips back and cleans up map after transition midpoint
    await backSummaryBtn1.dispatchEvent({ type: "click" });
    assert.equal(card1.classList.contains("is-flipped"), false, "Clicking Back to Summary must return Card 1 to front");
    assert.equal(frontFace1.getAttribute("aria-hidden"), "false");
    assert.equal(backFace1.getAttribute("aria-hidden"), "true");
    assert.equal(viewBtn1.getAttribute("aria-expanded"), "false");
    assert.equal(viewBtn1.focused, true, "Returning to summary should restore focus to View Details button");

    for (const [id, fn] of Array.from(timers.entries())) {
        timers.delete(id);
        fn();
    }
    assert.equal(mapInstances[0].removed, true, "Unflipping Card 1 must clean up its Leaflet map instance");

    // Verify Escape key closes Card 3 cleanly
    await card3.dispatchEvent({ type: "keydown", key: "Escape" });
    assert.equal(card3.classList.contains("is-flipped"), false, "Escape key must flip Card 3 back to front summary");

    // Verify Accept and Message Farmer controls remain functional on front of Card 1
    const frontActions1 = frontFace1.querySelectorAll(".owner-booking-actions")[0];
    const acceptBtn1 = frontActions1.children.find((btn) => btn.classList.contains("btn-accent"));
    await acceptBtn1.dispatchEvent({ type: "click" });
    assert.equal(statusPutCalls.length, 1);
    assert.deepEqual(JSON.parse(JSON.stringify(statusPutCalls[0])), { url: "/bookings/101/status", body: { status: "accepted" } });

    const frontChatLink1 = frontActions1.children.find((el) => typeof el.href === "string" && el.href.includes("messages.html"));
    assert.equal(frontChatLink1.href, "messages.html?machinery_id=11&farmer_id=21&booking_id=101");
});

test("All website navbars render consistent Lucide SVG icons, gold active styling, i18n language icon, and mobile toggles", () => {
    const themeCss = fs.readFileSync(path.join(frontendDir, "css/theme-system.css"), "utf8");
    const i18nJs = fs.readFileSync(path.join(frontendDir, "i18n.js"), "utf8");

    for (const cssToken of [
        ".amc-nav-icon",
        "width: 18px;",
        "height: 18px;",
        "color: #FFFFFF;",
        "color: #F2C14E !important;",
        ".amc-lang-icon",
        ".amc-mobile-menu-toggle"
    ]) {
        assert.ok(themeCss.includes(cssToken), `theme-system.css missing nav icon token ${cssToken}`);
    }

    assert.match(i18nJs, /data-lucide="languages"/, "Language selector must use Lucide languages SVG icon");
    assert.equal(i18nJs.includes(">🌐<"), false, "Language selector must not use globe emoji");

    const roleChecks = [
        { file: "owner-dashboard.html", icons: ["layout-dashboard", "tractor", "calendar-check", "message-circle", "user-round", "plus-circle", "log-out"], toggle: "mobileToggle" },
        { file: "add-machinery.html", icons: ["layout-dashboard", "tractor", "calendar-check", "message-circle", "user-round", "plus-circle", "log-out"], toggle: "mobileToggle" },
        { file: "booking-requests.html", icons: ["layout-dashboard", "tractor", "calendar-check", "message-circle", "log-out"], toggle: "mobileToggle" },
        { file: "farmer-dashboard.html", icons: ["tractor", "plus-circle", "calendar-check", "message-circle", "mail", "log-out"], toggle: "mobileToggle" },
        { file: "my-bookings.html", icons: ["tractor", "calendar-check", "message-circle"], toggle: "mobileToggle" },
        { file: "messages.html", icons: ["layout-dashboard", "calendar-check", "message-circle", "log-out"], toggle: "messagesMobileToggle" },
        { file: "admin-dashboard.html", icons: ["layout-dashboard", "tractor", "calendar-check", "log-out"], toggle: "adminMenuToggle" },
        { file: "index.html", icons: ["info", "mail", "file-text", "log-in", "user-plus"], toggle: "homeMobileToggle" },
        { file: "aboutus.html", icons: ["house", "info", "file-text", "mail", "log-in"], toggle: "abMobileToggle" },
        { file: "contact.html", icons: ["house", "info", "file-text", "mail", "log-in"], toggle: "ctMobileToggle" },
        { file: "terms-and-conditions.html", icons: ["house", "info", "mail", "file-text", "shield-check", "log-in"], toggle: "tcMobileToggle" },
        { file: "privacy-policy.html", icons: ["house", "info", "mail", "file-text", "shield-check", "log-in"], toggle: "ppMobileToggle" },
        { file: "select-role-location.html", icons: ["house", "log-out"] },
        { file: "farmer-marketplace.html", icons: ["tractor", "plus-circle", "calendar-check", "message-circle", "languages"] },
        { file: "search.html", icons: ["house", "tractor", "layout-dashboard", "plus-circle", "user-round", "calendar-check"] }
    ];

    for (const { file, icons, toggle } of roleChecks) {
        const html = fs.readFileSync(path.join(frontendDir, file), "utf8");
        const headerMatch = file === "admin-dashboard.html"
            ? html.match(/<aside class="admin-sidebar"[\s\S]*?<\/aside>/i)
            : html.match(/<header[\s\S]*?<\/header>/i);
        assert.ok(headerMatch, `${file} must have header or admin sidebar`);
        const navMarkup = headerMatch[0];
        for (const iconName of icons) {
            assert.ok(navMarkup.includes(`data-lucide="${iconName}"`), `${file} navigation missing Lucide icon: ${iconName}`);
        }
        assert.doesNotMatch(navMarkup, /🚜|📝|👨‍🌾|🌐/, `${file} navigation must not contain emojis`);
        if (toggle) {
            assert.ok(html.includes(`id="${toggle}"`), `${file} missing responsive menu toggle #${toggle}`);
        }
    }
});

test("Owner Dashboard UI palette, larger map, loading states, zero-to-actual stat counter animation, new/active owners, and reduced-motion compliance", async () => {
    const vm = require("node:vm");
    const html = fs.readFileSync(path.join(frontendDir, "owner-dashboard.html"), "utf8");
    const css = fs.readFileSync(path.join(frontendDir, "css/owner-dashboard.css"), "utf8");
    const ownerJs = fs.readFileSync(path.join(frontendDir, "owner.js"), "utf8");
    const bookingJs = fs.readFileSync(path.join(frontendDir, "booking-requests.js"), "utf8");

    // 1. Visual theme tokens, agricultural tractor+drone hero asset, map controls & loading state attributes
    const styleCss = fs.readFileSync(path.join(frontendDir, "css/style.css"), "utf8");
    assert.ok(fs.existsSync(path.join(frontendDir, "images/owner-hero-tractor-drone.jpg")), "Hero tractor+drone image asset must exist in frontend/images");
    assert.match(html, /class="owner-hero-bg-img"/);
    assert.match(html, /src="images\/owner-hero-tractor-drone\.jpg"/);
    assert.match(html, /data-lucide="plus-circle"[\s\S]*Add New Machinery/);
    assert.match(html, /data-lucide="calendar-check"[\s\S]*Booking Requests/);
    assert.match(html, /data-lucide="message-circle"[\s\S]*Messages/);
    assert.match(html, /OWNER PORTAL[\s\S]*25 km Sullia Zone[\s\S]*CONFIRMED LOCATION/);
    assert.ok(css.includes(".owner-hero-overlay"), "owner-dashboard.css must include left-side dark emerald overlay");
    assert.ok(!/\.owner-hero-bg-img\s*\{[^}]*animation\s*:/i.test(css) && !/\.owner-hero-media\s*\{[^}]*animation\s*:/i.test(css), "Hero media must render statically at 1:1 sharpness without scaling animations");
    assert.ok(css.includes('url("../images/owner-hero-tractor-drone.jpg")') && css.includes("background-size: cover;"), "owner-dashboard.css must apply background-size: cover with the generated fleet image");
    assert.match(css, /@media\s*\(max-width:\s*640px\)[\s\S]*\.owner-hero-actions\s*\{[\s\S]*flex-direction:\s*column;/, "Mobile hero buttons must stack vertically");
    assert.doesNotMatch(styleCss, /\.owner-dashboard-hero\s*\{[^}]*Golden/i, "style.css must not keep conflicting legacy hero background overrides");
    for (const hex of ["#103D30", "#087F5B", "#F2C14E", "#F6F8F5", "#FFFFFF", "#24352F"]) {
        assert.ok(css.toUpperCase().includes(hex), `owner-dashboard.css missing theme token ${hex}`);
    }
    assert.ok(css.includes("height: 410px;"), "owner-dashboard.css must enlarge #ownerMap to 410px on desktop");
    assert.ok(css.includes(".owner-stat-value.is-stat-loading"), "owner-dashboard.css must include counter loading style");
    assert.ok(css.includes("@keyframes ownerStatNumberPop"), "owner-dashboard.css must animate counter updates");
    assert.ok(html.includes('id="ownerFitMapBtn"'), "owner-dashboard.html must provide Fit All Pins control");
    assert.ok(html.includes('class="owner-stat-value is-stat-loading"'), "Statistic values must initialize in a loading state");
    assert.equal(html.includes('id="ownerSelectedLocation" class="owner-location-meta-pill" data-i18n="ownerDashboard.loadingConfirmedLoc"'), false, "ownerSelectedLocation must not be overwritten back to loading placeholder by i18n");

    const runOwnerScenario = async ({ listings, bookings, unreadTotal, reduceMotion = false }) => {
        const elements = new Map();
        const intervals = [];
        const timeouts = [];
        let nowMs = 0;
        let rafSeq = 0;
        const rafQueue = new Map();

        const createMockNode = (tagName = "div", id = "") => {
            const classes = new Set();
            const listeners = {};
            const attrs = {};
            const node = {
                tagName: tagName.toUpperCase(),
                id,
                value: "",
                checked: true,
                hidden: false,
                disabled: false,
                textContent: "",
                innerHTML: "",
                dataset: {},
                children: [],
                style: {},
                classList: {
                    add: (...items) => items.forEach(i => classes.add(i)),
                    remove: (...items) => items.forEach(i => classes.delete(i)),
                    toggle: (item, force) => {
                        if (force === undefined) {
                            if (classes.has(item)) { classes.delete(item); return false; }
                            classes.add(item); return true;
                        }
                        if (force) classes.add(item); else classes.delete(item);
                        return Boolean(force);
                    },
                    contains: item => classes.has(item)
                },
                setAttribute(k, v) { attrs[k] = String(v); },
                getAttribute(k) { return attrs[k] ?? null; },
                addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
                append(...nodes) { nodes.forEach(n => { if (n && typeof n === "object") node.children.push(n); }); },
                replaceChildren(...nodes) { node.children = []; node.append(...nodes); },
                querySelector: () => null,
                querySelectorAll: () => [],
                get offsetWidth() { return 120; }
            };
            return node;
        };

        for (const statId of ["ownerMachineryCount", "ownerBookingCount", "ownerAvailableCount", "ownerUnreadCount"]) {
            const el = createMockNode("strong", statId);
            el.textContent = "—";
            el.classList.add("owner-stat-value", "is-stat-loading");
            el.setAttribute("aria-busy", "true");
            elements.set(statId, el);
        }

        const mapCircles = [];
        const mapMarkers = [];
        const sandbox = {
            URLSearchParams,
            Date,
            Math,
            Number,
            String,
            Boolean,
            Array,
            Object,
            JSON,
            Promise,
            Intl,
            encodeURI,
            encodeURIComponent,
            console: { log() {}, info() {}, warn() {}, error() {}, debug() {} },
            performance: { now: () => nowMs },
            localStorage: {
                getItem(key) {
                    if (key === "token") return "owner-jwt-token";
                    if (key === "user") {
                        return JSON.stringify({
                            id: 10,
                            role: "owner",
                            name: "Aj Sullia",
                            selected_location: "Kadaba taluk, Karnataka, India",
                            selected_latitude: 12.642,
                            selected_longitude: 75.461
                        });
                    }
                    return null;
                },
                setItem() {}
            },
            location: { search: "", replace() {}, href: "" },
            navigator: {},
            matchMedia: (q) => ({ matches: q.includes("prefers-reduced-motion") ? reduceMotion : false }),
            requestAnimationFrame: (cb) => {
                const id = ++rafSeq;
                rafQueue.set(id, cb);
                return id;
            },
            cancelAnimationFrame: (id) => rafQueue.delete(id),
            setTimeout: (fn) => { timeouts.push(fn); return timeouts.length; },
            clearTimeout: () => {},
            setInterval: (fn) => { intervals.push(fn); return intervals.length; },
            clearInterval: () => {},
            L: {
                map: () => ({
                    setView() { return this; },
                    fitBounds() {},
                    invalidateSize() {},
                    on() { return this; }
                }),
                tileLayer: () => ({ addTo() { return this; }, on() { return this; } }),
                circle: (coords, opts) => { mapCircles.push({ coords, opts }); return { addTo() { return this; } }; },
                featureGroup: () => ({
                    addTo() { return this; },
                    clearLayers() {},
                    addLayer() {},
                    getBounds: () => ({ pad: () => ({}) })
                }),
                marker: (coords, opts) => {
                    mapMarkers.push({ coords, opts });
                    return { bindPopup() { return this; }, addTo() { return this; }, on() { return this; }, setLatLng() {} };
                },
                divIcon: (opts) => opts
            },
            document: {
                readyState: "complete",
                visibilityState: "visible",
                hidden: false,
                body: { classList: { contains: () => false } },
                getElementById(id) {
                    if (!elements.has(id)) elements.set(id, createMockNode("div", id));
                    return elements.get(id);
                },
                createElement: (tag) => createMockNode(tag),
                createElementNS: (_ns, tag) => createMockNode(tag),
                createTextNode: (text) => ({ nodeType: 3, textContent: String(text) }),
                querySelectorAll: () => [],
                addEventListener() {}
            },
            AgriMachApi: {
                request: async (url) => {
                    if (url === "/machinery-owner") return listings;
                    if (url === "/chat/unread-count") return { total_unread: unreadTotal };
                    if (url === "/bookings/owner") return bookings;
                    return [];
                }
            }
        };
        sandbox.window = sandbox;
        sandbox.window.addEventListener = () => {};

        vm.runInNewContext(ownerJs, sandbox);
        vm.runInNewContext(bookingJs, sandbox);

        // Wait for async API promises inside initial load to settle and start counter animations
        await new Promise((r) => setTimeout(r, 25));

        const initialFrameSnapshot = {
            machinery: elements.get("ownerMachineryCount").textContent,
            available: elements.get("ownerAvailableCount").textContent,
            pending: elements.get("ownerBookingCount").textContent,
            unread: elements.get("ownerUnreadCount").textContent
        };

        // Step requestAnimationFrame forward across the ~1350ms animation
        let midFrameSnapshot = null;
        for (const t of [450, 1450]) {
            nowMs = t;
            const cbs = Array.from(rafQueue.entries());
            rafQueue.clear();
            cbs.forEach(([, fn]) => fn(nowMs));
            if (t === 450) {
                midFrameSnapshot = {
                    machinery: Number(elements.get("ownerMachineryCount").textContent),
                    available: Number(elements.get("ownerAvailableCount").textContent),
                    pending: Number(elements.get("ownerBookingCount").textContent),
                    unread: Number(elements.get("ownerUnreadCount").textContent)
                };
            }
        }

        return {
            initialFrameSnapshot,
            midFrameSnapshot,
            finalCounts: {
                machinery: elements.get("ownerMachineryCount").textContent,
                available: elements.get("ownerAvailableCount").textContent,
                pending: elements.get("ownerBookingCount").textContent,
                unread: elements.get("ownerUnreadCount").textContent
            },
            loadingStatesAfter: ["ownerMachineryCount", "ownerBookingCount", "ownerAvailableCount", "ownerUnreadCount"].map(
                id => elements.get(id).classList.contains("is-stat-loading")
            ),
            selectedLocationText: elements.get("ownerSelectedLocation").textContent,
            mapMarkers,
            pendingNav: elements.get("ownerPendingNavCount"),
            unreadNav: elements.get("ownerUnreadNavCount"),
            sandbox,
            elements
        };
    };

    // Scenario A: Brand new owner with 0 listings, 0 pending bookings, 0 unread messages
    const zeroOwner = await runOwnerScenario({ listings: [], bookings: [], unreadTotal: 0 });
    assert.deepEqual(zeroOwner.finalCounts, { machinery: "0", available: "0", pending: "0", unread: "0" });
    assert.deepEqual(zeroOwner.loadingStatesAfter, [false, false, false, false]);
    assert.equal(zeroOwner.pendingNav.hidden, true);
    assert.equal(zeroOwner.unreadNav.hidden, true);
    assert.equal(zeroOwner.selectedLocationText, "Kadaba taluk, Karnataka, India");

    // Scenario B: Owner with 6 listings (4 active/available), 3 pending bookings, 5 unread messages
    const futureListings = Array.from({ length: 6 }, (_, idx) => ({
        id: idx + 1,
        name: `Tractor ${idx + 1}`,
        type: "Tractor",
        price: 1500,
        price_unit: "day",
        location: "Bellare, Sullia",
        latitude: 12.56 + idx * 0.005,
        longitude: 75.38 + idx * 0.005,
        availability: idx < 4,
        status: idx < 4 ? "active" : "draft"
    }));
    const pendingBookings = [
        { id: 1, status: "pending", machinery_id: 1, farmer_id: 2 },
        { id: 2, status: "pending", machinery_id: 2, farmer_id: 3 },
        { id: 3, status: "pending", machinery_id: 3, farmer_id: 4 },
        { id: 4, status: "accepted", machinery_id: 4, farmer_id: 5 }
    ];
    const activeOwner = await runOwnerScenario({
        listings: futureListings,
        bookings: pendingBookings,
        unreadTotal: 5,
        reduceMotion: false
    });
    assert.deepEqual(activeOwner.initialFrameSnapshot, { machinery: "0", available: "0", pending: "0", unread: "0" }, "All counters MUST start at 0 when animation begins");
    assert.ok(activeOwner.midFrameSnapshot.machinery > 0 && activeOwner.midFrameSnapshot.machinery < 6, "Machinery counter must smoothly progress from 0 to 6 during animation");
    assert.deepEqual(activeOwner.finalCounts, { machinery: "6", available: "4", pending: "3", unread: "5" });
    assert.deepEqual(activeOwner.loadingStatesAfter, [false, false, false, false]);
    assert.equal(activeOwner.pendingNav.textContent, "3");
    assert.equal(activeOwner.unreadNav.textContent, "5");
    assert.ok(activeOwner.mapMarkers.some(m => m.coords[0] === 12.56 && m.coords[1] === 75.38 && m.opts?.icon?.className?.includes("is-available")));

    // Scenario C: Prefers-reduced-motion sets final DB values directly without intermediate animation
    const reducedOwner = await runOwnerScenario({
        listings: futureListings,
        bookings: pendingBookings,
        unreadTotal: 5,
        reduceMotion: true
    });
    assert.deepEqual(reducedOwner.initialFrameSnapshot, { machinery: "6", available: "4", pending: "3", unread: "5" }, "Reduced motion must display exact counts immediately");
});
