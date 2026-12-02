/**
 * Shared strong password validation helper for user registration and password updates.
 */

const PASSWORD_SPECIAL_CHAR_RE = /[^A-Za-z0-9\s]/;

const PASSWORD_REQUIREMENTS = [
    { key: "minLength", label: "At least 8 characters" },
    { key: "uppercase", label: "One uppercase letter" },
    { key: "lowercase", label: "One lowercase letter" },
    { key: "number", label: "One number" },
    { key: "special", label: "One special character" }
];

/**
 * Evaluate a password against AgriMachConnect security requirements.
 *
 * @param {unknown} password
 * @param {{ minLength?: number }} [options]
 * @returns {{
 *   valid: boolean,
 *   score: number,
 *   strength: "empty" | "weak" | "fair" | "good" | "strong",
 *   minLength: number,
 *   checks: { minLength: boolean, uppercase: boolean, lowercase: boolean, number: boolean, special: boolean },
 *   missingRequirements: string[],
 *   missingKeys: string[],
 *   message: string
 * }}
 */
function validatePasswordStrength(password, options = {}) {
    const minLength = Number.isInteger(options.minLength) && options.minLength > 0
        ? options.minLength
        : 8;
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

    const descriptions = {
        minLength: `at least ${minLength} characters`,
        uppercase: "one uppercase letter (A-Z)",
        lowercase: "one lowercase letter (a-z)",
        number: "one numeric digit (0-9)",
        special: "one special character (such as @, #, $, %, !, &, or *)"
    };

    const missingKeys = Object.entries(checks)
        .filter(([, passed]) => !passed)
        .map(([key]) => key);

    const missingRequirements = missingKeys.map(key => descriptions[key]);
    const message = valid
        ? ""
        : `Password must include ${missingRequirements.join(", ")}.`;

    return {
        valid,
        score,
        strength,
        minLength,
        checks,
        missingRequirements,
        missingKeys,
        message
    };
}

module.exports = {
    PASSWORD_SPECIAL_CHAR_RE,
    PASSWORD_REQUIREMENTS,
    validatePasswordStrength
};
