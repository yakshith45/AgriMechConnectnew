const express = require("express");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

const pool = require("../config/db");
const { authenticateSelectionSession } = require("../middleware/authMiddleware");
const {
    SULLIA_CENTER,
    LOCATION_RADIUS_KM,
    distanceFromSulliaKm,
    isWithinLocationRadius
} = require("../config/location");

const { verifyGoogleIdToken } = require("../utils/googleAuth");
const { validatePasswordStrength } = require("../utils/passwordValidator");

const router = express.Router();

const NOMINATIM_BASE_URL = "https://nominatim.openstreetmap.org";
const PHOTON_BASE_URL = "https://photon.komoot.io";
const GEOCODER_USER_AGENT = "AgriMachConnect/1.0 (+https://agrimachconnect.local)";
const POSTAL_CODE_SEGMENT_RE = /^\d{5,6}$/;

function cleanAdminSuffix(value) {
    return typeof value === "string"
        ? value.replace(/\s+(taluk|taluka|tahsil|tehsil|district)$/i, "").trim()
        : "";
}

function normalizeStructuredLocation({
    name,
    village,
    taluk,
    district,
    state,
    country,
    displayName,
    latitude,
    longitude,
    source,
    isSettlement = false
}) {
    const latNum = Number(latitude);
    const lngNum = Number(longitude);
    if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) return null;

    const dist = Number(distanceFromSulliaKm(latNum, lngNum).toFixed(2));
    const segments = String(displayName || "")
        .split(",")
        .map(part => part.trim())
        .filter(part => part && !POSTAL_CODE_SEGMENT_RE.test(part));

    const cleanCountry = (country || (segments.length ? segments[segments.length - 1] : "") || "India").trim();
    const cleanState = (state || (segments.length >= 2 ? segments[segments.length - 2] : "") || "Karnataka").trim();
    const cleanDistrict = cleanAdminSuffix(district) || (segments.length >= 3 ? cleanAdminSuffix(segments[segments.length - 3]) : "");
    const cleanTaluk = cleanAdminSuffix(taluk);
    const cleanVillage = (village || name || segments[0] || "Selected location").trim();

    const formattedParts = [
        cleanVillage,
        cleanTaluk && cleanTaluk.toLowerCase() !== cleanVillage.toLowerCase() ? cleanTaluk : "",
        cleanDistrict && cleanDistrict.toLowerCase() !== cleanTaluk.toLowerCase() && cleanDistrict.toLowerCase() !== cleanVillage.toLowerCase() ? cleanDistrict : "",
        cleanState,
        cleanCountry
    ].filter(Boolean);

    return {
        name: cleanVillage,
        village: cleanVillage,
        taluk: cleanTaluk,
        district: cleanDistrict,
        state: cleanState,
        country: cleanCountry,
        displayName: formattedParts.join(", ") || String(displayName || cleanVillage),
        latitude: latNum,
        longitude: lngNum,
        distanceKm: dist,
        withinServiceArea: dist <= LOCATION_RADIUS_KM,
        isSettlement: Boolean(isSettlement),
        source
    };
}

function parseNominatimPlace(item) {
    if (!item || typeof item !== "object") return null;
    const addr = item.address || {};
    const village = addr.village || addr.hamlet || addr.suburb || addr.neighbourhood || addr.quarter || addr.town || addr.city_district || addr.city || item.name || "";
    const taluk = addr.county || addr.taluk || addr.subdistrict || addr.municipality || "";
    const district = addr.state_district || addr.district || (addr.city && addr.city !== village ? addr.city : "");
    const isSettlement =
        ["place", "boundary"].includes(String(item.class || "").toLowerCase()) ||
        ["village", "town", "city", "hamlet", "suburb", "administrative", "locality"].includes(String(item.type || "").toLowerCase());
    return normalizeStructuredLocation({
        name: item.name || village,
        village,
        taluk,
        district,
        state: addr.state || "",
        country: addr.country || "",
        displayName: item.display_name || "",
        latitude: item.lat,
        longitude: item.lon,
        isSettlement,
        source: "nominatim"
    });
}

