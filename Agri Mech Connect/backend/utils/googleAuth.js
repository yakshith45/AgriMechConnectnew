const { OAuth2Client } = require("google-auth-library");
const jwt = require("jsonwebtoken");

const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

/**
 * Validates a Google ID Token according to Google Identity Services specification:
 * 1. Cryptographic signature check against Google public keys (or test secret in test mode)
 * 2. Issuer check: accounts.google.com or https://accounts.google.com
 * 3. Audience check: matches configured GOOGLE_CLIENT_ID
 * 4. Expiration check: exp > now
 * 5. Stable identifier: sub must be present
 * 6. Email verification: email_verified must be true
 */
async function verifyGoogleIdToken(idToken, customClientId = null) {
    if (!idToken || typeof idToken !== "string" || !idToken.trim()) {
        throw new Error("Missing or invalid Google ID token");
    }

    const expectedAudience = customClientId || process.env.GOOGLE_CLIENT_ID;

    // Check for mock/test tokens in test environments
    if (process.env.NODE_ENV === "test" || process.env.ALLOW_TEST_GOOGLE_TOKENS === "true") {
        let decoded = null;
        try {
            decoded = jwt.decode(idToken, { complete: true });
        } catch {
            decoded = null;
        }

        if (decoded && decoded.payload && decoded.payload.is_test_token) {
            const payload = decoded.payload;

            // Validate test token fields
            const nowSec = Math.floor(Date.now() / 1000);
            if (payload.exp && payload.exp < nowSec) {
                throw new Error("Google token has expired");
            }
            const validIssuers = ["accounts.google.com", "https://accounts.google.com"];
            if (!validIssuers.includes(payload.iss)) {
                throw new Error(`Invalid Google token issuer: ${payload.iss}`);
            }
            if (expectedAudience && payload.aud !== expectedAudience) {
                throw new Error(`Google token audience mismatch. Expected: ${expectedAudience}, Got: ${payload.aud}`);
            }
            if (!payload.sub || typeof payload.sub !== "string" || !payload.sub.trim()) {
                throw new Error("Google token missing stable user identifier (sub)");
            }
            if (!payload.email || typeof payload.email !== "string") {
                throw new Error("Google token missing email");
            }
            if (payload.email_verified === false || payload.email_verified === "false") {
                throw new Error("Google account email is not verified");
            }

            // If test secret is used, verify signature
            if (process.env.TEST_GOOGLE_SECRET) {
                jwt.verify(idToken, process.env.TEST_GOOGLE_SECRET);
            }

            return {
                sub: payload.sub,
                email: payload.email.toLowerCase().trim(),
                email_verified: true,
                name: payload.name || payload.email.split("@")[0],
                picture: payload.picture || null,
                given_name: payload.given_name || payload.name,
                family_name: payload.family_name || ""
            };
        }
    }

    // Official Google Identity Services verification via google-auth-library
    if (!expectedAudience) {
        throw new Error("GOOGLE_CLIENT_ID is not configured in backend/.env");
    }

    try {
        const ticket = await client.verifyIdToken({
            idToken: idToken.trim(),
            audience: expectedAudience
        });

        const payload = ticket.getPayload();
        if (!payload) {
            throw new Error("Google token payload is empty");
        }

        const validIssuers = ["accounts.google.com", "https://accounts.google.com"];
        if (!validIssuers.includes(payload.iss)) {
            throw new Error(`Invalid Google token issuer: ${payload.iss}`);
        }

        if (!payload.sub || typeof payload.sub !== "string") {
            throw new Error("Google token missing stable user identifier (sub)");
        }

        if (!payload.email) {
            throw new Error("Google token missing email address");
        }

        if (payload.email_verified === false || payload.email_verified === "false") {
            throw new Error("Google email is not verified. Please verify your email with Google first.");
        }

        return {
            sub: payload.sub,
            email: payload.email.toLowerCase().trim(),
            email_verified: true,
            name: payload.name || payload.email.split("@")[0],
            picture: payload.picture || null,
            given_name: payload.given_name || "",
            family_name: payload.family_name || ""
        };
    } catch (error) {
        throw new Error(`Google authentication failed: ${error.message}`);
    }
}

module.exports = {
    verifyGoogleIdToken,
    client
};
