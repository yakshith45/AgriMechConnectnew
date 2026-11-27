/**
 * AgriMachConnect - Centralized Multilingual Internationalization Engine (i18n)
 * Powers dynamic real-time language switching across English, Kannada, and Hindi.
 */

(function () {
    "use strict";

    const STORAGE_KEY = "agrimach_lang";
    const SUPPORTED_LANGS = ["en", "kn", "hi"];
    const LANG_LABELS = {
        en: { display: "English", native: "English", flag: "🇬🇧", name: "English" },
        kn: { display: "ಕನ್ನಡ", native: "ಕನ್ನಡ", flag: "ಕನ್ನಡ", name: "Kannada" },
        hi: { display: "हिन्दी", native: "हिन्दी", flag: "हिन्दी", name: "Hindi" }
    };

    let currentLang = "en";

    /**
     * Dynamically ensure Noto Sans Kannada font stylesheet is loaded
     */
    function ensureHindiFontLoaded() {
        if (typeof document === "undefined" || !document.head) return;
        if (!document.querySelector("link[data-font='noto-sans-devanagari']")) {
            const link = document.createElement("link");
            link.rel = "stylesheet";
            link.dataset.font = "noto-sans-devanagari";
            link.href = "https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@400;500;600;700;800&display=swap";
            document.head.appendChild(link);
        }
    }

    function ensureKannadaFontLoaded() {
        if (typeof document === "undefined" || !document.head) return;
        if (!document.querySelector("link[data-font='noto-sans-kannada']")) {
            const link = document.createElement("link");
            link.rel = "stylesheet";
            link.dataset.font = "noto-sans-kannada";
            link.href = "https://fonts.googleapis.com/css2?family=Noto+Sans+Kannada:wght@400;500;600;700;800&display=swap";
            document.head.appendChild(link);
        }
    }

    /**
     * Synchronize DOM attributes and classes across html and body for robust font rendering
     */
    function syncLanguageDom(lang) {
        if (typeof document === "undefined") return;
        const html = document.documentElement;
        if (html) {
            html.lang = lang;
            html.setAttribute("data-lang", lang);
            SUPPORTED_LANGS.forEach(l => {
                if (html.classList) html.classList.toggle(`lang-${l}`, l === lang);
            });
        }
        const body = document.body;
        if (body) {
            body.setAttribute("data-lang", lang);
            SUPPORTED_LANGS.forEach(l => {
                if (body.classList) body.classList.toggle(`lang-${l}`, l === lang);
            });
        }
        if (lang === "kn") {
            ensureKannadaFontLoaded();
        } else if (lang === "hi") {
            ensureHindiFontLoaded();
        }
    }

    // Initialize language from URL query parameter, localStorage, or default to 'en'
    function initLanguage() {
        try {
            const urlLang = new URLSearchParams(window.location.search).get("lang");
            const saved = (urlLang && SUPPORTED_LANGS.includes(urlLang)) ? urlLang : localStorage.getItem(STORAGE_KEY);
            if (saved && SUPPORTED_LANGS.includes(saved)) {
                currentLang = saved;
                try { localStorage.setItem(STORAGE_KEY, saved); } catch (_) {}
            } else {
                currentLang = "en";
            }
        } catch {
            currentLang = "en";
        }
        syncLanguageDom(currentLang);
    }

    initLanguage();

    /**
     * Get the active language code ('en', 'kn', 'hi')
     */
    function getLanguage() {
        return currentLang;
    }

    /**
     * Set active language and re-translate interface
     */
    function setLanguage(lang) {
        if (!SUPPORTED_LANGS.includes(lang)) return;
        currentLang = lang;
        try {
            localStorage.setItem(STORAGE_KEY, lang);
        } catch (e) {
            console.warn("Could not save language to localStorage:", e);
        }

        syncLanguageDom(lang);
        updateSelectorDisplays();
        translatePage(document);

        // Notify all components of the language change
        window.dispatchEvent(new CustomEvent("languageChanged", {
            detail: { language: lang }
        }));
    }

    /**
     * Translate key or phrase into the current language
     */
    function t(key, fallback = "", params = {}) {
        if (!key || key === "status." || key === "categories." || key === "units.") return fallback || "";

        const dict = window.AgriMachTranslations?.[currentLang] || {};
        const enDict = window.AgriMachTranslations?.en || {};

        // 1. Try dot-notation path in current language
        let value = getNestedValue(dict, key);

        // 2. Fall back to English dictionary if not found in current language
        if (value === undefined && currentLang !== "en") {
            console.warn(`[i18n] Missing translation key "${key}" for language "${currentLang}"`);
            value = getNestedValue(enDict, key);
        }

        // 3. Fall back to phrase map lookup
        if (value === undefined) {
            value = translatePhrase(key);
        }

        // 4. Fall back to fallback or key itself
        if (value === undefined || value === "") {
            value = fallback !== "" ? fallback : key;
        }

        // Replace any parameter placeholders: {param}
        if (params && typeof params === "object") {
            for (const [pKey, pVal] of Object.entries(params)) {
                value = String(value).replace(new RegExp(`\\{${pKey}\\}`, "g"), pVal);
            }
        }

        return value;
    }

    /**
     * Look up an exact English phrase in the current language's phrase map
     */
    function translatePhrase(phrase) {
        if (!phrase || typeof phrase !== "string") return phrase;
        if (currentLang === "en") return phrase;

        const phraseMap = window.AgriMachPhraseMaps?.[currentLang];
        if (!phraseMap) return phrase;

        const trimmed = phrase.trim();
        if (phraseMap.has(trimmed)) {
            return phraseMap.get(trimmed);
        }
        const lower = trimmed.toLowerCase();
        if (phraseMap.has(lower)) {
            return phraseMap.get(lower);
        }

        return phrase;
    }

    function getNestedValue(obj, path) {
        if (!obj || typeof obj !== "object") return undefined;
        const keys = String(path).split(".");
        let current = obj;
        for (const k of keys) {
            if (current && typeof current === "object" && k in current) {
                current = current[k];
            } else {
                return undefined;
            }
        }
        return typeof current === "string" ? current : undefined;
    }

    /**
     * Translate all annotated DOM elements inside root
     */
    function translatePage(root = document) {
        if (!root || !root.querySelectorAll) return;

        // 1. Text elements [data-i18n]
        const textElements = root.querySelectorAll("[data-i18n]");
        textElements.forEach(el => {
            const key = el.getAttribute("data-i18n");
            if (!key) return;

            // Preserve icon or child structure if element has svg child
            const svgChild = el.querySelector("svg");
            const iconSpan = el.querySelector(".nav-icon, .market-btn-icon, .home-nav-icon, .home-button-icon, .owner-nav-icon, .detail-icon, .cat-tag-icon");
            const badgeSpan = el.querySelector(".nav-count-badge, .owner-nav-count, .total-unread-badge, .filter-count-badge");

            const translated = t(key, el.textContent.trim());

            if (svgChild || iconSpan || badgeSpan) {
                // If element has a dedicated <span> for text, update only that span
                const textSpan = el.querySelector("span:not(.nav-count-badge):not(.owner-nav-count):not(.total-unread-badge):not(.cat-tag-icon)");
                if (textSpan) {
                    textSpan.textContent = translated;
                } else {
                    // Update only text nodes without removing icons
                    replaceFirstTextNode(el, translated);
                }
            } else {
                el.textContent = translated;
            }
        });

        // 2. Placeholders [data-i18n-placeholder]
        const placeholderElements = root.querySelectorAll("[data-i18n-placeholder]");
        placeholderElements.forEach(el => {
            const key = el.getAttribute("data-i18n-placeholder");
            if (key) {
                el.placeholder = t(key, el.placeholder);
            }
        });

        // 3. Titles [data-i18n-title]
        const titleElements = root.querySelectorAll("[data-i18n-title]");
        titleElements.forEach(el => {
            const key = el.getAttribute("data-i18n-title");
            if (key) {
                el.title = t(key, el.title);
            }
        });

        // 4. Aria Labels [data-i18n-aria]
        const ariaElements = root.querySelectorAll("[data-i18n-aria]");
        ariaElements.forEach(el => {
            const key = el.getAttribute("data-i18n-aria");
            if (key) {
                el.setAttribute("aria-label", t(key, el.getAttribute("aria-label")));
            }
        });

        // 5. Value attributes (e.g. submit buttons) [data-i18n-value]
        const valueElements = root.querySelectorAll("[data-i18n-value]");
        valueElements.forEach(el => {
            const key = el.getAttribute("data-i18n-value");
            if (key) {
                el.value = t(key, el.value);
            }
        });

        // 6. Automatic phrase translation for plain UI elements without data-i18n
        if (currentLang !== "en" || root.querySelector("[data-i18n-orig]")) {
            const candidateElements = root.querySelectorAll("p, h1, h2, h3, h4, h5, h6, span, label, button, a, option, strong, small");
            candidateElements.forEach(el => {
                if (el.hasAttribute("data-i18n") || el.hasAttribute("data-no-i18n")) return;
                if (el.closest(".user-content, .message-bubble, .booking-id, .machinery-name-raw, input, textarea")) return;
                if (el.children.length > 0) return;

                const orig = el.getAttribute("data-i18n-orig");
                const currentText = (orig || el.textContent || "").trim();
                if (!currentText || currentText.length < 2) return;

                if (currentLang === "en") {
                    if (orig) {
                        el.textContent = orig;
                        el.removeAttribute("data-i18n-orig");
                    }
                } else {
                    const phraseMap = window.AgriMachPhraseMaps?.[currentLang];
                    if (phraseMap) {
                        const translated = phraseMap.get(currentText) || phraseMap.get(currentText.toLowerCase());
                        if (translated && translated !== currentText) {
                            if (!orig) el.setAttribute("data-i18n-orig", currentText);
                            el.textContent = translated;
                        }
                    }
                }
            });
        }
    }

    function replaceFirstTextNode(el, newText) {
        for (let i = 0; i < el.childNodes.length; i++) {
            const node = el.childNodes[i];
            if (node.nodeType === Node.TEXT_NODE && node.nodeValue.trim() !== "") {
                node.nodeValue = ` ${newText.trim()} `;
                return;
            }
        }
        // If no text node found, append one
        el.appendChild(document.createTextNode(newText));
    }

    /**
     * Create Language Selector component element
     */
    function createLanguageSelector(isLight = false) {
        const wrap = document.createElement("div");
        wrap.className = `lang-selector-wrap ${isLight ? "lang-light" : ""}`.trim();
        wrap.id = `langSelector_${Math.random().toString(36).substr(2, 6)}`;

        const activeDisplay = LANG_LABELS[currentLang]?.display || "English";

        wrap.innerHTML = `
            <button type="button" class="lang-selector-btn" aria-haspopup="true" aria-expanded="false" title="Language Selector / ಭಾಷೆ ಆಯ್ಕೆ / भाषा चयन">
                <span class="lang-globe-icon" aria-hidden="true"><svg class="amc-nav-icon amc-lang-icon" data-lucide="languages" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/></svg></span>
                <span class="lang-current-label">${activeDisplay}</span>
                <span class="lang-dropdown-arrow" aria-hidden="true">▼</span>
            </button>
            <div class="lang-dropdown-menu" role="menu" aria-label="Select Language">
                <button type="button" class="lang-option ${currentLang === "en" ? "is-active" : ""}" data-lang="en" role="menuitem">
                    <span class="lang-option-content">
                        <span class="lang-opt-flag lang-text-badge" aria-hidden="true">EN</span><span class="lang-opt-name">English</span>
                    </span>
                    <span class="lang-check" aria-hidden="true">✓</span>
                </button>
                <button type="button" class="lang-option ${currentLang === "kn" ? "is-active" : ""}" data-lang="kn" role="menuitem">
                    <span class="lang-option-content">
                        <span class="lang-opt-flag lang-text-badge" aria-hidden="true">ಕ</span><span class="lang-opt-name">ಕನ್ನಡ</span>
                    </span>
                    <span class="lang-check" aria-hidden="true">✓</span>
                </button>
                <button type="button" class="lang-option ${currentLang === "hi" ? "is-active" : ""}" data-lang="hi" role="menuitem">
                    <span class="lang-option-content">
                        <span class="lang-opt-flag lang-text-badge" aria-hidden="true">हि</span><span class="lang-opt-name">हिन्दी</span>
                    </span>
                    <span class="lang-check" aria-hidden="true">✓</span>
                </button>
            </div>
        `;

        const btn = wrap.querySelector(".lang-selector-btn");
        const menu = wrap.querySelector(".lang-dropdown-menu");
        const options = wrap.querySelectorAll(".lang-option");

        // Toggle dropdown
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const isOpen = wrap.classList.toggle("is-open");
            btn.setAttribute("aria-expanded", String(isOpen));
        });

        // Option click handlers
        options.forEach(opt => {
            opt.addEventListener("click", (e) => {
                e.stopPropagation();
                const selectedLang = opt.dataset.lang;
                wrap.classList.remove("is-open");
                btn.setAttribute("aria-expanded", "false");
                setLanguage(selectedLang);
            });
        });

        // Close on click outside
        document.addEventListener("click", (e) => {
            if (!wrap.contains(e.target)) {
                wrap.classList.remove("is-open");
                btn.setAttribute("aria-expanded", "false");
            }
        });

        // Close on Escape key
        wrap.addEventListener("keydown", (e) => {
            if (e.key === "Escape") {
                wrap.classList.remove("is-open");
                btn.setAttribute("aria-expanded", "false");
                btn.focus();
            }
        });

        return wrap;
    }

    /**
     * Update label and active checkmark across all rendered selectors
     */
    function updateSelectorDisplays() {
        const wraps = document.querySelectorAll(".lang-selector-wrap");
        const activeDisplay = LANG_LABELS[currentLang]?.display || "English";

        wraps.forEach(wrap => {
            const label = wrap.querySelector(".lang-current-label");
            if (label) label.textContent = activeDisplay;

            const options = wrap.querySelectorAll(".lang-option");
            options.forEach(opt => {
                const isActive = opt.dataset.lang === currentLang;
                opt.classList.toggle("is-active", isActive);
                opt.setAttribute("aria-selected", String(isActive));
            });
        });
    }

    /**
     * Auto-mount the language selector in standard page headers
     */
    function autoMountLanguageSelector() {
        // If an explicit mount point exists on the page
        const mountPoint = document.getElementById("langSelectorMount");
        if (mountPoint && !mountPoint.hasChildNodes()) {
            mountPoint.appendChild(createLanguageSelector());
            return;
        }

        // Check if selector is already mounted
        if (document.querySelector(".lang-selector-wrap")) return;

        // 1. My Bookings / Messenger Nav (#mainNavLinks)
        const bookingsNav = document.getElementById("mainNavLinks");
        if (bookingsNav) {
            const selector = createLanguageSelector();
            const anchor = bookingsNav.querySelector(".nav-user-dropdown-wrap, #currentUserChip, .nav-logout-btn, #logoutBtn");
            if (anchor) {
                bookingsNav.insertBefore(selector, anchor);
            } else {
                bookingsNav.appendChild(selector);
            }
            return;
        }

        // 2. Standard Nav Links (#mainNav .nav-links, .owner-header .nav-links, .landing-nav, .home-nav)
        const standardNav = document.querySelector("#mainNav .nav-links, .owner-header .nav-links, .landing-nav, .home-nav, header nav .flex, nav .flex, .landing-header nav");
        if (standardNav) {
            const selector = createLanguageSelector();
            const logoutLink = standardNav.querySelector("#logoutLink, .nav-logout-btn, #logoutBtn, .home-register, .btn-outline, .btn-accent, a[href*='register']");
            if (logoutLink) {
                standardNav.insertBefore(selector, logoutLink);
            } else {
                standardNav.appendChild(selector);
            }
            return;
        }

        // 3. Admin Topbar
        const adminTopbar = document.querySelector(".admin-topbar");
        if (adminTopbar) {
            const selector = createLanguageSelector();
            const userChip = adminTopbar.querySelector(".admin-user-chip");
            if (userChip) {
                adminTopbar.insertBefore(selector, userChip);
            } else {
                adminTopbar.appendChild(selector);
            }
            return;
        }

        // 4. Auth Pages (Login / Register / Admin Login / Select Role)
        const authCard = document.querySelector(".auth-card, .admin-login-card, .role-location-card, .form-container");
        if (authCard) {
            const selector = createLanguageSelector(true);
            selector.classList.add("auth-lang-corner");
            authCard.style.position = "relative";
            authCard.appendChild(selector);
            return;
        }
    }

    // Set up MutationObserver to automatically translate newly added dynamic content
    function setupDynamicObserver() {
        if (!window.MutationObserver) return;
        const observer = new MutationObserver((mutations) => {
            let needsTranslate = false;
            for (const mutation of mutations) {
                if (mutation.type === "childList" && mutation.addedNodes.length > 0) {
                    for (const node of mutation.addedNodes) {
                        if (node.nodeType === Node.ELEMENT_NODE) {
                            if (node.hasAttribute("data-i18n") || node.querySelector("[data-i18n], [data-i18n-placeholder]")) {
                                translatePage(node);
                            }
                        }
                    }
                }
            }
        });

        observer.observe(document.body || document.documentElement, {
            childList: true,
            subtree: true
        });
    }

    /**
     * Inspect a list of keys and return any that are missing or empty in the specified language
     */
    function checkMissingKeys(keys, lang = currentLang) {
        const dict = window.AgriMachTranslations?.[lang] || {};
        const missing = [];
        for (const k of keys) {
            const val = getNestedValue(dict, k);
            if (val === undefined || val === "") {
                missing.push(k);
            }
        }
        return missing;
    }

    // Public API
    window.AgriMachI18n = Object.freeze({
        getLanguage,
        setLanguage,
        t,
        translatePhrase,
        translatePage,
        createLanguageSelector,
        autoMountLanguageSelector,
        checkMissingKeys,
        SUPPORTED_LANGS,
        LANG_LABELS
    });

    // Boot on DOM ready
    function onReady() {
        syncLanguageDom(currentLang);
        autoMountLanguageSelector();
        translatePage(document);
        setupDynamicObserver();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", onReady);
    } else {
        onReady();
    }
})();