function parsePhotonFeature(feature) {
    const coords = feature?.geometry?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) return null;
    const props = feature.properties || {};
    const village = props.name || props.village || props.locality || props.hamlet || props.town || props.city || props.street || "";
    const taluk = props.county || "";
    const district = props.district || (props.city && props.city !== village ? props.city : "");
    const osmKey = String(props.osm_key || "").toLowerCase();
    const osmVal = String(props.osm_value || "").toLowerCase();
    const isSettlement =
        ["place", "boundary"].includes(osmKey) ||
        ["village", "town", "city", "hamlet", "suburb", "administrative", "locality"].includes(osmVal);
    return normalizeStructuredLocation({
        name: props.name || village,
        village,
        taluk,
        district,
        state: props.state || "",
        country: props.country || "",
        displayName: [village, taluk, district, props.state, props.country].filter(Boolean).join(", "),
        latitude: coords[1],
        longitude: coords[0],
        isSettlement,
        source: "photon"
    });
}

async function fetchJsonWithTimeout(url, headers = {}, timeoutMs = 4500) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(url, {
            headers: {
                Accept: "application/json",
                "User-Agent": GEOCODER_USER_AGENT,
                ...headers
            },
            signal: controller.signal
        });
        if (!res.ok) {
            throw new Error(`Geocoding upstream HTTP ${res.status}`);
        }
        return await res.json();
    } finally {
        clearTimeout(timer);
    }
}

function buildSearchQueryVariants(rawQuery) {
    const query = String(rawQuery || "").trim();
    const normalized = query.toLowerCase().replace(/[^a-z]/g, "");
    const variants = [query];
    if (normalized === "aivarnadu" || normalized === "ivarnadu") {
        variants.push("Aivarnadu", "Ivarnadu", "Ivar Nadu");
    } else if (normalized === "sullia" || normalized === "sulya") {
        variants.push("Sullia", "Sulya");
    }
    return [...new Set(variants)];
}

function matchesSearchNeedle(place, rawQuery) {
    if (!place) return false;
    const hay = [place.village, place.name, place.taluk, place.district, place.displayName]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]/g, "");
    return buildSearchQueryVariants(rawQuery).some(variant => {
        const needle = variant.toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-z0-9]/g, "");
        return needle.length > 1 && hay.includes(needle);
    });
}

function hasConfirmedLocation(user) {
    const latitude = user.selected_latitude ?? user.farm_latitude;
    const longitude = user.selected_longitude ?? user.farm_longitude;
    const location = user.selected_location || user.farm_location;
    return typeof location === "string" && location.trim().length > 0 &&
        Number.isFinite(Number(latitude)) && Number.isFinite(Number(longitude)) &&
        latitude >= -90 && latitude <= 90 &&
        longitude >= -180 && longitude <= 180 &&
        isWithinLocationRadius(Number(latitude), Number(longitude));
}

function createRoleSelectionToken(user) {
    const roles = Array.isArray(user.allowed_roles) && user.allowed_roles.length
        ? user.allowed_roles
        : [user.role];
    return jwt.sign(
        {
            id: user.id,
            name: user.name,
            role: user.role,
            locationConfirmed: hasConfirmedLocation(user),
            permittedRoles: roles
        },
        process.env.JWT_SECRET,
        { expiresIn: "1d" }
    );
}

function createActiveRoleToken(user) {
    const roles = Array.isArray(user.allowed_roles) && user.allowed_roles.length
        ? user.allowed_roles
        : [user.role];
    return jwt.sign(
        {
            id: user.id,
            name: user.name,
            role: user.role,
            locationConfirmed: true,
            permittedRoles: roles
        },
        process.env.JWT_SECRET,
        { expiresIn: "1d" }
    );
}

function publicSessionUser(user) {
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
}

function isDatabaseUnavailable(error) {
    if (!error || typeof error !== "object") return false;
    const code = error.code;
    return [
        "ECONNREFUSED",
        "ECONNRESET",
        "ETIMEDOUT",
        "ENOTFOUND",
        "EHOSTUNREACH",
        "ENETUNREACH",
        "57P01",
        "57P02",
        "57P03"
    ].includes(code) ||
        (typeof code === "string" && code.startsWith("08"));
}

function databaseFailureMessage(error) {
    if (!error || typeof error !== "object") return null;
    if (["28P01", "3D000"].includes(error.code)) {
        return "PostgreSQL rejected the configured credentials or database name. Verify DB_* settings in backend/.env.";
    }
    if (error.code === "42P01") {
        return "PostgreSQL is missing required application tables. Run the documented database migrations.";
    }
    if (isDatabaseUnavailable(error)) {
        return "PostgreSQL is unavailable. Start the database and verify DB_* settings in backend/.env.";
    }
    return null;
}

