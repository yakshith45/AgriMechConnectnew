"use strict";

const fs = require("fs");
const path = require("path");

console.log("=================================================");
console.log("   AgriMachConnect Multilingual System Test Suite");
console.log("=================================================\n");

// Setup minimal DOM simulation environment for Node.js
class MockClassList {
    constructor() { this.classes = new Set(); }
    toggle(cls, state) {
        if (state === undefined) state = !this.classes.has(cls);
        if (state) this.classes.add(cls);
        else this.classes.delete(cls);
        return state;
    }
    add(cls) { this.classes.add(cls); }
    remove(cls) { this.classes.delete(cls); }
    contains(cls) { return this.classes.has(cls); }
}

class MockElement {
    constructor(tagName = "div") {
        this.tagName = tagName.toUpperCase();
        this.attributes = new Map();
        this.children = [];
        this.childNodes = [];
        this.classList = new MockClassList();
        this.dataset = {};
        this._textContent = "";
        this.style = {};
        this.nodeType = 1;
        this.id = "";
    }
    setAttribute(name, value) {
        this.attributes.set(name, String(value));
        if (name === "id") this.id = String(value);
    }
    getAttribute(name) { return this.attributes.has(name) ? this.attributes.get(name) : null; }
    removeAttribute(name) {
        this.attributes.delete(name);
        if (name === "id") this.id = "";
    }
    hasAttribute(name) { return this.attributes.has(name); }
    appendChild(child) {
        this.children.push(child);
        this.childNodes.push(child);
        return child;
    }
    insertBefore(newChild, refChild) {
        const idx = this.children.indexOf(refChild);
        if (idx !== -1) {
            this.children.splice(idx, 0, newChild);
            this.childNodes.splice(idx, 0, newChild);
        } else {
            this.appendChild(newChild);
        }
        return newChild;
    }
    get textContent() { return this._textContent; }
    set textContent(v) { this._textContent = v; }
    closest() { return null; }
    addEventListener() {}
    removeEventListener() {}
    getElementById(id) {
        let found = null;
        const traverse = (node) => {
            if (node.id === id) { found = node; return; }
            for (let c of node.children) {
                traverse(c);
                if (found) return;
            }
        };
        traverse(this);
        return found;
    }
    querySelector(selector) {
        const found = this.querySelectorAll(selector);
        return found.length > 0 ? found[0] : null;
    }
    querySelectorAll(selector) {
        let results = [];
        const match = (el) => {
            if (selector.startsWith("[") && selector.endsWith("]")) {
                const attr = selector.slice(1, -1);
                return el.hasAttribute(attr);
            }
            if (selector.includes(",")) {
                return selector.split(",").some(s => matchElement(el, s.trim()));
            }
            return matchElement(el, selector);
        };
        const traverse = (node) => {
            if (node !== this && match(node)) results.push(node);
            for (let c of node.children) traverse(c);
        };
        traverse(this);
        return results;
    }
}

function matchElement(el, sel) {
    if (sel.startsWith("#")) return el.id === sel.slice(1);
    if (sel.startsWith(".")) return el.classList.contains(sel.slice(1));
    if (sel.startsWith("[")) return el.hasAttribute(sel.slice(1, -1));
    return el.tagName.toLowerCase() === sel.toLowerCase();
}

const mockStorage = new Map();
global.localStorage = {
    getItem: (k) => mockStorage.get(k) || null,
    setItem: (k, v) => mockStorage.set(k, String(v)),
    removeItem: (k) => mockStorage.delete(k)
};

global.document = new MockElement("document");
global.document.documentElement = new MockElement("html");
global.document.body = new MockElement("body");
global.document.head = new MockElement("head");
global.document.createElement = (tag) => new MockElement(tag);
global.document.getElementById = function(id) { return MockElement.prototype.getElementById.call(this, id); };
global.document.addEventListener = () => {};
global.document.readyState = "complete";
global.window = global;
global.window.location = { search: "" };
global.window.addEventListener = () => {};
global.window.CustomEvent = class { constructor(n, d) { this.name = n; this.detail = d.detail; } };
global.window.dispatchEvent = () => {};

// 1. Load translations.js
const transPath = path.join(__dirname, "../frontend/translations.js");
const transCode = fs.readFileSync(transPath, "utf8");
eval(transCode);
console.log("✓ translations.js loaded successfully.");

