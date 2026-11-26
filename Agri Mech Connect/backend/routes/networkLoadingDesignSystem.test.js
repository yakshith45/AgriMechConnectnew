const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");

const frontendDir = path.resolve(__dirname, "../../frontend");
const smartFarmDir = path.resolve(__dirname, "../../smartfarm");

const DESIGN_PAGES = [
    "index.html",
    "aboutus.html",
    "contact.html",
    "terms-and-conditions.html",
    "privacy-policy.html",
    "login.html",
    "register.html",
    "select-role-location.html",
    "farmer-dashboard.html",
    "owner-dashboard.html",
    "add-machinery.html",
    "my-bookings.html",
    "booking-requests.html",
    "messages.html",
    "admin-dashboard.html",
    "admin-login.html",
    "search.html",
    "farmer-marketplace.html"
];

function createDomEnv({ onLine = true, fetchImpl } = {}) {
    const windowListeners = new Map();
    const docListeners = new Map();
    const storageMap = new Map();
    const sessionMap = new Map();

    const makeStorage = (map) => ({
        get length() { return map.size; },
        key(idx) { return [...map.keys()][idx] || null; },
        getItem(k) { return map.has(k) ? map.get(k) : null; },
        setItem(k, v) { map.set(String(k), String(v)); },
        removeItem(k) { map.delete(String(k)); }
    });

    function createMockEl(tagName = "div", id = "") {
        const listeners = new Map();
        const children = [];
        const attrs = new Map();
        const classes = new Set();
        const dataset = {};
        let _innerHTML = "";
        let _textContent = "";

        const el = {
            nodeType: 1,
            tagName: tagName.toUpperCase(),
            id,
            children,
            style: {},
            dataset,
            disabled: false,
            title: "",
            alt: "Tractor image",
            complete: false,
            naturalWidth: 0,
            src: "",
            get innerHTML() { return _innerHTML; },
            set innerHTML(val) { _innerHTML = String(val); children.length = 0; },
            get textContent() { return _textContent; },
            set textContent(val) { _textContent = String(val); },
            get className() { return [...classes].join(" "); },
            set className(val) {
                classes.clear();
                String(val).split(/\s+/).filter(Boolean).forEach(c => classes.add(c));
            },
            classList: {
                add: (...c) => c.forEach(x => classes.add(x)),
                remove: (...c) => c.forEach(x => classes.delete(x)),
                toggle: (x, force) => {
                    if (force === undefined) {
                        if (classes.has(x)) { classes.delete(x); return false; }
                        classes.add(x); return true;
                    }
                    if (force) classes.add(x); else classes.delete(x);
                    return force;
                },
                contains: (x) => classes.has(x)
            },
            setAttribute(k, v) { attrs.set(k, String(v)); if (k === "id") el.id = String(v); },
            getAttribute(k) {
                if (k === "src") return el.src;
                return attrs.has(k) ? attrs.get(k) : null;
            },
            hasAttribute(k) { return k === "src" ? Boolean(el.src) : attrs.has(k); },
            removeAttribute(k) { attrs.delete(k); },
            addEventListener(type, fn) {
                if (!listeners.has(type)) listeners.set(type, []);
                listeners.get(type).push(fn);
            },
            dispatchEvent(evt) {
                (listeners.get(evt.type) || []).forEach(fn => fn(evt));
            },
            appendChild(child) { child.parentNode = el; children.push(child); return child; },
            append(...nodes) { nodes.forEach(n => { if (n && typeof n === "object") el.appendChild(n); }); },
            prepend(child) { child.parentNode = el; children.unshift(child); },
            insertBefore(n, ref) { n.parentNode = el; const idx = children.indexOf(ref); children.splice(idx >= 0 ? idx : children.length, 0, n); },
            replaceChildren(...nodes) { children.length = 0; el.append(...nodes); _innerHTML = ""; },
            remove() { if (el.parentNode) { el.parentNode.children = el.parentNode.children.filter(c => c !== el); } },
            closest: () => null,
            contains: (c) => children.includes(c),
            querySelector(sel) {
                if (sel === "#amcOfflineRetryBtn" && _innerHTML.includes("amcOfflineRetryBtn")) return createMockEl("button", "amcOfflineRetryBtn");
                if (sel === "#amcSlowRetryBtn" && _innerHTML.includes("amcSlowRetryBtn")) return createMockEl("button", "amcSlowRetryBtn");
                if (sel === "#amcSlowDismissBtn" && _innerHTML.includes("amcSlowDismissBtn")) return createMockEl("button", "amcSlowDismissBtn");
                return null;
            },
            querySelectorAll(sel) {
                if (sel === '[data-amc-offline-disabled="1"]') {
                    return [...docElements].filter(x => x.dataset.amcOfflineDisabled === "1");
                }
                if (sel.includes('button[type="submit"]')) {
                    return submitButtons;
                }
                if (sel === "img") return imgElements;
                return [];
            }
        };
        docElements.add(el);
        return el;
    }

    const docElements = new Set();
    const submitButtons = [createMockEl("button", "submitBtn")];
    submitButtons[0].setAttribute("type", "submit");
    const imgElements = [];
    const bodyEl = createMockEl("body");
    const docEl = createMockEl("html");

    const navigatorObj = { onLine };
    const windowObj = {
        location: {
            protocol: "http:",
            hostname: "127.0.0.1",
            origin: "http://127.0.0.1:5500",
            pathname: "/farmer-dashboard.html",
            search: "",
            href: "http://127.0.0.1:5500/farmer-dashboard.html",
            replace: () => {}
        },
        setTimeout,
        clearTimeout,
        CustomEvent: function (type, opts) { return { type, detail: opts?.detail }; },
        addEventListener(type, fn) {
            if (!windowListeners.has(type)) windowListeners.set(type, []);
            windowListeners.get(type).push(fn);
        },
        dispatchEvent(evt) {
            (windowListeners.get(evt.type) || []).forEach(fn => fn(evt));
        }
    };
    windowObj.window = windowObj;

    const documentObj = {
        readyState: "complete",
        body: bodyEl,
        documentElement: docEl,
        createElement: (tag) => createMockEl(tag),
        getElementById: (id) => (id === "amcNetworkBannerHost" ? bodyEl.children.find(c => c.id === id) || null : null),
        querySelectorAll: (sel) => bodyEl.querySelectorAll(sel),
        addEventListener(type, fn) {
            if (!docListeners.has(type)) docListeners.set(type, []);
            docListeners.get(type).push(fn);
        }
    };

    const ctx = vm.createContext({
        window: windowObj,
        document: documentObj,
        navigator: navigatorObj,
        localStorage: makeStorage(storageMap),
        sessionStorage: makeStorage(sessionMap),
        URL,
        URLSearchParams,
        AbortController,
        DOMException,
        Intl,
        fetch: fetchImpl,
        setTimeout,
        clearTimeout,
        console,
        CustomEvent: windowObj.CustomEvent
    });
    windowObj.localStorage = ctx.localStorage;
    windowObj.sessionStorage = ctx.sessionStorage;

    vm.runInContext(fs.readFileSync(path.join(frontendDir, "network-ui.js"), "utf8"), ctx, { filename: "network-ui.js" });
    vm.runInContext(fs.readFileSync(path.join(frontendDir, "api.js"), "utf8"), ctx, { filename: "api.js" });

    return { ctx, windowObj, documentObj, navigatorObj, bodyEl, submitButtons, createMockEl };
}

