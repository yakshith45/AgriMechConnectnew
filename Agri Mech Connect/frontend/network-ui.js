/* ==========================================================================
   AgriMachConnect — Shared Network Status, Skeleton & Image Optimization UI
   Handles:
     - Slow internet notice (non-blocking banner, Wi-Fi icon, Retry, no fake %)
     - Offline detection & notification banner + safe offline action locks
     - Automatic safe GET refresh when internet returns (deduplicated)
     - Reusable layout-matched skeleton loaders & stale cache labels
     - Image lazy loading, placeholder shimmer & broken-image fallback
   ========================================================================== */

(function () {
    "use strict";

    if (typeof window === "undefined" || typeof document === "undefined") return;
    if (window.AgriMachNetwork) return;

    const MAX_CONCURRENT_SLOW = 1;
    const refreshRegistry = new Map();
    const failedImageUrls = new Set();
    let activeSlowCount = 0;
    let offlineState = typeof navigator !== "undefined" && navigator.onLine === false;
    let reconnecting = false;
    let slowDismissed = false;
    let bannerHost = null;
    let onlineNoticeTimer = null;
    let showBackOnlineToast = false;
    let domReadyInitialized = false;

    const WIFI_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><circle cx="12" cy="19.5" r="1" fill="currentColor" stroke="none"/></svg>`;
    const WIFI_OFF_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><line x1="2" y1="2" x2="22" y2="22"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M2 8.82a15 15 0 0 1 4.17-2.65"/><path d="M10.66 5c4.01-.36 8.14.9 11.34 3.76"/><circle cx="12" cy="19.5" r="1" fill="currentColor" stroke="none"/></svg>`;
    const CHECK_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`;
    const CLOCK_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>`;

    function escapeHtml(text) {
        return String(text ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    function ensureBannerHost() {
        if (!bannerHost || !document.body.contains(bannerHost)) {
            bannerHost = document.getElementById("amcNetworkBannerHost");
            if (!bannerHost && document.body) {
                bannerHost = document.createElement("div");
                bannerHost.id = "amcNetworkBannerHost";
                bannerHost.className = "amc-network-banner-host";
                bannerHost.setAttribute("aria-live", "polite");
                document.body.appendChild(bannerHost);
            }
        }
        return bannerHost;
    }

    function updateOfflineActionLocks(isOffline) {
        if (!document.body) return;
        document.documentElement.classList.toggle("amc-is-offline", isOffline);
        const candidates = document.querySelectorAll(
            'button[type="submit"], [data-requires-network="true"], #bookMachineryBtn, #sendMessageBtn, #publishMachineryBtn'
        );
        candidates.forEach(el => {
            if (isOffline) {
                if (!el.disabled) {
                    el.dataset.amcOfflineDisabled = "1";
                    if (!el.dataset.amcOrigTitle && el.title) {
                        el.dataset.amcOrigTitle = el.title;
                    }
                    el.disabled = true;
                    el.setAttribute("aria-disabled", "true");
                    el.title = "Available when back online";
                }
            } else if (el.dataset.amcOfflineDisabled === "1") {
                delete el.dataset.amcOfflineDisabled;
                el.disabled = false;
                el.removeAttribute("aria-disabled");
                if (el.dataset.amcOrigTitle) {
                    el.title = el.dataset.amcOrigTitle;
                    delete el.dataset.amcOrigTitle;
                } else {
                    el.removeAttribute("title");
                }
            }
        });
    }

    function renderBanners() {
        const host = ensureBannerHost();
        if (!host) return;

        host.replaceChildren();

        if (offlineState) {
            const banner = document.createElement("div");
            banner.className = "amc-network-banner amc-network-banner--offline";
            banner.setAttribute("role", "alert");
            banner.innerHTML = `
                <div class="amc-network-lead">
                    <span class="amc-network-icon">${WIFI_OFF_SVG}</span>
                    <div class="amc-network-copy">
                        <p class="amc-network-title">You're currently offline.</p>
                        <p class="amc-network-sub">Please check your internet connection and try again.</p>
                    </div>
                </div>
                <div class="amc-network-actions">
                    <button type="button" class="amc-network-retry-btn" id="amcOfflineRetryBtn">Retry</button>
                </div>
            `;
            const retryBtn = banner.querySelector("#amcOfflineRetryBtn");
            retryBtn?.addEventListener("click", () => checkConnectionAndRetry(retryBtn));
            host.appendChild(banner);
        } else if (activeSlowCount > 0 && !slowDismissed) {
            const banner = document.createElement("div");
            banner.className = "amc-network-banner amc-network-banner--slow";
            banner.setAttribute("role", "status");
            banner.innerHTML = `
                <div class="amc-network-lead">
                    <span class="amc-network-icon">${WIFI_SVG}</span>
                    <div class="amc-network-copy">
                        <p class="amc-network-title">Your connection is a little slow. Loading may take longer.</p>
                        <div class="amc-slow-indeterminate" aria-hidden="true"></div>
                    </div>
                </div>
                <div class="amc-network-actions">
                    <button type="button" class="amc-network-retry-btn" id="amcSlowRetryBtn">Retry</button>
                    <button type="button" class="amc-network-dismiss-btn" id="amcSlowDismissBtn" aria-label="Dismiss slow connection notice">✕</button>
                </div>
            `;
            banner.querySelector("#amcSlowRetryBtn")?.addEventListener("click", () => {
                triggerRefresh();
            });
            banner.querySelector("#amcSlowDismissBtn")?.addEventListener("click", () => {
                slowDismissed = true;
                renderBanners();
            });
            host.appendChild(banner);
        } else if (showBackOnlineToast) {
            const banner = document.createElement("div");
            banner.className = "amc-network-banner amc-network-banner--online";
            banner.setAttribute("role", "status");
            banner.innerHTML = `
                <div class="amc-network-lead">
                    <span class="amc-network-icon">${CHECK_SVG}</span>
                    <div class="amc-network-copy">
                        <p class="amc-network-title">Connection restored.</p>
                        <p class="amc-network-sub">Refreshing latest AgriMachConnect data safely.</p>
                    </div>
                </div>
            `;
            host.appendChild(banner);
        }

        updateOfflineActionLocks(offlineState);
    }

    function markOffline() {
        const changed = !offlineState;
        offlineState = true;
        showBackOnlineToast = false;
        if (changed) {
            window.dispatchEvent(new CustomEvent("agrimach:offline"));
        }
        renderBanners();
    }

    function markOnline({ quiet = false } = {}) {
        const wasOffline = offlineState;
        offlineState = false;
        if (wasOffline) {
            if (!quiet) {
                showBackOnlineToast = true;
                window.clearTimeout(onlineNoticeTimer);
                onlineNoticeTimer = window.setTimeout(() => {
                    showBackOnlineToast = false;
                    renderBanners();
                }, 3200);
            }
            window.dispatchEvent(new CustomEvent("agrimach:online"));
        }
        renderBanners();
    }

    function trackSlowStart() {
        if (offlineState) return () => {};
        activeSlowCount += 1;
        if (activeSlowCount <= MAX_CONCURRENT_SLOW) {
            slowDismissed = false;
        }
        renderBanners();

        let ended = false;
        return function stopSlow() {
            if (ended) return;
            ended = true;
            activeSlowCount = Math.max(0, activeSlowCount - 1);
            if (activeSlowCount === 0) {
                slowDismissed = false;
            }
            renderBanners();
        };
    }

    async function probeConnectivity() {
        if (typeof navigator !== "undefined" && navigator.onLine === false) {
            return false;
        }
        const probeUrl = window.AgriMachApi?.healthUrl || window.location.href.split("#")[0];
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 4500);
        try {
            const response = await fetch(probeUrl, {
                method: window.AgriMachApi ? "GET" : "HEAD",
                cache: "no-store",
                signal: controller.signal
            });
            if (window.AgriMachApi) {
                if (!response.ok && response.status !== 503) {
                    return false;
                }
                const rawBody = await response.text().catch(() => "");
                let payload = null;
                try {
                    payload = rawBody ? JSON.parse(rawBody) : null;
                } catch {
                    payload = null;
                }
                return Boolean(payload && (payload.server === "running" || payload.status === "ok" || payload.status === "degraded"));
            }
            return response.ok || response.status < 500;
        } catch {
            return false;
        } finally {
            window.clearTimeout(timer);
        }
    }

    function registerRefresh(id, fn) {
        if (!id || typeof fn !== "function") return () => {};
        refreshRegistry.set(id, fn);
        return () => refreshRegistry.delete(id);
    }

    async function triggerRefresh() {
        if (reconnecting) return false;
        reconnecting = true;
        try {
            const reachable = await probeConnectivity();
            if (!reachable) {
                markOffline();
                return false;
            }
            markOnline({ quiet: false });
            const tasks = [];
            for (const [, fn] of refreshRegistry.entries()) {
                try {
                    tasks.push(Promise.resolve().then(() => fn()));
                } catch {
                    // Continue remaining refreshers
                }
            }
            if (tasks.length) {
                await Promise.allSettled(tasks);
            }
            return true;
        } finally {
            reconnecting = false;
        }
    }

    async function checkConnectionAndRetry(buttonEl) {
        if (buttonEl) {
            buttonEl.disabled = true;
            buttonEl.textContent = "Checking…";
        }
        try {
            await triggerRefresh();
        } finally {
            if (buttonEl && document.body.contains(buttonEl)) {
                buttonEl.disabled = false;
                buttonEl.textContent = "Retry";
            }
        }
    }

    function createSkeletonMarkup(variant = "machinery", count = 3) {
        const items = Math.max(1, Math.min(8, Number(count) || 3));
        if (variant === "stats") {
            return `<div class="amc-skeleton-stat-row" aria-hidden="true">${Array.from({ length: items }, () => `
                <div class="amc-skeleton-stat-card">
                    <div class="amc-skeleton-shimmer amc-skeleton-line w-60"></div>
                    <div class="amc-skeleton-shimmer amc-skeleton-stat-num"></div>
                    <div class="amc-skeleton-shimmer amc-skeleton-line w-40"></div>
                </div>
            `).join("")}</div>`;
        }
        if (variant === "conversations") {
            return `<div class="amc-skeleton-conv-list" aria-hidden="true">${Array.from({ length: items }, () => `
                <div class="amc-skeleton-conv-item">
                    <div class="amc-skeleton-shimmer amc-skeleton-avatar"></div>
                    <div class="amc-skeleton-conv-lines">
                        <div class="amc-skeleton-shimmer amc-skeleton-line w-75"></div>
                        <div class="amc-skeleton-shimmer amc-skeleton-line w-40"></div>
                    </div>
                </div>
            `).join("")}</div>`;
        }
        if (variant === "chat-bubbles") {
            return `<div class="amc-skeleton-bubbles" aria-hidden="true">
                <div class="amc-skeleton-shimmer amc-skeleton-bubble"></div>
                <div class="amc-skeleton-shimmer amc-skeleton-bubble is-sent"></div>
                <div class="amc-skeleton-shimmer amc-skeleton-bubble"></div>
                <div class="amc-skeleton-shimmer amc-skeleton-bubble is-sent"></div>
            </div>`;
        }
        if (variant === "table") {
            return `<div class="amc-skeleton-table" aria-hidden="true">
                <div class="amc-skeleton-shimmer amc-skeleton-line w-40"></div>
                ${Array.from({ length: items }, () => `<div class="amc-skeleton-shimmer amc-skeleton-table-row"></div>`).join("")}
            </div>`;
        }
        if (variant === "form") {
            return `<div class="amc-skeleton-form" aria-hidden="true">
                <div class="amc-skeleton-shimmer amc-skeleton-line w-60"></div>
                <div class="amc-skeleton-shimmer amc-skeleton-table-row"></div>
                <div class="amc-skeleton-shimmer amc-skeleton-table-row"></div>
            </div>`;
        }
        return `<div class="amc-skeleton-grid" aria-hidden="true">${Array.from({ length: items }, () => `
            <div class="amc-skeleton-card">
                <div class="amc-skeleton-shimmer amc-skeleton-media"></div>
                <div class="amc-skeleton-shimmer amc-skeleton-line w-90"></div>
                <div class="amc-skeleton-shimmer amc-skeleton-line w-60"></div>
                <div class="amc-skeleton-shimmer amc-skeleton-line w-40"></div>
            </div>
        `).join("")}</div>`;
    }

    function renderSkeleton(container, variant = "machinery", count = 3) {
        if (!container) return;
        container.setAttribute("aria-busy", "true");
        container.innerHTML = createSkeletonMarkup(variant, count);
    }

    function clearSkeleton(container) {
        if (!container) return;
        container.removeAttribute("aria-busy");
    }

    function formatCachedTime(timestamp) {
        if (!timestamp) return "recently";
        try {
            return new Intl.DateTimeFormat("en-IN", {
                dateStyle: "short",
                timeStyle: "short"
            }).format(new Date(timestamp));
        } catch {
            return "recently";
        }
    }

    function showStaleBadge(container, cachedAt, onRefresh) {
        if (!container) return null;
        clearStaleBadge(container);
        const pill = document.createElement("div");
        pill.className = "amc-stale-pill";
        pill.setAttribute("role", "status");
        pill.dataset.amcStalePill = "1";
        pill.innerHTML = `
            ${CLOCK_SVG}
            <span>Showing saved offline snapshot (${escapeHtml(formatCachedTime(cachedAt))}) · Data may be outdated until reconnected.</span>
        `;
        if (typeof onRefresh === "function") {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "amc-network-retry-btn";
            btn.style.minHeight = "26px";
            btn.style.padding = "3px 10px";
            btn.style.fontSize = "0.75rem";
            btn.textContent = "Retry";
            btn.addEventListener("click", () => onRefresh());
            pill.appendChild(btn);
        }
        container.prepend(pill);
        return pill;
    }

    function clearStaleBadge(container) {
        if (!container) return;
        container.querySelectorAll('[data-amc-stale-pill="1"]').forEach(el => el.remove());
    }

    function createErrorCard({ title = "Unable to load data", message = "Please check your connection and try again.", onRetry } = {}) {
        const card = document.createElement("div");
        card.className = "amc-error-card";
        card.setAttribute("role", "alert");

        const copy = document.createElement("div");
        copy.className = "amc-error-card-copy";

        const heading = document.createElement("p");
        heading.className = "amc-error-card-title";
        heading.textContent = title;

        const text = document.createElement("p");
        text.className = "amc-error-card-text";
        text.textContent = message;

        copy.append(heading, text);
        card.append(copy);

        if (typeof onRetry === "function") {
            const retryBtn = document.createElement("button");
            retryBtn.type = "button";
            retryBtn.className = "amc-network-retry-btn";
            retryBtn.textContent = "Try Again";
            retryBtn.addEventListener("click", () => onRetry());
            card.append(retryBtn);
        }

        return card;
    }

    function isPriorityImage(img) {
        if (!img) return true;
        if (img.dataset.priority === "high") return true;
        return Boolean(
            img.closest("header, nav, #agrimachSplashScreen, .home-hero, .ab-hero, .ct-hero, .tc-hero, .site-brand, .auth-brand")
        );
    }

    function handleBrokenImage(img) {
        if (!img || img.hasAttribute("onerror") || img.dataset.amcFallbackDone === "1") return;
        const src = img.getAttribute("src") || "";
        if (src) failedImageUrls.add(src);

        const defaultMachImg = "images/Mahindra Tractor in Sunny Fields.png";
        const customFallback = img.dataset.fallbackSrc;
        if (customFallback && customFallback !== src && !failedImageUrls.has(customFallback)) {
            img.dataset.amcFallbackDone = "1";
            img.src = customFallback;
            return;
        }
        if (
            !src.includes("agrimach-icon.png") &&
            !src.includes("Mahindra%20Tractor") &&
            !src.includes("Mahindra Tractor") &&
            img.closest(".machinery-card, .listing-card, .owner-listing-card, .booking-card, .details-hero-gallery, .photo-preview-card, .admin-listing-thumbnail")
        ) {
            img.dataset.amcFallbackDone = "1";
            if (!failedImageUrls.has(defaultMachImg)) {
                img.src = defaultMachImg;
                return;
            }
        }

        img.dataset.amcFallbackDone = "1";
        img.classList.remove("amc-img-loading");
        const box = document.createElement("div");
        box.className = "amc-img-fallback-box";
        box.setAttribute("role", "img");
        box.setAttribute("aria-label", img.alt || "Machinery preview unavailable");
        box.innerHTML = `
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>
            <span>${escapeHtml(img.alt || "Image preview unavailable")}</span>
        `;
        if (img.parentNode) {
            img.style.display = "none";
            if (!img.nextElementSibling?.classList?.contains("amc-img-fallback-box")) {
                img.parentNode.insertBefore(box, img.nextSibling);
            }
        }
    }

    function enhanceImageElement(img) {
        if (!img || img.tagName !== "IMG" || img.dataset.amcImgBound === "1") return;
        img.dataset.amcImgBound = "1";

        if (!img.hasAttribute("decoding")) {
            img.decoding = "async";
        }
        if (!isPriorityImage(img) && !img.hasAttribute("loading")) {
            img.loading = "lazy";
        }

        const currentSrc = img.getAttribute("src") || "";
        if (currentSrc && failedImageUrls.has(currentSrc) && !img.hasAttribute("onerror")) {
            handleBrokenImage(img);
            return;
        }

        if (!img.complete) {
            img.classList.add("amc-img-loading");
            img.addEventListener("load", () => img.classList.remove("amc-img-loading"), { once: true });
        } else if (img.naturalWidth === 0 && currentSrc && !currentSrc.startsWith("data:")) {
            handleBrokenImage(img);
        }

        if (!img.hasAttribute("onerror")) {
            img.addEventListener("error", () => handleBrokenImage(img), { once: true });
        }
    }

    function initImageOptimization() {
        document.querySelectorAll("img").forEach(enhanceImageElement);
        if (typeof MutationObserver !== "function" || !document.body) return;

        const observer = new MutationObserver(mutations => {
            for (const m of mutations) {
                for (const node of m.addedNodes) {
                    if (node.nodeType !== 1) continue;
                    if (node.tagName === "IMG") {
                        enhanceImageElement(node);
                    } else if (typeof node.querySelectorAll === "function") {
                        node.querySelectorAll("img").forEach(enhanceImageElement);
                    }
                }
            }
            if (offlineState) {
                updateOfflineActionLocks(true);
            }
        });
        observer.observe(document.body, { childList: true, subtree: true });
    }

    function init() {
        if (domReadyInitialized) return;
        domReadyInitialized = true;
        ensureBannerHost();
        if (offlineState) {
            renderBanners();
        }
        initImageOptimization();
    }

    window.addEventListener("offline", () => markOffline());
    window.addEventListener("online", () => {
        triggerRefresh();
    });

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }

    window.AgriMachNetwork = Object.freeze({
        isOffline: () => offlineState,
        markOffline,
        markOnline,
        trackSlowStart,
        registerRefresh,
        triggerRefresh,
        probeConnectivity,
        renderSkeleton,
        clearSkeleton,
        createSkeletonMarkup,
        showStaleBadge,
        clearStaleBadge,
        createErrorCard,
        formatCachedTime,
        enhanceImageElement
    });
})();
