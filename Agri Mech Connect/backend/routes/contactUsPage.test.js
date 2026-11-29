const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const repoRoot = path.resolve(__dirname, '../..');
const frontendDir = path.join(repoRoot, 'frontend');

test('contact.html exists and contains high-level architecture matching brand standards', () => {
    const contactPath = path.join(frontendDir, 'contact.html');
    assert.ok(fs.existsSync(contactPath), 'contact.html should exist');
    const html = fs.readFileSync(contactPath, 'utf8');

    // Branding & Header
    assert.match(html, /images\/agrimachconnect-logo-dark\.png/, 'Header must feature the official logo');
    assert.match(html, /id="langSelectorMount"/, 'Header must mount the multilingual language selector');
    assert.match(html, /href="index\.html"/, 'Header must link to home');
    assert.match(html, /href="aboutus\.html"/, 'Header must link to about us');
    assert.match(html, /href="terms-and-conditions\.html"/, 'Header must link to terms and conditions');
    assert.match(html, /href="contact\.html"\s+class="ct-nav-link active"/, 'Contact nav link must be marked active');
    assert.match(html, /href="login\.html"/, 'Header must link to login');

    const headerMatch = html.match(/<header[\s\S]*?<\/header>/i);
    assert.ok(headerMatch, 'Contact page must contain top header');
    assert.doesNotMatch(headerMatch[0], /nav\.availableMachinery|farmer-dashboard\.html|Available Machinery|data-lucide="tractor"/i, 'Contact header must not render Available Machinery nav link');

    // Hero Section & Metrics
    assert.match(html, /ct-hero/, 'Must contain hero section');
    assert.match(html, /data-i18n="contact\.heroTitleMain"/, 'Must translate hero title');
    assert.match(html, /data-i18n="contact\.stat1Num"/, 'Must display response time stat (< 2 Hours)');
    assert.match(html, /data-i18n="contact\.stat2Num"/, 'Must display farm working days stat (6 Days)');
    assert.match(html, /data-i18n="contact\.stat3Num"/, 'Must display human support stat (100%)');
    assert.match(html, /data-i18n="contact\.stat4Num"/, 'Must display platform fee stat (₹0)');

    // Support Desks
    assert.match(html, /data-i18n="contact\.channel1Title"/, 'Must showcase Farmer Booking Desk');
    assert.match(html, /data-i18n="contact\.channel2Title"/, 'Must showcase Machinery Owner Desk');
    assert.match(html, /data-i18n="contact\.channel3Title"/, 'Must showcase Regional Verification Hub');

    // Direct Contact Channels
    assert.match(html, /sulliayakshith@gmail\.com/, 'Must display official support email');
    assert.match(html, /id="copyEmailBtn"/, 'Must provide one-click copy email button');
    assert.match(html, /Sullia Town, Dakshina Kannada, Karnataka 574239/, 'Must display regional center address');
    assert.match(html, /Monday – Saturday: 7:00 AM – 8:00 PM IST/, 'Must display farm operating schedule');

    // Interactive Form
    assert.match(html, /id="contactForm"/, 'Must contain contact form');
    assert.match(html, /id="contactRole"/, 'Must contain role input');
    assert.match(html, /data-role="farmer"/, 'Must have Farmer role tab');
    assert.match(html, /data-role="owner"/, 'Must have Owner role tab');
    assert.match(html, /data-role="general"/, 'Must have General Inquiry tab');
    assert.match(html, /id="contactCategory"/, 'Must have category dropdown');
    assert.match(html, /id="contactName"/, 'Must have name field');
    assert.match(html, /id="contactEmail"/, 'Must have email field');
    assert.match(html, /id="contactSubject"/, 'Must have subject field');
    assert.match(html, /id="contactMessage"/, 'Must have message textarea');
    assert.match(html, /id="contactFormFeedback"/, 'Must have accessible feedback status container');

    // Success Card and Resilient Button Action Suite
    assert.match(html, /id="copyToast"/, 'Must contain floating copy confirmation toast element');
    assert.match(html, /id="contactSuccessCard"/, 'Must contain success state card for immediate feedback');
    assert.match(html, /id="successTicketId"/, 'Must contain ticket reference element');
    assert.match(html, /id="successGmailBtn"/, 'Must provide direct Gmail compose action button');
    assert.match(html, /id="successMailtoBtn"/, 'Must provide direct default mail client action button');
    assert.match(html, /id="successCopyBtn"/, 'Must provide copy inquiry details action button');
    assert.match(html, /id="copyPhoneBtn"/, 'Must provide copy helpline phone button');
    assert.match(html, /class="ct-field-error"/, 'Must provide field-level error feedback containers');


    // FAQ Accordion
    assert.match(html, /<details class="ct-faq-item"/, 'Must contain interactive FAQ accordion items');
    assert.match(html, /data-i18n="contact\.faq1Q"/, 'Must feature urgent equipment FAQ');
    assert.match(html, /data-i18n="contact\.faq2Q"/, 'Must feature response time FAQ');
    assert.match(html, /data-i18n="contact\.faq3Q"/, 'Must feature dispute / booking issue FAQ');
    assert.match(html, /data-i18n="contact\.faq4Q"/, 'Must feature regional hub location FAQ');

    // Unified Footer
    assert.match(html, /terms-and-conditions\.html/, 'Footer must link to terms-and-conditions.html');
    assert.match(html, /privacy-policy\.html/, 'Footer must link to privacy-policy.html');
    assert.match(html, /contact\.html/, 'Footer must link to contact.html');
    assert.match(html, /aboutus\.html/, 'Footer must link to aboutus.html');

    // Scripts
    assert.match(html, /src="contact\.js"/, 'Must load contact.js');
    assert.match(html, /src="translations\.js"/, 'Must load translations.js');
    assert.match(html, /src="i18n\.js"/, 'Must load i18n.js');
});

