const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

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

