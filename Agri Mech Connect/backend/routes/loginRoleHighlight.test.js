const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");

const frontendDir = path.resolve(__dirname, "../../frontend");

test("login.html markup contains interactive role cards and success role highlight badge", () => {
  const loginPath = path.join(frontendDir, "login.html");
  assert.ok(fs.existsSync(loginPath), "login.html must exist");
  const html = fs.readFileSync(loginPath, "utf8");

  // Role cards with IDs and data-role
  assert.match(html, /id="roleCardFarmer"/, "Must have #roleCardFarmer");
  assert.match(html, /id="roleCardOwner"/, "Must have #roleCardOwner");
  assert.match(html, /data-role="farmer"/, "Must have data-role=farmer");
  assert.match(html, /data-role="owner"/, "Must have data-role=owner");
  assert.match(html, /role-active-indicator/, "Must have active indicator element");

  // Success modal role elements
  assert.match(html, /id="loginSuccessRoleBadge"/, "Must have #loginSuccessRoleBadge");
  assert.match(html, /id="loginSuccessRoleIcon"/, "Must have #loginSuccessRoleIcon");
  assert.match(html, /id="loginSuccessRoleText"/, "Must have #loginSuccessRoleText");
  assert.match(html, /id="loginSuccessSubtitle"/, "Must have #loginSuccessSubtitle");

  // Role highlight styles
  assert.match(html, /\.login-role-card\.is-active\[data-role="farmer"\]/, "Must have farmer active style");
  assert.match(html, /\.login-role-card\.is-active\[data-role="owner"\]/, "Must have owner active style");
  assert.match(html, /\.role-pulse/, "Must have role-pulse animation style");
  assert.match(html, /\.login-success-role-badge/, "Must have login-success-role-badge style");
  assert.equal(/network-ui\.js/.test(html), false, "Restored login.html must not load network-ui.js offline banner script");
  assert.equal(/theme-system\.css/.test(html), false, "Restored login.html must not load theme-system.css override");
});

