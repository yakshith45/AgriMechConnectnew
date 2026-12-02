const API_BASE =
  (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "") ||
  "/api";

const SAFE_METHODS = new Set(["GET", "HEAD"]);
const RETRYABLE_STATUSES = new Set([408, 429, 502, 503, 504]);
const CACHE_PREFIX = "amc_sf_cache_v1:";
const networkListeners = new Set();
let activeSlowRequests = 0;

export function classicPortalUrl(page) {
  return `/classic/${page}`;
}

export function subscribeNetworkEvents(listener) {
  if (typeof listener !== "function") return () => {};
  networkListeners.add(listener);
  return () => networkListeners.delete(listener);
}

function emitNetworkEvent(event) {
  for (const fn of networkListeners) {
    try {
      fn(event);
    } catch {
      // Ignore listener errors
    }
  }
}

function markSlowStart() {
  activeSlowRequests += 1;
  emitNetworkEvent({ type: "slow", active: activeSlowRequests > 0 });
  let closed = false;
  return () => {
    if (closed) return;
    closed = true;
    activeSlowRequests = Math.max(0, activeSlowRequests - 1);
    emitNetworkEvent({ type: "slow", active: activeSlowRequests > 0 });
  };
}

const PHONE_CACHE_KEYS = new Set([
  "phone",
  "owner_phone",
  "ownerPhone",
  "farmer_phone",
  "farmerPhone",
]);

function sanitizeCacheValue(value) {
  if (Array.isArray(value)) return value.map(sanitizeCacheValue);
  if (value && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (PHONE_CACHE_KEYS.has(k)) continue;
      out[k] = sanitizeCacheValue(v);
    }
    return out;
  }
  return value;
}

function writeCache(key, data) {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(
      `${CACHE_PREFIX}${key}`,
      JSON.stringify({ cachedAt: Date.now(), data: sanitizeCacheValue(data) })
    );
  } catch {
    // Ignore storage quota errors
  }
}

function readCache(key) {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && "data" in parsed ? parsed : null;
  } catch {
    return null;
  }
}

function waitMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function singleFetch(path, options, timeoutMs) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {}),
      },
    });
  } catch (err) {
    if (timedOut) {
      const timeoutErr = new Error("Request timed out while waiting for AgriMachConnect.");
      timeoutErr.isTimeout = true;
      timeoutErr.status = 408;
      throw timeoutErr;
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      const offErr = new Error("You're currently offline. Please check your internet connection and try again.");
      offErr.code = "INTERNET_OFFLINE";
      offErr.isOffline = true;
      offErr.status = 0;
      throw offErr;
    }
    const netErr = new Error(
      `Could not connect to ${API_BASE}${path}. Start the backend from the backend folder with "npm start" and check CORS / health at ${API_BASE}/health.`
    );
    netErr.code = "BACKEND_UNAVAILABLE";
    netErr.isNetworkError = true;
    netErr.status = 0;
    throw netErr;
  } finally {
    clearTimeout(timer);
  }

  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text };
    }
  }

  if (!res.ok) {
    const err = new Error(data?.message || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = data?.code || (
      res.status === 404
        ? "API_ROUTE_NOT_FOUND"
        : res.status === 401
          ? "INVALID_CREDENTIALS"
          : res.status === 503 && (data?.database?.status === "unavailable" || /postgresql|database/i.test(String(data?.message || "")))
            ? "DATABASE_UNAVAILABLE"
            : undefined
    );
    err.data = data;
    throw err;
  }

  return data;
}

