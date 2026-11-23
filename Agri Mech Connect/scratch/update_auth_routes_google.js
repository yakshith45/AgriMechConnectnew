const fs = require('fs');
const path = require('path');

const targetPath = path.resolve(__dirname, '../backend/routes/authRoutes.js');
let code = fs.readFileSync(targetPath, 'utf8');

const isCrlf = code.includes('\r\n');
const nl = isCrlf ? '\r\n' : '\n';

// 1. Add require("../utils/googleAuth")
if (!code.includes('verifyGoogleIdToken')) {
    code = code.replace(
        'const router = express.Router();',
        'const { verifyGoogleIdToken } = require("../utils/googleAuth");\r\n\r\nconst router = express.Router();'
    );
}

// 2. Update publicSessionUser to include avatar_url and google_linked
const oldPublicUser = `function publicSessionUser(user) {
    const roles = Array.isArray(user.allowed_roles) && user.allowed_roles.length
        ? user.allowed_roles
        : [user.role];
    return {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        permitted_roles: roles,
        allowed_roles: roles,
        selected_location: user.selected_location || user.farm_location,
        selected_latitude: user.selected_latitude ?? user.farm_latitude,
        selected_longitude: user.selected_longitude ?? user.farm_longitude,
        farm_location: user.farm_location,
        farm_latitude: user.farm_latitude,
        farm_longitude: user.farm_longitude,
        terms_accepted_at: user.terms_accepted_at || null,
        terms_version: user.terms_version || null
    };
}`;

const newPublicUser = `function publicSessionUser(user) {
    const roles = Array.isArray(user.allowed_roles) && user.allowed_roles.length
        ? user.allowed_roles
        : [user.role];
    return {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone || null,
        role: user.role,
        permitted_roles: roles,
        allowed_roles: roles,
        avatar_url: user.avatar_url || null,
        google_linked: !!user.google_id,
        google_id: user.google_id || null,
        selected_location: user.selected_location || user.farm_location,
        selected_latitude: user.selected_latitude ?? user.farm_latitude,
        selected_longitude: user.selected_longitude ?? user.farm_longitude,
        farm_location: user.farm_location,
        farm_latitude: user.farm_latitude,
        farm_longitude: user.farm_longitude,
        terms_accepted_at: user.terms_accepted_at || null,
        terms_version: user.terms_version || null
    };
}`;

const normOldPublicUser = isCrlf ? oldPublicUser.replace(/\n/g, '\r\n') : oldPublicUser;
const normNewPublicUser = isCrlf ? newPublicUser.replace(/\n/g, '\r\n') : newPublicUser;

if (code.includes(normOldPublicUser)) {
    code = code.replace(normOldPublicUser, normNewPublicUser);
}

// 3. Update password comparison in login for Google users without passwords
const oldLoginCompare = `        const passwordMatch = await bcrypt.compare(password, user.password);

        if (!passwordMatch) {
            return res.status(401).json({ message: "Invalid email or password" });
        }`;

const newLoginCompare = `        const passwordMatch = user.password ? await bcrypt.compare(password, user.password) : false;

        if (!passwordMatch) {
            if (!user.password && user.google_id) {
                return res.status(401).json({
                    message: "This account was created with Google Sign-In. Please click 'Continue with Google' to log in."
                });
            }
            return res.status(401).json({ message: "Invalid email or password" });
        }`;

const normOldLoginCompare = isCrlf ? oldLoginCompare.replace(/\n/g, '\r\n') : oldLoginCompare;
const normNewLoginCompare = isCrlf ? newLoginCompare.replace(/\n/g, '\r\n') : newLoginCompare;

if (code.includes(normOldLoginCompare)) {
    code = code.replace(normOldLoginCompare, normNewLoginCompare);
}

