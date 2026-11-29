const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { after, test } = require("node:test");
const vm = require("node:vm");
const bcrypt = require("bcrypt");

const pool = require("../config/db");
const {
    app,
    createCorsOriginValidator,
    parseConfiguredOrigins,
    DEFAULT_DEV_ORIGINS
} = require("../server");

const frontendDir = path.join(__dirname, "../../frontend");
const apiJsSource = fs.readFileSync(path.join(frontendDir, "api.js"), "utf8");

after(async () => {
    try {
        await pool.end();
    } catch {
        // Ignore pool close errors on shutdown
    }
});

function loadFrontendApiClient({
    href = "http://127.0.0.1:5501/login.html",
    configuredBaseUrl,
    metaBaseUrl,
    navigatorOnLine = true,
    fetchImpl
} = {}) {
    const parsedUrl = new URL(href);
    const localStorageMap = new Map();
    const networkCalls = [];

    const windowObj = {
        location: {
            href: parsedUrl.href,
            origin: parsedUrl.origin,
            protocol: parsedUrl.protocol,
            host: parsedUrl.host,
            hostname: parsedUrl.hostname,
            port: parsedUrl.port,
            pathname: parsedUrl.pathname,
            search: parsedUrl.search,
            replace() {},
            assign() {}
        },
        setTimeout,
        clearTimeout,
        AgriMachNetwork: {
            markOffline() {
                networkCalls.push("markOffline");
            },
            markOnline(opts) {
                networkCalls.push(["markOnline", opts]);
            },
            trackSlowStart() {
                return () => {};
            }
        }
    };

    if (configuredBaseUrl !== undefined) {
        windowObj.AGRIMACHCONNECT_API_BASE_URL = configuredBaseUrl;
    }

    const documentObj = {
        querySelector(selector) {
            if (selector === 'meta[name="agrimach-api-base-url"]' && metaBaseUrl !== undefined) {
                return {
                    getAttribute(name) {
                        return name === "content" ? metaBaseUrl : null;
                    }
                };
            }
            return null;
        }
    };

    const navigatorObj = { onLine: navigatorOnLine };

    const context = {
        window: windowObj,
        document: documentObj,
        navigator: navigatorObj,
        localStorage: {
            getItem: key => (localStorageMap.has(key) ? localStorageMap.get(key) : null),
            setItem: (key, val) => localStorageMap.set(key, String(val)),
            removeItem: key => localStorageMap.delete(key)
        },
        fetch: fetchImpl || (async () => new Response("{}", { status: 200 })),
        AbortController,
        DOMException,
        URL,
        URLSearchParams,
        Headers,
        Response,
        Request,
        setTimeout,
        clearTimeout,
        console
    };

    vm.runInNewContext(apiJsSource, context, { filename: "frontend/api.js" });
    return {
        api: windowObj.AgriMachApi,
        navigatorObj,
        networkCalls
    };
}

function startExpressServer() {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, "127.0.0.1", () => {
            const addr = server.address();
            resolve({
                server,
                baseUrl: `http://127.0.0.1:${addr.port}`
            });
        });
        server.on("error", reject);
    });
}

