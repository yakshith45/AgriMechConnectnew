const API_BASE =
  (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "") ||
  "/api";

export function classicPortalUrl(page) {
  return `/classic/${page}`;
}

async function apiRequest(path, options = {}) {
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? 45000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);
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
    err.code = data?.code;
    err.data = data;
    throw err;
  }

  return data;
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
  return apiRequest("/machinery/public");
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
  // Attempt to issue active session token seamlessly if user has valid confirmed location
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

export async function submitContactInquiry(payload) {
  return apiRequest("/contact", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