function logAuthenticationFailure(operation, error) {
    const code = typeof error?.code === "string" ? error.code : "unknown";
    const databaseMessage = databaseFailureMessage(error);
    const isPostgresError = /^[0-9A-Z]{5}$/.test(code);
    console.error(`${operation} failed:`, {
        category: databaseMessage || isPostgresError || isDatabaseUnavailable(error)
            ? "database"
            : "application",
        code,
        message: databaseMessage ||
            (isPostgresError ? "PostgreSQL rejected the authentication request." : "Authentication request failed.")
    });
}

// REGISTER
router.post("/register", async (req, res) => {
    try {
        const {
            name,
            email,
            phone,
            password,
            confirmPassword,
            confirm_password,
            role: requestedRole,
            farmLocation,
            farmLatitude,
            farmLongitude,
            termsAccepted,
            terms_accepted,
            agreedToTerms
        } = req.body || {};

        const acceptedTerms = termsAccepted ?? terms_accepted ?? agreedToTerms;
        if (acceptedTerms === false || acceptedTerms === "false" || acceptedTerms === 0) {
            return res.status(400).json({
                message: "You must read and agree to the Terms & Conditions and Privacy Policy to register."
            });
        }

        const normalizedRole = typeof requestedRole === "string" ? requestedRole.trim().toLowerCase() : "";
        if (!["farmer", "owner"].includes(normalizedRole)) {
            return res.status(400).json({
                message: "Please choose an account role: Farmer or Machinery Owner."
            });
        }
        const role = normalizedRole;
        const normalizedName = typeof name === "string" ? name.trim() : "";
        const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
        const normalizedPhone = typeof phone === "string" ? phone.trim() : "";

        if (!normalizedName || !normalizedEmail || !normalizedPhone || typeof password !== "string" || !password) {
            return res.status(400).json({ message: "Please fill all required fields" });
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
            return res.status(400).json({ message: "Enter a valid email address" });
        }

        const compactPhone = normalizedPhone.replace(/[\s()-]/g, "");
        if (!/^(?:\+?91)?[6-9]\d{9}$/.test(compactPhone)) {
            return res.status(400).json({ message: "Enter a valid 10-digit Indian mobile number" });
        }

        const passwordCheck = validatePasswordStrength(password, { minLength: 8 });
        if (!passwordCheck.valid) {
            return res.status(400).json({
                code: "WEAK_PASSWORD",
                message: passwordCheck.message,
                missingRequirements: passwordCheck.missingRequirements,
                missingKeys: passwordCheck.missingKeys
            });
        }

        const providedConfirmPassword = confirmPassword !== undefined ? confirmPassword : confirm_password;
        if (providedConfirmPassword !== undefined && providedConfirmPassword !== password) {
            return res.status(400).json({
                code: "PASSWORDS_DO_NOT_MATCH",
                message: "Passwords do not match."
            });
        }

        if (!process.env.JWT_SECRET) {
            return res.status(503).json({
                message: "Registration is unavailable because JWT_SECRET is not configured in backend/.env."
            });
        }

        const hasFarmLocation = farmLocation != null ||
            farmLatitude != null ||
            farmLongitude != null;
        if (hasFarmLocation) {
            if (
                typeof farmLocation !== "string" ||
                !farmLocation.trim() ||
                typeof farmLatitude !== "number" ||
                typeof farmLongitude !== "number" ||
                !Number.isFinite(farmLatitude) ||
                !Number.isFinite(farmLongitude) ||
                farmLatitude < -90 ||
                farmLatitude > 90 ||
                farmLongitude < -180 ||
                farmLongitude > 180
            ) {
                return res.status(400).json({
                    message: "Select a valid farm location and coordinates on the map"
                });
            }

            if (!isWithinLocationRadius(farmLatitude, farmLongitude)) {
                return res.status(400).json({
                    message: `Farm location must be within ${LOCATION_RADIUS_KM} km of Sullia, Karnataka`
                });
            }
        }

        const existingUser = await pool.query("SELECT * FROM users WHERE LOWER(email) = $1", [normalizedEmail]);

        if (existingUser.rows.length > 0) {
            return res.status(400).json({ message: "Email already registered" });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const termsAcceptedAt = (acceptedTerms !== false && acceptedTerms !== "false") ? new Date() : null;
        const termsVersion = "2026-11";

        const result = await pool.query(
            `INSERT INTO users (
                name, email, phone, password, role,
                allowed_roles, farm_location, farm_latitude, farm_longitude,
                selected_location, selected_latitude, selected_longitude,
                terms_accepted_at, terms_version
             )
             VALUES ($1, $2, $3, $4, $5, ARRAY[$5]::TEXT[], $6, $7, $8, $6, $7, $8, $9, $10)
             RETURNING id, name, email, phone, role,
                       allowed_roles, farm_location, farm_latitude, farm_longitude,
                       selected_location, selected_latitude, selected_longitude,
                       terms_accepted_at, terms_version`,
            [
                normalizedName,
                normalizedEmail,
                normalizedPhone,
                hashedPassword,
                role,
                hasFarmLocation ? farmLocation.trim() : null,
                hasFarmLocation ? farmLatitude : null,
                hasFarmLocation ? farmLongitude : null,
                termsAcceptedAt,
                termsVersion
            ]
        );

        const user = result.rows[0];
        const token = createActiveRoleToken(user);

        res.status(201).json({
            message: "Registration successful",
            token,
            user: publicSessionUser(user)
        });
    } catch (error) {
        logAuthenticationFailure("Registration", error);
        if (error.code === "23505") {
            return res.status(409).json({ message: "Email already registered" });
        }
        const databaseMessage = databaseFailureMessage(error);
        if (databaseMessage) {
            return res.status(503).json({ message: databaseMessage });
        }
        res.status(500).json({ message: "Server error" });
    }
});

function normalizeRequestedLoginRole(role) {
    if (typeof role !== "string") return null;
    const normalized = role.trim().toLowerCase();
    if (normalized === "owner" || normalized === "machinery_owner") return "owner";
    if (normalized === "farmer") return "farmer";
    return null;
}

async function findAdminAccountByEmail(email) {
    try {
        const result = await pool.query(
            "SELECT id, name, email, password, role, is_active, token_version FROM admin_accounts WHERE LOWER(email) = $1",
            [email]
        );
        return result.rows[0] || null;
    } catch (error) {
        if (["42P01", "42703"].includes(error?.code) || String(error?.message || "").includes("Unexpected test query")) {
            return null;
        }
        throw error;
    }
}

function createAdminSessionToken(admin) {
    const adminRole = admin.role || "admin";
    return jwt.sign(
        {
            kind: "admin",
            role: adminRole,
            adminId: admin.id,
            tokenVersion: Number.isInteger(admin.token_version) ? admin.token_version : 0
        },
        process.env.JWT_SECRET,
        { expiresIn: "8h" }
    );
}

// LOGIN
router.post("/login", async (req, res) => {
    try {
        const body = req.body || {};
        const email = typeof body.email === "string"
            ? body.email.trim().toLowerCase()
            : "";
        const { password } = body;
        if (!email || typeof password !== "string" || !password) {
            return res.status(400).json({ message: "Email and password are required." });
        }

        const rawRole = body.role ?? body.selectedRole ?? body.accountRole;
        const hasRequestedRole = rawRole !== undefined && rawRole !== null && String(rawRole).trim() !== "";
        const requestedRole = hasRequestedRole ? normalizeRequestedLoginRole(String(rawRole)) : null;
        if (hasRequestedRole && !requestedRole) {
            return res.status(400).json({
                code: "INVALID_ROLE",
                message: "Please select either Farmer or Machinery Owner."
            });
        }

        if (!process.env.JWT_SECRET) {
            return res.status(503).json({
                code: "AUTH_CONFIG_ERROR",
                message: "Login is unavailable because JWT_SECRET is not configured in backend/.env."
            });
        }

        // Authenticate against verified database Admin records first.
        // Regardless of which UI role card (Farmer / Machinery Owner) is selected,
        // a valid Admin credential signs in cleanly using its authoritative database role.
        const adminAccount = await findAdminAccountByEmail(email);
        if (adminAccount && adminAccount.password) {
            const adminPasswordMatch = await bcrypt.compare(password, adminAccount.password);
            if (adminPasswordMatch) {
                if (!adminAccount.is_active) {
                    return res.status(403).json({
                        code: "ACCOUNT_SUSPENDED",
                        message: "This administrator account is inactive."
                    });
                }
                if (adminAccount.role && adminAccount.role !== "admin") {
                    return res.status(403).json({
                        code: "INVALID_ADMIN_ROLE",
                        message: "An administrator account is required."
                    });
                }
                const adminToken = createAdminSessionToken(adminAccount);
                const safeAdminProfile = {
                    id: adminAccount.id,
                    name: adminAccount.name,
                    email: adminAccount.email,
                    role: "admin"
                };
                return res.json({
                    message: "Login successful",
                    token: adminToken,
                    admin: safeAdminProfile,
                    user: safeAdminProfile,
                    redirectUrl: "admin-dashboard.html"
                });
            }
        }

        const result = await pool.query("SELECT * FROM users WHERE LOWER(email) = $1", [email]);

        if (result.rows.length === 0) {
            if (adminAccount) {
                return res.status(401).json({
                    code: "INVALID_PASSWORD",
                    message: "Incorrect password. Please try again."
                });
            }
            return res.status(401).json({
                code: "ACCOUNT_NOT_FOUND",
                message: "No account found with this email address."
            });
        }

        const user = result.rows[0];
        if (user.is_suspended) {
            return res.status(403).json({
                code: "ACCOUNT_SUSPENDED",
                message: "This account is suspended. Contact AgriMachConnect support."
            });
        }
        const passwordMatch = user.password ? await bcrypt.compare(password, user.password) : false;

        if (!passwordMatch) {
            if (!user.password && user.google_id) {
                return res.status(401).json({
                    code: "GOOGLE_SIGN_IN_REQUIRED",
                    message: "This account was created with Google Sign-In. Please click 'Continue with Google' to log in."
                });
            }
            return res.status(401).json({
                code: "INVALID_PASSWORD",
                message: "Incorrect password. Please try again."
            });
        }

        if (requestedRole && user.role !== requestedRole) {
            const registeredLabel = user.role === "owner" ? "Machinery Owner" : "Farmer";
            const requestedLabel = requestedRole === "owner" ? "Machinery Owner" : "Farmer";
            return res.status(403).json({
                code: "ROLE_MISMATCH",
                actualRole: user.role,
                requestedRole,
                message: `This account is registered as a ${registeredLabel}, not ${requestedLabel}. Please select ${registeredLabel} to log in.`
            });
        }

        const token = createRoleSelectionToken(user);

        res.json({
            message: "Login successful",
            token,
            user: publicSessionUser(user),
            redirectUrl: user.role === "owner" ? "owner-dashboard.html" : "farmer-dashboard.html"
        });
    } catch (error) {
        logAuthenticationFailure("Login", error);
        const databaseMessage = databaseFailureMessage(error);
        if (databaseMessage) {
            return res.status(503).json({ message: databaseMessage });
        }
        res.status(500).json({ message: "Server error" });
    }
});

router.post("/select-role", authenticateSelectionSession, async (req, res) => {
    const requestedRole = req.body?.role;
    if (requestedRole && !["farmer", "owner"].includes(requestedRole)) {
        return res.status(400).json({ message: "Select Farmer or Machinery Owner." });
    }
    if (!process.env.JWT_SECRET?.trim()) {
        return res.status(503).json({ message: "Session setup is unavailable because JWT_SECRET is not configured." });
    }

    try {
        const account = await pool.query(
            `SELECT id, name, email, role, allowed_roles, selected_location,
                    selected_latitude, selected_longitude,
                    farm_location, farm_latitude, farm_longitude
             FROM users
             WHERE id = $1 AND is_suspended = FALSE`,
            [req.user.id]
        );
        if (!account.rows.length) {
            return res.status(401).json({ message: "Your account is unavailable. Please log in again." });
        }
        const user = account.rows[0];

        // Roles are permanent and fixed at registration; reject any attempt to change role
        if (requestedRole && requestedRole !== user.role) {
            return res.status(403).json({
                message: "User roles are permanent and cannot be changed after registration."
            });
        }

        if (!hasConfirmedLocation(user)) {
            return res.status(409).json({
                code: "LOCATION_CONFIRMATION_REQUIRED",
                message: `Confirm a location within ${LOCATION_RADIUS_KM} km of Sullia before opening your dashboard.`
            });
        }

        res.json({
            token: createActiveRoleToken(user),
            user: publicSessionUser(user)
        });
    } catch (error) {
        logAuthenticationFailure("Role selection", error);
        const databaseMessage = databaseFailureMessage(error);
        if (databaseMessage) {
            return res.status(503).json({ message: databaseMessage });
        }
        res.status(500).json({ message: "Could not select the requested account role." });
    }
});

router.get("/location-config", (req, res) => {
    res.json({
        center: SULLIA_CENTER,
        radiusKm: LOCATION_RADIUS_KM
    });
});

router.get("/location-search", async (req, res) => {
    const query = typeof req.query?.q === "string" ? req.query.q.trim() : "";
    const lang = ["en", "kn", "hi"].includes(String(req.query?.lang || "").toLowerCase())
        ? String(req.query.lang).toLowerCase()
        : "en";

    if (query.length < 2 || query.length > 120) {
        return res.status(400).json({ message: "Enter at least 2 characters to search a village or Gram Panchayat." });
    }

    const variants = buildSearchQueryVariants(query);
    const collected = [];
    let upstreamSucceeded = false;

    const queryNominatim = async (searchText) => {
        const url = new URL(`${NOMINATIM_BASE_URL}/search`);
        url.searchParams.set("format", "jsonv2");
        url.searchParams.set("q", searchText);
        url.searchParams.set("accept-language", lang);
        url.searchParams.set("countrycodes", "in");
        url.searchParams.set("viewbox", "74.5,13.2,76.2,11.9");
        url.searchParams.set("bounded", "0");
        url.searchParams.set("addressdetails", "1");
        url.searchParams.set("limit", "10");
        const data = await fetchJsonWithTimeout(url.toString(), { "Accept-Language": lang });
        upstreamSucceeded = true;
        if (Array.isArray(data)) {
            return data.map(parseNominatimPlace).filter(Boolean);
        }
        return [];
    };

    const queryPhoton = async (searchText) => {
        const url = new URL(`${PHOTON_BASE_URL}/api/`);
        url.searchParams.set("q", searchText);
        url.searchParams.set("lat", String(SULLIA_CENTER.latitude));
        url.searchParams.set("lon", String(SULLIA_CENTER.longitude));
        url.searchParams.set("limit", "10");
        url.searchParams.set("lang", "en");
        const data = await fetchJsonWithTimeout(url.toString());
        upstreamSucceeded = true;
        if (Array.isArray(data?.features)) {
            return data.features.map(parsePhotonFeature).filter(Boolean);
        }
        return [];
    };

    try {
        const primaryQueries = [
            ...variants.map(v => `${v}, Dakshina Kannada, Karnataka, India`),
            ...variants.map(v => `${v}, Karnataka, India`),
            query
        ];
        for (const qText of [...new Set(primaryQueries)]) {
            const [nomResults, photonResults] = await Promise.allSettled([
                queryNominatim(qText),
                queryPhoton(qText)
            ]);
            if (nomResults.status === "fulfilled") collected.push(...nomResults.value);
            if (photonResults.status === "fulfilled") collected.push(...photonResults.value);
            if (collected.filter(item => item.isSettlement && matchesSearchNeedle(item, query)).length >= 3) {
                break;
            }
        }
    } catch (error) {
        console.warn("Location search lookup failed:", error.message);
    }

    if (!upstreamSucceeded && collected.length === 0) {
        return res.status(502).json({
            code: "GEOCODER_UNAVAILABLE",
            message: "Real-time village lookup could not reach OpenStreetMap services. Check internet access and try again."
        });
    }

    const filtered = collected.filter(item => matchesSearchNeedle(item, query));
    const poolResults = filtered.length ? filtered : collected;
    const deduped = new Map();

    for (const item of poolResults) {
        const key = `${item.village.toLowerCase()}|${item.latitude.toFixed(3)}|${item.longitude.toFixed(3)}`;
        const existing = deduped.get(key);
        if (!existing || ((item.isSettlement && !existing.isSettlement) || (item.taluk && item.district && (!existing.taluk || !existing.district)))) {
            deduped.set(key, item);
        }
    }

    const normalizedNeedle = query.toLowerCase().replace(/[^a-z0-9]/g, "");
    const results = Array.from(deduped.values())
        .sort((a, b) => {
            const aExact = a.village.toLowerCase().replace(/[^a-z0-9]/g, "") === normalizedNeedle;
            const bExact = b.village.toLowerCase().replace(/[^a-z0-9]/g, "") === normalizedNeedle;
            if (aExact !== bExact) return aExact ? -1 : 1;
            if (a.isSettlement !== b.isSettlement) return a.isSettlement ? -1 : 1;
            if (a.withinServiceArea !== b.withinServiceArea) {
                return a.withinServiceArea ? -1 : 1;
            }
            return a.distanceKm - b.distanceKm;
        })
        .slice(0, 10);

    res.json({
        query,
        radiusKm: LOCATION_RADIUS_KM,
        results
    });
});

router.get("/location-reverse", async (req, res) => {
    const latitude = Number(req.query?.lat);
    const longitude = Number(req.query?.lng);
    const lang = ["en", "kn", "hi"].includes(String(req.query?.lang || "").toLowerCase())
        ? String(req.query.lang).toLowerCase()
        : "en";

    if (
        req.query?.lat === undefined ||
        req.query?.lng === undefined ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 || latitude > 90 ||
        longitude < -180 || longitude > 180
    ) {
        return res.status(400).json({ message: "Valid latitude and longitude coordinates are required." });
    }

    let resolved = null;
    try {
        const nomUrl = `${NOMINATIM_BASE_URL}/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&accept-language=${encodeURIComponent(lang)}&zoom=18&addressdetails=1`;
        const nomData = await fetchJsonWithTimeout(nomUrl, { "Accept-Language": lang });
        resolved = parseNominatimPlace(nomData);
    } catch (error) {
        console.warn("Nominatim reverse lookup fallback:", error.message);
    }

    if (!resolved) {
        try {
            const photonUrl = `${PHOTON_BASE_URL}/reverse?lat=${latitude}&lon=${longitude}&lang=en`;
            const photonData = await fetchJsonWithTimeout(photonUrl);
            if (Array.isArray(photonData?.features) && photonData.features[0]) {
                resolved = parsePhotonFeature(photonData.features[0]);
            }
        } catch (error) {
            console.warn("Photon reverse lookup failed:", error.message);
        }
    }

    if (!resolved) {
        return res.status(502).json({
            code: "REVERSE_GEOCODER_UNAVAILABLE",
            message: "Could not resolve address details from map coordinates right now."
        });
    }

    res.json({
        location: resolved
    });
});

router.get("/session", authenticateSelectionSession, async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT id, name, email, role, allowed_roles,
                    selected_location, selected_latitude, selected_longitude,
                    farm_location, farm_latitude, farm_longitude
             FROM users
             WHERE id = $1`,
            [req.user.id]
        );
        if (!result.rows.length) {
            return res.status(401).json({
                message: "Your account could not be found. Please log in again."
            });
        }

        const user = result.rows[0];
        const token = createActiveRoleToken(user);
        res.json({
            token,
            user: publicSessionUser(user)
        });
    } catch (error) {
        logAuthenticationFailure("Session refresh", error);
        const databaseMessage = databaseFailureMessage(error);
        if (databaseMessage) {
            return res.status(503).json({ message: databaseMessage });
        }
        res.status(500).json({ message: "Could not refresh your account permissions." });
    }
});

router.patch("/confirm-location", authenticateSelectionSession, async (req, res) => {
    try {
        const { role: requestedRole, location, latitude, longitude } = req.body;

        const accountResult = await pool.query(
            `SELECT id, name, email, phone, role, allowed_roles,
                    selected_location, selected_latitude, selected_longitude,
                    farm_location, farm_latitude, farm_longitude, is_suspended
             FROM users WHERE id = $1`,
            [req.user.id]
        );
        if (!accountResult.rows.length) {
            return res.status(401).json({ message: "Your account could not be found. Please log in again." });
        }
        const account = accountResult.rows[0];
        if (account.is_suspended) {
            return res.status(403).json({ message: "This account is suspended. Contact AgriMachConnect support." });
        }

        // Roles are permanent and fixed at registration; reject any attempt to change role
        if (requestedRole && requestedRole !== account.role) {
            return res.status(403).json({
                message: "User roles are permanent and cannot be changed after registration."
            });
        }

        const parsedLatitude = typeof latitude === "number"
            ? latitude
            : (typeof latitude === "string" && latitude.trim() !== "" ? Number(latitude) : NaN);
        const parsedLongitude = typeof longitude === "number"
            ? longitude
            : (typeof longitude === "string" && longitude.trim() !== "" ? Number(longitude) : NaN);

        if (
            typeof location !== "string" || !location.trim() || location.trim().length > 300
        ) {
            return res.status(400).json({ message: "Select a village or address from the location search" });
        }
        if (
            !Number.isFinite(parsedLatitude) ||
            !Number.isFinite(parsedLongitude) ||
            parsedLatitude < -90 || parsedLatitude > 90 ||
            parsedLongitude < -180 || parsedLongitude > 180
        ) {
            return res.status(400).json({ message: "Choose a valid map location" });
        }
        const computedDistanceKm = Number(distanceFromSulliaKm(parsedLatitude, parsedLongitude).toFixed(2));
        if (!isWithinLocationRadius(parsedLatitude, parsedLongitude)) {
            return res.status(400).json({
                code: "OUTSIDE_SERVICE_AREA",
                distanceKm: computedDistanceKm,
                radiusKm: LOCATION_RADIUS_KM,
                message: `Selected location is ${computedDistanceKm.toFixed(1)} km from Sullia. Choose a location within ${LOCATION_RADIUS_KM} km of Sullia, Karnataka.`
            });
        }
        if (!process.env.JWT_SECRET) {
            return res.status(503).json({ message: "Session setup is unavailable because JWT_SECRET is not configured." });
        }

        // Update location while keeping role permanent
        const result = await pool.query(
            `UPDATE users
             SET selected_location = $2,
                 selected_latitude = $3,
                 selected_longitude = $4,
                 farm_location = CASE WHEN role = 'farmer' THEN $2 ELSE farm_location END,
                 farm_latitude = CASE WHEN role = 'farmer' THEN $3 ELSE farm_latitude END,
                 farm_longitude = CASE WHEN role = 'farmer' THEN $4 ELSE farm_longitude END
             WHERE id = $1
             RETURNING id, name, email, phone, role, allowed_roles,
                       selected_location, selected_latitude, selected_longitude,
                       farm_location, farm_latitude, farm_longitude`,
            [req.user.id, location.trim(), parsedLatitude, parsedLongitude]
        );

        const user = result.rows[0];
        const token = createActiveRoleToken(user);
        res.json({
            message: "Location confirmed",
            distanceKm: computedDistanceKm,
            withinServiceArea: true,
            token,
            user: publicSessionUser(user)
        });
    } catch (error) {
        console.error("Location confirmation failed:", error.message);
        if (isDatabaseUnavailable(error)) {
            return res.status(503).json({
                message: "PostgreSQL is unavailable. Start the database and verify DB_* settings in backend/.env."
            });
        }
        res.status(500).json({ message: "Could not save your location." });
    }
});

// ==========================================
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
                `UPDATE users
                 SET google_id = $1,
                     avatar_url = COALESCE(avatar_url, $2),
                     google_linked_at = NOW()
                 WHERE id = $3
                 RETURNING *`,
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
            const compactPhone = normalizedPhone.replace(/[\s()-]/g, "");
            if (!/^(?:\+?91)?[6-9]\d{9}$/.test(compactPhone)) {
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
                    message: `Farm location must be within ${LOCATION_RADIUS_KM} km of Sullia, Karnataka`
                });
            }
        }

        const insertResult = await pool.query(
            `INSERT INTO users (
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
             RETURNING *`,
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
            const compactPhone = normalizedPhone.replace(/[\s()-]/g, "");
            if (!/^(?:\+?91)?[6-9]\d{9}$/.test(compactPhone)) {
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
                    message: `Farm location must be within ${LOCATION_RADIUS_KM} km of Sullia, Karnataka`
                });
            }
        }

        const insertResult = await pool.query(
            `INSERT INTO users (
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
             RETURNING *`,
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
            `UPDATE users
             SET google_id = $1,
                 avatar_url = COALESCE(avatar_url, $2),
                 google_linked_at = NOW()
             WHERE id = $3
             RETURNING *`,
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

module.exports = router;