test("centralized frontend api.js resolves local dev and production URLs consistently", () => {
    const dev127 = loadFrontendApiClient({ href: "http://127.0.0.1:5501/login.html" });
    assert.equal(dev127.api.baseUrl, "http://127.0.0.1:5000/api");
    assert.equal(dev127.api.healthUrl, "http://127.0.0.1:5000/api/health");

    const devLocalhost5500 = loadFrontendApiClient({ href: "http://localhost:5500/login.html" });
    assert.equal(devLocalhost5500.api.baseUrl, "http://127.0.0.1:5000/api");

    const devVite5173 = loadFrontendApiClient({ href: "http://localhost:5173/login.html" });
    assert.equal(devVite5173.api.baseUrl, "http://127.0.0.1:5000/api");

    const prodGlobalOverride = loadFrontendApiClient({
        href: "https://agrimachconnect.com/login.html",
        configuredBaseUrl: "https://api.agrimachconnect.com/"
    });
    assert.equal(prodGlobalOverride.api.baseUrl, "https://api.agrimachconnect.com/api");

    const prodMetaOverride = loadFrontendApiClient({
        href: "https://agrimachconnect.com/login.html",
        metaBaseUrl: "https://backend.agrimachconnect.com/v2/api/"
    });
    assert.equal(prodMetaOverride.api.baseUrl, "https://backend.agrimachconnect.com/v2/api");

    const prodSameOrigin = loadFrontendApiClient({
        href: "https://agrimachconnect.com/login.html"
    });
    assert.equal(prodSameOrigin.api.baseUrl, "https://agrimachconnect.com/api");
    assert.ok(!prodSameOrigin.api.baseUrl.includes(":5000"), "Production must not fall back to :5000");

    const contactJs = fs.readFileSync(path.join(frontendDir, "contact.js"), "utf8");
    const messagesJs = fs.readFileSync(path.join(frontendDir, "messages.js"), "utf8");
    assert.doesNotMatch(contactJs, /fetch\(['"]\/api\//);
    assert.doesNotMatch(messagesJs, /http:\/\/127\.0\.0\.1:5000\/api/);
});

test("api.js classifies offline, backend down, CORS blocked, 404 route missing, DB down, and invalid credentials without false offline reports", async () => {
    // 1. Internet disconnected
    const offlineClient = loadFrontendApiClient({ navigatorOnLine: false });
    await assert.rejects(
        () => offlineClient.api.request("/auth/login", { method: "POST", body: "{}" }),
        err => err.isOffline === true && err.code === "INTERNET_OFFLINE"
    );

    // 2. Backend unavailable while internet is online (must NOT say offline)
    const downCalls = [];
    const backendDownClient = loadFrontendApiClient({
        navigatorOnLine: true,
        fetchImpl: async url => {
            downCalls.push(url);
            throw new TypeError("fetch failed");
        }
    });
    await assert.rejects(
        () => backendDownClient.api.request("/auth/login", {
            method: "POST",
            body: "{}",
            bypassOnlineCheck: true,
            quietNetworkUi: true
        }),
        err =>
            err.code === "BACKEND_UNAVAILABLE" &&
            err.isOffline !== true &&
            !/offline/i.test(err.message)
    );
    assert.deepEqual(downCalls, [
        "http://127.0.0.1:5000/api/auth/login",
        "http://127.0.0.1:5000/api/health",
        "http://127.0.0.1:5000/api/health"
    ]);
    assert.ok(!backendDownClient.networkCalls.includes("markOffline"));

    // 3. CORS blocked (normal fetch + CORS /health fail with TypeError, no-cors /health succeeds)
    const corsBlockedClient = loadFrontendApiClient({
        href: "http://127.0.0.1:5501/login.html",
        navigatorOnLine: true,
        fetchImpl: async (url, init = {}) => {
            if (url.endsWith("/health") && init.mode === "no-cors") {
                return { ok: false, status: 0, type: "opaque", text: async () => "" };
            }
            throw new TypeError("Failed to fetch");
        }
    });
    await assert.rejects(
        () => corsBlockedClient.api.request("/auth/login", {
            method: "POST",
            body: "{}",
            bypassOnlineCheck: true,
            quietNetworkUi: true
        }),
        err => err.code === "CORS_BLOCKED" && err.isOffline !== true
    );

    // 4. Another app occupying port 5000 (/api/health responds 404 HTML)
    const wrongServiceClient = loadFrontendApiClient({
        navigatorOnLine: true,
        fetchImpl: async url => {
            if (url.endsWith("/health")) {
                return new Response("<html>404</html>", { status: 404 });
            }
            throw new TypeError("Failed to fetch");
        }
    });
    await assert.rejects(
        () => wrongServiceClient.api.request("/auth/login", { method: "POST", body: "{}" }),
        err => err.code === "BACKEND_UNAVAILABLE" && /port 5000/i.test(err.message)
    );

    // 5. API route not found (404), Database unavailable (503), Invalid credentials (401)
    const route404Client = loadFrontendApiClient({
        fetchImpl: async () => new Response(JSON.stringify({ message: "API route not found" }), { status: 404 })
    });
    await assert.rejects(
        () => route404Client.api.request("/missing-endpoint", { noRetry: true }),
        err => err.code === "API_ROUTE_NOT_FOUND" && err.status === 404
    );

    const db503Client = loadFrontendApiClient({
        fetchImpl: async () => new Response(
            JSON.stringify({
                message: "PostgreSQL is unavailable.",
                database: { status: "unavailable" }
            }),
            { status: 503 }
        )
    });
    await assert.rejects(
        () => db503Client.api.request("/auth/login", { method: "POST", body: "{}" }),
        err => err.code === "DATABASE_UNAVAILABLE" && err.status === 503
    );

    const auth401Client = loadFrontendApiClient({
        fetchImpl: async () => new Response(JSON.stringify({ message: "Invalid email or password" }), { status: 401 })
    });
    await assert.rejects(
        () => auth401Client.api.request("/auth/login", { method: "POST", body: "{}" }),
        err => err.code === "INVALID_CREDENTIALS" && err.status === 401
    );

    // 6. Finite GET retry (at most 2 retries = 3 total attempts)
    let getAttempts = 0;
    const retryClient = loadFrontendApiClient({
        fetchImpl: async () => {
            getAttempts += 1;
            return new Response(JSON.stringify({ message: "Temporary issue" }), { status: 503 });
        }
    });
    await assert.rejects(
        () => retryClient.api.request("/machinery/public", { retries: 2, slowThresholdMs: 5000 }),
        err => err.status === 503
    );
    assert.equal(getAttempts, 3);
});

test("CORS origin validator enforces explicit dev allowlist and strict production rules", async () => {
    for (const devOrigin of [
        "http://127.0.0.1:5500",
        "http://localhost:5500",
        "http://127.0.0.1:5501",
        "http://localhost:5501",
        "http://127.0.0.1:5173",
        "http://localhost:5173",
        "http://127.0.0.1:4173",
        "http://localhost:4173",
        "http://127.0.0.1:3000",
        "http://localhost:3000"
    ]) {
        assert.ok(DEFAULT_DEV_ORIGINS.has(devOrigin), `Missing dev origin: ${devOrigin}`);
    }

    assert.equal(parseConfiguredOrigins("https://app.example.com, *").has("*"), false);

    const devValidator = createCorsOriginValidator({ nodeEnv: "development", frontendOrigins: "" });
    const prodValidator = createCorsOriginValidator({
        nodeEnv: "production",
        frontendOrigins: "https://agrimachconnect.com,*"
    });

    const checkOrigin = (validator, origin) => new Promise((resolve, reject) => {
        validator(origin, (err, allowed) => (err ? reject(err) : resolve(allowed)));
    });

    assert.equal(await checkOrigin(devValidator, "http://localhost:5501"), true);
    assert.equal(await checkOrigin(devValidator, "http://127.0.0.1:5173"), true);
    await assert.rejects(() => checkOrigin(devValidator, "null"), /CORS/);

    assert.equal(await checkOrigin(prodValidator, "https://agrimachconnect.com"), true);
    await assert.rejects(() => checkOrigin(prodValidator, "http://localhost:5501"), /CORS/);
    await assert.rejects(() => checkOrigin(prodValidator, "https://evil.example.com"), /CORS/);
    await assert.rejects(() => checkOrigin(prodValidator, "null"), /CORS/);
});

test("Express backend handles health, CORS preflight, auth flows, 404, and DB unavailability end-to-end", async () => {
    const { server, baseUrl } = await startExpressServer();
    const createdUserIds = [];
    const createdAdminEmails = [];

    try {
        // 1. Health endpoint with real PostgreSQL
        const healthRes = await fetch(`${baseUrl}/api/health`);
        assert.equal(healthRes.status, 200);
        const healthData = await healthRes.json();
        assert.equal(healthData.status, "ok");
        assert.equal(healthData.server, "running");
        assert.equal(healthData.database.status, "connected");

        // 2. CORS preflight + actual GET headers for multiple frontend dev origins (no wildcard + credentials)
        for (const origin of ["http://127.0.0.1:5501", "http://localhost:5501", "http://127.0.0.1:5173"]) {
            const preflight = await fetch(`${baseUrl}/api/auth/login`, {
                method: "OPTIONS",
                headers: {
                    Origin: origin,
                    "Access-Control-Request-Method": "POST",
                    "Access-Control-Request-Headers": "Content-Type, Authorization"
                }
            });
            assert.equal(preflight.status, 204);
            assert.equal(preflight.headers.get("access-control-allow-origin"), origin);
            assert.equal(preflight.headers.get("access-control-allow-credentials"), null);
            assert.match(preflight.headers.get("access-control-allow-methods") || "", /POST/);
            assert.match(preflight.headers.get("access-control-allow-headers") || "", /Authorization/);
        }

        // Disallowed origin in external domain
        const blockedOriginRes = await fetch(`${baseUrl}/api/health`, {
            headers: { Origin: "https://untrusted-site.example.com" }
        });
        assert.equal(blockedOriginRes.status, 403);
        const blockedBody = await blockedOriginRes.json();
        assert.equal(blockedBody.code, "CORS_BLOCKED");

        // Unknown route 404
        const unknownRes = await fetch(`${baseUrl}/api/does-not-exist`);
        assert.equal(unknownRes.status, 404);
        assert.equal((await unknownRes.json()).code, "API_ROUTE_NOT_FOUND");

        // 3. Registration + Login flows against real PostgreSQL
        const suffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
        const farmerEmail = `conn_farmer_${suffix}@example.com`;
        const ownerEmail = `conn_owner_${suffix}@example.com`;
        const adminEmail = `conn_admin_${suffix}@example.com`;
        const password = "StrongTestPassword!2026";

        const registerFarmerRes = await fetch(`${baseUrl}/api/auth/register`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Origin: "http://localhost:5501"
            },
            body: JSON.stringify({
                name: "Test Farmer",
                email: farmerEmail,
                phone: "9876543210",
                password,
                role: "farmer",
                farmLocation: "Sullia",
                farmLatitude: 12.5645,
                farmLongitude: 75.3888,
                acceptedTerms: true
            })
        });
        assert.equal(registerFarmerRes.status, 201);
        const regFarmerData = await registerFarmerRes.json();
        assert.ok(regFarmerData.token);
        createdUserIds.push(regFarmerData.user.id);

        // Register Owner via real /api/auth/register + insert Admin directly with hashed password
        const registerOwnerRes = await fetch(`${baseUrl}/api/auth/register`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Origin: "http://127.0.0.1:5173"
            },
            body: JSON.stringify({
                name: "Test Owner",
                email: ownerEmail,
                phone: "9876543211",
                password,
                role: "owner",
                farmLocation: "Sullia",
                farmLatitude: 12.5645,
                farmLongitude: 75.3888,
                acceptedTerms: true
            })
        });
        assert.equal(registerOwnerRes.status, 201);
        const regOwnerData = await registerOwnerRes.json();
        createdUserIds.push(regOwnerData.user.id);

        const hashed = await bcrypt.hash(password, 10);
        await pool.query(
            `INSERT INTO admin_accounts (name, email, password, role, is_active)
             VALUES ($1, $2, $3, 'admin', TRUE)`,
            ["Test Admin", adminEmail, hashed]
        );
        createdAdminEmails.push(adminEmail);

        // Valid Farmer login
        const farmerLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Origin: "http://127.0.0.1:5501"
            },
            body: JSON.stringify({ email: farmerEmail, password, role: "farmer" })
        });
        assert.equal(farmerLoginRes.status, 200);
        assert.equal(farmerLoginRes.headers.get("access-control-allow-origin"), "http://127.0.0.1:5501");
        const farmerLoginData = await farmerLoginRes.json();
        assert.ok(farmerLoginData.token);
        assert.equal(farmerLoginData.user.role, "farmer");

        // Valid Owner login
        const ownerLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Origin: "http://localhost:5501"
            },
            body: JSON.stringify({ email: ownerEmail, password, role: "owner" })
        });
        assert.equal(ownerLoginRes.status, 200);
        assert.equal((await ownerLoginRes.json()).user.role, "owner");

        // Wrong password login -> 401
        const badLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Origin: "http://127.0.0.1:5501" },
            body: JSON.stringify({ email: farmerEmail, password: "WrongPassword!", role: "farmer" })
        });
        assert.equal(badLoginRes.status, 401);

        // Admin login valid & invalid
        const adminLoginRes = await fetch(`${baseUrl}/api/admin/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Origin: "http://127.0.0.1:5501" },
            body: JSON.stringify({ email: adminEmail, password })
        });
        assert.equal(adminLoginRes.status, 200);
        assert.equal((await adminLoginRes.json()).admin.role, "admin");

        const badAdminRes = await fetch(`${baseUrl}/api/admin/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Origin: "http://127.0.0.1:5501" },
            body: JSON.stringify({ email: adminEmail, password: "WrongPassword!" })
        });
        assert.equal(badAdminRes.status, 401);

        // 4. PostgreSQL failure -> 503 on /api/health and /api/auth/login
        const originalQuery = pool.query.bind(pool);
        pool.query = async () => {
            const dbErr = new Error("connect ECONNREFUSED 127.0.0.1:5432");
            dbErr.code = "ECONNREFUSED";
            throw dbErr;
        };
        try {
            const dbDownHealth = await fetch(`${baseUrl}/api/health`);
            assert.equal(dbDownHealth.status, 503);
            const dbDownBody = await dbDownHealth.json();
            assert.equal(dbDownBody.status, "degraded");
            assert.equal(dbDownBody.server, "running");
            assert.equal(dbDownBody.database.status, "unavailable");

            const dbDownLogin = await fetch(`${baseUrl}/api/auth/login`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: farmerEmail, password, role: "farmer" })
            });
            assert.equal(dbDownLogin.status, 503);
        } finally {
            pool.query = originalQuery;
        }
    } finally {
        if (createdAdminEmails.length) {
            await pool.query("DELETE FROM admin_accounts WHERE email = ANY($1::text[])", [createdAdminEmails]).catch(() => {});
        }
        if (createdUserIds.length) {
            await pool.query("DELETE FROM users WHERE id = ANY($1::int[])", [createdUserIds]).catch(() => {});
        }
        await new Promise(resolve => server.close(resolve));
    }
});