async function apiRequest(path, options = {}) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    emitNetworkEvent({ type: "offline", offline: true });
    const offErr = new Error("You're currently offline. Please check your internet connection and try again.");
    offErr.isOffline = true;
    offErr.status = 0;
    throw offErr;
  }

  const method = String(options.method || "GET").toUpperCase();
  const isSafeMethod = SAFE_METHODS.has(method);
  const timeoutMs = options.timeoutMs ?? 20000;
  const slowThresholdMs = options.slowThresholdMs ?? 2800;
  const maxRetries = isSafeMethod && !options.noRetry ? 2 : 0;

  let stopSlow = null;
  const slowTimer = slowThresholdMs > 0
    ? setTimeout(() => {
        stopSlow = markSlowStart();
      }, slowThresholdMs)
    : null;

  try {
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const result = await singleFetch(path, { ...options, method }, timeoutMs);
        emitNetworkEvent({ type: "offline", offline: false });
        return result;
      } catch (err) {
        if (err?.isOffline) {
          emitNetworkEvent({ type: "offline", offline: true });
          throw err;
        }
        const retryable =
          isSafeMethod &&
          attempt < maxRetries &&
          (typeof navigator === "undefined" || navigator.onLine !== false) &&
          (err?.isTimeout || err?.isNetworkError || RETRYABLE_STATUSES.has(err?.status));
        if (!retryable) throw err;
        await waitMs(650 * Math.pow(2, attempt));
      }
    }
  } finally {
    if (slowTimer) clearTimeout(slowTimer);
    if (stopSlow) stopSlow();
  }
}

export function getSavedSession() {
  if (typeof localStorage === "undefined") return { token: null, user: null };
  try {
    const token = localStorage.getItem("token");
    const user = JSON.parse(localStorage.getItem("user") || "null");
    if (token && user) return { token, user };
  } catch {
    // Ignore malformed storage
  }
  return { token: null, user: null };
}

export function saveSession(token, user) {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem("token", token);
  localStorage.setItem("user", JSON.stringify(user));
}

export function clearSession() {
  if (typeof localStorage === "undefined") return;
  localStorage.removeItem("token");
  localStorage.removeItem("user");
}

export async function fetchPublicMachinery() {
  try {
    const data = await apiRequest("/machinery/public");
    writeCache("public_machinery", data);
    return data;
  } catch (err) {
    const cached = readCache("public_machinery");
    if (cached && Array.isArray(cached.data)) {
      const wrapped = [...cached.data];
      wrapped.__fromCache = true;
      wrapped.__cachedAt = cached.cachedAt;
      return wrapped;
    }
    throw err;
  }
}

export async function fetchAuthenticatedMachinery(token) {
  return apiRequest("/machinery?radius=25", {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function loginAccount({ email, password }) {
  const loginRes = await apiRequest("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  if (loginRes?.user?.role === "admin") {
    if (typeof localStorage !== "undefined") {
      clearSession();
      localStorage.setItem("adminToken", loginRes.token);
      localStorage.setItem("adminUser", JSON.stringify(loginRes.admin || loginRes.user));
    }
    return loginRes;
  }
  try {
    const selectRes = await apiRequest("/auth/select-role", {
      method: "POST",
      headers: { Authorization: `Bearer ${loginRes.token}` },
      body: JSON.stringify({ role: loginRes.user.role }),
    });
    saveSession(selectRes.token, selectRes.user);
    return selectRes;
  } catch {
    saveSession(loginRes.token, loginRes.user);
    return loginRes;
  }
}

export async function registerAccount(payload) {
  const res = await apiRequest("/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  saveSession(res.token, res.user);
  return res;
}

export async function createMachineryListing(token, payload) {
  return apiRequest("/machinery-owner", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
}

export async function createBookingRequest(token, payload) {
  return apiRequest("/bookings", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
}

export async function fetchFarmerBookings(token) {
  return apiRequest("/bookings/farmer", {
    headers: { Authorization: `Bearer ${token}` },
    noRetry: true,
  });
}

export async function fetchAuthorizedOwnerContact(token, bookingId) {
  return apiRequest(`/bookings/${encodeURIComponent(bookingId)}/owner-contact`, {
    headers: { Authorization: `Bearer ${token}` },
    noRetry: true,
  });
}

export async function submitContactInquiry(payload) {
  return apiRequest("/contact", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function checkOperatorAvailability(machineryId, params = {}) {
  const qs = new URLSearchParams();
  if (params.booking_date) qs.set("booking_date", params.booking_date);
  if (params.booking_end_date) qs.set("booking_end_date", params.booking_end_date);
  if (params.start_time) qs.set("start_time", params.start_time);
  if (params.end_time) qs.set("end_time", params.end_time);
  return apiRequest(`/machinery/public/${encodeURIComponent(machineryId)}/operator-availability?${qs.toString()}`, {
    noRetry: true,
  });
}
