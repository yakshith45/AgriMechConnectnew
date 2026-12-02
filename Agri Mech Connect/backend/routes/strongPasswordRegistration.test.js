const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const { after, before, test } = require("node:test");
const vm = require("node:vm");
const bcrypt = require("bcrypt");
const express = require("express");
const jwt = require("jsonwebtoken");

const TEST_GOOGLE_SECRET = "agri_pw_test_google_secret_2026";
process.env.JWT_SECRET = "strong-password-test-jwt-secret";
process.env.TEST_GOOGLE_SECRET = TEST_GOOGLE_SECRET;
process.env.ALLOW_TEST_GOOGLE_TOKENS = "true";
process.env.NODE_ENV = "test";
process.env.GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || "1084282498273-agrimachconnect.apps.googleusercontent.com";

const users = new Map();
const admins = new Map();
const auditLogs = [];
let nextUserId = 100;

const databaseModulePath = require.resolve("../config/db");
const databaseModule = new Module(databaseModulePath);
databaseModule.filename = databaseModulePath;
databaseModule.loaded = true;
databaseModule.exports = {
    async query(rawSql, values = []) {
        const sql = rawSql.replace(/\s+/g, " ").trim();

        if (sql.includes("FROM admin_accounts WHERE LOWER(email) = $1")) {
            const admin = Array.from(admins.values()).find(a => a.email.toLowerCase() === values[0]);
            return { rows: admin ? [{ ...admin }] : [] };
        }
        if (sql.includes("SELECT id, name, email, role, is_active, token_version FROM admin_accounts WHERE id = $1")) {
            const admin = admins.get(Number(values[0]));
            return {
                rows: admin
                    ? [{ id: admin.id, name: admin.name, email: admin.email, role: admin.role || "admin", is_active: admin.is_active, token_version: admin.token_version }]
                    : []
            };
        }
        if (sql.includes("SELECT password FROM admin_accounts WHERE id = $1")) {
            const admin = admins.get(Number(values[0]));
            return { rows: admin ? [{ password: admin.password }] : [] };
        }
        if (sql.includes("SELECT * FROM users WHERE LOWER(email) = $1")) {
            const user = Array.from(users.values()).find(u => u.email.toLowerCase() === values[0]);
            return { rows: user ? [{ ...user }] : [] };
        }
        if (sql.includes("SELECT * FROM users WHERE google_id = $1")) {
            const user = Array.from(users.values()).find(u => u.google_id === values[0]);
            return { rows: user ? [{ ...user }] : [] };
        }
        if (sql.startsWith("INSERT INTO users")) {
            const isGoogleInsert = sql.includes("google_id");
            const id = ++nextUserId;
            if (isGoogleInsert) {
                const [name, email, phone, role, googleId, avatarUrl, farmLocation, farmLatitude, farmLongitude] = values;
                const record = {
                    id,
                    name,
                    email,
                    phone,
                    password: null,
                    role,
                    allowed_roles: [role],
                    google_id: googleId,
                    avatar_url: avatarUrl,
                    farm_location: farmLocation,
                    farm_latitude: farmLatitude,
                    farm_longitude: farmLongitude,
                    selected_location: farmLocation,
                    selected_latitude: farmLatitude,
                    selected_longitude: farmLongitude,
                    is_suspended: false,
                    terms_accepted_at: new Date().toISOString(),
                    terms_version: "2026-11"
                };
                users.set(id, record);
                return { rows: [{ ...record }] };
            }

            const [name, email, phone, hashedPassword, role, farmLocation, farmLatitude, farmLongitude, termsAcceptedAt, termsVersion] = values;
            const record = {
                id,
                name,
                email,
                phone,
                password: hashedPassword,
                role,
                allowed_roles: [role],
                google_id: null,
                avatar_url: null,
                farm_location: farmLocation,
                farm_latitude: farmLatitude,
                farm_longitude: farmLongitude,
                selected_location: farmLocation,
                selected_latitude: farmLatitude,
                selected_longitude: farmLongitude,
                is_suspended: false,
                terms_accepted_at: termsAcceptedAt,
                terms_version: termsVersion
            };
            users.set(id, record);
            return { rows: [{ ...record }] };
        }

        throw new Error(`Unexpected test query in strongPasswordRegistration.test.js: ${sql}`);
    },
    async connect() {
        return {
            async query(rawSql, values = []) {
                const sql = rawSql.replace(/\s+/g, " ").trim();
                if (["BEGIN", "COMMIT", "ROLLBACK"].includes(sql)) return { rows: [] };
                if (sql.includes("UPDATE admin_accounts SET password = $1")) {
                    const admin = admins.get(Number(values[1]));
                    if (admin) admin.password = values[0];
                    return { rows: [] };
                }
                if (sql.includes("INSERT INTO admin_audit_logs")) {
                    auditLogs.push({ action: values[1], adminId: values[0] });
                    return { rows: [] };
                }
                throw new Error(`Unexpected tx query in strongPasswordRegistration.test.js: ${sql}`);
            },
            release() {}
        };
    }
};
require.cache[databaseModulePath] = databaseModule;

