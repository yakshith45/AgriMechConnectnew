const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const frontendDir = path.resolve(__dirname, "../../frontend");

test("owner-dashboard.html uses unified owner-dashboard.css, valid markup, hero status card, and single footer", () => {
    const html = fs.readFileSync(path.join(frontendDir, "owner-dashboard.html"), "utf8");

    assert.match(html, /href="css\/owner-dashboard\.css"/, "Must load dedicated owner-dashboard.css");
    assert.match(html, /images\/agrimachconnect-logo-dark\.png/, "Header must use dark logo on forest-green navbar");
    assert.doesNotMatch(html, /class="owner-nav-icon"\s+1\s+aria-hidden/, "Stray attribute on SVG must be removed");
    assert.doesNotMatch(html, /<\/svg\s+data-i18n=/, "Malformed </svg> closing tag attribute must be fixed");

    const footerMatches = html.match(/<footer\b/g) || [];
    assert.equal(footerMatches.length, 1, "owner-dashboard.html must render exactly one footer");

    for (const id of [
        "dashboardTop",
        "ownerHeroLocation",
        "ownerMachineryCount",
        "ownerBookingCount",
        "ownerAvailableCount",
        "ownerUnreadCount",
        "ownerMap",
        "ownerListings",
        "bookingList",
        "ownerRecentMessages",
        "ownerProfileAvatar",
        "ownerProfileDetails",
        "ownerStatDialog",
        "ownerBookingDetailsModal",
        "renewListingModal"
    ]) {
        assert.match(html, new RegExp(`id="${id}"`), `Missing expected element #${id}`);
    }

    // Preserve all 9 sections in exact order matching the reference PDF
    const orderedMarkers = [
        '<header class="owner-header">',
        '<section class="owner-dashboard-hero">',
        '<section class="owner-summary-grid"',
        '<section class="owner-location-panel"',
        '<section class="owner-content-section" id="myMachinery"',
        '<section class="owner-content-section" id="bookingRequests"',
        '<section class="owner-content-section" id="recentMessages"',
        '<section class="owner-profile-panel" id="ownerProfile"',
        '<footer class="owner-footer">'
    ];
    let lastIdx = -1;
    for (const marker of orderedMarkers) {
        const idx = html.indexOf(marker);
        assert.ok(idx > lastIdx, `Section out of order or missing: ${marker}`);
        lastIdx = idx;
    }
});

test("owner-dashboard.css contains cohesive theme, animations, contain media framing, responsive rules, and reduced motion", () => {
    const css = fs.readFileSync(path.join(frontendDir, "css/owner-dashboard.css"), "utf8");

    let open = 0;
    let close = 0;
    for (const ch of css) {
        if (ch === "{") open++;
        else if (ch === "}") close++;
    }
    assert.equal(open, close, "owner-dashboard.css braces must be balanced");

    for (const selectorOrKeyframe of [
        "@keyframes ownerNavGlowFlow",
        "@keyframes ownerHeroGradientShift",
        "@keyframes ownerHeroBeamSweep",
        "@keyframes ownerHeroOrbFloat",
        "@keyframes ownerSectionFadeIn",
        "@keyframes ownerTabPanelFade",
        "@keyframes ownerDropdownReveal",
        "@keyframes ownerDialogIn",
        "@keyframes ownerDialogOut",
        "@keyframes ownerCardReveal",
        ".lang-dropdown-menu",
        ".owner-hero-status-card",
        ".owner-card-media-overlay",
        "object-fit: contain;",
        ".owner-card-price-tag",
        ".owner-card-specs-chips",
        ".owner-empty-state",
        ".owner-message-avatar",
        "@media (prefers-reduced-motion: reduce)"
    ]) {
        assert.ok(css.includes(selectorOrKeyframe), `owner-dashboard.css missing ${selectorOrKeyframe}`);
    }
});

test("owner.js and booking-requests.js wire stat counter, tab switch, modal close transitions, and API routes", () => {
    const js = fs.readFileSync(path.join(frontendDir, "owner.js"), "utf8");
    const bookingJs = fs.readFileSync(path.join(frontendDir, "booking-requests.js"), "utf8");

    for (const token of [
        "function animateOwnerStatCount",
        "function closeOwnerDialogAnimated",
        "is-tab-switching",
        "owner-card-media-overlay",
        "owner-card-type-pill",
        "owner-card-price-tag",
        "owner-card-specs-chips",
        "owner-empty-state",
        "owner-message-avatar",
        "owner-open-chat-btn",
        "/machinery-owner",
        "/chat/conversations",
        "/chat/unread-count",
        "/renew"
    ]) {
        assert.ok(js.includes(token), `owner.js missing ${token}`);
    }

    assert.ok(bookingJs.includes("animateOwnerStatCount"), "booking-requests.js must animate pending counter");
    assert.ok(bookingJs.includes("closeOwnerDialogAnimated"), "booking-requests.js must support smooth modal close");
});

test("add-machinery page preserves all 6 steps and applies upgraded SaaS styles and animations", () => {
    const html = fs.readFileSync(path.join(frontendDir, "add-machinery.html"), "utf8");
    const css = fs.readFileSync(path.join(frontendDir, "css/add-machinery.css"), "utf8");
    const addJs = fs.readFileSync(path.join(frontendDir, "add-machinery.js"), "utf8");

    assert.match(html, /href="css\/owner-dashboard\.css"/, "add-machinery.html must load shared owner-dashboard.css");
    assert.match(html, /href="css\/add-machinery\.css"/, "add-machinery.html must load add-machinery.css");
    assert.match(html, /images\/agrimachconnect-logo-dark\.png/, "add-machinery.html header must use dark logo on forest-green navbar");
    assert.match(html, /class="mach-svg-icon"/, "add-machinery.html must render vector SVG icons");
    assert.doesNotMatch(html, /📝|🚜|⚙️|🏷️|🔢|🛡️|✨|📸|⏱️|💡|📍|🎯|📌|📅|💾|👁️/, "add-machinery.html must replace UI emojis with SVG icons");

    for (const stepId of ["step1Section", "step2Section", "step3Section", "step4Section", "step5Section", "step6Section", "ownerListingsSection", "listingPreviewModal", "publishSuccessModal"]) {
        assert.match(html, new RegExp(`id="${stepId}"`), `add-machinery.html missing #${stepId}`);
    }

    let open = 0;
    let close = 0;
    for (const ch of css) {
        if (ch === "{") open++;
        else if (ch === "}") close++;
    }
    assert.equal(open, close, "add-machinery.css braces must be balanced");

    for (const token of ["@keyframes machPageFadeIn", "@keyframes machHeroGradientShift", "@keyframes machHeroSweep", "@keyframes machCardReveal", "nav.listing-stepper", ".btn-prominent-upload.btn-accent", "object-fit: contain;", "@media (prefers-reduced-motion: reduce)"]) {
        assert.ok(css.includes(token), `add-machinery.css missing ${token}`);
    }

    assert.ok(addJs.includes("function initScrollReveal"), "add-machinery.js must include IntersectionObserver scroll reveal");
});
