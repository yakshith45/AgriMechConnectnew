(() => {
    const LOCAL_DEV_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "0.0.0.0"]);

    function isPrivateLanHost(hostname) {
        return (
            /^192\.168\.\d{1,3}\.\d{1,3}$/.test(hostname) ||
            /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname) ||
            /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(hostname) ||
            hostname.endsWith(".localhost") ||
            hostname.endsWith(".local")
        );
    }

    function readConfiguredBaseUrl() {
        const globalUrl = typeof window.AGRIMACHCONNECT_API_BASE_URL === "string"
            ? window.AGRIMACHCONNECT_API_BASE_URL.trim()
            : "";
        if (globalUrl) return globalUrl;
        if (typeof document !== "undefined" && typeof document.querySelector === "function") {
            const metaContent = document
                .querySelector('meta[name="agrimach-api-base-url"]')
                ?.getAttribute?.("content")
                ?.trim();
            if (metaContent) return metaContent;
        }
        return "";
    }

    function normalizeApiBaseUrl(rawUrl) {
        const parsed = new URL(rawUrl, window.location?.origin || "http://127.0.0.1");
        if (!["http:", "https:"].includes(parsed.protocol)) {
            throw new Error(`Invalid API base URL protocol: ${parsed.protocol}`);
        }
        const normalizedPath = parsed.pathname.replace(/\/+$/, "");
        if (!normalizedPath || normalizedPath === "") {
            parsed.pathname = "/api";
        } else {
            parsed.pathname = normalizedPath;
        }
        return parsed.href.replace(/\/+$/, "");
    }

    function resolveApiBaseUrl() {
        const configured = readConfiguredBaseUrl();
        if (configured) {
            return normalizeApiBaseUrl(configured);
        }

        const hostname = String(window.location?.hostname || "127.0.0.1").toLowerCase();
        const protocol = window.location?.protocol === "https:" ? "https:" : "http:";

        if (LOCAL_DEV_HOSTS.has(hostname)) {
            return "http://127.0.0.1:5000/api";
        }
        if (isPrivateLanHost(hostname)) {
            return `${protocol}//${hostname}:5000/api`;
        }
        const origin = window.location?.origin && window.location.origin !== "null"
            ? window.location.origin
            : `${protocol}//${hostname}`;
        return `${origin.replace(/\/+$/, "")}/api`;
    }

    const baseUrl = resolveApiBaseUrl();
    const healthUrl = `${baseUrl}/health`;

    const SAFE_METHODS = new Set(["GET", "HEAD"]);
    const RETRYABLE_STATUSES = new Set([408, 429, 502, 503, 504]);
    const DEFAULT_SLOW_THRESHOLD_MS = 2800;
    const CACHE_PREFIX = "amc_api_cache_v1:";
    const inFlightSafeRequests = new Map();

    function getSafeRedirectTarget(rawTarget) {
        let candidate = rawTarget;
        if (candidate == null) {
            try {
                candidate = new URLSearchParams(window.location.search).get("redirect");
            } catch {
                candidate = null;
            }
        }
        if (typeof candidate !== "string") return null;
        const trimmed = candidate.trim();
        if (!trimmed || trimmed.startsWith("//") || trimmed.includes("\\") || trimmed.includes("..")) {
            return null;
        }
        if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
            return null;
        }
        try {
            const currentDir = new URL(".", window.location.href);
            const resolved = new URL(trimmed, currentDir);
            if (resolved.origin !== window.location.origin) return null;
            if (!/\.html$/i.test(resolved.pathname)) return null;
            const currentPathParts = currentDir.pathname.split("/");
            const resolvedParts = resolved.pathname.split("/");
            const pageFile = resolvedParts[resolvedParts.length - 1];
            if (!pageFile) return null;
            const sameDirPrefix = currentPathParts.slice(0, -1).join("/");
            const resolvedPrefix = resolvedParts.slice(0, -1).join("/");
            if (sameDirPrefix && resolvedPrefix !== sameDirPrefix) return null;
            return `${pageFile}${resolved.search}${resolved.hash}`;
        } catch {
            return null;
        }
    }

    function sessionScope(explicitAuthHeader = "") {
        let token = "";
        if (explicitAuthHeader && typeof explicitAuthHeader === "string") {
            token = explicitAuthHeader;
        } else {
            try {
                token = localStorage.getItem("adminToken") || localStorage.getItem("token") || "";
            } catch {
                token = "";
            }
        }
        if (!token) return "guest";
        let hash = 2166136261;
        for (let i = 0; i < token.length; i++) {
            hash ^= token.charCodeAt(i);
            hash = Math.imul(hash, 16777619);
        }
        return `u_${(hash >>> 0).toString(36)}`;
    }

    function cacheStorageKey(key, authHeader = "") {
        return `${CACHE_PREFIX}${sessionScope(authHeader)}:${key}`;
    }

    function readCache(key, { maxAgeMs = 24 * 60 * 60 * 1000, authHeader = "" } = {}) {
        try {
            const fullKey = cacheStorageKey(key, authHeader);
            const raw = localStorage.getItem(fullKey) || sessionStorage.getItem(fullKey);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (!parsed || typeof parsed.cachedAt !== "number" || !("data" in parsed)) {
                return null;
            }
            const age = Date.now() - parsed.cachedAt;
            return {
                data: parsed.data,
                cachedAt: parsed.cachedAt,
                expired: maxAgeMs > 0 && age > maxAgeMs
            };
        } catch {
            return null;
        }
    }

    const PHONE_CACHE_KEYS = new Set([
        "phone",
        "owner_phone",
        "ownerPhone",
        "farmer_phone",
        "farmerPhone"
    ]);

    function sanitizeCacheData(value) {
        if (Array.isArray(value)) {
            return value.map(sanitizeCacheData);
        }
        if (value && typeof value === "object") {
            const sanitized = {};
            for (const [key, entry] of Object.entries(value)) {
                if (PHONE_CACHE_KEYS.has(key)) {
                    continue;
                }
                sanitized[key] = sanitizeCacheData(entry);
            }
            return sanitized;
        }
        return value;
    }

    function writeCache(key, data, { authHeader = "" } = {}) {
        try {
            const fullKey = cacheStorageKey(key, authHeader);
            const sanitizedData = sanitizeCacheData(data);
            const payload = JSON.stringify({ cachedAt: Date.now(), data: sanitizedData });
            try {
                sessionStorage.setItem(fullKey, payload);
            } catch {
                // Fallback to localStorage only if sessionStorage quota hit
            }
            localStorage.setItem(fullKey, payload);
        } catch {
            // Ignore private mode / quota errors cleanly
        }
    }

    function clearUserCache() {
        try {
            for (const store of [localStorage, sessionStorage]) {
                const keysToDelete = [];
                for (let i = 0; i < store.length; i++) {
                    const k = store.key(i);
                    if (k && k.startsWith(CACHE_PREFIX)) {
                        keysToDelete.push(k);
                    }
                }
                keysToDelete.forEach(k => store.removeItem(k));
            }
        } catch {
            // Ignore storage errors
        }
    }

    function waitWithAbort(ms, signal) {
        return new Promise((resolve, reject) => {
            if (signal?.aborted) {
                reject(signal.reason || new DOMException("Aborted", "AbortError"));
                return;
            }
            const timer = window.setTimeout(() => {
                signal?.removeEventListener("abort", onAbort);
                resolve();
            }, ms);
            const onAbort = () => {
                window.clearTimeout(timer);
                reject(signal.reason || new DOMException("Aborted", "AbortError"));
            };
            signal?.addEventListener("abort", onAbort, { once: true });
        });
    }

    function isLikelyOfflineError(error) {
        if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
        if (error?.isOffline) return true;
        return false;
    }

    function buildOfflineError(requestUrl) {
        const error = new Error("You're currently offline. Please check your internet connection and try again.");
        error.name = "OfflineError";
        error.code = "INTERNET_OFFLINE";
        error.isOffline = true;
        error.status = 0;
        error.requestUrl = requestUrl;
        return error;
    }

    function buildNetworkConnectionError(code, message, requestUrl) {
        const error = new Error(message);
        error.name = "NetworkError";
        error.code = code;
        error.isNetworkError = true;
        error.status = 0;
        error.requestUrl = requestUrl;
        return error;
    }

    async function diagnoseNetworkFailure(requestUrl, { bypassOnlineCheck = false } = {}) {
        if (!bypassOnlineCheck && typeof navigator !== "undefined" && navigator.onLine === false) {
            return buildOfflineError(requestUrl);
        }

        const apiOrigin = new URL(baseUrl).origin;
        const pageOrigin = window.location?.origin || "";
        const isCrossOrigin = Boolean(pageOrigin && pageOrigin !== "null" && apiOrigin !== pageOrigin);
        const controller = new AbortController();
        const probeTimer = window.setTimeout(() => controller.abort(), 2000);

        try {
            try {
                const healthRes = await fetch(healthUrl, {
                    method: "GET",
                    cache: "no-store",
                    signal: controller.signal
                });
                const rawHealth = await healthRes.text().catch(() => "");
                let healthData = null;
                try {
                    healthData = rawHealth ? JSON.parse(rawHealth) : null;
                } catch {
                    healthData = null;
                }

                if (healthData?.database?.status === "unavailable" || healthData?.database?.status === "schema_incomplete") {
                    return buildNetworkConnectionError(
                        "DATABASE_UNAVAILABLE",
                        healthData.message || `The backend is running at ${baseUrl}, but PostgreSQL is unavailable. Check ${healthUrl}.`,
                        requestUrl
                    );
                }

                if (healthRes.ok && (healthData?.server === "running" || healthData?.status === "ok")) {
                    if (isCrossOrigin) {
                        return buildNetworkConnectionError(
                            "CORS_BLOCKED",
                            `Request to ${requestUrl} was blocked before completing (likely CORS preflight rejection for origin ${pageOrigin}). Ensure allowed methods/headers and FRONTEND_ORIGINS are configured in backend/.env.`,
                            requestUrl
                        );
                    }
                    return buildNetworkConnectionError(
                        "BACKEND_UNAVAILABLE",
                        `Request to ${requestUrl} failed even though ${healthUrl} responded. Check backend route logs.`,
                        requestUrl
                    );
                }

                return buildNetworkConnectionError(
                    "BACKEND_UNAVAILABLE",
                    `Expected the AgriMachConnect backend at ${apiOrigin}, but ${healthUrl} returned HTTP ${healthRes.status}. Ensure no other service is occupying port 5000 and run "npm start" from the backend folder.`,
                    requestUrl
                );
            } catch (corsProbeErr) {
                if (isCrossOrigin && !controller.signal.aborted) {
                    try {
                        await fetch(healthUrl, {
                            method: "GET",
                            mode: "no-cors",
                            cache: "no-store",
                            signal: controller.signal
                        });
                        return buildNetworkConnectionError(
                            "CORS_BLOCKED",
                            `Could not connect to ${requestUrl}: the server at ${apiOrigin} responded, but browser CORS blocked origin ${pageOrigin} (or another app without AgriMachConnect CORS headers is listening on port 5000). Check FRONTEND_ORIGINS in backend/.env and verify ${healthUrl}.`,
                            requestUrl
                        );
                    } catch {
                        // Server did not accept TCP/HTTP connection even with no-cors
                    }
                }

                if (corsProbeErr?.name === "AbortError") {
                    return buildNetworkConnectionError(
                        "BACKEND_UNAVAILABLE",
                        `Timed out checking backend health at ${healthUrl}. Ensure the AgriMachConnect backend is running ("npm start" in the backend folder).`,
                        requestUrl
                    );
                }

                return buildNetworkConnectionError(
                    "BACKEND_UNAVAILABLE",
                    `Could not connect to ${requestUrl}. Start the AgriMachConnect backend from the backend folder with "npm start" and verify ${healthUrl}.`,
                    requestUrl
                );
            }
        } finally {
            window.clearTimeout(probeTimer);
        }
    }

    function classifyHttpErrorCode(status, data) {
        if (typeof data?.code === "string" && data.code.trim()) {
            return data.code.trim();
        }
        if (status === 404) return "API_ROUTE_NOT_FOUND";
        if (status === 401) return "INVALID_CREDENTIALS";
        if (status === 403 && /cors/i.test(String(data?.message || ""))) return "CORS_BLOCKED";
        if (status === 503 && (
            data?.database?.status === "unavailable" ||
            data?.database?.status === "schema_incomplete" ||
            /postgresql|database/i.test(String(data?.message || ""))
        )) {
            return "DATABASE_UNAVAILABLE";
        }
        if (status >= 500) return "SERVER_ERROR";
        return undefined;
    }

    async function executeSingleAttempt(requestUrl, fetchOptions, timeoutMs, externalSignal, bypassOnlineCheck = false) {
        const controller = new AbortController();
        let timedOut = false;
        const timeout = window.setTimeout(() => {
            timedOut = true;
            controller.abort();
        }, timeoutMs);

        const abortFromCaller = () => controller.abort(externalSignal.reason);
        if (externalSignal?.aborted) {
            window.clearTimeout(timeout);
            throw externalSignal.reason || new DOMException("Aborted", "AbortError");
        }
        externalSignal?.addEventListener("abort", abortFromCaller, { once: true });

        let response;
        try {
            response = await fetch(requestUrl, {
                ...fetchOptions,
                signal: controller.signal
            });
        } catch (error) {
            if (timedOut) {
                const timeoutErr = new Error(
                    `The API request to ${requestUrl} timed out after ${timeoutMs / 1000} seconds. Check backend and database status at ${healthUrl}.`
                );
                timeoutErr.name = "TimeoutError";
                timeoutErr.code = "REQUEST_TIMEOUT";
                timeoutErr.isTimeout = true;
                timeoutErr.status = 408;
                throw timeoutErr;
            }
            if (externalSignal?.aborted) throw error;
            if (!bypassOnlineCheck && isLikelyOfflineError(error)) {
                throw buildOfflineError(requestUrl);
            }
            const netErr = new Error(
                `Could not connect to ${requestUrl}. Start the backend from the backend folder with "npm start". If it is already running, check that this page's origin is allowed by backend CORS. API health: ${healthUrl}.`
            );
            netErr.code = "NETWORK_ERROR";
            netErr.isNetworkError = true;
            netErr.status = 0;
            netErr.requestUrl = requestUrl;
            throw netErr;
        } finally {
            window.clearTimeout(timeout);
            externalSignal?.removeEventListener("abort", abortFromCaller);
        }

        const responseText = await response.text();
        let data = null;
        if (responseText) {
            try {
                data = JSON.parse(responseText);
            } catch {
                if (response.ok) {
                    const parseErr = new Error(`The API returned an invalid response (HTTP ${response.status}).`);
                    parseErr.status = response.status;
                    throw parseErr;
                }
            }
        }

        if (!response.ok) {
            if (
                response.status === 403 &&
                (
                    data?.code === "ROLE_LOCATION_REQUIRED" ||
                    data?.message === "Confirm your role and location before using this service."
                ) &&
                window.location.pathname.split("/").pop() !== "select-role-location.html"
            ) {
                const currentPage = `${window.location.pathname.split("/").pop() || ""}${window.location.search || ""}`;
                const safeReturn = getSafeRedirectTarget(currentPage);
                const locUrl = safeReturn
                    ? `select-role-location.html?redirect=${encodeURIComponent(safeReturn)}`
                    : "select-role-location.html";
                window.location.replace(locUrl);
            }

            const message = typeof data?.message === "string"
                ? data.message
                : response.status === 404
                    ? `API route not found at ${requestUrl}.`
                    : response.status >= 500
                        ? `The API server could not complete the request (HTTP ${response.status}). Check ${healthUrl}.`
                        : `The API request was rejected (HTTP ${response.status}).`;
            const error = new Error(`${message} (HTTP ${response.status}).`);
            error.status = response.status;
            error.data = data;
            const resolvedCode = classifyHttpErrorCode(response.status, data);
            if (resolvedCode) error.code = resolvedCode;
            throw error;
        }

        return data;
    }

    async function request(path, options = {}) {
        if (window.location.protocol === "file:") {
            throw new Error("Serve the frontend over HTTP (for example, VS Code Live Server at http://127.0.0.1:5500) instead of opening a file:// page.");
        }

        if (
            typeof path !== "string" ||
            !path.startsWith("/") ||
            path.startsWith("//") ||
            path === "/api" ||
            path.startsWith("/api/")
        ) {
            throw new Error("Use an API route path such as /auth/login; the shared API base already includes /api.");
        }

        const requestUrl = `${baseUrl}${path}`;
        const {
            timeoutMs = 15000,
            slowThresholdMs = DEFAULT_SLOW_THRESHOLD_MS,
            retries,
            noRetry = false,
            dedupe = false,
            bypassOnlineCheck = false,
            quietNetworkUi = false,
            signal,
            ...fetchOptions
        } = options;

        const method = String(fetchOptions.method || "GET").toUpperCase();
        const isSafeMethod = SAFE_METHODS.has(method);

        if (!bypassOnlineCheck && typeof navigator !== "undefined" && navigator.onLine === false) {
            if (!quietNetworkUi) {
                window.AgriMachNetwork?.markOffline?.();
            }
            throw buildOfflineError(requestUrl);
        }

        const authHeader = fetchOptions.headers?.Authorization || fetchOptions.headers?.authorization || "";
        const dedupeKey = dedupe && isSafeMethod && !signal
            ? `${method}:${requestUrl}:${sessionScope(authHeader)}`
            : null;

        if (dedupeKey && inFlightSafeRequests.has(dedupeKey)) {
            return inFlightSafeRequests.get(dedupeKey);
        }

        const maxRetries = !isSafeMethod || noRetry
            ? 0
            : Math.min(2, Math.max(0, Number.isInteger(retries) ? retries : 2));

        const runRequest = async () => {
            let stopSlow = null;
            let slowTimer = null;
            if (!quietNetworkUi && slowThresholdMs > 0) {
                slowTimer = window.setTimeout(() => {
                    stopSlow = window.AgriMachNetwork?.trackSlowStart?.() || null;
                }, slowThresholdMs);
            }

            try {
                for (let attempt = 0; attempt <= maxRetries; attempt++) {
                    try {
                        const result = await executeSingleAttempt(requestUrl, fetchOptions, timeoutMs, signal, bypassOnlineCheck);
                        if (!quietNetworkUi && navigator.onLine !== false) {
                            window.AgriMachNetwork?.markOnline?.({ quiet: true });
                        }
                        return result;
                    } catch (error) {
                        if (signal?.aborted || error?.name === "AbortError") {
                            throw error;
                        }

                        if (error?.isOffline) {
                            if (!quietNetworkUi) {
                                window.AgriMachNetwork?.markOffline?.();
                            }
                            throw error;
                        }

                        const canRetry =
                            isSafeMethod &&
                            attempt < maxRetries &&
                            (typeof navigator === "undefined" || navigator.onLine !== false) &&
                            (error?.isTimeout || error?.isNetworkError || RETRYABLE_STATUSES.has(error?.status));

                        if (!canRetry) {
                            if (error?.isNetworkError) {
                                const diagnosedError = await diagnoseNetworkFailure(requestUrl, { bypassOnlineCheck });
                                if (diagnosedError?.isOffline && !quietNetworkUi && !bypassOnlineCheck) {
                                    window.AgriMachNetwork?.markOffline?.();
                                }
                                throw diagnosedError;
                            }
                            throw error;
                        }

                        const backoffMs = 650 * Math.pow(2, attempt);
                        await waitWithAbort(backoffMs, signal);
                    }
                }
            } finally {
                if (slowTimer !== null) {
                    window.clearTimeout(slowTimer);
                }
                if (typeof stopSlow === "function") {
                    stopSlow();
                }
            }
        };

        const promise = runRequest();
        if (dedupeKey) {
            inFlightSafeRequests.set(dedupeKey, promise);
            promise.finally(() => {
                if (inFlightSafeRequests.get(dedupeKey) === promise) {
                    inFlightSafeRequests.delete(dedupeKey);
                }
            });
        }
        return promise;
    }

    async function requestCached(path, options = {}) {
        const {
            cacheKey = path,
            maxAgeMs = 24 * 60 * 60 * 1000,
            ...requestOptions
        } = options;
        const authHeader = requestOptions.headers?.Authorization || requestOptions.headers?.authorization || "";
        const method = String(requestOptions.method || "GET").toUpperCase();
        if (!SAFE_METHODS.has(method)) {
            throw new Error("requestCached only supports read-only GET/HEAD requests.");
        }

        try {
            const data = await request(path, {
                dedupe: true,
                ...requestOptions,
                method
            });
            writeCache(cacheKey, data, { authHeader });
            return {
                data,
                fromCache: false,
                cachedAt: Date.now(),
                stale: false
            };
        } catch (error) {
            if (requestOptions.signal?.aborted || error?.name === "AbortError") {
                throw error;
            }
            const shouldFallback = error?.isOffline || error?.isTimeout || error?.isNetworkError || (error?.status >= 500);
            if (shouldFallback) {
                const cached = readCache(cacheKey, { maxAgeMs, authHeader });
                if (cached) {
                    return {
                        data: cached.data,
                        fromCache: true,
                        cachedAt: cached.cachedAt,
                        stale: true,
                        error
                    };
                }
            }
            throw error;
        }
    }

    window.AgriMachApi = Object.freeze({
        baseUrl,
        healthUrl,
        request,
        requestCached,
        readCache,
        writeCache,
        clearUserCache,
        getSafeRedirectTarget
    });
})();