const { validatePasswordStrength } = require("../utils/passwordValidator");
const frontendPolicy = require("../../frontend/password-policy");
const authRoutes = require("./authRoutes");
const adminRoutes = require("./adminRoutes");

const frontendDir = path.resolve(__dirname, "../../frontend");
const smartfarmDir = path.resolve(__dirname, "../../smartfarm/src");

let server;
let baseUrl;
let adminToken;

function createMockGoogleToken(overrides = {}) {
    return jwt.sign(
        {
            is_test_token: true,
            sub: overrides.sub || `google_sub_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
            email: overrides.email || `google.farmer.${Date.now()}@gmail.com`,
            name: overrides.name || "Google Farmer",
            picture: "https://example.invalid/avatar.png",
            iss: "accounts.google.com",
            aud: process.env.GOOGLE_CLIENT_ID,
            exp: Math.floor(Date.now() / 1000) + 3600,
            email_verified: true
        },
        TEST_GOOGLE_SECRET,
        { algorithm: "HS256" }
    );
}

before(async () => {
    const legacyHash = await bcrypt.hash("legacy12", 4);
    users.set(1, {
        id: 1,
        name: "Legacy Farmer",
        email: "legacy@example.invalid",
        phone: "9876543210",
        password: legacyHash,
        role: "farmer",
        allowed_roles: ["farmer"],
        google_id: null,
        is_suspended: false
    });

    const adminHash = await bcrypt.hash("OldAdminPass@2026", 4);
    admins.set(7, {
        id: 7,
        name: "Test Admin",
        email: "admin@example.invalid",
        password: adminHash,
        role: "admin",
        is_active: true,
        token_version: 0
    });
    adminToken = jwt.sign(
        { kind: "admin", role: "admin", adminId: 7, tokenVersion: 0 },
        process.env.JWT_SECRET,
        { expiresIn: "1h" }
    );

    const app = express();
    app.use(express.json());
    app.use("/api/auth", authRoutes);
    app.use("/api/admin", adminRoutes);

    await new Promise(resolve => {
        server = app.listen(0, "127.0.0.1", resolve);
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
    if (server) server.close();
});

test("Password strength rules validate all 5 criteria consistently across backend and frontend modules", async () => {
    const smartfarmPolicy = await import("../../smartfarm/src/utils/passwordPolicy.js");

    const invalidCases = [
        { pwd: "", missing: ["minLength", "uppercase", "lowercase", "number", "special"] },
        { pwd: "Fa@1", missing: ["minLength"] },
        { pwd: "Ab1@567", missing: ["minLength"] },
        { pwd: "farm@1234", missing: ["uppercase"] },
        { pwd: "FARM@1234", missing: ["lowercase"] },
        { pwd: "Farm@abcd", missing: ["number"] },
        { pwd: "Farm1234", missing: ["special"] },
        { pwd: "Farm 1234", missing: ["special"] }
    ];

    for (const tc of invalidCases) {
        const back = validatePasswordStrength(tc.pwd);
        const front = frontendPolicy.validatePasswordStrength(tc.pwd);
        const sf = smartfarmPolicy.validatePasswordStrength(tc.pwd);

        assert.equal(back.valid, false, `Expected backend rejection for "${tc.pwd}"`);
        assert.equal(front.valid, false, `Expected frontend rejection for "${tc.pwd}"`);
        assert.equal(sf.valid, false, `Expected SmartFarm rejection for "${tc.pwd}"`);
        assert.deepEqual(front.checks, back.checks);
        assert.deepEqual(sf.checks, back.checks);
        for (const key of tc.missing) {
            assert.equal(back.checks[key], false, `Expected "${key}" false for "${tc.pwd}"`);
        }
    }

    const validPasswords = [
        "Farm@1234",
        "Kisan#2026",
        "Tractor$99",
        "Harvester!1",
        "Crop&Soil7",
        "Owner*8899"
    ];
    for (const pwd of validPasswords) {
        const back = validatePasswordStrength(pwd);
        const front = frontendPolicy.validatePasswordStrength(pwd);
        const sf = smartfarmPolicy.validatePasswordStrength(pwd);
        assert.equal(back.valid, true, `Expected backend acceptance for "${pwd}"`);
        assert.equal(back.strength, "strong");
        assert.equal(back.score, 5);
        assert.equal(front.valid, true);
        assert.equal(sf.valid, true);
    }
});

test("POST /api/auth/register enforces strong password rules, confirmPassword match, bcrypt hashing, and preserves legacy + Google logins", async () => {
    const weakPayloads = [
        { label: "shorter than 8 characters", password: "Fa@1234" },
        { label: "missing uppercase letter", password: "farm@1234" },
        { label: "missing lowercase letter", password: "FARM@1234" },
        { label: "missing numeric digit", password: "Farm@abcd" },
        { label: "missing special character", password: "Farm1234" }
    ];

    for (const item of weakPayloads) {
        const res = await fetch(`${baseUrl}/api/auth/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                name: "Weak Check",
                email: `weak.${item.label.replace(/\s+/g, ".")}@example.invalid`,
                phone: "9876543215",
                password: item.password,
                confirmPassword: item.password,
                role: "farmer",
                termsAccepted: true
            })
        });
        assert.equal(res.status, 400, `Expected 400 for ${item.label}`);
        const data = await res.json();
        assert.equal(data.code, "WEAK_PASSWORD");
        assert.match(data.message, /Password must include/i);
        assert.equal(JSON.stringify(data).includes(item.password), false, "Must never echo submitted password");
    }

    // Mismatched confirmPassword
    const mismatchRes = await fetch(`${baseUrl}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            name: "Mismatch User",
            email: "mismatch@example.invalid",
            phone: "9876543216",
            password: "Farm@1234",
            confirmPassword: "Farm@5678",
            role: "farmer",
            termsAccepted: true
        })
    });
    assert.equal(mismatchRes.status, 400);
    const mismatchData = await mismatchRes.json();
    assert.equal(mismatchData.code, "PASSWORDS_DO_NOT_MATCH");

    // Valid strong password registration
    const strongPwd = "Farm@1234";
    const okRes = await fetch(`${baseUrl}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            name: "Strong Farmer",
            email: "strong.farmer@example.invalid",
            phone: "9876543217",
            password: strongPwd,
            confirmPassword: strongPwd,
            role: "farmer",
            termsAccepted: true
        })
    });
    assert.equal(okRes.status, 201);
    const okData = await okRes.json();
    assert.ok(okData.token);
    assert.equal("password" in okData.user, false, "API response must never include password");
    assert.equal("password_hash" in okData.user, false, "API response must never include password_hash");
    assert.equal(JSON.stringify(okData).includes("$2b$"), false, "API response must never leak bcrypt hashes");

    const storedUser = users.get(okData.user.id);
    assert.ok(storedUser, "New user must be saved");
    assert.notEqual(storedUser.password, strongPwd, "Password must never be stored in plain text");
    assert.match(storedUser.password, /^\$2[aby]\$/);
    assert.equal(await bcrypt.compare(strongPwd, storedUser.password), true);

    // Login succeeds with newly registered strong password
    const loginNew = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "strong.farmer@example.invalid", password: strongPwd, role: "farmer" })
    });
    assert.equal(loginNew.status, 200);

    // Existing account with legacy short password still logs in cleanly (never altered/broken)
    const loginLegacy = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "legacy@example.invalid", password: "legacy12", role: "farmer" })
    });
    assert.equal(loginLegacy.status, 200);

    // Google Sign-In registration works without any password
    const googleRes = await fetch(`${baseUrl}/api/auth/google`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            credential: createMockGoogleToken({ email: "google.nopw@gmail.com" }),
            role: "farmer",
            termsAccepted: true
        })
    });
    assert.equal(googleRes.status, 201);
    const googleData = await googleRes.json();
    assert.equal(googleData.user.google_linked, true);
    assert.equal(users.get(googleData.user.id).password, null);

    // Admin /change-password rejects weak 12-char passwords and accepts strong 12-char password
    const weakAdminChange = await fetch(`${baseUrl}/api/admin/change-password`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${adminToken}`
        },
        body: JSON.stringify({
            currentPassword: "OldAdminPass@2026",
            newPassword: "weakpassword12"
        })
    });
    assert.equal(weakAdminChange.status, 400);
    assert.equal((await weakAdminChange.json()).code, "WEAK_PASSWORD");

    const okAdminChange = await fetch(`${baseUrl}/api/admin/change-password`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${adminToken}`
        },
        body: JSON.stringify({
            currentPassword: "OldAdminPass@2026",
            newPassword: "NewAdminFarm@2026",
            confirmPassword: "NewAdminFarm@2026"
        })
    });
    assert.equal(okAdminChange.status, 200);
    assert.equal(await bcrypt.compare("NewAdminFarm@2026", admins.get(7).password), true);
    assert.equal(auditLogs.at(-1).action, "admin.password_changed");
});