test('translations.js contains complete contact dictionaries across en, kn, and hi', () => {
    global.window = {};
    require('vm').runInThisContext(fs.readFileSync(path.join(frontendDir, 'translations.js'), 'utf8'));
    const translations = global.window.AgriMachTranslations;

    ['en', 'kn', 'hi'].forEach(lang => {
        assert.ok(translations[lang], `translations for ${lang} should exist`);
        assert.ok(translations[lang].contact, `translations for ${lang}.contact should exist`);
        const keys = Object.keys(translations[lang].contact);
        assert.ok(keys.length >= 70, `${lang}.contact should contain at least 70 keys (found ${keys.length})`);

        // Check essential keys
        const requiredKeys = [
            'heroBadge', 'heroTitleMain', 'heroTitleHighlight', 'heroSubtitle',
            'stat1Num', 'stat1Label', 'stat2Num', 'stat2Label', 'stat3Num', 'stat3Label', 'stat4Num', 'stat4Label',
            'channelsEyebrow', 'channelsTitle', 'channelsSub',
            'channel1Title', 'channel1Desc', 'channel2Title', 'channel2Desc', 'channel3Title', 'channel3Desc',
            'directEmailTitle', 'directEmailDesc', 'copyEmail', 'copiedToast',
            'directPhoneTitle', 'directPhoneDesc', 'directPhoneVal',
            'directHubTitle', 'directHubDesc', 'directHoursTitle', 'directHoursVal', 'directHoursNote',
            'formEyebrow', 'formTitle', 'formSubtitle',
            'rolePrompt', 'roleFarmer', 'roleOwner', 'roleGeneral',
            'categoryLabel', 'catBooking', 'catListing', 'catCancel', 'catLocation', 'catOther',
            'nameLabel', 'emailLabel', 'subjectLabel', 'messageLabel', 'phoneFieldLabel',
            'submitBtn', 'gmailDraftNotice',
            'faqEyebrow', 'faqTitle', 'faq1Q', 'faq1A', 'faq2Q', 'faq2A', 'faq3Q', 'faq3A', 'faq4Q', 'faq4A'
        ];

        requiredKeys.forEach(k => {
            assert.ok(translations[lang].contact[k], `Missing required key ${lang}.contact.${k}`);
            assert.ok(translations[lang].contact[k].trim().length > 0, `Key ${lang}.contact.${k} should not be empty`);
        });
    });
});


test('contact.js contains resilient validation, clipboard copying, and API integration', () => {
    const jsPath = path.join(frontendDir, 'contact.js');
    assert.ok(fs.existsSync(jsPath), 'contact.js should exist');
    const js = fs.readFileSync(jsPath, 'utf8');

    assert.match(js, /copyToClipboard/, 'Must contain robust multi-tier clipboard helper');
    assert.match(js, /showToast/, 'Must contain toast feedback display helper');
    assert.match(js, /apiClient\.request\(['"]\/contact['"]/, 'Must integrate with centralized backend /contact endpoint');
    assert.match(js, /is-invalid/, 'Must dynamically toggle is-invalid class on fields');
    assert.match(js, /contactSuccessCard/, 'Must manage success state card visibility');
    assert.match(js, /sulliayakshith@gmail.com/, 'Must use official support email');
});
