const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const repoRoot = path.resolve(__dirname, '../..');
const frontendDir = path.join(repoRoot, 'frontend');

test('aboutus.html exists and contains world-class high-level architecture', () => {
    const aboutPath = path.join(frontendDir, 'aboutus.html');
    assert.ok(fs.existsSync(aboutPath), 'aboutus.html should exist');
    const html = fs.readFileSync(aboutPath, 'utf8');

    // Branding and header
    assert.match(html, /images\/agrimachconnect-logo-dark\.png/, 'Header must feature the official logo');
    assert.match(html, /class="ab-brand-tagline"/, 'Header must feature the brand tagline');
    assert.match(html, /id="langSelectorMount"/, 'Header must mount the multilingual language selector');
    const navMatch = html.match(/<nav class="ab-nav-links"[\s\S]*?<\/nav>/);
    assert.ok(navMatch, 'Header must contain ab-nav-links navbar');
    assert.match(navMatch[0], /href="index\.html"/, 'Header must link to home');
    assert.match(navMatch[0], /href="aboutus\.html"/, 'Header must link to about us');
    assert.match(navMatch[0], /href="terms-and-conditions\.html"/, 'Header must link to terms and conditions');
    assert.match(navMatch[0], /href="contact\.html"/, 'Header must link to contact us');
    assert.match(navMatch[0], /href="login\.html"/, 'Header must contain login button');
    assert.doesNotMatch(navMatch[0], /farmer-dashboard\.html|nav\.availableMachinery|Available Machinery|Machinery/, 'About Us navbar must not contain Available Machinery link');

    // Hero section
    assert.match(html, /ab-hero/, 'Must contain hero section');
    const heroActionsMatch = html.match(/<div class="ab-hero-actions">[\s\S]*?<\/div>/);
    assert.ok(heroActionsMatch, 'Hero must contain action button container');
    assert.match(heroActionsMatch[0], /href="#our-story"[\s\S]*data-i18n="about\.discoverMission"/, 'Hero must retain Discover our mission button');
    assert.doesNotMatch(heroActionsMatch[0], /ab-hero-btn-secondary|farmer-dashboard\.html|nav\.availableMachinery|Browse Machinery|Available Machinery/, 'About Us hero must not contain Available Machinery button');
    assert.match(html, /data-i18n="about\.titleMain"/, 'Must translate hero title');
    assert.match(html, /data-i18n="about\.stat1Num"/, 'Must display live metrics (25 km)');
    assert.match(html, /data-i18n="about\.stat2Num"/, 'Must display commission stat (₹0)');

    // Story and Pillars
    assert.match(html, /id="our-story"/, 'Must contain Our Story anchor');
    assert.match(html, /data-i18n="about\.storyHeading"/, 'Must display story heading');
    assert.match(html, /data-i18n="about\.whatIsTitle"/, 'Must display pillar 1');
    assert.match(html, /data-i18n="about\.missionTitle"/, 'Must display pillar 2');
    assert.match(html, /data-i18n="about\.communityTitle"/, 'Must display pillar 3');

    // Technology showcase
    assert.match(html, /data-i18n="about\.techHeading"/, 'Must display tech heading');
    assert.match(html, /data-i18n="about\.tech1Title"/, 'Must showcase geospatial routing');
    assert.match(html, /data-i18n="about\.tech2Title"/, 'Must showcase privacy guard');
    assert.match(html, /data-i18n="about\.tech3Title"/, 'Must showcase permanent role integrity');
    assert.match(html, /data-i18n="about\.tech4Title"/, 'Must showcase in-app messaging');

    // Fleet strip
    assert.match(html, /ab-fleet-grid/, 'Must feature fleet showcase grid');
    assert.match(html, /Mahindra%20Tractor%20in%20Sunny%20Fields\.png/, 'Must feature authentic tractor imagery');

    // 3-Step Lifecycle
    assert.match(html, /data-i18n="about\.step1Title"/, 'Must feature Step 1');
    assert.match(html, /data-i18n="about\.step2Title"/, 'Must feature Step 2');
    assert.match(html, /data-i18n="about\.step3Title"/, 'Must feature Step 3');

    // FAQ Accordion
    assert.match(html, /<details class="ab-faq-item"/, 'Must contain interactive FAQ accordion items');
    assert.match(html, /data-i18n="about\.faq1Q"/, 'Must feature payment FAQ');
    assert.match(html, /data-i18n="about\.faq2Q"/, 'Must feature radius FAQ');
    assert.match(html, /data-i18n="about\.faq3Q"/, 'Must feature cancellation window FAQ');
    assert.match(html, /data-i18n="about\.faq4Q"/, 'Must feature privacy guard FAQ');

    // Dual CTA cards
    assert.match(html, /data-i18n="about\.ctaHeading"/, 'Must feature CTA section heading');
    assert.match(html, /data-i18n="about\.ctaFarmerBtn"/, 'Must feature Farmer CTA button');
    assert.match(html, /data-i18n="about\.ctaOwnerBtn"/, 'Must feature Owner CTA button');

    // Unified Footer
    assert.match(html, /terms-and-conditions\.html/, 'Footer must link to terms-and-conditions.html');
    assert.match(html, /privacy-policy\.html/, 'Footer must link to privacy-policy.html');
    assert.match(html, /contact\.html/, 'Footer must link to contact.html');
    assert.match(html, /aboutus\.html/, 'Footer must link to aboutus.html');
});

test('translations.js contains 100% complete dictionaries for aboutus across en, kn, and hi', () => {
    global.window = {};
    require('vm').runInThisContext(fs.readFileSync(path.join(frontendDir, 'translations.js'), 'utf8'));
    const translations = global.window.AgriMachTranslations;

    ['en', 'kn', 'hi'].forEach(lang => {
        assert.ok(translations[lang], `translations for ${lang} should exist`);
        assert.ok(translations[lang].about, `translations for ${lang}.about should exist`);
        const keys = Object.keys(translations[lang].about);
        assert.ok(keys.length >= 65, `${lang}.about should contain at least 65 keys (found ${keys.length})`);

        // Check essential keys
        const requiredKeys = [
            'eyebrow', 'titleMain', 'titleSub', 'description', 'discoverMission',
            'stat1Num', 'stat1Label', 'stat2Num', 'stat2Label', 'stat3Num', 'stat3Label', 'stat4Num', 'stat4Label',
            'storyEyebrow', 'storyHeading',
            'whatIsTitle', 'whatIsDesc', 'missionTitle', 'missionDesc', 'communityTitle', 'communityDesc',
            'techEyebrow', 'techHeading', 'techSub',
            'tech1Title', 'tech1Desc', 'tech2Title', 'tech2Desc',
            'tech3Title', 'tech3Desc', 'tech4Title', 'tech4Desc',
            'stepsEyebrow', 'stepsHeading',
            'step1Title', 'step1Desc', 'step2Title', 'step2Desc', 'step3Title', 'step3Desc',
            'faqEyebrow', 'faqHeading',
            'faq1Q', 'faq1A', 'faq2Q', 'faq2A', 'faq3Q', 'faq3A', 'faq4Q', 'faq4A',
            'ctaHeading', 'ctaSubtitle', 'ctaFarmerBtn', 'ctaOwnerBtn'
        ];

        requiredKeys.forEach(k => {
            assert.ok(translations[lang].about[k], `Missing required key ${lang}.about.${k}`);
            assert.ok(translations[lang].about[k].trim().length > 0, `Key ${lang}.about.${k} should not be empty`);
        });
    });
});