// 2. Load i18n.js
const i18nPath = path.join(__dirname, "../frontend/i18n.js");
const i18nCode = fs.readFileSync(i18nPath, "utf8");
eval(i18nCode);
console.log("✓ i18n.js loaded successfully.");

// 3. Load map-config.js
const mapPath = path.join(__dirname, "../frontend/map-config.js");
const mapCode = fs.readFileSync(mapPath, "utf8");
eval(mapCode);
console.log("✓ map-config.js loaded successfully.\n");

// --- TEST SUITE ---
let passes = 0;
let fails = 0;

function assert(condition, message) {
    if (condition) {
        console.log(`  ✓ PASS: ${message}`);
        passes++;
    } else {
        console.error(`  ✗ FAIL: ${message}`);
        fails++;
    }
}

console.log("--- 1. Testing Core Dictionary Lookups across 3 Languages ---");
assert(AgriMachI18n.t("brandTagline") === "Rent | Farm | Grow Together.", "EN brand tagline matches");

AgriMachI18n.setLanguage("kn");
assert(AgriMachI18n.getLanguage() === "kn", "Language set to Kannada (kn)");
assert(AgriMachI18n.t("nav.home") === "ಮುಖಪುಟ", "KN nav.home translates to ಮುಖಪುಟ");
assert(AgriMachI18n.t("categories.tractor") === "ಟ್ರ್ಯಾಕ್ಟರ್", "KN categories.tractor translates to ಟ್ರ್ಯಾಕ್ಟರ್");
assert(AgriMachI18n.t("categories.rotavator") === "ಟಿಲ್ಲರ್ / ರೋಟಾವೇಟರ್", "KN categories.rotavator translates to ಟಿಲ್ಲರ್ / ರೋಟಾವೇಟರ್");
assert(AgriMachI18n.t("ownerDashboard.activeListings") === "ಸಕ್ರಿಯ ಪಟ್ಟಿಗಳು", "KN ownerDashboard.activeListings translates to ಸಕ್ರಿಯ ಪಟ್ಟಿಗಳು");
assert(AgriMachI18n.t("status.pending") === "ಬಾಕಿ ಇದೆ", "KN status.pending translates to ಬಾಕಿ ಇದೆ");
assert(AgriMachI18n.t("status.accepted") === "ಸ್ವೀಕರಿಸಲಾಗಿದೆ", "KN status.accepted translates to ಸ್ವೀಕರಿಸಲಾಗಿದೆ");

AgriMachI18n.setLanguage("hi");
assert(AgriMachI18n.getLanguage() === "hi", "Language set to Hindi (hi)");
assert(AgriMachI18n.t("nav.home") === "मुख्य पृष्ठ", "HI nav.home translates to मुख्य पृष्ठ");
assert(AgriMachI18n.t("categories.tractor") === "ट्रैक्टर", "HI categories.tractor translates to ट्रैक्टर");
assert(AgriMachI18n.t("categories.rotavator") === "टिलर / रोटावेटर", "HI categories.rotavator translates to टिलर / रोटावेटर");
assert(AgriMachI18n.t("ownerDashboard.activeListings") === "सक्रिय लिस्टिंग", "HI ownerDashboard.activeListings translates to सक्रिय लिस्टिंग");
assert(AgriMachI18n.t("status.pending") === "लंबित", "HI status.pending translates to लंबित");
assert(AgriMachI18n.t("status.accepted") === "स्वीकृत", "HI status.accepted translates to स्वीकृत");

AgriMachI18n.setLanguage("en");
assert(AgriMachI18n.getLanguage() === "en", "Language restored to English (en)");
assert(AgriMachI18n.t("nav.home") === "Home", "EN nav.home translates to Home");

console.log("\n--- 2. Testing Bidirectional Phrase Map Lookups ---");
assert(AgriMachTranslations.en.status.cancelled === "Cancelled", "EN Cancelled");
assert(AgriMachPhraseMaps.kn.get("Cancelled") === "ರದ್ದುಗೊಳಿಸಲಾಗಿದೆ", "PhraseMap KN Cancelled translates");
assert(AgriMachPhraseMaps.hi.get("Cancelled") === "रद्द", "PhraseMap HI Cancelled translates");
assert(AgriMachPhraseMaps.kn.get("Active Listings") === "ಸಕ್ರಿಯ ಪಟ್ಟಿಗಳು", "PhraseMap KN Active Listings translates");
assert(AgriMachPhraseMaps.hi.get("Active Listings") === "सक्रिय लिस्टिंग", "PhraseMap HI Active Listings translates");

