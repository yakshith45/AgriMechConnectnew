const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const frontendDir = path.resolve(__dirname, "../../frontend");
const termsHtmlPath = path.join(frontendDir, "terms-and-conditions.html");
const privacyHtmlPath = path.join(frontendDir, "privacy-policy.html");
const indexHtmlPath = path.join(frontendDir, "index.html");
const registerHtmlPath = path.join(frontendDir, "register.html");
const translationsJsPath = path.join(frontendDir, "translations.js");

test("terms-and-conditions.html exists and contains complete design elements", () => {
    assert.ok(fs.existsSync(termsHtmlPath), "terms-and-conditions.html must exist");
    const html = fs.readFileSync(termsHtmlPath, "utf8");

    // Logo & branding
    assert.match(html, /images\/agrimachconnect-logo-dark\.png/, "Must contain official dark logo");
    assert.match(html, /Rent \| Farm \| Grow Together\./, "Must contain official brand tagline");

    // Heading & Metadata
    assert.match(html, /Terms &amp; Conditions|Terms & Conditions/, "Must contain Terms & Conditions heading");
    assert.match(html, /November 07, 2026/, "Must contain Last Updated date");
    assert.match(html, /Back to Home/, "Must contain Back to Home button");
    assert.match(html, /href="index\.html"/, "Must link back to index.html");

    // Table of contents
    assert.match(html, /Table of Contents/, "Must contain Table of Contents");
    assert.match(html, /id="tocFilterInput"/, "Must contain TOC search filter input");

    // All 19 required sections must be present by id and title
    const requiredSections = [
        { id: "section-1", title: "1. Introduction and Acceptance of Terms" },
        { id: "section-2", title: "2. About AgriMachConnect" },
        { id: "section-3", title: "3. User Registration and Account Security" },
        { id: "section-4", title: "4. Farmer Responsibilities" },
        { id: "section-5", title: "5. Machinery Owner Responsibilities" },
        { id: "section-6", title: "6. Machinery Listings and Accurate Information" },
        { id: "section-7", title: "7. Booking Requests and Acceptance" },
        { id: "section-8", title: "8. Rental Pricing and Payments" },
        { id: "section-9", title: "9. Booking Cancellation and Refund Rules" },
        { id: "section-10", title: "10. Machinery Pickup and Return" },
        { id: "section-11", title: "11. Machinery Condition and Safety" },
        { id: "section-12", title: "12. Location and Map Services" },
        { id: "section-13", title: "13. User Communication and Messaging" },
        { id: "section-14", title: "14. Prohibited Activities" },
        { id: "section-15", title: "15. Privacy and Personal Information" },
        { id: "section-16", title: "16. Platform Availability and Limitations" },
        { id: "section-17", title: "17. Disputes and Complaints" },
        { id: "section-18", title: "18. Changes to These Terms" },
        { id: "section-19", title: "19. Contact Information" }
    ];

    for (const sec of requiredSections) {
        assert.ok(html.includes(`id="${sec.id}"`), `Must contain section element #${sec.id}`);
        assert.ok(html.includes(`href="#${sec.id}"`), `TOC must contain anchor link href="#${sec.id}"`);
        assert.ok(html.includes(sec.title), `Must contain title text "${sec.title}"`);
    }

    // Specific business policies reflected in text
    assert.match(html, /25 km/i, "Must mention 25 km service perimeter");
    assert.match(html, /Sullia/i, "Must mention Sullia center");
    assert.match(html, /2 hours/i, "Must mention verified 2-hour cancellation window");
    assert.match(html, /permanent/i, "Must mention Role Permanence Policy");
    assert.match(html, /Accepted/i, "Must state owner contact revealed only when Accepted");

    // Scripts
    assert.match(html, /src="translations\.js"/, "Must load translations.js");
    assert.match(html, /src="i18n\.js"/, "Must load i18n.js");
});

test("privacy-policy.html exists and links back to home and terms", () => {
    assert.ok(fs.existsSync(privacyHtmlPath), "privacy-policy.html must exist");
    const html = fs.readFileSync(privacyHtmlPath, "utf8");

    assert.match(html, /Privacy Policy/, "Must contain Privacy Policy heading");
    assert.match(html, /images\/agrimachconnect-logo-dark\.png/, "Must contain logo");
    assert.match(html, /Back to Home/, "Must contain Back to Home link");
    assert.match(html, /terms-and-conditions\.html/, "Must link to terms-and-conditions.html");
    assert.match(html, /Privacy Guard/, "Must detail owner contact protection");
});

