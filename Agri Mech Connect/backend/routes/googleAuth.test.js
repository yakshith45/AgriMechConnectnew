const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const http = require("http");
const express = require("express");
const jwt = require("jsonwebtoken");

const frontendDir = path.resolve(__dirname, "../../frontend");
const pool = require("../config/db");
const authRoutes = require("./authRoutes");
const { verifyGoogleIdToken } = require("../utils/googleAuth");

const TEST_SECRET = "agri_test_google_secret_2026";
process.env.TEST_GOOGLE_SECRET = TEST_SECRET;
process.env.ALLOW_TEST_GOOGLE_TOKENS = "true";
process.env.NODE_ENV = "test";
const TEST_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || "1084282498273-agrimachconnect.apps.googleusercontent.com";

function createMockGoogleToken(overrides = {}) {
    const payload = {
        is_test_token: true,
        sub: overrides.sub !== undefined ? overrides.sub : `google_sub_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
        email: overrides.email !== undefined ? overrides.email : `farmer.google.${Date.now()}.${Math.floor(Math.random() * 1000)}@gmail.com`,
        name: overrides.name !== undefined ? overrides.name : "Sullia Google Farmer",
        picture: overrides.picture || "https://lh3.googleusercontent.com/a/sample_farmer_pic=s96-c",
        iss: overrides.iss !== undefined ? overrides.iss : "accounts.google.com",
        aud: overrides.aud !== undefined ? overrides.aud : TEST_CLIENT_ID,
        exp: overrides.exp !== undefined ? overrides.exp : Math.floor(Date.now() / 1000) + 3600,
        email_verified: overrides.email_verified !== undefined ? overrides.email_verified : true
    };
    return jwt.sign(payload, TEST_SECRET, { algorithm: "HS256" });
}

const app = express();
app.use(express.json());
app.use("/api/auth", authRoutes);

async function request(server, method, path, body = null, token = null) {
    const port = server.address().port;
    const headers = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined
    });

    const status = res.status;
    let data;
    const text = await res.text();
    try {
        data = JSON.parse(text);
    } catch {
        data = text;
    }
    return { status, data };
}

test("Google Sign-In: Frontend UI & Markup Verification", () => {
    // 1. Login page markup
    const loginPath = path.join(frontendDir, "login.html");
    assert.ok(fs.existsSync(loginPath), "login.html must exist");
    const loginHtml = fs.readFileSync(loginPath, "utf8");

    assert.match(loginHtml, /id="googleSignInBtn"/, "login.html must contain googleSignInBtn");
    assert.match(loginHtml, /class="btn-google-auth"/, "login.html must feature .btn-google-auth class");
    assert.match(loginHtml, /Continue with Google/, "login.html must display Continue with Google text");
    assert.match(loginHtml, /class="auth-divider"/, "login.html must contain auth-divider");
    assert.match(loginHtml, /class="auth-divider-text"[^>]*>OR/, "login.html must display OR divider text");
    assert.match(loginHtml, /src="google-auth\.js"/, "login.html must load google-auth.js");

    // 2. Register page markup
    const registerPath = path.join(frontendDir, "register.html");
    assert.ok(fs.existsSync(registerPath), "register.html must exist");
    const registerHtml = fs.readFileSync(registerPath, "utf8");

    assert.match(registerHtml, /id="googleSignInBtn"/, "register.html must contain googleSignInBtn");
    assert.match(registerHtml, /class="btn-google-auth"/, "register.html must feature .btn-google-auth class");
    assert.match(registerHtml, /Continue with Google/, "register.html must display Continue with Google text");
    assert.match(registerHtml, /class="auth-divider"/, "register.html must contain auth-divider");
    assert.match(registerHtml, /class="auth-divider-text"[^>]*>OR/, "register.html must display OR divider text");
    assert.match(registerHtml, /src="google-auth\.js"/, "register.html must load google-auth.js");

    // 3. Translations
    global.window = {};
    require("vm").runInThisContext(fs.readFileSync(path.join(frontendDir, "translations.js"), "utf8"));
    const tr = global.window.AgriMachTranslations;

    ["en", "kn", "hi"].forEach(lang => {
        assert.ok(tr[lang].auth.continueWithGoogle, `Missing continueWithGoogle in ${lang}`);
        assert.ok(tr[lang].auth.orDivider, `Missing orDivider in ${lang}`);
    });
});

test("Google Sign-In: Token Verification Security Rules", async () => {
    // 1. Missing or empty token
    await assert.rejects(
        () => verifyGoogleIdToken(""),
        /Missing or invalid Google ID token/
    );

    // 2. Expired token
    const expiredToken = createMockGoogleToken({ exp: Math.floor(Date.now() / 1000) - 300 });
    await assert.rejects(
        () => verifyGoogleIdToken(expiredToken),
        /Google token has expired/
    );

    // 3. Invalid issuer
    const badIssuerToken = createMockGoogleToken({ iss: "https://fraudulent-issuer.com" });
    await assert.rejects(
        () => verifyGoogleIdToken(badIssuerToken),
        /Invalid Google token issuer/
    );

    // 4. Audience mismatch
    const badAudienceToken = createMockGoogleToken({ aud: "wrong-client-id.apps.googleusercontent.com" });
    await assert.rejects(
        () => verifyGoogleIdToken(badAudienceToken),
        /Google token audience mismatch/
    );

    // 5. Unverified email
    const unverifiedEmailToken = createMockGoogleToken({ email_verified: false });
    await assert.rejects(
        () => verifyGoogleIdToken(unverifiedEmailToken),
        /Google account email is not verified/
    );

    // 6. Missing sub
    const missingSubToken = createMockGoogleToken({ sub: "" });
    await assert.rejects(
        () => verifyGoogleIdToken(missingSubToken),
        /missing stable user identifier \(sub\)/
    );

    // 7. Valid token succeeds
    const validToken = createMockGoogleToken({ sub: "valid_sub_123", email: "verified@gmail.com" });
    const profile = await verifyGoogleIdToken(validToken);
    assert.equal(profile.sub, "valid_sub_123");
    assert.equal(profile.email, "verified@gmail.com");
    assert.equal(profile.email_verified, true);
});

test("Google Sign-In: Backend API Full Workflow Suite", async (t) => {
    const server = http.createServer(app);
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));

    try {
        // Test 1: Config endpoint returns client ID
        await t.test("GET /api/auth/google/client-id returns configured client ID", async () => {
            const { status, data } = await request(server, "GET", "/api/auth/google/client-id");
            assert.equal(status, 200);
            assert.ok(data.clientId, "Must return clientId");
        });

        // Test 2: New user without role is prompted to select role
        const newGoogleSub = `sub_farmer_${Date.now()}`;
        const newGoogleEmail = `new.farmer.${Date.now()}@gmail.com`;
        const initialToken = createMockGoogleToken({ sub: newGoogleSub, email: newGoogleEmail, name: "Gopal Farmer" });

        await t.test("POST /api/auth/google for brand new user returns needs_role and tempToken", async () => {
            const { status, data } = await request(server, "POST", "/api/auth/google", {
                credential: initialToken
            });
            assert.equal(status, 200);
            assert.equal(data.status, "needs_role");
            assert.equal(data.code, "GOOGLE_REGISTRATION_REQUIRED");
            assert.ok(data.tempToken, "Must return temporary registration token");
            assert.equal(data.googleProfile.email, newGoogleEmail);
        });

        // Test 3: Public Google registration as Admin is forbidden
        await t.test("POST /api/auth/google rejects public admin registration", async () => {
            const adminAttemptToken = createMockGoogleToken();
            const { status } = await request(server, "POST", "/api/auth/google", {
                credential: adminAttemptToken,
                role: "admin",
                termsAccepted: true
            });
            assert.equal(status, 403, "Admin registration via public Google auth must return 403 Forbidden");
        });

        // Test 4: Complete Google registration as Farmer
        let farmerJwtToken = null;
        let farmerUserId = null;
        await t.test("Complete Google registration as Farmer with mobile number", async () => {
            const { status, data } = await request(server, "POST", "/api/auth/google", {
                credential: initialToken,
                role: "farmer",
                phone: "+91 98765 43210",
                termsAccepted: true
            });
            assert.equal(status, 201);
            assert.ok(data.token, "Must return JWT session token");
            assert.equal(data.user.role, "farmer");
            assert.equal(data.user.email, newGoogleEmail);
            assert.equal(data.user.google_linked, true);
            assert.equal(data.isNewUser, true);
            farmerJwtToken = data.token;
            farmerUserId = data.user.id;
        });

        // Test 5: Existing Google User Login directly without duplicate account creation
        await t.test("Existing Google user can log in seamlessly with credential", async () => {
            const { status, data } = await request(server, "POST", "/api/auth/google", {
                credential: initialToken
            });
            assert.equal(status, 200);
            assert.equal(data.isNewUser, false);
            assert.equal(data.user.id, farmerUserId);
            assert.equal(data.user.role, "farmer");
            assert.ok(data.token, "Must return valid JWT token");
        });

        // Test 6: Complete Google registration as Machinery Owner
        const ownerGoogleSub = `sub_owner_${Date.now()}`;
        const ownerGoogleEmail = `new.owner.${Date.now()}@gmail.com`;
        const ownerToken = createMockGoogleToken({ sub: ownerGoogleSub, email: ownerGoogleEmail, name: "Mahesh Equipment Owner" });

        let ownerJwtToken = null;
        await t.test("Complete Google registration as Machinery Owner", async () => {
            const { status, data } = await request(server, "POST", "/api/auth/google", {
                credential: ownerToken,
                role: "owner",
                phone: "+91 98450 12345",
                termsAccepted: true
            });
            assert.equal(status, 201);
            assert.ok(data.token);
            assert.equal(data.user.role, "owner");
            assert.equal(data.user.google_linked, true);
            ownerJwtToken = data.token;
        });

        // Test 7: Secure Account Linking: Existing email/password user cannot be hijacked without password
        const existingEmail = `preexisting.user.${Date.now()}@example.com`;
        const existingPass = "SecretFarm@2026";
        // Create standard email/password user
        const regRes = await request(server, "POST", "/api/auth/register", {
            name: "Preexisting User",
            email: existingEmail,
            phone: "+91 97400 55555",
            password: existingPass,
            role: "farmer",
            termsAccepted: true
        });
        assert.equal(regRes.status, 201);

        // Attempt Google Sign-In with same email
        const matchingGoogleToken = createMockGoogleToken({ email: existingEmail });
        await t.test("Google sign-in with existing email requires password confirmation (No automatic linking)", async () => {
            const { status, data } = await request(server, "POST", "/api/auth/google", {
                credential: matchingGoogleToken
            });
            assert.equal(status, 200);
            assert.equal(data.status, "linking_required");
            assert.equal(data.code, "ACCOUNT_LINKING_REQUIRED");
            assert.equal(data.email, existingEmail);
        });

        // Wrong password for account linking
        await t.test("Account linking rejects incorrect password", async () => {
            const { status } = await request(server, "POST", "/api/auth/google/link", {
                credential: matchingGoogleToken,
                email: existingEmail,
                password: "WrongPassword123"
            });
            assert.equal(status, 401);
        });

        // Correct password links the account securely
        await t.test("Account linking succeeds with correct password", async () => {
            const { status, data } = await request(server, "POST", "/api/auth/google/link", {
                credential: matchingGoogleToken,
                email: existingEmail,
                password: existingPass
            });
            assert.equal(status, 200);
            assert.equal(data.user.google_linked, true);
            assert.ok(data.token);
        });

        // Now Google login succeeds directly for linked account
        await t.test("Linked account can now log in directly with Google", async () => {
            const { status, data } = await request(server, "POST", "/api/auth/google", {
                credential: matchingGoogleToken
            });
            assert.equal(status, 200);
            assert.equal(data.isNewUser, false);
            assert.equal(data.user.email, existingEmail);
        });

        // Existing email/password login still works normally
        await t.test("Existing email/password login remains 100% operational", async () => {
            const { status, data } = await request(server, "POST", "/api/auth/login", {
                email: existingEmail,
                password: existingPass
            });
            assert.equal(status, 200);
            assert.ok(data.token);
            assert.equal(data.user.email, existingEmail);
        });

    } finally {
        await new Promise(resolve => server.close(resolve));
    }
});