test("register.html provides live checklist, strength indicator, Show/Hide toggles, match feedback, and submit gating", async () => {
    const html = fs.readFileSync(path.join(frontendDir, "register.html"), "utf8");
    const policyCode = fs.readFileSync(path.join(frontendDir, "password-policy.js"), "utf8");
    const translationsCode = fs.readFileSync(path.join(frontendDir, "translations.js"), "utf8");

    // Static markup assertions
    assert.match(html, /id="passwordField"/);
    assert.match(html, /id="confirmPasswordField"/);
    assert.match(html, /id="passwordStrengthPanel"/);
    assert.match(html, /id="passwordStrengthLabel"/);
    assert.match(html, /id="passwordStrengthBar"/);
    assert.match(html, /id="passwordChecklist"/);
    assert.match(html, /At least 8 characters/);
    assert.match(html, /One uppercase letter/);
    assert.match(html, /One lowercase letter/);
    assert.match(html, /One number/);
    assert.match(html, /One special character/);
    assert.match(html, /id="confirmPasswordFeedback"/);
    assert.match(html, /<button type="submit"[^>]*id="registerButton"[^>]*disabled/);
    assert.match(html, /data-password-target="passwordField"/);
    assert.match(html, /data-password-target="confirmPasswordField"/);

    // Translation parity check
    const trCtx = vm.createContext({ window: {} });
    vm.runInContext(translationsCode, trCtx);
    const tr = trCtx.window.AgriMachTranslations;
    for (const lang of ["en", "kn", "hi"]) {
        for (const key of [
            "pwStrengthWeak",
            "pwStrengthFair",
            "pwStrengthGood",
            "pwStrengthStrong",
            "pwReqMinLength",
            "pwReqUppercase",
            "pwReqLowercase",
            "pwReqNumber",
            "pwReqSpecial",
            "pwPasswordsMatch",
            "valPasswordMatch"
        ]) {
            assert.ok(tr[lang].auth[key], `Missing ${lang}.auth.${key}`);
        }
    }

    // Extract inline script from register.html and drive it inside a minimal DOM VM
    const scriptMatches = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
    assert.ok(scriptMatches.length >= 1, "register.html must contain inline script");
    const inlineScript = scriptMatches[scriptMatches.length - 1][1];

    function makeEl(id, extra = {}) {
        const classes = new Set(extra.classes || []);
        const listeners = {};
        const dataset = { ...(extra.dataset || {}) };
        const attrs = { ...(extra.attrs || {}) };
        return {
            id,
            type: extra.type || "text",
            value: extra.value || "",
            checked: Boolean(extra.checked),
            disabled: Boolean(extra.disabled),
            hidden: Boolean(extra.hidden),
            textContent: "",
            validationMessage: "",
            dataset,
            className: "",
            classList: {
                add: (...names) => names.forEach(n => classes.add(n)),
                remove: (...names) => names.forEach(n => classes.delete(n)),
                toggle: (name, force) => {
                    if (force === undefined) {
                        if (classes.has(name)) classes.delete(name);
                        else classes.add(name);
                    } else if (force) {
                        classes.add(name);
                    } else {
                        classes.delete(name);
                    }
                },
                contains: (name) => classes.has(name)
            },
            setCustomValidity(msg) { this.validationMessage = String(msg || ""); },
            setAttribute(k, v) { attrs[k] = String(v); },
            getAttribute(k) { return attrs[k] ?? null; },
            focus() {},
            addEventListener(evt, fn) {
                if (!listeners[evt]) listeners[evt] = [];
                listeners[evt].push(fn);
            },
            trigger(evt, eventObj = {}) {
                for (const fn of listeners[evt] || []) {
                    fn(eventObj);
                }
            },
            querySelectorAll(sel) {
                return extra.querySelectorAll ? extra.querySelectorAll(sel) : [];
            },
            querySelector(sel) {
                return extra.querySelector ? extra.querySelector(sel) : null;
            }
        };
    }

    const reqItems = ["minLength", "uppercase", "lowercase", "number", "special"].map(key =>
        makeEl(`req_${key}`, { classes: ["pw-req-item", "is-unmet"], dataset: { pwReq: key, status: "unmet" } })
    );
    const segments = [1, 2, 3, 4, 5].map(n => makeEl(`seg_${n}`, { classes: ["pw-strength-segment"] }));

    const pwToggle = makeEl("pwToggle", { dataset: { passwordTarget: "passwordField" } });
    const confirmToggle = makeEl("confirmToggle", { dataset: { passwordTarget: "confirmPasswordField" } });
    const roleFarmer = makeEl("roleFarmer", { value: "farmer", checked: true });
    const roleOwner = makeEl("roleOwner", { value: "owner", checked: false });

    const registerCalls = [];
    const elements = {
        registrationForm: makeEl("registrationForm", { reportValidity: () => true }),
        registrationFeedback: makeEl("registrationFeedback"),
        registerButton: makeEl("registerButton", { disabled: true }),
        phoneNumber: makeEl("phoneNumber", { value: "9876543210" }),
        fullName: makeEl("fullName", { value: "Asha Gowda" }),
        emailAddress: makeEl("emailAddress", { value: "asha.farm@example.invalid" }),
        passwordField: makeEl("passwordField", { type: "password" }),
        confirmPasswordField: makeEl("confirmPasswordField", { type: "password" }),
        termsCheckbox: makeEl("termsCheckbox", { checked: true }),
        registrationSuccess: makeEl("registrationSuccess", { hidden: true }),
        registrationSuccessMessage: makeEl("registrationSuccessMessage"),
        registrationSuccessOk: makeEl("registrationSuccessOk"),
        cardRoleFarmer: makeEl("cardRoleFarmer"),
        cardRoleOwner: makeEl("cardRoleOwner"),
        roleFarmer,
        roleOwner,
        passwordStrengthPanel: makeEl("passwordStrengthPanel", { dataset: { strength: "empty" } }),
        passwordStrengthLabel: makeEl("passwordStrengthLabel", { dataset: { strength: "empty" } }),
        passwordStrengthBar: makeEl("passwordStrengthBar", {
            querySelectorAll: (sel) => (sel === ".pw-strength-segment" ? segments : [])
        }),
        passwordChecklist: makeEl("passwordChecklist", {
            querySelectorAll: (sel) => (sel === ".pw-req-item" ? reqItems : [])
        }),
        confirmPasswordFeedback: makeEl("confirmPasswordFeedback", { hidden: true }),
        confirmPasswordFeedbackText: makeEl("confirmPasswordFeedbackText"),
        registerSubmitHint: makeEl("registerSubmitHint", { hidden: false })
    };
    elements.registrationForm.reportValidity = () => true;

    const ctx = vm.createContext({
        URLSearchParams,
        Boolean,
        Number,
        String,
        Object,
        Array,
        Error,
        console,
        window: {},
        AgriMachApi: {
            getSafeRedirectTarget: () => null,
            request: async (url, opts) => {
                registerCalls.push({ url, body: JSON.parse(opts.body) });
                return { token: "jwt", user: { id: 1, name: "Asha Gowda", role: "farmer" } };
            }
        },
        document: {
            getElementById: (id) => elements[id] || null,
            querySelector: (sel) => {
                if (sel === 'input[name="role"]:checked') return roleFarmer.checked ? roleFarmer : roleOwner;
                return null;
            },
            querySelectorAll: (sel) => {
                if (sel === ".password-visibility-toggle") return [pwToggle, confirmToggle];
                if (sel === 'input[name="role"]') return [roleFarmer, roleOwner];
                return [];
            }
        }
    });
    ctx.window = ctx;
    const winListeners = {};
    ctx.addEventListener = (evt, fn) => {
        if (!winListeners[evt]) winListeners[evt] = [];
        winListeners[evt].push(fn);
    };
    ctx.location = { search: "", href: "" };

    vm.runInContext(policyCode, ctx);
    vm.runInContext(inlineScript, ctx);

    // 1. Initial empty state: submit disabled, all 5 checklist items unmet
    assert.equal(elements.registerButton.disabled, true);
    assert.ok(reqItems.every(el => el.classList.contains("is-unmet") && el.dataset.status === "unmet"));

    // 2. Weak password: missing minLength & uppercase ("farm@12")
    elements.passwordField.value = "farm@12";
    elements.passwordField.trigger("input");
    assert.equal(elements.registerButton.disabled, true);
    assert.equal(reqItems[0].dataset.status, "unmet"); // minLength
    assert.equal(reqItems[1].dataset.status, "unmet"); // uppercase
    assert.equal(reqItems[2].dataset.status, "met");   // lowercase
    assert.equal(reqItems[3].dataset.status, "met");   // number
    assert.equal(reqItems[4].dataset.status, "met");   // special
    assert.equal(elements.passwordStrengthLabel.dataset.strength, "fair");

    // 3. Strong password, confirm still empty -> disabled
    elements.passwordField.value = "Farm@1234";
    elements.passwordField.trigger("input");
    assert.equal(elements.passwordStrengthLabel.dataset.strength, "strong");
    assert.equal(elements.passwordStrengthLabel.textContent, "Strong");
    assert.equal(elements.passwordStrengthBar.getAttribute("aria-valuenow"), "5");
    assert.ok(reqItems.every(el => el.classList.contains("is-met") && el.dataset.status === "met"));
    assert.equal(elements.registerButton.disabled, true);

    // 4. Confirm password mismatch -> shows error, submit stays disabled
    elements.confirmPasswordField.value = "Farm@9999";
    elements.confirmPasswordField.trigger("input");
    assert.equal(elements.confirmPasswordFeedback.hidden, false);
    assert.equal(elements.confirmPasswordFeedback.classList.contains("is-error"), true);
    assert.equal(elements.confirmPasswordFeedbackText.textContent, "Passwords do not match.");
    assert.equal(elements.registerButton.disabled, true);

    // 5. Confirm password match -> green match status, submit enabled
    elements.confirmPasswordField.value = "Farm@1234";
    elements.confirmPasswordField.trigger("input");
    assert.equal(elements.confirmPasswordFeedback.classList.contains("is-match"), true);
    assert.equal(elements.confirmPasswordFeedbackText.textContent, "Passwords match.");
    assert.equal(elements.registerButton.disabled, false);
    assert.equal(elements.registerSubmitHint.hidden, true);

    // 6. Show/Hide toggles work independently
    assert.equal(elements.passwordField.type, "password");
    pwToggle.trigger("click");
    assert.equal(elements.passwordField.type, "text");
    assert.equal(pwToggle.textContent, "Hide");
    assert.equal(pwToggle.getAttribute("aria-pressed"), "true");
    pwToggle.trigger("click");
    assert.equal(elements.passwordField.type, "password");
    assert.equal(pwToggle.textContent, "Show");

    // 7. Submit sends confirmPassword + password to backend
    await elements.registrationForm.trigger("submit", { preventDefault: () => {} });
    assert.equal(registerCalls.length, 1);
    assert.equal(registerCalls[0].url, "/auth/register");
    assert.equal(registerCalls[0].body.password, "Farm@1234");
    assert.equal(registerCalls[0].body.confirmPassword, "Farm@1234");

    // 8. SmartFarm AuthModal integration checks
    const authModalCode = fs.readFileSync(path.join(smartfarmDir, "components/AuthModal.jsx"), "utf8");
    assert.match(authModalCode, /validatePasswordStrength/);
    assert.match(authModalCode, /confirmPassword/);
    assert.match(authModalCode, /showPassword/);
    assert.match(authModalCode, /showConfirmPassword/);
    assert.match(authModalCode, /!registerReady/);
});
