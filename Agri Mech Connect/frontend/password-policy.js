(function (root, factory) {
    const api = factory();
    if (typeof module === "object" && module.exports) {
        module.exports = api;
    }
    if (root) {
        root.AgriMachPasswordPolicy = api;
    }
})(typeof window !== "undefined" ? window : globalThis, function () {
    "use strict";

    const PASSWORD_SPECIAL_CHAR_RE = /[^A-Za-z0-9\s]/;

    const PASSWORD_REQUIREMENT_SPECS = [
        { key: "minLength", i18nKey: "auth.pwReqMinLength", fallback: "At least 8 characters" },
        { key: "uppercase", i18nKey: "auth.pwReqUppercase", fallback: "One uppercase letter" },
        { key: "lowercase", i18nKey: "auth.pwReqLowercase", fallback: "One lowercase letter" },
        { key: "number", i18nKey: "auth.pwReqNumber", fallback: "One number" },
        { key: "special", i18nKey: "auth.pwReqSpecial", fallback: "One special character" }
    ];

    function translate(i18n, key, fallback, vars) {
        if (i18n && typeof i18n.t === "function") {
            return i18n.t(key, fallback, vars);
        }
        if (!vars) return fallback;
        return String(fallback).replace(/\{(\w+)\}/g, (_, token) => (
            vars[token] !== undefined ? String(vars[token]) : `{${token}}`
        ));
    }

    function validatePasswordStrength(password, options = {}) {
        const minLength = Number.isInteger(options.minLength) && options.minLength > 0
            ? options.minLength
            : 8;
        const i18n = options.i18n || null;
        const raw = typeof password === "string" ? password : "";

        const checks = {
            minLength: raw.length >= minLength,
            uppercase: /[A-Z]/.test(raw),
            lowercase: /[a-z]/.test(raw),
            number: /[0-9]/.test(raw),
            special: PASSWORD_SPECIAL_CHAR_RE.test(raw)
        };

        const score = Object.values(checks).filter(Boolean).length;
        const valid = score === 5;

        let strength = "empty";
        if (raw.length > 0) {
            if (valid) {
                strength = "strong";
            } else if (score >= 4) {
                strength = "good";
            } else if (score >= 3) {
                strength = "fair";
            } else {
                strength = "weak";
            }
        }

        const missingKeys = Object.entries(checks)
            .filter(([, passed]) => !passed)
            .map(([key]) => key);

        const descriptions = {
            minLength: translate(i18n, "auth.pwErrMinLength", `at least ${minLength} characters`, { min: minLength }),
            uppercase: translate(i18n, "auth.pwErrUppercase", "one uppercase letter (A-Z)"),
            lowercase: translate(i18n, "auth.pwErrLowercase", "one lowercase letter (a-z)"),
            number: translate(i18n, "auth.pwErrNumber", "one number (0-9)"),
            special: translate(i18n, "auth.pwErrSpecial", "one special character (@, #, $, %, !, &, *)")
        };

        const missingRequirements = missingKeys.map(key => descriptions[key]);
        const message = valid
            ? ""
            : translate(
                i18n,
                "auth.pwErrSummary",
                `Password must include ${missingRequirements.join(", ")}.`,
                { missing: missingRequirements.join(", ") }
            );

        return {
            valid,
            score,
            strength,
            minLength,
            checks,
            missingKeys,
            missingRequirements,
            message
        };
    }

    function getStrengthLabel(strength, i18n) {
        const map = {
            empty: ["auth.pwStrengthIdle", "Enter a strong password"],
            weak: ["auth.pwStrengthWeak", "Weak"],
            fair: ["auth.pwStrengthFair", "Fair"],
            good: ["auth.pwStrengthGood", "Good"],
            strong: ["auth.pwStrengthStrong", "Strong"]
        };
        const entry = map[strength] || map.empty;
        return translate(i18n, entry[0], entry[1]);
    }

    return {
        PASSWORD_SPECIAL_CHAR_RE,
        PASSWORD_REQUIREMENT_SPECS,
        validatePasswordStrength,
        getStrengthLabel
    };
});