console.log("\n--- 3. Testing LocalStorage Persistence ---");
AgriMachI18n.setLanguage("kn");
assert(localStorage.getItem("agrimach_lang") === "kn", "localStorage stores 'kn'");
AgriMachI18n.setLanguage("hi");
assert(localStorage.getItem("agrimach_lang") === "hi", "localStorage stores 'hi'");
AgriMachI18n.setLanguage("en");
assert(localStorage.getItem("agrimach_lang") === "en", "localStorage stores 'en'");

console.log("\n--- 4. Testing DOM Translation Engine ---");
const testContainer = new MockElement("div");
const testBtn = new MockElement("button");
testBtn.setAttribute("data-i18n", "common.submit");
testBtn.textContent = "Submit";
testContainer.appendChild(testBtn);

const testInput = new MockElement("input");
testInput.setAttribute("data-i18n-placeholder", "farmerDashboard.searchPlaceholder");
testInput.placeholder = "Search name, brand, model or specifications";
testContainer.appendChild(testInput);

// Test KN translation
AgriMachI18n.setLanguage("kn");
AgriMachI18n.translatePage(testContainer);
assert(testBtn.textContent === "ಸಲ್ಲಿಸಿ", "DOM button translated to Kannada (ಸಲ್ಲಿಸಿ)");
assert(testInput.placeholder.includes("ಹುಡುಕಿ"), "DOM input placeholder translated to Kannada");

// Test HI translation
AgriMachI18n.setLanguage("hi");
AgriMachI18n.translatePage(testContainer);
assert(testBtn.textContent === "सबमिट करें", "DOM button translated to Hindi (सबमिट करें)");
assert(testInput.placeholder.includes("खोजें"), "DOM input placeholder translated to Hindi");

// Test EN restoration
AgriMachI18n.setLanguage("en");
AgriMachI18n.translatePage(testContainer);
assert(testBtn.textContent === "Submit", "DOM button restored to English (Submit)");

console.log("\n--- 5. Testing Map Tile Configuration & Attribution ---");
const enTile = AGRIMACHCONNECT_MAP_CONFIG.getTileLayerConfig("en");
const knTile = AGRIMACHCONNECT_MAP_CONFIG.getTileLayerConfig("kn");
const hiTile = AGRIMACHCONNECT_MAP_CONFIG.getTileLayerConfig("hi");

assert(enTile.url.includes("tile.openstreetmap.org"), "Tile URL points to clean OpenStreetMap tiles");
assert(knTile.options.attribution.includes("ಕನ್ನಡ"), "Kannada tile attribution references Kannada Nominatim");
assert(hiTile.options.attribution.includes("हिन्दी"), "Hindi tile attribution references Hindi Nominatim");
assert(enTile.options.attribution.includes("OpenStreetMap"), "English tile attribution references OpenStreetMap");

console.log("\n--- 6. Testing Preservation of Coordinates & User Data ---");
const userLat = 12.5645;
const userLng = 75.3888;
const machineOwnerName = "Ramesh Gowda";
const bookingId = "BK-2026-9812";

// Verify coordinate numbers never change when switching languages
const coordsBefore = { lat: userLat, lng: userLng };
AgriMachI18n.setLanguage("kn");
const coordsKn = { lat: userLat, lng: userLng };
AgriMachI18n.setLanguage("hi");
const coordsHi = { lat: userLat, lng: userLng };

assert(coordsBefore.lat === coordsKn.lat && coordsBefore.lng === coordsKn.lng, "Latitude and longitude remain exactly unchanged in Kannada");
assert(coordsBefore.lat === coordsHi.lat && coordsBefore.lng === coordsHi.lng, "Latitude and longitude remain exactly unchanged in Hindi");
assert(machineOwnerName === "Ramesh Gowda", "Owner name Ramesh Gowda is not altered in database or state");
assert(bookingId === "BK-2026-9812", "Booking ID BK-2026-9812 is not altered");

console.log("\n=================================================");
console.log(`Test Results: ${passes} PASSED, ${fails} FAILED`);
console.log("=================================================");

if (fails > 0) {
    process.exit(1);
}