test("All website HTML pages load unified theme-system.css and network-ui.js with brand palette tokens", () => {
    const themeCss = fs.readFileSync(path.join(frontendDir, "css", "theme-system.css"), "utf8");
    for (const hex of ["#103D30", "#087F5B", "#F2C14E", "#F6F8F5", "#FFFFFF", "#24352F"]) {
        assert.ok(themeCss.toUpperCase().includes(hex), `theme-system.css must define ${hex}`);
    }
    assert.match(themeCss, /prefers-reduced-motion:\s*reduce/, "theme-system.css must support reduced motion");
    assert.doesNotMatch(themeCss, /\.amc-network-banner\s*\{[^}]*#000000/, "Network banners must never use pure black background");

    // Brace balance check across all modified stylesheets
    for (const cssFile of ["theme-system.css", "style.css", "admin.css"]) {
        const css = fs.readFileSync(path.join(frontendDir, "css", cssFile), "utf8");
        let open = 0;
        let close = 0;
        for (const ch of css) {
            if (ch === "{") open += 1;
            else if (ch === "}") close += 1;
        }
        assert.equal(open, close, `${cssFile} braces must be balanced`);
    }

    for (const page of DESIGN_PAGES) {
        const html = fs.readFileSync(path.join(frontendDir, page), "utf8");
        assert.match(html, /css\/theme-system\.css/, `${page} must load shared css/theme-system.css`);
        assert.match(html, /network-ui\.js/, `${page} must load shared network-ui.js`);
    }

    // SmartFarm React entrypoint checks
    assert.ok(fs.existsSync(path.join(smartFarmDir, "dist", "index.html")), "SmartFarm production build dist/index.html must exist");
});

test("Network UI & API handle normal, slow internet, timeout/5xx retry, offline cache, recovery refresh, and images", async () => {
    let mode = "normal";
    let fetchCalls = [];
    const fetchImpl = async (url, opts = {}) => {
        fetchCalls.push({ url: String(url), method: (opts.method || "GET").toUpperCase() });
        if (String(url).endsWith("/health")) {
            return { ok: true, status: 200, text: async () => JSON.stringify({ status: "ok" }) };
        }
        if (mode === "slow") {
            await new Promise(r => setTimeout(r, 90));
            return { ok: true, status: 200, text: async () => JSON.stringify([{ id: 1, name: "Mahindra Tractor" }]) };
        }
        if (mode === "flaky503") {
            if (fetchCalls.filter(c => !c.url.endsWith("/health")).length === 1) {
                return { ok: false, status: 503, text: async () => JSON.stringify({ message: "Temporary outage" }) };
            }
            return { ok: true, status: 200, text: async () => JSON.stringify([{ id: 2, name: "Recovered Tractor" }]) };
        }
        if (mode === "500") {
            return { ok: false, status: 500, text: async () => JSON.stringify({ message: "Server down" }) };
        }
        if (mode === "400") {
            return { ok: false, status: 400, text: async () => JSON.stringify({ message: "Invalid booking slot" }) };
        }
        if (mode === "empty") {
            return { ok: true, status: 200, text: async () => JSON.stringify([]) };
        }
        if (mode === "timeout") {
            return await new Promise((_, reject) => {
                opts.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
            });
        }
        return { ok: true, status: 200, text: async () => JSON.stringify([{ id: 1, name: "John Deere 5050D" }]) };
    };

    const { ctx, windowObj, navigatorObj, bodyEl, submitButtons, createMockEl } = createDomEnv({ onLine: true, fetchImpl });
    const api = windowObj.AgriMachApi;
    const net = windowObj.AgriMachNetwork;

    // 1. Normal load & cache + empty response + skeletons cleanup
    const container = createMockEl("div");
    net.renderSkeleton(container, "machinery", 3);
    assert.ok(container.innerHTML.includes("amc-skeleton-card"));
    const normalRes = await api.requestCached("/machinery/public", { slowThresholdMs: 5000 });
    assert.equal(normalRes.fromCache, false);
    assert.equal(normalRes.data[0].name, "John Deere 5050D");
    net.clearSkeleton(container);
    assert.equal(container.getAttribute("aria-busy"), null);

    // 9. Empty response keeps empty array without hanging
    mode = "empty";
    const emptyRes = await api.requestCached("/machinery/public?category=drone", { slowThresholdMs: 5000 });
    assert.equal(JSON.stringify(emptyRes.data), "[]");
    assert.equal(emptyRes.data.length, 0);

    // 2. Slow internet shows exact notice and removes on finish without fake percentage
    mode = "slow";
    const slowData = await api.request("/machinery/public", { slowThresholdMs: 20, retries: 0 });
    assert.equal(slowData[0].name, "Mahindra Tractor");
    // Host is cleaned after completion
    const hostAfterSlow = bodyEl.children.find(c => c.id === "amcNetworkBannerHost");
    assert.equal(hostAfterSlow.children.length, 0);

    // Force-inspect slow banner text while active
    const stopSlow = net.trackSlowStart();
    assert.match(hostAfterSlow.children[0].innerHTML, /Your connection is a little slow\. Loading may take longer\./);
    assert.doesNotMatch(hostAfterSlow.children[0].innerHTML, /\d+%/, "Must never show fake percentage progress");
    stopSlow();

    // 4. Completely offline: rejects writes, disables submit buttons, serves labelled stale GET cache
    navigatorObj.onLine = false;
    windowObj.dispatchEvent({ type: "offline" });
    assert.equal(net.isOffline(), true);
    assert.equal(submitButtons[0].disabled, true);
    assert.equal(submitButtons[0].dataset.amcOfflineDisabled, "1");
    assert.match(hostAfterSlow.children[0].innerHTML, /You're currently offline\./);
    assert.match(hostAfterSlow.children[0].innerHTML, /Please check your internet connection and try again\./);

    await assert.rejects(
        () => api.request("/bookings", { method: "POST", body: "{}" }),
        err => err.isOffline === true
    );
    const cachedFallback = await api.requestCached("/machinery/public");
    assert.equal(cachedFallback.fromCache, true);
    assert.equal(cachedFallback.stale, true);
    assert.ok(cachedFallback.cachedAt > 0);
    assert.equal(cachedFallback.data[0].name, "John Deere 5050D");

    // 5. Internet restored -> refreshes registered safe GET handlers once cleanly & unlocks buttons, never replays POST
    mode = "normal";
    let safeRefreshCount = 0;
    net.registerRefresh("test-refresh", async () => { safeRefreshCount += 1; });
    fetchCalls = [];
    navigatorObj.onLine = true;
    await net.triggerRefresh();
    assert.equal(net.isOffline(), false);
    assert.equal(safeRefreshCount, 1);
    assert.equal(submitButtons[0].disabled, false);
    assert.equal(fetchCalls.filter(c => c.method === "POST").length, 0, "Reconnect must NEVER replay POST mutations");

    // 6. API timeout & 7. 4xx / 503 recovery
    mode = "flaky503";
    fetchCalls = [];
    const recovered = await api.request("/machinery/public", { retries: 2, slowThresholdMs: 5000 });
    assert.equal(recovered[0].name, "Recovered Tractor");
    assert.equal(fetchCalls.length, 2);

    mode = "400";
    fetchCalls = [];
    await assert.rejects(
        () => api.request("/bookings", { method: "POST", body: "{}" }),
        err => err.status === 400 && /Invalid booking slot/.test(err.message)
    );
    assert.equal(fetchCalls.length, 1, "POST 400 must never auto-retry");

    mode = "timeout";
    fetchCalls = [];
    await assert.rejects(
        () => api.request("/bookings", { method: "POST", body: "{}", timeoutMs: 30, slowThresholdMs: 5000 }),
        err => err.isTimeout === true
    );
    assert.equal(fetchCalls.length, 1, "Timed-out POST must never auto-retry");

    // 8. Broken image fallback runs once safely without infinite loops
    const brokenImg = createMockEl("img");
    brokenImg.src = "https://invalid.local/missing-tractor.png";
    brokenImg.parentNode = createMockEl("div");
    net.enhanceImageElement(brokenImg);
    assert.equal(brokenImg.loading, "lazy");
    brokenImg.dispatchEvent({ type: "error" });
    assert.equal(brokenImg.dataset.amcFallbackDone, "1");
    assert.equal(brokenImg.style.display, "none");
});