test("Backend location-search, location-reverse, and confirm-location validate 25km radius and persist to PostgreSQL", async () => {
    const { server, baseUrl } = await startExpressServer();
    const createdUserIds = [];
    const originalFetch = global.fetch;

    try {
        // 1. Validation checks on search & reverse routes
        const badSearch = await originalFetch(`${baseUrl}/api/auth/location-search?q=a`);
        assert.equal(badSearch.status, 400);

        const badReverse = await originalFetch(`${baseUrl}/api/auth/location-reverse?lat=999&lng=75.3`);
        assert.equal(badReverse.status, 400);

        // 2. Deterministic Nominatim + Photon upstream handling (no hardcoded app data)
        global.fetch = async (url, init) => {
            const target = String(url);
            if (target.startsWith("https://nominatim.openstreetmap.org/search")) {
                return new Response(JSON.stringify([
                    {
                        name: "Bellare",
                        display_name: "Bellare, Sullia taluk, Dakshina Kannada, Karnataka, 574212, India",
                        lat: "12.6604",
                        lon: "75.4408",
                        address: {
                            village: "Bellare",
                            county: "Sullia taluk",
                            state_district: "Dakshina Kannada",
                            state: "Karnataka",
                            country: "India"
                        }
                    },
                    {
                        name: "Puttur",
                        display_name: "Puttur, Puttur taluk, Dakshina Kannada, Karnataka, 574201, India",
                        lat: "12.7685",
                        lon: "75.2023",
                        address: {
                            town: "Puttur",
                            county: "Puttur taluk",
                            state_district: "Dakshina Kannada",
                            state: "Karnataka",
                            country: "India"
                        }
                    }
                ]), { status: 200, headers: { "Content-Type": "application/json" } });
            }
            if (target.startsWith("https://photon.komoot.io/api/")) {
                return new Response(JSON.stringify({ features: [] }), { status: 200 });
            }
            if (target.startsWith("https://nominatim.openstreetmap.org/reverse")) {
                return new Response(JSON.stringify({
                    name: "Bellare",
                    display_name: "Bellare, Sullia, Dakshina Kannada, Karnataka, India",
                    lat: "12.6604",
                    lon: "75.4408",
                    address: {
                        village: "Bellare",
                        county: "Sullia",
                        state_district: "Dakshina Kannada",
                        state: "Karnataka",
                        country: "India"
                    }
                }), { status: 200 });
            }
            return originalFetch(url, init);
        };

        const searchRes = await originalFetch(`${baseUrl}/api/auth/location-search?q=Bellare&lang=en`);
        assert.equal(searchRes.status, 200);
        const searchBody = await searchRes.json();
        assert.ok(searchBody.results.length >= 1);
        assert.equal(searchBody.results[0].village, "Bellare");
        assert.equal(searchBody.results[0].taluk, "Sullia");
        assert.equal(searchBody.results[0].district, "Dakshina Kannada");
        assert.equal(searchBody.results[0].withinServiceArea, true);

        const putturSearch = await originalFetch(`${baseUrl}/api/auth/location-search?q=Puttur&lang=en`);
        assert.equal(putturSearch.status, 200);
        const putturBody = await putturSearch.json();
        const putturItem = putturBody.results.find(item => item.village === "Puttur");
        assert.ok(putturItem, "Out-of-radius towns should remain selectable so UI can display clear 25km warning");
        assert.equal(putturItem.withinServiceArea, false);
        assert.ok(putturItem.distanceKm > 25);

        const reverseRes = await originalFetch(`${baseUrl}/api/auth/location-reverse?lat=12.6604&lng=75.4408&lang=en`);
        assert.equal(reverseRes.status, 200);
        const reverseBody = await reverseRes.json();
        assert.equal(reverseBody.location.village, "Bellare");
        assert.equal(reverseBody.location.taluk, "Sullia");
        assert.equal(reverseBody.location.district, "Dakshina Kannada");
        assert.equal(reverseBody.location.withinServiceArea, true);

        // 3. Real PostgreSQL persistence for PATCH /api/auth/confirm-location (Farmer & Owner)
        const suffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
        const registerRes = await originalFetch(`${baseUrl}/api/auth/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Origin: "http://127.0.0.1:5501" },
            body: JSON.stringify({
                name: "Location Flow Farmer",
                email: `loc_farmer_${suffix}@example.com`,
                phone: "9876543222",
                password: "StrongTestPassword!2026",
                role: "farmer",
                farmLocation: "Sullia",
                farmLatitude: 12.561,
                farmLongitude: 75.387,
                acceptedTerms: true
            })
        });
        assert.equal(registerRes.status, 201);
        const regData = await registerRes.json();
        createdUserIds.push(regData.user.id);

        // Reject >25 km location cleanly
        const outsideSave = await originalFetch(`${baseUrl}/api/auth/confirm-location`, {
            method: "PATCH",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${regData.token}`
            },
            body: JSON.stringify({
                role: "farmer",
                location: "Puttur, Dakshina Kannada, Karnataka, India",
                latitude: 12.7685,
                longitude: 75.2023
            })
        });
        assert.equal(outsideSave.status, 400);
        const outsideJson = await outsideSave.json();
        assert.equal(outsideJson.code, "OUTSIDE_SERVICE_AREA");

        // Persist valid <=25 km village (Bellare)
        const validSave = await originalFetch(`${baseUrl}/api/auth/confirm-location`, {
            method: "PATCH",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${regData.token}`
            },
            body: JSON.stringify({
                role: "farmer",
                location: "Bellare, Sullia, Dakshina Kannada, Karnataka, India",
                latitude: 12.6604,
                longitude: 75.4408
            })
        });
        assert.equal(validSave.status, 200);
        const savedData = await validSave.json();
        assert.equal(savedData.withinServiceArea, true);
        assert.equal(savedData.user.farm_location, "Bellare, Sullia, Dakshina Kannada, Karnataka, India");
        assert.equal(Number(savedData.user.farm_latitude), 12.6604);
        assert.equal(Number(savedData.user.farm_longitude), 75.4408);

        // Confirm DB roundtrip via /api/auth/session
        const sessionRes = await originalFetch(`${baseUrl}/api/auth/session`, {
            headers: { Authorization: `Bearer ${savedData.token}` }
        });
        assert.equal(sessionRes.status, 200);
        const sessionBody = await sessionRes.json();
        assert.equal(sessionBody.user.selected_location, "Bellare, Sullia, Dakshina Kannada, Karnataka, India");
    } finally {
        global.fetch = originalFetch;
        if (createdUserIds.length) {
            await pool.query("DELETE FROM users WHERE id = ANY($1::int[])", [createdUserIds]).catch(() => {});
        }
        await new Promise(resolve => server.close(resolve));
    }
});