// 4. Add Google Auth Endpoints before module.exports
const googleRoutes = `// ==========================================
// GOOGLE IDENTITY SERVICES OAUTH ENDPOINTS
// ==========================================

// Get configured Google OAuth Web Client ID
router.get("/google/client-id", (req, res) => {
    res.json({
        clientId: process.env.GOOGLE_CLIENT_ID || ""
    });
});

// Primary Google Authentication & Login/Onboarding Handler
router.post("/google", async (req, res) => {
    try {
        const {
            credential,
            role: requestedRole,
            phone,
            termsAccepted,
            terms_accepted,
            agreedToTerms,
            accountLinkingPassword,
            farmLocation,
            farmLatitude,
            farmLongitude
        } = req.body || {};

        if (!credential || typeof credential !== "string" || !credential.trim()) {
            return res.status(400).json({ message: "Google ID token credential is required." });
        }

        const googleUser = await verifyGoogleIdToken(credential);
        const { sub: googleId, email, name, picture } = googleUser;

        // 1. Existing Google User Login
        const googleAccountResult = await pool.query(
            "SELECT * FROM users WHERE google_id = $1",
            [googleId]
        );

        if (googleAccountResult.rows.length > 0) {
            const user = googleAccountResult.rows[0];
            if (user.is_suspended) {
                return res.status(403).json({ message: "This account is suspended. Contact AgriMachConnect support." });
            }

            const token = hasConfirmedLocation(user)
                ? createActiveRoleToken(user)
                : createRoleSelectionToken(user);

            const redirectUrl = hasConfirmedLocation(user)
                ? (user.role === "owner" ? "owner-dashboard.html" : "farmer-dashboard.html")
                : "select-role-location.html";

            return res.json({
                message: "Google login successful",
                token,
                user: publicSessionUser(user),
                isNewUser: false,
                redirectUrl
            });
        }

        // 2. Existing Email User - Secure Account Linking
        const emailAccountResult = await pool.query(
            "SELECT * FROM users WHERE LOWER(email) = $1",
            [email]
        );

        if (emailAccountResult.rows.length > 0) {
            const existingUser = emailAccountResult.rows[0];
            if (existingUser.is_suspended) {
                return res.status(403).json({ message: "This account is suspended. Contact AgriMachConnect support." });
            }

            // Do not automatically link without password confirmation
            if (!accountLinkingPassword) {
                return res.status(200).json({
                    status: "linking_required",
                    code: "ACCOUNT_LINKING_REQUIRED",
                    message: "An account with this email already exists. Enter your password to securely link your Google account.",
                    email: existingUser.email,
                    googleId
                });
            }

            if (!existingUser.password) {
                return res.status(400).json({ message: "Account already exists but cannot be linked with password." });
            }

            const passwordMatch = await bcrypt.compare(accountLinkingPassword, existingUser.password);
            if (!passwordMatch) {
                return res.status(401).json({ message: "Invalid password for account linking." });
            }

            const updateResult = await pool.query(
                \`UPDATE users
                 SET google_id = $1,
                     avatar_url = COALESCE(avatar_url, $2),
                     google_linked_at = NOW()
                 WHERE id = $3
                 RETURNING *\`,
                [googleId, picture, existingUser.id]
            );

            const updatedUser = updateResult.rows[0];
            const token = hasConfirmedLocation(updatedUser)
                ? createActiveRoleToken(updatedUser)
                : createRoleSelectionToken(updatedUser);

            const redirectUrl = hasConfirmedLocation(updatedUser)
                ? (updatedUser.role === "owner" ? "owner-dashboard.html" : "farmer-dashboard.html")
                : "select-role-location.html";

            return res.json({
                message: "Google account successfully linked",
                token,
                user: publicSessionUser(updatedUser),
                isNewUser: false,
                redirectUrl
            });
        }

        // 3. New Google User Registration
        const normalizedRole = typeof requestedRole === "string" ? requestedRole.trim().toLowerCase() : "";

        // If role not yet specified, return request for role selection
        if (!normalizedRole) {
            if (!process.env.JWT_SECRET) {
                return res.status(503).json({ message: "Google registration is unavailable because JWT_SECRET is missing." });
            }
            const tempToken = jwt.sign(
                { googleId, email, name, picture, purpose: "google_registration" },
                process.env.JWT_SECRET,
                { expiresIn: "15m" }
            );

            return res.status(200).json({
                status: "needs_role",
                code: "GOOGLE_REGISTRATION_REQUIRED",
                message: "Please choose your role: Farmer or Machinery Owner.",
                tempToken,
                googleProfile: {
                    googleId,
                    email,
                    name,
                    picture
                }
            });
        }

        // Strictly reject admin role
        if (normalizedRole === "admin") {
            return res.status(403).json({ message: "Admin registration is not permitted via public sign-up." });
        }

        if (!["farmer", "owner"].includes(normalizedRole)) {
            return res.status(400).json({ message: "Please choose an account role: Farmer or Machinery Owner." });
        }

        const acceptedTerms = termsAccepted ?? terms_accepted ?? agreedToTerms;
        if (acceptedTerms === false || acceptedTerms === "false" || acceptedTerms === 0) {
            return res.status(400).json({
                message: "You must read and agree to the Terms & Conditions and Privacy Policy to register."
            });
        }

        const normalizedPhone = typeof phone === "string" ? phone.trim() : null;
        if (normalizedPhone) {
            const compactPhone = normalizedPhone.replace(/[\\s()-]/g, "");
            if (!/^(?:\\+?91)?[6-9]\\d{9}$/.test(compactPhone)) {
                return res.status(400).json({ message: "Enter a valid 10-digit Indian mobile number" });
            }
        }

        const hasFarmLocation = farmLocation != null || farmLatitude != null || farmLongitude != null;
        if (hasFarmLocation) {
            if (
                typeof farmLocation !== "string" || !farmLocation.trim() ||
                typeof farmLatitude !== "number" || typeof farmLongitude !== "number" ||
                !Number.isFinite(farmLatitude) || !Number.isFinite(farmLongitude) ||
                farmLatitude < -90 || farmLatitude > 90 ||
                farmLongitude < -180 || farmLongitude > 180
            ) {
                return res.status(400).json({ message: "Select a valid farm location and coordinates on the map" });
            }
            if (!isWithinLocationRadius(farmLatitude, farmLongitude)) {
                return res.status(400).json({
                    message: \`Farm location must be within \${LOCATION_RADIUS_KM} km of Sullia, Karnataka\`
                });
            }
        }

        const insertResult = await pool.query(
            \`INSERT INTO users (
                name, email, phone, role, allowed_roles,
                google_id, avatar_url, google_linked_at,
                farm_location, farm_latitude, farm_longitude,
                selected_location, selected_latitude, selected_longitude,
                terms_accepted_at, terms_version
             )
             VALUES (
                $1, $2, $3, $4, ARRAY[$4]::TEXT[],
                $5, $6, NOW(),
                $7, $8, $9,
                $7, $8, $9,
                NOW(), '2026-11'
             )
             RETURNING *\`,
            [
                name,
                email,
                normalizedPhone,
                normalizedRole,
                googleId,
                picture,
                hasFarmLocation ? farmLocation.trim() : null,
                hasFarmLocation ? farmLatitude : null,
                hasFarmLocation ? farmLongitude : null
            ]
        );

        const newUser = insertResult.rows[0];
        const token = hasConfirmedLocation(newUser)
            ? createActiveRoleToken(newUser)
            : createRoleSelectionToken(newUser);

        const redirectUrl = hasConfirmedLocation(newUser)
            ? (newUser.role === "owner" ? "owner-dashboard.html" : "farmer-dashboard.html")
            : "select-role-location.html";

        return res.status(201).json({
            message: "Registration with Google successful",
            token,
            user: publicSessionUser(newUser),
            isNewUser: true,
            redirectUrl
        });

    } catch (error) {
        logAuthenticationFailure("Google authentication", error);
        if (error.code === "23505") {
            return res.status(409).json({ message: "An account with this email or Google identity already exists." });
        }
        const databaseMessage = databaseFailureMessage(error);
        if (databaseMessage) {
            return res.status(503).json({ message: databaseMessage });
        }
        res.status(400).json({ message: error.message || "Google authentication failed" });
    }
});

// Complete Google Registration with temp token or credential + role
router.post("/google/complete-registration", async (req, res) => {
    try {
        const {
            tempToken,
            credential,
            role: requestedRole,
            phone,
            termsAccepted,
            terms_accepted,
            agreedToTerms,
            farmLocation,
            farmLatitude,
            farmLongitude
        } = req.body || {};

        let googleProfile = null;

        if (tempToken) {
            try {
                const decoded = jwt.verify(tempToken, process.env.JWT_SECRET);
                if (decoded.purpose !== "google_registration" || !decoded.googleId || !decoded.email) {
                    return res.status(400).json({ message: "Invalid registration token." });
                }
                googleProfile = {
                    sub: decoded.googleId,
                    email: decoded.email,
                    name: decoded.name,
                    picture: decoded.picture
                };
            } catch {
                return res.status(401).json({ message: "Registration session expired. Please sign in with Google again." });
            }
        } else if (credential) {
            googleProfile = await verifyGoogleIdToken(credential);
        } else {
            return res.status(400).json({ message: "Missing registration credentials." });
        }

        const normalizedRole = typeof requestedRole === "string" ? requestedRole.trim().toLowerCase() : "";
        if (normalizedRole === "admin") {
            return res.status(403).json({ message: "Admin registration is not permitted via public sign-up." });
        }
        if (!["farmer", "owner"].includes(normalizedRole)) {
            return res.status(400).json({ message: "Please choose an account role: Farmer or Machinery Owner." });
        }

        const acceptedTerms = termsAccepted ?? terms_accepted ?? agreedToTerms;
        if (acceptedTerms === false || acceptedTerms === "false" || acceptedTerms === 0) {
            return res.status(400).json({
                message: "You must read and agree to the Terms & Conditions and Privacy Policy to register."
            });
        }

        const normalizedPhone = typeof phone === "string" ? phone.trim() : null;
        if (normalizedPhone) {
            const compactPhone = normalizedPhone.replace(/[\\s()-]/g, "");
            if (!/^(?:\\+?91)?[6-9]\\d{9}$/.test(compactPhone)) {
                return res.status(400).json({ message: "Enter a valid 10-digit Indian mobile number" });
            }
        }

        // Check if already created in meantime
        const existingCheck = await pool.query(
            "SELECT * FROM users WHERE google_id = $1 OR LOWER(email) = $2",
            [googleProfile.sub, googleProfile.email.toLowerCase()]
        );
        if (existingCheck.rows.length > 0) {
            return res.status(409).json({ message: "Account already registered. Please log in." });
        }

        const hasFarmLocation = farmLocation != null || farmLatitude != null || farmLongitude != null;
        if (hasFarmLocation) {
            if (
                typeof farmLocation !== "string" || !farmLocation.trim() ||
                typeof farmLatitude !== "number" || typeof farmLongitude !== "number" ||
                !Number.isFinite(farmLatitude) || !Number.isFinite(farmLongitude) ||
                farmLatitude < -90 || farmLatitude > 90 ||
                farmLongitude < -180 || farmLongitude > 180
            ) {
                return res.status(400).json({ message: "Select a valid farm location and coordinates on the map" });
            }
            if (!isWithinLocationRadius(farmLatitude, farmLongitude)) {
                return res.status(400).json({
                    message: \`Farm location must be within \${LOCATION_RADIUS_KM} km of Sullia, Karnataka\`
                });
            }
        }

        const insertResult = await pool.query(
            \`INSERT INTO users (
                name, email, phone, role, allowed_roles,
                google_id, avatar_url, google_linked_at,
                farm_location, farm_latitude, farm_longitude,
                selected_location, selected_latitude, selected_longitude,
                terms_accepted_at, terms_version
             )
             VALUES (
                $1, $2, $3, $4, ARRAY[$4]::TEXT[],
                $5, $6, NOW(),
                $7, $8, $9,
                $7, $8, $9,
                NOW(), '2026-11'
             )
             RETURNING *\`,
            [
                googleProfile.name,
                googleProfile.email.toLowerCase(),
                normalizedPhone,
                normalizedRole,
                googleProfile.sub,
                googleProfile.picture,
                hasFarmLocation ? farmLocation.trim() : null,
                hasFarmLocation ? farmLatitude : null,
                hasFarmLocation ? farmLongitude : null
            ]
        );

        const newUser = insertResult.rows[0];
        const token = hasConfirmedLocation(newUser)
            ? createActiveRoleToken(newUser)
            : createRoleSelectionToken(newUser);

        const redirectUrl = hasConfirmedLocation(newUser)
            ? (newUser.role === "owner" ? "owner-dashboard.html" : "farmer-dashboard.html")
            : "select-role-location.html";

        return res.status(201).json({
            message: "Registration with Google successful",
            token,
            user: publicSessionUser(newUser),
            isNewUser: true,
            redirectUrl
        });
    } catch (error) {
        logAuthenticationFailure("Google registration completion", error);
        if (error.code === "23505") {
            return res.status(409).json({ message: "An account with this email or Google identity already exists." });
        }
        res.status(500).json({ message: "Could not complete Google registration." });
    }
});

// Explicit Account Linking Endpoint
router.post("/google/link", async (req, res) => {
    try {
        const { credential, email, password } = req.body || {};
        if (!credential || !email || !password) {
            return res.status(400).json({ message: "Google credential, email, and password are required." });
        }

        const googleUser = await verifyGoogleIdToken(credential);
        const normalizedEmail = email.trim().toLowerCase();

        if (googleUser.email.toLowerCase() !== normalizedEmail) {
            return res.status(400).json({ message: "Google account email does not match the account you are trying to link." });
        }

        const accountResult = await pool.query(
            "SELECT * FROM users WHERE LOWER(email) = $1",
            [normalizedEmail]
        );
        if (!accountResult.rows.length) {
            return res.status(404).json({ message: "Account not found." });
        }

        const user = accountResult.rows[0];
        if (user.is_suspended) {
            return res.status(403).json({ message: "This account is suspended. Contact AgriMachConnect support." });
        }

        if (!user.password) {
            return res.status(400).json({ message: "Account cannot be verified with password." });
        }

        const passwordMatch = await bcrypt.compare(password, user.password);
        if (!passwordMatch) {
            return res.status(401).json({ message: "Incorrect password for account linking." });
        }

        const updateResult = await pool.query(
            \`UPDATE users
             SET google_id = $1,
                 avatar_url = COALESCE(avatar_url, $2),
                 google_linked_at = NOW()
             WHERE id = $3
             RETURNING *\`,
            [googleUser.sub, googleUser.picture, user.id]
        );

        const updatedUser = updateResult.rows[0];
        const token = hasConfirmedLocation(updatedUser)
            ? createActiveRoleToken(updatedUser)
            : createRoleSelectionToken(updatedUser);

        const redirectUrl = hasConfirmedLocation(updatedUser)
            ? (updatedUser.role === "owner" ? "owner-dashboard.html" : "farmer-dashboard.html")
            : "select-role-location.html";

        return res.json({
            message: "Google account linked successfully",
            token,
            user: publicSessionUser(updatedUser),
            isNewUser: false,
            redirectUrl
        });
    } catch (error) {
        logAuthenticationFailure("Google account linking", error);
        res.status(400).json({ message: error.message || "Account linking failed." });
    }
});

`;

const normGoogleRoutes = isCrlf ? googleRoutes.replace(/\n/g, '\r\n') : googleRoutes;

if (!code.includes('/google/client-id')) {
    code = code.replace('module.exports = router;', normGoogleRoutes + 'module.exports = router;');
}

fs.writeFileSync(targetPath, code, 'utf8');
console.log('Successfully updated authRoutes.js with Google Auth endpoints!');