test("login.js dynamically highlights Farmer or Machinery Owner role at login time", () => {
  const loginJsPath = path.join(frontendDir, "login.js");
  assert.ok(fs.existsSync(loginJsPath), "login.js must exist");
  const code = fs.readFileSync(loginJsPath, "utf8");

  assert.match(code, /function\s+highlightLoginRole/, "Must implement highlightLoginRole function");
  assert.match(code, /roleCardFarmer/, "Must reference roleCardFarmer");
  assert.match(code, /roleCardOwner/, "Must reference roleCardOwner");
  assert.match(code, /data-role/, "Must read data-role attribute on role cards");
  assert.match(code, /URLSearchParams.*role/, "Must support URL query param ?role=owner or ?role=farmer");
  assert.match(code, /highlightLoginRole\(authenticatedRole|highlightLoginRole\(sessionUser\.role/, "Must call highlightLoginRole at login time");
  assert.match(code, /loginSuccessRoleBadge/, "Must update role badge on successful login");
  assert.match(code, /owner-dashboard\.html/, "Must redirect owner to owner-dashboard.html");
  assert.match(code, /farmer-dashboard\.html/, "Must redirect farmer to farmer-dashboard.html");
});

function createLoginTestHarness({ search = "", requestHandler } = {}) {
  const loginJsCode = fs.readFileSync(path.join(frontendDir, "login.js"), "utf8");
  const formListeners = [];
  const docListeners = {};
  const storageMap = new Map();
  const scheduledTimers = [];
  const assignedUrls = [];

  function makeClassList(initial = []) {
    const set = new Set(initial);
    return {
      contains: (c) => set.has(c),
      add: (...cs) => cs.forEach((c) => set.add(c)),
      remove: (...cs) => cs.forEach((c) => set.delete(c)),
      toggle: (c, force) => {
        if (force === undefined) {
          if (set.has(c)) {
            set.delete(c);
            return false;
          }
          set.add(c);
          return true;
        }
        if (force) set.add(c);
        else set.delete(c);
        return Boolean(force);
      }
    };
  }

  function makeEl(id, extra = {}) {
    const attrs = { ...(extra.attrs || {}) };
    const listeners = {};
    return {
      id,
      textContent: extra.textContent ?? "",
      value: extra.value ?? "",
      type: extra.type ?? "text",
      disabled: false,
      hidden: Boolean(extra.hidden),
      className: extra.className ?? "",
      classList: makeClassList(extra.classes || []),
      children: [],
      offsetWidth: 100,
      getAttribute: (name) => (name in attrs ? attrs[name] : null),
      setAttribute: (name, val) => { attrs[name] = String(val); },
      addEventListener: (evt, fn) => {
        (listeners[evt] ||= []).push(fn);
        if (id === "loginForm" && evt === "submit") formListeners.push(fn);
      },
      dispatchEvent: async (evt, payload = {}) => {
        for (const fn of listeners[evt] || []) {
          await fn(payload);
        }
      },
      replaceChildren: (...nodes) => { },
      focus: () => { }
    };
  }

  const elements = {
    loginForm: makeEl("loginForm"),
    loginMessage: makeEl("loginMessage", { className: "form-feedback" }),
    loginSuccess: makeEl("loginSuccess", { hidden: true }),
    loginEmail: makeEl("loginEmail"),
    loginPassword: makeEl("loginPassword", { type: "password" }),
    loginPasswordToggle: makeEl("loginPasswordToggle"),
    loginSubmitBtn: makeEl("loginSubmitBtn", { textContent: "Log in" }),
    roleCardFarmer: makeEl("roleCardFarmer", {
      classes: ["login-role-card", "is-active"],
      attrs: { "data-role": "farmer", "aria-checked": "true" }
    }),
    roleCardOwner: makeEl("roleCardOwner", {
      classes: ["login-role-card"],
      attrs: { "data-role": "owner", "aria-checked": "false" }
    }),
    loginSuccessRoleBadge: makeEl("loginSuccessRoleBadge"),
    loginSuccessRoleIcon: makeEl("loginSuccessRoleIcon"),
    loginSuccessRoleText: makeEl("loginSuccessRoleText"),
    loginSuccessSubtitle: makeEl("loginSuccessSubtitle")
  };

  const context = vm.createContext({
    console: { log: () => {}, warn: () => {}, error: () => {} },
    URLSearchParams,
    JSON,
    String,
    Boolean,
    Error,
    Promise,
    navigator: { onLine: true },
    localStorage: {
      getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => storageMap.set(k, String(v)),
      removeItem: (k) => storageMap.delete(k)
    },
    setTimeout: (fn, delay) => {
      scheduledTimers.push({ fn, delay });
      return scheduledTimers.length;
    },
    clearTimeout: () => {},
    location: {
      search,
      assign: (url) => assignedUrls.push(url),
      replace: (url) => assignedUrls.push(url)
    },
    document: {
      getElementById: (id) => elements[id] || null,
      querySelector: (selector) => {
        if (selector === ".login-role-card.is-active") {
          return elements.roleCardOwner.classList.contains("is-active")
            ? elements.roleCardOwner
            : elements.roleCardFarmer.classList.contains("is-active")
              ? elements.roleCardFarmer
              : null;
        }
        return null;
      },
      querySelectorAll: (selector) => (
        selector === ".login-role-card"
          ? [elements.roleCardFarmer, elements.roleCardOwner]
          : []
      ),
      createElement: (tag) => makeEl(tag),
      addEventListener: (evt, fn) => {
        (docListeners[evt] ||= []).push(fn);
      }
    },
    AgriMachApi: {
      getSafeRedirectTarget: () => null,
      clearUserCache: () => {},
      request: requestHandler
    }
  });
  context.window = context;

  vm.runInContext(loginJsCode, context, { filename: "login.js" });

  return {
    elements,
    storageMap,
    assignedUrls,
    scheduledTimers,
    async submit() {
      let prevented = false;
      for (const fn of formListeners) {
        await fn({ preventDefault: () => { prevented = true; } });
      }
      return prevented;
    },
    flushRedirects() {
      while (scheduledTimers.length) {
        const timer = scheduledTimers.shift();
        timer.fn();
      }
    }
  };
}

test("login.js submits selected role, prevents duplicate submission, shows errors cleanly, and navigates Farmer/Owner to their dashboards", async () => {
  // 1. Farmer login succeeds and redirects to farmer-dashboard.html
  const farmerRequests = [];
  let resolveLogin;
  const farmerHarness = createLoginTestHarness({
    requestHandler: async (route, options) => {
      farmerRequests.push({ route, body: JSON.parse(options.body) });
      return new Promise((resolve) => { resolveLogin = resolve; });
    }
  });
  farmerHarness.elements.loginEmail.value = "farmer@example.com";
  farmerHarness.elements.loginPassword.value = "secret123";

  const firstSubmitPromise = farmerHarness.submit();
  assert.equal(farmerHarness.elements.loginSubmitBtn.disabled, true, "Button must disable immediately while logging in");
  assert.equal(farmerHarness.elements.loginSubmitBtn.getAttribute("aria-busy"), "true");

  // Duplicate submit while request in flight must be ignored
  await farmerHarness.submit();
  assert.equal(farmerRequests.length, 1, "Duplicate submission while in-flight must be ignored");

  resolveLogin({
    token: "farmer-jwt",
    user: { id: 10, name: "Ravi Farmer", email: "farmer@example.com", role: "farmer" }
  });
  await firstSubmitPromise;

  assert.equal(farmerRequests[0].route, "/auth/login");
  assert.equal(farmerRequests[0].body.role, "farmer");
  assert.equal(farmerHarness.storageMap.get("token"), "farmer-jwt");
  assert.equal(farmerHarness.elements.loginSuccess.hidden, false);
  farmerHarness.flushRedirects();
  assert.deepEqual(farmerHarness.assignedUrls, ["farmer-dashboard.html"]);

  // 2. Owner card click selects owner role and redirects to owner-dashboard.html
  const ownerRequests = [];
  const ownerHarness = createLoginTestHarness({
    requestHandler: async (_route, options) => {
      ownerRequests.push(JSON.parse(options.body));
      return {
        token: "owner-jwt",
        user: { id: 20, name: "Meena Owner", email: "owner@example.com", role: "owner" }
      };
    }
  });
  await ownerHarness.elements.roleCardOwner.dispatchEvent("click");
  ownerHarness.elements.loginEmail.value = "owner@example.com";
  ownerHarness.elements.loginPassword.value = "ownerpass";
  await ownerHarness.submit();
  assert.equal(ownerRequests[0].role, "owner");
  assert.equal(ownerHarness.storageMap.get("token"), "owner-jwt");
  ownerHarness.flushRedirects();
  assert.deepEqual(ownerHarness.assignedUrls, ["owner-dashboard.html"]);

  // 3. Role mismatch error stops redirect, leaves localStorage clear, and re-enables Log in button
  const mismatchHarness = createLoginTestHarness({
    requestHandler: async () => {
      const err = new Error("This account is registered as a Farmer, not Machinery Owner. Please select Farmer to log in. (HTTP 403).");
      err.status = 403;
      err.code = "ROLE_MISMATCH";
      err.data = { message: "This account is registered as a Farmer, not Machinery Owner. Please select Farmer to log in." };
      throw err;
    }
  });
  await mismatchHarness.elements.roleCardOwner.dispatchEvent("click");
  mismatchHarness.elements.loginEmail.value = "farmer@example.com";
  mismatchHarness.elements.loginPassword.value = "secret123";
  await mismatchHarness.submit();
  mismatchHarness.flushRedirects();

  assert.deepEqual(mismatchHarness.assignedUrls, [], "Failed login must not redirect");
  assert.equal(mismatchHarness.storageMap.get("token"), undefined, "Failed login must not store token");
  assert.equal(mismatchHarness.elements.loginSubmitBtn.disabled, false, "Button must re-enable after error");
  assert.equal(mismatchHarness.elements.loginSubmitBtn.textContent, "Log in");
  assert.match(mismatchHarness.elements.loginMessage.className, /\berror\b/);
  assert.match(mismatchHarness.elements.loginMessage.textContent, /registered as a Farmer/i);
});

test("api.js and login.js load together in browser context without syntax/init failure and authenticate cleanly", async () => {
  const apiCode = fs.readFileSync(path.join(frontendDir, "api.js"), "utf8");
  const loginCode = fs.readFileSync(path.join(frontendDir, "login.js"), "utf8");

  const storageMap = new Map();
  const sessionMap = new Map();
  const fetchCalls = [];
  const formListeners = [];
  const assignedUrls = [];
  const timers = [];

  const makeEl = (id, attrs = {}, classes = []) => {
    const classSet = new Set(classes);
    return {
      id,
      value: "",
      textContent: id === "loginSubmitBtn" ? "Log in" : "",
      disabled: false,
      hidden: id === "loginSuccess",
      className: "",
      offsetWidth: 100,
      classList: {
        contains: (c) => classSet.has(c),
        add: (...cs) => cs.forEach((c) => classSet.add(c)),
        remove: (...cs) => cs.forEach((c) => classSet.delete(c)),
        toggle: (c, f) => { if (f) classSet.add(c); else classSet.delete(c); }
      },
      getAttribute: (k) => attrs[k] ?? null,
      setAttribute: (k, v) => { attrs[k] = String(v); },
      addEventListener: (evt, fn) => {
        if (id === "loginForm" && evt === "submit") formListeners.push(fn);
      },
      replaceChildren: () => {},
      focus: () => {}
    };
  };

  const elements = {
    loginForm: makeEl("loginForm"),
    loginMessage: makeEl("loginMessage"),
    loginSuccess: makeEl("loginSuccess"),
    loginEmail: makeEl("loginEmail"),
    loginPassword: makeEl("loginPassword"),
    loginPasswordToggle: makeEl("loginPasswordToggle"),
    loginSubmitBtn: makeEl("loginSubmitBtn"),
    roleCardFarmer: makeEl("roleCardFarmer", { "data-role": "farmer", "aria-checked": "true" }, ["login-role-card", "is-active"]),
    roleCardOwner: makeEl("roleCardOwner", { "data-role": "owner", "aria-checked": "false" }, ["login-role-card"]),
    loginSuccessRoleBadge: makeEl("loginSuccessRoleBadge"),
    loginSuccessRoleIcon: makeEl("loginSuccessRoleIcon"),
    loginSuccessRoleText: makeEl("loginSuccessRoleText"),
    loginSuccessSubtitle: makeEl("loginSuccessSubtitle")
  };

  const ctx = vm.createContext({
    console: { log: () => {}, warn: () => {}, error: () => {} },
    URL,
    URLSearchParams,
    AbortController,
    Promise,
    JSON,
    String,
    Number,
    Boolean,
    Object,
    Array,
    Math,
    Date,
    Set,
    Map,
    Error,
    navigator: { onLine: true },
    localStorage: {
      getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => storageMap.set(k, String(v)),
      removeItem: (k) => storageMap.delete(k),
      get length() { return storageMap.size; },
      key: (i) => Array.from(storageMap.keys())[i] || null
    },
    sessionStorage: {
      getItem: (k) => (sessionMap.has(k) ? sessionMap.get(k) : null),
      setItem: (k, v) => sessionMap.set(k, String(v)),
      removeItem: (k) => sessionMap.delete(k),
      get length() { return sessionMap.size; },
      key: (i) => Array.from(sessionMap.keys())[i] || null
    },
    setTimeout: (fn) => { timers.push(fn); return timers.length; },
    clearTimeout: () => {},
    location: {
      hostname: "127.0.0.1",
      protocol: "http:",
      href: "http://127.0.0.1:5500/login.html",
      origin: "http://127.0.0.1:5500",
      pathname: "/login.html",
      search: "",
      assign: (url) => assignedUrls.push(url),
      replace: (url) => assignedUrls.push(url)
    },
    document: {
      getElementById: (id) => elements[id] || null,
      querySelector: (sel) => sel === ".login-role-card.is-active" ? elements.roleCardFarmer : null,
      querySelectorAll: (sel) => sel === ".login-role-card" ? [elements.roleCardFarmer, elements.roleCardOwner] : [],
      createElement: (tag) => makeEl(tag),
      addEventListener: () => {}
    },
    fetch: async (url, options) => {
      fetchCalls.push({ url, options });
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({
          token: "real-api-jwt",
          user: { id: 1, name: "Asha Farmer", email: "asha@example.com", role: "farmer" }
        })
      };
    }
  });
  ctx.window = ctx;

  vm.runInContext(apiCode, ctx, { filename: "api.js" });
  assert.equal(typeof ctx.window.AgriMachApi?.request, "function", "api.js must initialize window.AgriMachApi cleanly");

  vm.runInContext(loginCode, ctx, { filename: "login.js" });
  elements.loginEmail.value = "asha@example.com";
  elements.loginPassword.value = "pass1234";
  for (const fn of formListeners) {
    await fn({ preventDefault: () => {} });
  }
  assert.doesNotMatch(elements.loginMessage.textContent, /Authentication client failed to load/);
  assert.equal(fetchCalls.length, 1);
  assert.match(fetchCalls[0].url, /\/api\/auth\/login$/);
  while (timers.length) timers.shift()();
  assert.deepEqual(assignedUrls, ["farmer-dashboard.html"]);
});

test("login.js + api.js skip offline-banner detection and restore classic connection error copy", async () => {
  const apiCode = fs.readFileSync(path.join(frontendDir, "api.js"), "utf8");
  const loginCode = fs.readFileSync(path.join(frontendDir, "login.js"), "utf8");

  assert.equal(/navigator\.onLine|isOffline|You are currently offline/.test(loginCode), false);

  const formListeners = [];
  const makeEl = (id, attrs = {}, classes = []) => {
    const classSet = new Set(classes);
    return {
      id,
      value: "",
      textContent: id === "loginSubmitBtn" ? "Log in" : "",
      disabled: false,
      hidden: id === "loginSuccess",
      className: "",
      offsetWidth: 100,
      classList: {
        contains: (c) => classSet.has(c),
        add: (...cs) => cs.forEach((c) => classSet.add(c)),
        remove: (...cs) => cs.forEach((c) => classSet.delete(c)),
        toggle: (c, f) => { if (f) classSet.add(c); else classSet.delete(c); }
      },
      getAttribute: (k) => attrs[k] ?? null,
      setAttribute: (k, v) => { attrs[k] = String(v); },
      addEventListener: (evt, fn) => {
        if (id === "loginForm" && evt === "submit") formListeners.push(fn);
      },
      focus: () => {}
    };
  };

  const elements = {
    loginForm: makeEl("loginForm"),
    loginMessage: makeEl("loginMessage"),
    loginSuccess: makeEl("loginSuccess"),
    loginEmail: makeEl("loginEmail"),
    loginPassword: makeEl("loginPassword"),
    loginPasswordToggle: makeEl("loginPasswordToggle"),
    loginSubmitBtn: makeEl("loginSubmitBtn"),
    roleCardFarmer: makeEl("roleCardFarmer", { "data-role": "farmer", "aria-checked": "true" }, ["login-role-card", "is-active"]),
    roleCardOwner: makeEl("roleCardOwner", { "data-role": "owner", "aria-checked": "false" }, ["login-role-card"])
  };
  const storageMap = new Map();
  let networkOfflineCalls = 0;

  const ctx = vm.createContext({
    console: { log: () => {}, warn: () => {}, error: () => {} },
    URL,
    URLSearchParams,
    AbortController,
    Promise,
    JSON,
    String,
    Number,
    Boolean,
    Object,
    Array,
    Math,
    Date,
    Set,
    Map,
    Error,
    navigator: { onLine: false },
    AgriMachNetwork: { markOffline: () => { networkOfflineCalls += 1; } },
    localStorage: {
      getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => storageMap.set(k, String(v)),
      removeItem: (k) => storageMap.delete(k),
      get length() { return storageMap.size; },
      key: (i) => Array.from(storageMap.keys())[i] || null
    },
    sessionStorage: {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {},
      get length() { return 0; },
      key: () => null
    },
    setTimeout: () => 1,
    clearTimeout: () => {},
    location: {
      hostname: "127.0.0.1",
      protocol: "http:",
      href: "http://127.0.0.1:5500/login.html",
      origin: "http://127.0.0.1:5500",
      pathname: "/login.html",
      search: "",
      assign: () => {},
      replace: () => {}
    },
    document: {
      getElementById: (id) => elements[id] || null,
      querySelector: (sel) => sel === ".login-role-card.is-active" ? elements.roleCardFarmer : null,
      querySelectorAll: (sel) => sel === ".login-role-card" ? [elements.roleCardFarmer, elements.roleCardOwner] : [],
      addEventListener: () => {}
    },
    fetch: async () => {
      throw new TypeError("Failed to fetch");
    }
  });
  ctx.window = ctx;

  vm.runInContext(apiCode, ctx, { filename: "api.js" });
  vm.runInContext(loginCode, ctx, { filename: "login.js" });

  elements.loginEmail.value = "asha@example.com";
  elements.loginPassword.value = "pass1234";
  for (const fn of formListeners) {
    await fn({ preventDefault: () => {} });
  }

  assert.equal(networkOfflineCalls, 0);
  assert.doesNotMatch(elements.loginMessage.textContent, /currently offline/i);
  assert.match(elements.loginMessage.textContent, /Could not connect to .*\/api\/auth\/login/);
  assert.equal(elements.loginSubmitBtn.disabled, false);
  assert.equal(elements.loginSubmitBtn.textContent, "Log in");
});

test("common login.js authenticates Admin accounts regardless of Farmer/Owner UI card selection and redirects to admin-dashboard.html", async () => {
  for (const cardClickId of ["roleCardFarmer", "roleCardOwner"]) {
    const harness = createLoginTestHarness({
      requestHandler: async () => ({
        token: "verified-admin-jwt",
        admin: { id: 7, name: "Yakshith Admin", email: "admin@example.com", role: "admin" },
        user: { id: 7, name: "Yakshith Admin", email: "admin@example.com", role: "admin" },
        redirectUrl: "admin-dashboard.html"
      })
    });
    harness.storageMap.set("token", "stale-farmer-token");
    harness.storageMap.set("user", "{\"role\":\"farmer\"}");

    await harness.elements[cardClickId].dispatchEvent("click");
    harness.elements.loginEmail.value = "admin@example.com";
    harness.elements.loginPassword.value = "Yakshith@264";
    await harness.submit();

    assert.equal(harness.storageMap.get("adminToken"), "verified-admin-jwt");
    assert.equal(JSON.parse(harness.storageMap.get("adminUser")).role, "admin");
    assert.equal(harness.storageMap.get("token"), undefined, "Admin login must clear non-admin token");
    assert.equal(harness.storageMap.get("user"), undefined, "Admin login must clear non-admin user");
    assert.equal(harness.elements.loginSuccessRoleBadge.className, "login-success-role-badge role-admin");
    assert.equal(harness.elements.loginSuccess.hidden, false);

    harness.flushRedirects();
    assert.deepEqual(harness.assignedUrls, ["admin-dashboard.html"]);
  }
});

