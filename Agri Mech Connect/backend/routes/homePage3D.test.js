const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const repoRoot = path.resolve(__dirname, "../..");
const frontendDir = path.join(repoRoot, "frontend");

test("index.html features agricultural background hero while preserving 3D sections below", () => {
    const indexPath = path.join(frontendDir, "index.html");
    assert.ok(fs.existsSync(indexPath), "index.html must exist");
    const html = fs.readFileSync(indexPath, "utf8");

    // 1. Branding & Navigation
    assert.match(html, /images\/agrimachconnect-logo-dark\.png/, "Header must feature the official dark logo");
    assert.match(html, /id="langSelectorMount"/, "Header must mount the multilingual language selector");
    assert.match(html, /href="aboutus\.html"/, "Header must link to About Us");
    assert.match(html, /href="farmer-dashboard\.html"/, "Header must link to Machinery");
    assert.match(html, /href="contact\.html"/, "Header must link to Contact Us");
    assert.match(html, /href="terms-and-conditions\.html"/, "Header must link to Terms");
    assert.match(html, /href="login\.html"/, "Header must link to Login");
    assert.match(html, /href="register\.html"/, "Header must link to Register");
    assert.match(html, /home-nav-actions/, "Header must group utility and auth actions to prevent multi-line wrapping");
    assert.match(html, /id="homeMobileToggle"/, "Header must feature responsive mobile menu toggle");

    // 2. Agricultural Photography Hero Section
    assert.match(html, /images\/hero-tractor-farmland\.jpg/, "Must use optimized agricultural tractor hero background image");
    assert.match(html, /background-size:\s*cover/, "Hero background must use cover sizing");
    assert.match(html, /background-position:\s*center\s+center/, "Hero background must use center center alignment");
    assert.match(html, /background-repeat:\s*no-repeat/, "Hero background must not repeat");
    assert.match(html, /\.home-hero::after[\s\S]*heroSunlightSweep\s+10\.5s\s+ease-in-out\s+infinite/, "Hero sunlight beam must animate smoothly across 8-12s");
    assert.match(html, /@keyframes\s+heroSunlightSweep/, "Must define CSS keyframe heroSunlightSweep");
    assert.match(html, /\.home-hero::before[\s\S]*rgba\(16,\s*185,\s*129,\s*0\.25\)/, "Hero tractor area must retain subtle emerald ambient glow");
    assert.match(html, /\.home-hero::after[\s\S]*pointer-events:\s*none/, "Moving light layer must not block pointer clicks");
    assert.match(html, /prefers-reduced-motion:\s*reduce[\s\S]*\.home-hero::after[\s\S]*animation:\s*none\s*!important/, "Must disable moving light effect for reduced motion preference");
    assert.match(html, /\.home-nav\s+a::after[\s\S]*#FFD768[\s\S]*#EAB308/, "Navbar links must include smooth gold underline on hover");
    assert.match(html, /\.home-nav\s+a\.active[\s\S]*box-shadow:[^;]*rgba\(16,\s*185,\s*129/, "Active nav links must display subtle emerald glow");
    assert.match(html, /\.home-register\s*\{[\s\S]*box-shadow:[^;]*rgba\(234,\s*179,\s*8/, "Register button must include soft golden outer glow");
    assert.match(html, /\.home-btn-primary\s*\{[\s\S]*box-shadow:[^;]*rgba\(234,\s*179,\s*8/, "Explore primary gold button must include soft golden outer glow");
    assert.match(html, /id="home-title"/, "Must contain home title element with id='home-title'");
    assert.match(html, /data-i18n="home\.titleMain"/, "Must bind titleMain translation key");
    assert.match(html, /data-i18n="home\.titleHighlight"/, "Must bind titleHighlight translation key");
    assert.match(html, /data-i18n="home\.tagline"/, "Must bind tagline translation key");
    assert.match(html, /data-i18n="home\.heroCtaBrowse"/, "Must render Explore Available Machinery CTA");
    assert.match(html, /data-i18n="home\.heroCtaOwner"/, "Must render List Your Machinery CTA");

    // 3. Verify legacy hero overlays/cards are removed while lower cards keep 3D tilt
    assert.doesNotMatch(html, /id="heroShowcaseCard"/, "Legacy right-side tractor showcase card must be removed");
    assert.doesNotMatch(html, /home-hero-trust-bar/, "Legacy hero bottom trust bar must be removed");
    assert.doesNotMatch(html, /LIVE IN SULLIA/, "Legacy LIVE IN SULLIA badge must be removed");
    assert.doesNotMatch(html, /GPS Road Navigation/, "Legacy GPS Road Navigation badge must be removed");
    assert.match(html, /data-3d-tilt/, "Must preserve 3D tilt attribute on interactive section cards");

    // 4. Scroll-Triggered Impact Metrics
    assert.match(html, /class="counter-val"/, "Must contain scroll-triggered metric counter elements");
    assert.match(html, /data-count="150"/, "Must feature 150+ registered machinery counter");
    assert.match(html, /data-count="25"/, "Must feature 25 km service radius counter");

    // 5. Fleet & Feature Grids
    assert.match(html, /home-fleet-grid/, "Must contain 3D fleet grid");
    assert.doesNotMatch(html, /fleet-card-link|Rent Now/, "Homepage machinery cards must not include Rent Now links");
    assert.match(html, /\.home-fleet-card:hover\s*\{[\s\S]*border-color:\s*rgba\(16,\s*185,\s*129,\s*0\.58\)[\s\S]*box-shadow:[^;]*rgba\(16,\s*185,\s*129/, "Machinery cards must show glowing green border and subtle emerald hover glow");
    assert.match(html, /home-features-grid/, "Must contain 3D features grid");
    assert.match(html, /\.home-feat-card:hover\s*\{[\s\S]*box-shadow:[^;]*rgba\(16,\s*185,\s*129/, "Feature cards must show gentle green glow on hover");

    // 6. Dual-Path Interactive Workflow & Bottom CTA Section
    assert.match(html, /id="tabHowFarmers"/, "Must have tab for farmers");
    assert.match(html, /id="tabHowOwners"/, "Must have tab for machinery owners");
    assert.match(html, /id="howViewFarmers"/, "Must have view container for farmer steps");
    assert.match(html, /id="howViewOwners"/, "Must have view container for owner steps");
    assert.match(html, /\.home-cta-actions\s*\{[\s\S]*justify-content:\s*center/, "Bottom CTA button container must center Register button horizontally");
    const ctaSectionMatch = html.match(/<section class="home-section home-cta-section"[\s\S]*?<\/section>/);
    assert.ok(ctaSectionMatch, "Bottom CTA section must exist");
    assert.match(ctaSectionMatch[0], /id="ctaHeading"/, "Bottom CTA section must keep heading");
    assert.match(ctaSectionMatch[0], /class="home-button home-btn-primary"\s+href="register\.html"/, "Bottom CTA section must keep gold Register button");
    assert.doesNotMatch(ctaSectionMatch[0], /home-btn-secondary|heroCtaBrowse|Explore Available Machinery|Browse Available Fleet/, "Bottom CTA section must not contain Explore Available Machinery button");

    // 7. Unified Footer Links
    assert.match(html, /terms-and-conditions\.html/, "Footer must link to terms");
    assert.match(html, /privacy-policy\.html/, "Footer must link to privacy policy");
    assert.match(html, /contact\.html/, "Footer must link to contact");
    assert.match(html, /aboutus\.html/, "Footer must link to about us");
    assert.match(html, /2026 AgriMachConnect/, "Footer must display copyright");
    assert.match(html, /Rent \| Farm \| Grow Together\./, "Footer must display official tagline");

    // 8. Script Inclusions
    assert.match(html, /three\.min\.js/, "Must include Three.js WebGL engine");
    assert.match(html, /src="translations\.js"/, "Must load translations.js");
    assert.match(html, /src="i18n\.js"/, "Must load i18n.js");
    assert.match(html, /src="index-3d\.js"/, "Must load index-3d.js");
});

test("index-3d.js contains WebGL 3D terrain, particle canopy, tilt physics, and resilient fallback", () => {
    const scriptPath = path.join(frontendDir, "index-3d.js");
    assert.ok(fs.existsSync(scriptPath), "index-3d.js must exist");
    const js = fs.readFileSync(scriptPath, "utf8");

    // Three.js Engine Elements
    assert.match(js, /THREE\.WebGLRenderer/, "Must instantiate WebGLRenderer with high performance profile");
    assert.match(js, /THREE\.PerspectiveCamera/, "Must set up PerspectiveCamera");
    assert.match(js, /THREE\.Scene/, "Must create Three.js scene");
    assert.match(js, /THREE\.PlaneGeometry/, "Must generate 3D topographical terrain geometry");
    assert.match(js, /THREE\.Points/, "Must generate floating 3D particle canopy");

    // Fallback & Interaction
    assert.match(js, /init2DParticleFallback/, "Must provide 2D canvas fallback if WebGL is unavailable");
    assert.match(js, /init3DTiltCards/, "Must implement 3D card tilt physics with perspective");
    assert.match(js, /initMachinerySwitcher/, "Must implement interactive machinery switcher with 3D flip");
    assert.match(js, /initHowItWorksTabs/, "Must implement dual-path workflow tab switcher");
    assert.match(js, /initScrollCounters/, "Must implement scroll-triggered metric counters");
});

test("translations.js contains enriched home keys across en, kn, and hi", () => {
    global.window = {};
    require("vm").runInThisContext(fs.readFileSync(path.join(frontendDir, "translations.js"), "utf8"));
    const tr = global.window.AgriMachTranslations;

    ["en", "kn", "hi"].forEach(lang => {
        assert.ok(tr[lang], `translations for ${lang} must exist`);
        assert.ok(tr[lang].home, `translations for ${lang}.home must exist`);
        
        const requiredKeys = [
            "eyebrow", "titleMain", "titleHighlight", "tagline", "footerCopy", "sharedEquip",
            "heroCtaBrowse", "heroCtaOwner", "heroPillCancel", "heroPillRadius", "heroPillFee",
            "stat1Label", "stat2Label", "stat3Label", "stat4Label",
            "fleetEyebrow", "fleetTitle", "fleetSubtitle",
            "featuresEyebrow", "featuresTitle", "featuresSubtitle",
            "feat1Title", "feat1Desc", "feat2Title", "feat2Desc", "feat3Title", "feat3Desc", "feat4Title", "feat4Desc",
            "howEyebrow", "howTitle", "howSubtitle", "tabFarmers", "tabOwners",
            "ctaEyebrow", "ctaTitle", "ctaSubtitle"
        ];

        requiredKeys.forEach(k => {
            assert.ok(tr[lang].home[k], `Missing translation key: ${lang}.home.${k}`);
            assert.ok(tr[lang].home[k].trim().length > 0, `Translation key ${lang}.home.${k} should not be empty`);
        });
    });
});