test("index.html contains enhanced professional homepage footer with all required links", () => {
    assert.ok(fs.existsSync(indexHtmlPath), "index.html must exist");
    const html = fs.readFileSync(indexHtmlPath, "utf8");

    assert.match(html, /terms-and-conditions\.html/, "Footer must link to terms-and-conditions.html");
    assert.match(html, /privacy-policy\.html/, "Footer must link to privacy-policy.html");
    assert.match(html, /contact\.html/, "Footer must link to contact.html");
    assert.match(html, /aboutus\.html/, "Footer must link to aboutus.html");
    assert.match(html, /2026 AgriMachConnect/, "Footer must contain Copyright 2026 AgriMachConnect");
    assert.match(html, /Rent \| Farm \| Grow Together\./, "Footer must contain Rent | Farm | Grow Together.");
});

test("register.html contains mandatory terms & privacy checkbox and validation", () => {
    assert.ok(fs.existsSync(registerHtmlPath), "register.html must exist");
    const html = fs.readFileSync(registerHtmlPath, "utf8");

    // Checkbox element
    assert.match(html, /id="termsCheckbox"/, "Must have termsCheckbox input element");
    assert.match(html, /name="termsAccepted"/, "Must have name='termsAccepted'");
    assert.match(html, /required/, "Checkbox must be marked required");

    // Links to terms and privacy policy
    assert.match(html, /href="terms-and-conditions\.html"/, "Must link to terms-and-conditions.html");
    assert.match(html, /href="privacy-policy\.html"/, "Must link to privacy-policy.html");
    assert.match(html, /target="_blank"/, "Terms and Privacy links should open in new tab");

    // Validation script
    assert.match(html, /validateTermsAcceptance/, "Must have validateTermsAcceptance function");
    assert.match(html, /termsAccepted:\s*Boolean\(termsCheckbox\.checked\)/, "Must send termsAccepted boolean in submit payload");
});

test("translations.js provides complete English, Kannada, and Hindi dictionaries for terms and footer", () => {
    const code = fs.readFileSync(translationsJsPath, "utf8");
    const vm = require("node:vm");
    const ctx = { window: {} };
    vm.createContext(ctx);
    vm.runInContext(code, ctx);

    const tr = ctx.window.AgriMachTranslations;
    assert.ok(tr, "window.AgriMachTranslations must be defined");

    for (const lang of ["en", "kn", "hi"]) {
        assert.ok(tr[lang], `Language '${lang}' must exist in translations`);
        assert.ok(tr[lang].terms, `terms dictionary must exist for '${lang}'`);
        assert.ok(tr[lang].terms.title, `terms.title must exist for '${lang}'`);
        assert.ok(tr[lang].terms.sec1Title, `terms.sec1Title must exist for '${lang}'`);
        assert.ok(tr[lang].terms.sec19Title, `terms.sec19Title must exist for '${lang}'`);
        assert.ok(tr[lang].terms.sec1Body, `terms.sec1Body must exist for '${lang}'`);
        assert.ok(tr[lang].terms.sec19Body, `terms.sec19Body must exist for '${lang}'`);

        assert.ok(tr[lang].footer, `footer dictionary must exist for '${lang}'`);
        assert.ok(tr[lang].footer.terms, `footer.terms must exist for '${lang}'`);
        assert.ok(tr[lang].footer.privacy, `footer.privacy must exist for '${lang}'`);

        assert.ok(tr[lang].auth, `auth dictionary must exist for '${lang}'`);
        assert.ok(tr[lang].auth.termsReadAgree, `auth.termsReadAgree must exist for '${lang}'`);
        assert.ok(tr[lang].auth.valTermsRequired, `auth.valTermsRequired must exist for '${lang}'`);
    }

    // Verify non-empty Kannada text
    assert.equal(tr.kn.terms.title, "ನಿಯಮಗಳು ಮತ್ತು ಷರತ್ತುಗಳು");
    // Verify non-empty Hindi text
    assert.equal(tr.hi.terms.title, "नियम और शर्तें");
});

test("backend authRoutes rejects registration when termsAccepted is false", async () => {
    const express = require("express");
    const app = express();
    app.use(express.json());

    // Import authRoutes
    const authRoutes = require("./authRoutes");
    app.use("/api/auth", authRoutes);

    const server = app.listen(0);
    const port = server.address().port;
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
        const res = await fetch(`${baseUrl}/api/auth/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                name: "Terms Test Farmer",
                email: "termstest@example.invalid",
                phone: "9876543210",
                password: "SecurePassword123",
                role: "farmer",
                termsAccepted: false
            })
        });

        assert.equal(res.status, 400, "Should reject with 400 when termsAccepted is false");
        const data = await res.json();
        assert.match(data.message, /Terms & Conditions/i, "Error message should mention Terms & Conditions");
    } finally {
        server.close();
    }
});
