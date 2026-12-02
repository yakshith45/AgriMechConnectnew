(() => {
    "use strict";

    const content = document.getElementById("adminContent");
    const appShell = document.getElementById("adminApp");
    const token = localStorage.getItem("adminToken");
    const navLinks = [...document.querySelectorAll(".admin-nav-link")];

    const SECTIONS = {
        overview: { label: "Overview", i18n: "admin.overview" },
        users: { label: "User Management", i18n: "admin.userManagement" },
        farmers: { label: "Farmer Accounts", i18n: "admin.farmerAccounts" },
        owners: { label: "Machinery Owners", i18n: "admin.machineryOwners" },
        "owner-requests": { label: "Machinery Owners", i18n: "admin.machineryOwners" },
        machinery: { label: "Machinery Management", i18n: "admin.machineryManagement" },
        bookings: { label: "Booking Management", i18n: "admin.bookingManagement" },
        "reports-messages": { label: "Messages & Reports", i18n: "admin.messagesReports" },
        "ai-verification": { label: "AI Machinery Verification", i18n: "admin.aiVerification" },
        analytics: { label: "Analytics", i18n: "admin.analytics" },
        audit: { label: "Activity Logs", i18n: "admin.activityLogs" },
        settings: { label: "Settings", i18n: "admin.settings" }
    };

    const MACHINERY_CATEGORIES = [
        "Tractor",
        "Harvester",
        "Tiller / Rotavator",
        "Power Tiller",
        "Adike (Arecanut) Sprayer",
        "Agricultural Drone",
        "Trailer",
        "Other Machinery"
    ];

    const viewState = {};
    let currentSection = "overview";
    let modalResolve = null;
    let tooltipEl = null;

    function clearAdminSession() {
        localStorage.removeItem("adminToken");
        localStorage.removeItem("adminUser");
        window.location.replace("login.html");
    }

    if (!token) {
        clearAdminSession();
        return;
    }

    function t(key, fallback) {
        return window.AgriMachI18n?.t ? window.AgriMachI18n.t(key, fallback) : fallback;
    }

    function node(tag, text, className) {
        const element = document.createElement(tag);
        if (text !== undefined && text !== null) element.textContent = String(text);
        if (className) element.className = className;
        return element;
    }

    function svgIcon(name, className = "admin-nav-svg") {
        const paths = {
            users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
            "user-check": '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><polyline points="16 11 18 13 22 9"/>',
            briefcase: '<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/>',
            tractor: '<path d="m10 11 11 .9a1 1 0 0 1 .8 1.1l-.665 4.158a1 1 0 0 1-.988.842H20"/><path d="M16 18h-5"/><path d="M18 5a1 1 0 0 0-1 1v5.573"/><path d="M3 4h8.129a1 1 0 0 1 .99.863L13 11.246"/><path d="M4 11V4"/><path d="M7 15h.01"/><path d="M8 10.1V4"/><circle cx="18" cy="18" r="2"/><circle cx="7" cy="15" r="5"/>',
            "calendar-check": '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="m9 16 2 2 4-4"/>',
            clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
            "check-circle": '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
            "alert-triangle": '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
            "shield-check": '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
            "refresh-cw": '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
            plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
            flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" x2="4" y1="22" y2="15"/>'
        };
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("viewBox", "0 0 24 24");
        svg.setAttribute("aria-hidden", "true");
        svg.setAttribute("class", className);
        svg.setAttribute("data-lucide", name);
        svg.innerHTML = paths[name] || paths.tractor;
        return svg;
    }

    function button(text, className, handler, type = "button") {
        const element = node("button", text, `admin-button${className ? ` ${className}` : ""}`);
        element.type = type;
        if (handler) element.addEventListener("click", handler);
        return element;
    }

    function readAdmin() {
        try {
            return JSON.parse(localStorage.getItem("adminUser") || "null");
        } catch {
            return null;
        }
    }

    function setAdminIdentity(admin) {
        const name = typeof admin?.name === "string" && admin.name.trim() ? admin.name.trim() : "Administrator";
        const email = typeof admin?.email === "string" ? admin.email : "";
        const initial = name.slice(0, 1).toUpperCase();
        const set = (id, value) => {
            const el = document.getElementById(id);
            if (el) el.textContent = value;
        };
        set("adminUserName", name);
        set("adminUserEmail", email);
        set("adminAvatar", initial);
        set("sidebarAdminName", name);
        set("sidebarAdminEmail", email);
        set("sidebarAdminAvatar", initial);
        set("adminProfileMenuEmail", email);
    }

    function showToast(message, variant = "default") {
        const host = document.getElementById("adminToastHost");
        if (!host) return;
        const toast = node("div", message, `admin-toast${variant !== "default" ? ` is-${variant}` : ""}`);
        host.append(toast);
        window.setTimeout(() => {
            toast.remove();
        }, 3800);
    }

    function errorText(error) {
        return error instanceof Error ? error.message : "The request could not be completed.";
    }

    async function api(path, options = {}) {
        try {
            return await AgriMachApi.request(path, {
                ...options,
                headers: {
                    Authorization: `Bearer ${token}`,
                    ...(options.headers || {})
                }
            });
        } catch (error) {
            if (error?.status === 401 || error?.status === 403) {
                clearAdminSession();
                throw error;
            }
            throw error;
        }
    }

    function sendJson(method, payload) {
        return {
            method,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        };
    }

    function displayValue(value, fallback = "—") {
        if (value === null || value === undefined || value === "") return fallback;
        if (typeof value === "object") return fallback;
        return String(value);
    }

    function pick(object, keys, fallback = "") {
        for (const key of keys) {
            const value = object?.[key];
            if (value !== undefined && value !== null && value !== "") return value;
        }
        return fallback;
    }

    function formatDate(value, dateOnly = false) {
        if (!value) return "—";
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return String(value);
        return dateOnly
            ? date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })
            : date.toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
    }

    function formatCurrency(value) {
        const num = Number(value);
        if (!Number.isFinite(num)) return "—";
        return `₹${num.toLocaleString("en-IN")}`;
    }

    function formatDurationMs(ms) {
        if (ms == null || ms === "" || !Number.isFinite(Number(ms))) return "—";
        const num = Math.max(0, Number(ms));
        if (num < 1000) return `${Math.round(num)}ms`;
        const secs = num / 1000;
        if (secs < 60) return `${secs.toFixed(1)}s`;
        const mins = Math.floor(secs / 60);
        const rem = Math.round(secs % 60);
        return `${mins}m ${rem}s`;
    }

    function formatVerificationBadgeInfo(item = {}) {
        const st = String(item.verification_status || "approved").toLowerCase();
        const over60s = Boolean(item.verification_over_60s || (st === "processing" && Number(item.verification_elapsed_ms || 0) >= 60000));
        if (st === "processing") {
            return {
                label: over60s ? "Processing (>60s)" : "Processing",
                variant: over60s ? "processing-slow" : "processing"
            };
        }
        if (st === "failed") return { label: "Failed", variant: "failed" };
        if (st === "rejected") return { label: "Rejected", variant: "rejected" };
        if (st === "pending_review" || st === "manual_review") return { label: "Pending Admin Review", variant: "pending-review" };
        if (st === "approved") return { label: "Approved", variant: "approved" };
        return { label: st.replaceAll("_", " "), variant: st.replaceAll("_", "-") };
    }

    function safeAdminImageSrc(imageUrl) {
        if (typeof imageUrl !== "string" || !imageUrl.trim()) return "";
        const raw = imageUrl.trim();
        if (/^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(raw)) return raw;
        if (/^images\/[^\s<>"]+$/.test(raw)) return raw;
        try {
            const parsed = new URL(raw, window.location.href);
            if (["http:", "https:"].includes(parsed.protocol)) return parsed.href;
        } catch {
            // ignore invalid URL
        }
        return "";
    }

    function showState(message, isError = false) {
        content.removeAttribute("aria-busy");
        if (isError && window.AgriMachNetwork?.createErrorCard) {
            content.replaceChildren(
                window.AgriMachNetwork.createErrorCard({
                    title: "Administrator view unavailable",
                    message,
                    onRetry: () => renderSection(currentSection)
                })
            );
            return;
        }
        content.replaceChildren(node("div", message, `admin-state${isError ? " admin-error" : ""}`));
    }

    function showSectionSkeleton(section = "table") {
        if (!window.AgriMachNetwork?.createSkeletonMarkup) {
            showState("Loading…");
            return;
        }
        content.setAttribute("aria-busy", "true");
        if (section === "overview" || section === "analytics") {
            content.innerHTML =
                window.AgriMachNetwork.createSkeletonMarkup("stats", 4) +
                '<div style="height:18px;"></div>' +
                window.AgriMachNetwork.createSkeletonMarkup("table", 4);
            return;
        }
        window.AgriMachNetwork.renderSkeleton(content, "table", 5);
    }

    function badge(value, variantOverride) {
        const text = displayValue(value, "Unknown");
        const normalized = variantOverride || text.toLowerCase().replace(/[^a-z0-9]+/g, "-");
        return node("span", text, `admin-badge is-${normalized}`);
    }

    function pageHeading(title, description, rightElements = []) {
        const header = node("div", undefined, "admin-page-heading");
        const copy = document.createElement("div");
        copy.append(node("h1", title), node("p", description));
        header.append(copy);
        if (rightElements.length) {
            const actions = node("div", undefined, "admin-heading-actions");
            actions.append(...rightElements);
            header.append(actions);
        }
        return header;
    }

    // =========================================================================
    // Enterprise Modal & Slide-Over Drawer
    // =========================================================================
    function openModal({
        title = "Confirm action",
        message = "",
        confirmLabel = "Confirm",
        confirmClass = "admin-button-primary",
        fields = []
    }) {
        const modal = document.getElementById("adminModal");
        const backdrop = document.getElementById("adminModalBackdrop");
        const titleEl = document.getElementById("adminModalTitle");
        const messageEl = document.getElementById("adminModalMessage");
        const extraEl = document.getElementById("adminModalExtra");
        const confirmBtn = document.getElementById("adminModalConfirm");
        const form = document.getElementById("adminModalForm");

        titleEl.textContent = title;
        messageEl.textContent = message;
        confirmBtn.textContent = confirmLabel;
        confirmBtn.className = `admin-button ${confirmClass}`;
        extraEl.replaceChildren();

        const inputs = {};
        fields.forEach(field => {
            const wrap = node("label", undefined, "admin-field");
            wrap.append(node("span", field.label));
            let input;
            if (field.type === "select") {
                input = document.createElement("select");
                input.className = "admin-control";
                (field.options || []).forEach(([val, lbl]) => {
                    const opt = node("option", lbl);
                    opt.value = val;
                    input.append(opt);
                });
                if (field.value !== undefined) input.value = field.value;
            } else if (field.type === "textarea") {
                input = document.createElement("textarea");
                input.className = "admin-textarea";
                input.placeholder = field.placeholder || "";
                input.value = field.value || "";
            } else {
                input = document.createElement("input");
                input.className = "admin-control";
                input.type = field.type || "text";
                input.placeholder = field.placeholder || "";
                input.value = field.value || "";
            }
            if (field.required) input.required = true;
            wrap.append(input);
            extraEl.append(wrap);
            inputs[field.name] = input;
        });

        modal.hidden = false;
        backdrop.hidden = false;
        const firstField = extraEl.querySelector("input, textarea, select");
        (firstField || confirmBtn).focus();

        return new Promise(resolve => {
            modalResolve = result => {
                modal.hidden = true;
                backdrop.hidden = true;
                modalResolve = null;
                resolve(result);
            };
            form.onsubmit = event => {
                event.preventDefault();
                const values = {};
                for (const [k, inp] of Object.entries(inputs)) {
                    values[k] = inp.value;
                }
                if (modalResolve) modalResolve({ confirmed: true, values });
            };
        });
    }

    function closeModal(result = { confirmed: false, values: {} }) {
        if (modalResolve) modalResolve(result);
    }

    document.getElementById("adminModalClose").addEventListener("click", () => closeModal());
    document.getElementById("adminModalCancel").addEventListener("click", () => closeModal());
    document.getElementById("adminModalBackdrop").addEventListener("click", () => closeModal());

    function openDrawer(eyebrow, title, bodyNodes) {
        const drawer = document.getElementById("adminDrawer");
        const backdrop = document.getElementById("adminDrawerBackdrop");
        document.getElementById("adminDrawerEyebrow").textContent = eyebrow;
        document.getElementById("adminDrawerTitle").textContent = title;
        const body = document.getElementById("adminDrawerBody");
        body.replaceChildren(...(Array.isArray(bodyNodes) ? bodyNodes : [bodyNodes]));
        drawer.hidden = false;
        backdrop.hidden = false;
    }

    function closeDrawer() {
        document.getElementById("adminDrawer").hidden = true;
        document.getElementById("adminDrawerBackdrop").hidden = true;
    }

    document.getElementById("adminDrawerClose").addEventListener("click", closeDrawer);
    document.getElementById("adminDrawerBackdrop").addEventListener("click", closeDrawer);

    document.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            closeModal();
            closeDrawer();
            closeTopPopovers();
        }
        if ((event.key === "/" || ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k")) &&
            !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) {
            event.preventDefault();
            document.getElementById("adminGlobalSearch")?.focus();
        }
    });

    async function performAction(action, successText, reload) {
        try {
            await action();
            showToast(successText, "success");
            await Promise.all([reload(), refreshNotificationsBadge()]);
        } catch (error) {
            showToast(errorText(error), "error");
        }
    }

    // =========================================================================
    // Notifications, Global Search & Sidebar Badges
    // =========================================================================
    function updateSidebarBadges(counts = {}) {
        const togglePill = (id, count) => {
            const el = document.getElementById(id);
            if (!el) return;
            const n = Number(count) || 0;
            el.hidden = n <= 0;
            el.textContent = String(n > 99 ? "99+" : n);
        };
        togglePill("navOwnerReqCount", counts.ownerRequests);
        togglePill("navAiVerifyCount", counts.aiVerification);
        togglePill("navReportsCount", (Number(counts.reports) || 0) + (Number(counts.inquiries) || 0));
    }

    async function refreshNotificationsBadge() {
        try {
            const data = await api("/admin/notifications");
            const badgeEl = document.getElementById("adminNotifBadge");
            const total = Number(data?.unreadCount) || 0;
            if (badgeEl) {
                badgeEl.hidden = total <= 0;
                badgeEl.textContent = String(total > 99 ? "99+" : total);
            }
            updateSidebarBadges(data?.counts || {});
            return data;
        } catch {
            return null;
        }
    }

    function closeTopPopovers() {
        document.getElementById("adminNotifPopover").hidden = true;
        document.getElementById("adminNotifBtn").setAttribute("aria-expanded", "false");
        document.getElementById("adminProfileMenu").hidden = true;
        document.getElementById("adminProfileBtn").setAttribute("aria-expanded", "false");
        document.getElementById("adminGlobalSearchResults").hidden = true;
    }

    document.getElementById("adminNotifBtn").addEventListener("click", async event => {
        event.stopPropagation();
        const popover = document.getElementById("adminNotifPopover");
        const isOpen = !popover.hidden;
        closeTopPopovers();
        if (isOpen) return;
        popover.hidden = false;
        document.getElementById("adminNotifBtn").setAttribute("aria-expanded", "true");
        popover.replaceChildren(node("div", "Loading pending alerts…", "admin-state"));
        const data = await refreshNotificationsBadge();
        const head = node("div", undefined, "admin-popover-head");
        head.append(node("span", `Action Required (${data?.unreadCount || 0})`), node("small", "Live queue"));
        const list = node("div", undefined, "admin-popover-list");
        const items = data?.items || [];
        if (!items.length) {
            list.append(node("div", "All queues are clear.", "admin-state"));
        } else {
            items.forEach(item => {
                const btn = node("button", undefined, "admin-notif-item");
                btn.type = "button";
                btn.append(node("strong", item.title), node("small", `${item.subtitle || ""} · ${formatDate(item.createdAt, true)}`));
                btn.addEventListener("click", () => {
                    closeTopPopovers();
                    if (item.kind === "ai_verification") {
                        renderSection("ai-verification");
                    } else if (item.kind === "flagged_machinery") {
                        ensureState("machinery").status = "flagged";
                        ensureState("machinery").page = 1;
                        renderSection("machinery");
                    } else {
                        renderSection(item.section || "overview");
                    }
                });
                list.append(btn);
            });
        }
        popover.replaceChildren(head, list);
    });

    document.getElementById("adminProfileBtn").addEventListener("click", event => {
        event.stopPropagation();
        const menu = document.getElementById("adminProfileMenu");
        const isOpen = !menu.hidden;
        closeTopPopovers();
        if (!isOpen) {
            menu.hidden = false;
            document.getElementById("adminProfileBtn").setAttribute("aria-expanded", "true");
        }
    });

    document.getElementById("adminQuickSettings").addEventListener("click", () => {
        closeTopPopovers();
        renderSection("settings");
    });

    document.getElementById("adminQuickLogout").addEventListener("click", () => {
        closeTopPopovers();
        handleLogout();
    });

    document.addEventListener("click", event => {
        if (!event.target.closest("#adminNotifWrap") &&
            !event.target.closest("#adminProfileWrap") &&
            !event.target.closest("#adminGlobalSearchWrap")) {
            closeTopPopovers();
        }
    });

    let globalSearchTimer = null;
    const globalSearchInput = document.getElementById("adminGlobalSearch");
    const globalSearchResults = document.getElementById("adminGlobalSearchResults");

    globalSearchInput.addEventListener("input", () => {
        window.clearTimeout(globalSearchTimer);
        const query = globalSearchInput.value.trim();
        if (query.length < 2) {
            globalSearchResults.hidden = true;
            return;
        }
        globalSearchTimer = window.setTimeout(async () => {
            try {
                const res = await api(`/admin/search?q=${encodeURIComponent(query)}`);
                const groups = [
                    ["Users", res.users || [], u => ({
                        title: `${u.name} (${u.role})`,
                        sub: u.email,
                        onSelect: () => openUserDetailsDrawer(u.id)
                    })],
                    ["Machinery", res.machinery || [], m => ({
                        title: `${m.name} · ${m.type}`,
                        sub: `Owner: ${m.owner_name} · ${m.verification_status}`,
                        onSelect: () => openMachineryDetailsDrawer(m.id)
                    })],
                    ["Bookings", res.bookings || [], b => ({
                        title: `Booking #${b.id} · ${b.machinery_name}`,
                        sub: `${b.farmer_name} · ${b.status} · ${formatCurrency(b.estimated_total)}`,
                        onSelect: () => openBookingDetailsDrawer(b.id)
                    })],
                    ["Support Inquiries", res.reports || [], r => ({
                        title: `${r.subject} (${r.inquiry_id})`,
                        sub: `${r.name} · ${r.status}`,
                        onSelect: () => {
                            ensureState("reports-messages").tab = "inquiries";
                            ensureState("reports-messages").search = r.inquiry_id;
                            renderSection("reports-messages");
                        }
                    })]
                ];
                globalSearchResults.replaceChildren();
                let count = 0;
                groups.forEach(([groupLabel, list, mapper]) => {
                    if (!list.length) return;
                    globalSearchResults.append(node("div", groupLabel, "admin-search-group-label"));
                    list.forEach(item => {
                        count += 1;
                        const mapped = mapper(item);
                        const btn = node("button", undefined, "admin-search-result-btn");
                        btn.type = "button";
                        btn.append(node("strong", mapped.title), node("small", mapped.sub));
                        btn.addEventListener("click", () => {
                            globalSearchResults.hidden = true;
                            mapped.onSelect();
                        });
                        globalSearchResults.append(btn);
                    });
                });
                if (!count) {
                    globalSearchResults.append(node("div", `No records match "${query}".`, "admin-state"));
                }
                globalSearchResults.hidden = false;
            } catch {
                globalSearchResults.hidden = true;
            }
        }, 240);
    });

    // =========================================================================
    // Chart Helpers (Zero-Dependency Crisp SVG Charts)
    // =========================================================================
    function ensureTooltip() {
        if (!tooltipEl) {
            tooltipEl = node("div", "", "admin-chart-tooltip");
            tooltipEl.hidden = true;
            document.body.append(tooltipEl);
        }
        return tooltipEl;
    }

    function bindChartTooltip(target, text) {
        target.style.cursor = "pointer";
        target.addEventListener("mouseenter", e => {
            const tip = ensureTooltip();
            tip.textContent = text;
            tip.hidden = false;
            tip.style.left = `${e.clientX + 12}px`;
            tip.style.top = `${e.clientY - 28}px`;
        });
        target.addEventListener("mousemove", e => {
            const tip = ensureTooltip();
            tip.style.left = `${e.clientX + 12}px`;
            tip.style.top = `${e.clientY - 28}px`;
        });
        target.addEventListener("mouseleave", () => {
            if (tooltipEl) tooltipEl.hidden = true;
        });
    }

    function createTrendLineChart(series, lines) {
        const width = 560;
        const height = 220;
        const pad = { top: 18, right: 16, bottom: 32, left: 36 };
        const plotW = width - pad.left - pad.right;
        const plotH = height - pad.top - pad.bottom;

        const maxVal = Math.max(
            4,
            ...series.flatMap(pt => lines.map(l => Number(pt[l.key]) || 0))
        );

        const ns = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(ns, "svg");
        svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
        svg.setAttribute("class", "admin-chart-svg");

        // Horizontal gridlines
        for (let step = 0; step <= 4; step += 1) {
            const val = Math.round((maxVal * step) / 4);
            const y = pad.top + plotH - (plotH * step) / 4;
            const line = document.createElementNS(ns, "line");
            line.setAttribute("x1", pad.left);
            line.setAttribute("x2", width - pad.right);
            line.setAttribute("y1", y);
            line.setAttribute("y2", y);
            line.setAttribute("stroke", "#E8EEE9");
            line.setAttribute("stroke-width", "1");
            svg.append(line);

            const lbl = document.createElementNS(ns, "text");
            lbl.setAttribute("x", pad.left - 8);
            lbl.setAttribute("y", y + 4);
            lbl.setAttribute("text-anchor", "end");
            lbl.setAttribute("font-size", "10");
            lbl.setAttribute("fill", "#718078");
            lbl.textContent = String(val);
            svg.append(lbl);
        }

        const xAt = idx => series.length <= 1
            ? pad.left + plotW / 2
            : pad.left + (idx / (series.length - 1)) * plotW;
        const yAt = val => pad.top + plotH - ((Number(val) || 0) / maxVal) * plotH;

        series.forEach((pt, idx) => {
            const x = xAt(idx);
            const lbl = document.createElementNS(ns, "text");
            lbl.setAttribute("x", x);
            lbl.setAttribute("y", height - 10);
            lbl.setAttribute("text-anchor", "middle");
            lbl.setAttribute("font-size", "10.5");
            lbl.setAttribute("fill", "#718078");
            lbl.textContent = pt.label;
            svg.append(lbl);
        });

        lines.forEach(lineSpec => {
            const coords = series.map((pt, idx) => ({
                x: xAt(idx),
                y: yAt(pt[lineSpec.key]),
                val: Number(pt[lineSpec.key]) || 0,
                label: pt.label
            }));
            if (coords.length > 1) {
                const pathD = coords.map((c, idx) => `${idx === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
                const pathEl = document.createElementNS(ns, "path");
                pathEl.setAttribute("d", pathD);
                pathEl.setAttribute("fill", "none");
                pathEl.setAttribute("stroke", lineSpec.color);
                pathEl.setAttribute("stroke-width", "2.5");
                pathEl.setAttribute("stroke-linecap", "round");
                pathEl.setAttribute("stroke-linejoin", "round");
                svg.append(pathEl);
            }
            coords.forEach(c => {
                const circle = document.createElementNS(ns, "circle");
                circle.setAttribute("cx", c.x);
                circle.setAttribute("cy", c.y);
                circle.setAttribute("r", "4.5");
                circle.setAttribute("fill", "#FFFFFF");
                circle.setAttribute("stroke", lineSpec.color);
                circle.setAttribute("stroke-width", "2.4");
                bindChartTooltip(circle, `${c.label} · ${lineSpec.label}: ${c.val}`);
                svg.append(circle);
            });
        });

        const wrap = node("div", undefined, "admin-chart-wrap");
        wrap.append(svg);
        const legend = node("div", undefined, "admin-chart-legend");
        lines.forEach(l => {
            const item = node("span", undefined, "admin-legend-item");
            const dot = node("span", undefined, "admin-legend-dot");
            dot.style.background = l.color;
            item.append(dot, document.createTextNode(l.label));
            legend.append(item);
        });
        wrap.append(legend);
        return wrap;
    }

    function createGroupedBarChart(series, bars) {
        const width = 560;
        const height = 220;
        const pad = { top: 18, right: 16, bottom: 32, left: 36 };
        const plotW = width - pad.left - pad.right;
        const plotH = height - pad.top - pad.bottom;

        const maxVal = Math.max(
            4,
            ...series.flatMap(pt => bars.map(b => Number(pt[b.key]) || 0))
        );

        const ns = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(ns, "svg");
        svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
        svg.setAttribute("class", "admin-chart-svg");

        for (let step = 0; step <= 4; step += 1) {
            const val = Math.round((maxVal * step) / 4);
            const y = pad.top + plotH - (plotH * step) / 4;
            const grid = document.createElementNS(ns, "line");
            grid.setAttribute("x1", pad.left);
            grid.setAttribute("x2", width - pad.right);
            grid.setAttribute("y1", y);
            grid.setAttribute("y2", y);
            grid.setAttribute("stroke", "#E8EEE9");
            svg.append(grid);

            const lbl = document.createElementNS(ns, "text");
            lbl.setAttribute("x", pad.left - 8);
            lbl.setAttribute("y", y + 4);
            lbl.setAttribute("text-anchor", "end");
            lbl.setAttribute("font-size", "10");
            lbl.setAttribute("fill", "#718078");
            lbl.textContent = String(val);
            svg.append(lbl);
        }

        const slotW = plotW / Math.max(1, series.length);
        const barW = Math.min(22, Math.max(8, (slotW * 0.65) / bars.length));

        series.forEach((pt, idx) => {
            const centerX = pad.left + slotW * idx + slotW / 2;
            const lbl = document.createElementNS(ns, "text");
            lbl.setAttribute("x", centerX);
            lbl.setAttribute("y", height - 10);
            lbl.setAttribute("text-anchor", "middle");
            lbl.setAttribute("font-size", "10.5");
            lbl.setAttribute("fill", "#718078");
            lbl.textContent = pt.label;
            svg.append(lbl);

            const groupW = barW * bars.length + 4 * (bars.length - 1);
            bars.forEach((b, bIdx) => {
                const val = Number(pt[b.key]) || 0;
                const bh = (val / maxVal) * plotH;
                const x = centerX - groupW / 2 + bIdx * (barW + 4);
                const y = pad.top + plotH - bh;
                const rect = document.createElementNS(ns, "rect");
                rect.setAttribute("x", x);
                rect.setAttribute("y", y);
                rect.setAttribute("width", barW);
                rect.setAttribute("height", Math.max(1, bh));
                rect.setAttribute("rx", "4");
                rect.setAttribute("fill", b.color);
                bindChartTooltip(rect, `${pt.label} · ${b.label}: ${val}`);
                svg.append(rect);
            });
        });

        const wrap = node("div", undefined, "admin-chart-wrap");
        wrap.append(svg);
        const legend = node("div", undefined, "admin-chart-legend");
        bars.forEach(b => {
            const item = node("span", undefined, "admin-legend-item");
            const dot = node("span", undefined, "admin-legend-dot");
            dot.style.background = b.color;
            item.append(dot, document.createTextNode(b.label));
            legend.append(item);
        });
        wrap.append(legend);
        return wrap;
    }

    function createDonutChart(segments, centerLabel) {
        const total = segments.reduce((sum, s) => sum + (Number(s.value) || 0), 0);
        const layout = node("div", undefined, "admin-donut-layout");
        const ns = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(ns, "svg");
        svg.setAttribute("viewBox", "0 0 160 160");
        svg.setAttribute("width", "156");
        svg.setAttribute("height", "156");

        const r = 56;
        const circumference = 2 * Math.PI * r;
        const bgCircle = document.createElementNS(ns, "circle");
        bgCircle.setAttribute("cx", "80");
        bgCircle.setAttribute("cy", "80");
        bgCircle.setAttribute("r", String(r));
        bgCircle.setAttribute("fill", "none");
        bgCircle.setAttribute("stroke", "#EEF3EF");
        bgCircle.setAttribute("stroke-width", "18");
        svg.append(bgCircle);

        if (total > 0) {
            let offset = 0;
            segments.forEach(seg => {
                const val = Number(seg.value) || 0;
                if (val <= 0) return;
                const slice = (val / total) * circumference;
                const arc = document.createElementNS(ns, "circle");
                arc.setAttribute("cx", "80");
                arc.setAttribute("cy", "80");
                arc.setAttribute("r", String(r));
                arc.setAttribute("fill", "none");
                arc.setAttribute("stroke", seg.color);
                arc.setAttribute("stroke-width", "18");
                arc.setAttribute("stroke-dasharray", `${slice} ${circumference - slice}`);
                arc.setAttribute("stroke-dashoffset", String(-offset));
                arc.setAttribute("transform", "rotate(-90 80 80)");
                const pct = Math.round((val / total) * 100);
                bindChartTooltip(arc, `${seg.label}: ${val} (${pct}%)`);
                svg.append(arc);
                offset += slice;
            });
        }

        const totalTxt = document.createElementNS(ns, "text");
        totalTxt.setAttribute("x", "80");
        totalTxt.setAttribute("y", "78");
        totalTxt.setAttribute("text-anchor", "middle");
        totalTxt.setAttribute("font-size", "22");
        totalTxt.setAttribute("font-weight", "800");
        totalTxt.setAttribute("fill", "#103D30");
        totalTxt.textContent = String(total);
        svg.append(totalTxt);

        const subTxt = document.createElementNS(ns, "text");
        subTxt.setAttribute("x", "80");
        subTxt.setAttribute("y", "96");
        subTxt.setAttribute("text-anchor", "middle");
        subTxt.setAttribute("font-size", "10");
        subTxt.setAttribute("font-weight", "600");
        subTxt.setAttribute("fill", "#718078");
        subTxt.textContent = centerLabel;
        svg.append(subTxt);

        const stats = node("div", undefined, "admin-donut-stats");
        segments.forEach(seg => {
            const row = node("div", undefined, "admin-donut-stat-row");
            const left = node("span", undefined, "admin-legend-item");
            const dot = node("span", undefined, "admin-legend-dot");
            dot.style.background = seg.color;
            left.append(dot, document.createTextNode(seg.label));
            const pct = total > 0 ? `${Math.round(((Number(seg.value) || 0) / total) * 100)}%` : "0%";
            row.append(left, node("strong", `${seg.value} (${pct})`));
            stats.append(row);
        });

        layout.append(svg, stats);
        return layout;
    }

    // =========================================================================
    // Shared Table, Filter & State Helpers
    // =========================================================================
    function ensureState(section) {
        if (!viewState[section]) {
            viewState[section] = {
                page: 1,
                search: "",
                status: "",
                category: "",
                verification_status: "",
                role: "",
                type: "",
                severity: "",
                entityType: "",
                outcome: "",
                tab: "reports",
                months: "6",
                sort: "created",
                order: "desc"
            };
        }
        return viewState[section];
    }

    function getItems(data) {
        return Array.isArray(data?.items) ? data.items
            : Array.isArray(data?.results) ? data.results
                : Array.isArray(data?.data) ? data.data : [];
    }

    function getPagination(data, itemCount, page) {
        const pagination = data?.pagination || {};
        const total = Number(pick(pagination, ["total", "totalItems", "count"], NaN));
        const pageSize = Number(pick(pagination, ["pageSize", "limit", "perPage"], 20));
        const totalPagesValue = Number(pick(pagination, ["totalPages", "pages", "pageCount"], NaN));
        const totalPages = Number.isFinite(totalPagesValue)
            ? totalPagesValue
            : Number.isFinite(total) && pageSize > 0
                ? Math.max(1, Math.ceil(total / pageSize))
                : itemCount >= pageSize ? page + 1 : Math.max(1, page);
        return {
            total: Number.isFinite(total) ? total : null,
            page,
            totalPages: Math.max(1, totalPages),
            pageSize: pageSize > 0 ? pageSize : 20
        };
    }

    function makePagination(pagination, reload) {
        const footer = node("div", undefined, "admin-pagination");
        const totalText = pagination.total === null
            ? `Page ${pagination.page} of ${pagination.totalPages}`
            : `${pagination.total} record${pagination.total === 1 ? "" : "s"} · Page ${pagination.page} of ${pagination.totalPages}`;
        footer.append(node("span", totalText));
        const controls = node("div", undefined, "admin-pagination-controls");
        const previous = button("Previous", "admin-button-sm", () => {
            if (pagination.page <= 1) return;
            ensureState(currentSection).page -= 1;
            reload();
        });
        previous.disabled = pagination.page <= 1;
        const next = button("Next", "admin-button-sm", () => {
            if (pagination.page >= pagination.totalPages) return;
            ensureState(currentSection).page += 1;
            reload();
        });
        next.disabled = pagination.page >= pagination.totalPages;
        controls.append(previous, next);
        footer.append(controls);
        return footer;
    }

    function textCell(row, value, className = "") {
        const cell = document.createElement("td");
        if (className) cell.append(node("span", displayValue(value), className));
        else cell.textContent = displayValue(value);
        row.append(cell);
        return cell;
    }

    function actionCell(row, actions) {
        const cell = document.createElement("td");
        const group = node("div", undefined, "admin-row-actions");
        actions.forEach(action => group.append(button(action.label, action.className || "", action.handler)));
        cell.append(group);
        row.append(cell);
    }

    function tablePanel(headers, items, rowRenderer, pagination, reload) {
        const panel = node("section", undefined, "admin-table-panel");
        const scroll = node("div", undefined, "admin-table-scroll");
        const table = node("table", undefined, "admin-table");
        const thead = document.createElement("thead");
        const headerRow = document.createElement("tr");
        headers.forEach(title => headerRow.append(node("th", title)));
        thead.append(headerRow);
        table.append(thead);
        const tbody = document.createElement("tbody");
        if (!items.length) {
            const row = document.createElement("tr");
            const empty = node("td", "No records match the selected filters.", "admin-empty");
            empty.colSpan = headers.length;
            row.append(empty);
            tbody.append(row);
        } else {
            items.forEach(item => {
                const row = document.createElement("tr");
                rowRenderer(row, item);
                tbody.append(row);
            });
        }
        table.append(tbody);
        scroll.append(table);
        panel.append(scroll, makePagination(pagination, reload));
        return panel;
    }

    function makeControl(labelText, value, options = {}) {
        const label = node("label", undefined, options.className || "");
        label.append(node("span", labelText));
        let control;
        if (options.choices) {
            control = document.createElement("select");
            control.className = "admin-control";
            options.choices.forEach(([optionValue, optionLabel]) => {
                const option = node("option", optionLabel);
                option.value = optionValue;
                control.append(option);
            });
            control.value = value || "";
        } else {
            control = document.createElement("input");
            control.className = "admin-control";
            control.type = "search";
            control.value = value || "";
            control.placeholder = options.placeholder || "Search";
        }
        label.append(control);
        return { label, control };
    }

    function setToolbar(root, state, reload, choices) {
        const toolbar = node("form", undefined, "admin-toolbar");
        toolbar.addEventListener("submit", event => {
            event.preventDefault();
            state.search = search.control.value.trim();
            state.page = 1;
            reload();
        });
        const search = makeControl("Search", state.search, { placeholder: choices.searchPlaceholder || "Search" });
        toolbar.append(search.label);
        if (choices.filters) {
            choices.filters.forEach(filter => {
                const control = makeControl(filter.label, state[filter.key], {
                    choices: filter.choices,
                    className: "admin-filter"
                });
                control.control.addEventListener("change", () => {
                    state[filter.key] = control.control.value;
                    state.page = 1;
                    reload();
                });
                toolbar.append(control.label);
            });
        }
        if (choices.sortChoices) {
            const sortControl = makeControl("Sort by", state.sort, {
                choices: choices.sortChoices,
                className: "admin-filter"
            });
            sortControl.control.addEventListener("change", () => {
                state.sort = sortControl.control.value;
                state.page = 1;
                reload();
            });
            const orderControl = makeControl("Order", state.order, {
                choices: [["desc", "Descending"], ["asc", "Ascending"]],
                className: "admin-filter"
            });
            orderControl.control.addEventListener("change", () => {
                state.order = orderControl.control.value;
                state.page = 1;
                reload();
            });
            toolbar.append(sortControl.label, orderControl.label);
        }
        toolbar.append(button("Apply", "admin-button-primary", null, "submit"));
        if (choices.extraButton) {
            toolbar.append(choices.extraButton);
        }
        root.append(toolbar);
    }

    // =========================================================================
    // 1. Overview Section
    // =========================================================================
    function formatTrendBadge(trend) {
        if (!trend) return null;
        if (trend.reliable && trend.percentChange !== null) {
            const sign = trend.percentChange > 0 ? "+" : "";
            const cls = trend.percentChange > 0 ? "is-up" : trend.percentChange < 0 ? "is-down" : "is-neutral";
            return node("span", `${sign}${trend.percentChange}% vs prior 30d`, `admin-delta-pill ${cls}`);
        }
        if ((trend.current || 0) > 0) {
            return node("span", `+${trend.current} in 30d`, "admin-delta-pill is-up");
        }
        return null;
    }

    async function renderOverview() {
        showSectionSkeleton("overview");
        try {
            const [overview, analytics, pendingReqData] = await Promise.all([
                api("/admin/overview"),
                api("/admin/analytics?months=6").catch(() => null),
                api("/admin/owner-requests?status=pending&limit=8").catch(() => ({ items: [] }))
            ]);

            const s = overview?.summary || {};
            const tr = overview?.trends || {};
            const root = document.createDocumentFragment();

            // Welcome Banner
            const banner = node("section", undefined, "admin-welcome-banner");
            const copy = node("div", undefined, "admin-welcome-copy");
            copy.append(
                node("h1", t("admin.welcomeTitle", "Welcome to Admin Console")),
                node("p", t("admin.welcomeSubtitle", "Monitor and manage your AgriMachConnect platform."))
            );
            const bannerActions = node("div", undefined, "admin-welcome-actions");
            const refreshBtn = button("Refresh Data", "admin-button-subtle", () => renderOverview());
            refreshBtn.prepend(svgIcon("refresh-cw"));
            const reviewBtn = button(`AI Review Queue (${s.pendingVerificationMachinery || 0})`, "admin-button-primary", () => renderSection("ai-verification"));
            reviewBtn.prepend(svgIcon("shield-check"));
            bannerActions.append(refreshBtn, reviewBtn);
            banner.append(copy, bannerActions);
            root.append(banner);

            // 8 KPI Cards (strictly real PostgreSQL counts)
            const kpis = [
                {
                    label: "Total Users",
                    value: s.totalUsers ?? 0,
                    icon: "users",
                    sub: "Registered marketplace accounts",
                    trend: tr.users,
                    section: "users"
                },
                {
                    label: "Total Farmers",
                    value: s.farmerAccounts ?? 0,
                    icon: "user-check",
                    sub: "Active farmer accounts",
                    trend: tr.farmers,
                    section: "farmers"
                },
                {
                    label: "Total Machinery Owners",
                    value: s.ownerAccounts ?? 0,
                    icon: "briefcase",
                    sub: "Approved equipment providers",
                    trend: tr.owners,
                    section: "owners"
                },
                {
                    label: "Total Machinery Listings",
                    value: s.totalMachinery ?? 0,
                    icon: "tractor",
                    sub: `${s.rejectedMachinery || 0} rejected · preserved in logs`,
                    trend: tr.machinery,
                    section: "machinery"
                },
                {
                    label: "Total Bookings",
                    value: s.totalBookings ?? 0,
                    icon: "calendar-check",
                    sub: `${s.pendingBookings || 0} pending · ${s.acceptedBookings || 0} accepted`,
                    trend: tr.bookings,
                    section: "bookings"
                },
                {
                    label: "Pending Approvals",
                    value: s.pendingApprovals ?? ((s.pendingOwnerRequests || 0) + (s.pendingVerificationMachinery || 0)),
                    icon: "clock",
                    iconClass: "is-gold",
                    sub: `${s.pendingOwnerRequests || 0} owner req · ${s.pendingVerificationMachinery || 0} AI review`,
                    section: (s.pendingOwnerRequests || 0) > 0 ? "owners" : "ai-verification"
                },
                {
                    label: "Active Listings",
                    value: s.availableMachinery ?? 0,
                    icon: "check-circle",
                    sub: "Verified & currently available",
                    section: "machinery"
                },
                {
                    label: "Reported Issues",
                    value: s.reportedIssues ?? 0,
                    icon: "alert-triangle",
                    iconClass: (s.reportedIssues || 0) > 0 ? "is-danger" : "",
                    sub: `${s.openReports || 0} reports · ${s.openInquiries || 0} inquiries · ${s.flaggedMachinery || 0} flagged`,
                    section: "reports-messages"
                }
            ];

            const statGrid = node("div", undefined, "admin-stat-grid");
            kpis.forEach(item => {
                const card = node("article", undefined, "admin-stat-card is-clickable");
                const top = node("div", undefined, "admin-stat-top");
                top.append(node("span", item.label, "admin-stat-label"));
                const iconBox = node("span", undefined, `admin-stat-icon${item.iconClass ? ` ${item.iconClass}` : ""}`);
                iconBox.append(svgIcon(item.icon, ""));
                top.append(iconBox);

                const valRow = node("div", undefined, "admin-stat-value-row");
                valRow.append(node("strong", String(item.value), "admin-stat-value"));
                const trendBadge = formatTrendBadge(item.trend);
                if (trendBadge) valRow.append(trendBadge);

                card.append(top, valRow, node("span", item.sub, "admin-stat-sub"));
                card.addEventListener("click", () => renderSection(item.section));
                statGrid.append(card);
            });
            root.append(statGrid);

            // Analytics Summary + Booking Status Row
            const overviewGrid = node("div", undefined, "admin-overview-grid");

            const growthPanel = node("section", undefined, "admin-panel");
            const gHead = node("div", undefined, "admin-panel-head");
            const gCopy = document.createElement("div");
            gCopy.append(node("h2", "Platform Growth & Registration Trend"), node("p", "6-month real PostgreSQL activity", "admin-panel-sub"));
            gHead.append(gCopy, button("Full Analytics →", "admin-button-subtle admin-button-sm", () => renderSection("analytics")));
            growthPanel.append(gHead);
            if (analytics?.monthlySeries?.length) {
                growthPanel.append(createTrendLineChart(analytics.monthlySeries, [
                    { key: "newUsers", label: "New Users", color: "#087F5B" },
                    { key: "newMachinery", label: "Machinery", color: "#F2C14E" },
                    { key: "newBookings", label: "Bookings", color: "#103D30" }
                ]));
            } else {
                growthPanel.append(node("div", "Analytics trend unavailable.", "admin-state"));
            }

            const statusPanel = node("section", undefined, "admin-panel");
            const stHead = node("div", undefined, "admin-panel-head");
            const stCopy = document.createElement("div");
            stCopy.append(node("h2", "Bookings by Status"), node("p", "Live booking lifecycle breakdown", "admin-panel-sub"));
            stHead.append(stCopy, button("Manage Bookings →", "admin-button-subtle admin-button-sm", () => renderSection("bookings")));
            statusPanel.append(stHead);
            const statuses = Object.entries(overview?.bookingsByStatus || {});
            const maxStatus = Math.max(1, ...statuses.map(([, c]) => Number(c) || 0));
            const statusList = node("ul", undefined, "admin-booking-chart");
            statuses.forEach(([st, count]) => {
                const row = node("li", undefined, "admin-booking-chart-row");
                const meta = node("div", undefined, "admin-booking-chart-meta");
                meta.append(node("span", st), node("strong", String(count)));
                const track = node("span", undefined, "admin-booking-chart-track");
                const bar = node("span", undefined, "admin-booking-chart-bar");
                bar.style.width = `${Math.max(count > 0 ? 4 : 0, ((Number(count) || 0) / maxStatus) * 100)}%`;
                if (st === "cancelled" || st === "rejected") bar.style.background = "#B4322B";
                else if (st === "pending") bar.style.background = "#F2C14E";
                track.append(bar);
                row.append(meta, track);
                statusList.append(row);
            });
            statusPanel.append(statusList);
            overviewGrid.append(growthPanel, statusPanel);
            root.append(overviewGrid);

            // Pending Owner Requests + Recent Audit Activity Row
            const lowerGrid = node("div", undefined, "admin-overview-grid");

            const reqPanel = node("section", undefined, "admin-panel");
            const reqHead = node("div", undefined, "admin-panel-head");
            const reqCopy = document.createElement("div");
            reqCopy.append(node("h2", "Pending Owner Access Requests"), node("p", "Farmers requesting Machinery Owner privileges", "admin-panel-sub"));
            reqHead.append(reqCopy, button("View Queue →", "admin-button-subtle admin-button-sm", () => renderSection("owners")));
            reqPanel.append(reqHead);
            const reqItems = getItems(pendingReqData);
            if (!reqItems.length) {
                reqPanel.append(node("div", "No pending owner access requests.", "admin-state"));
            } else {
                const reqList = node("ul", undefined, "admin-activity-list");
                reqItems.forEach(item => {
                    const row = node("li", undefined, "admin-activity-item");
                    const left = document.createElement("div");
                    left.append(
                        node("strong", pick(item, ["name", "email"], "Applicant"), "admin-cell-primary"),
                        node("span", `${pick(item, ["email"], "—")} · ${formatDate(item.requested_at, true)}`, "admin-cell-secondary")
                    );
                    const btns = node("div", undefined, "admin-row-actions");
                    btns.append(
                        button("Approve", "admin-button-primary admin-button-sm", async () => {
                            const confirm = await openModal({
                                title: "Approve Owner Access",
                                message: `Grant Machinery Owner permissions to ${item.name || item.email}? Existing Farmer access will remain active.`,
                                confirmLabel: "Approve Owner"
                            });
                            if (!confirm.confirmed) return;
                            await performAction(
                                () => api(`/admin/owner-requests/${encodeURIComponent(item.id)}/approve`, sendJson("POST", {})),
                                "Owner access approved.",
                                renderOverview
                            );
                        }),
                        button("Reject", "admin-button-danger admin-button-sm", async () => {
                            const modal = await openModal({
                                title: "Reject Owner Access Request",
                                message: `Enter a rejection reason for ${item.name || item.email}.`,
                                confirmLabel: "Reject Request",
                                confirmClass: "admin-button-danger",
                                fields: [{ name: "reason", label: "Reason", type: "textarea", required: true, placeholder: "Provide rejection feedback…" }]
                            });
                            if (!modal.confirmed) return;
                            await performAction(
                                () => api(`/admin/owner-requests/${encodeURIComponent(item.id)}/reject`, sendJson("POST", { reason: modal.values.reason.trim() })),
                                "Owner access request rejected.",
                                renderOverview
                            );
                        })
                    );
                    row.append(left, btns);
                    reqList.append(row);
                });
                reqPanel.append(reqList);
            }

            const actPanel = node("section", undefined, "admin-panel");
            const actHead = node("div", undefined, "admin-panel-head");
            const actCopy = document.createElement("div");
            actCopy.append(node("h2", "Recent Audit Activity"), node("p", "Latest recorded administrative actions", "admin-panel-sub"));
            actHead.append(actCopy, button("Full Logs →", "admin-button-subtle admin-button-sm", () => renderSection("audit")));
            actPanel.append(actHead);
            const activities = Array.isArray(overview?.recentActivity) ? overview.recentActivity : [];
            if (!activities.length) {
                actPanel.append(node("div", "No recent audit events.", "admin-state"));
            } else {
                const actList = node("ul", undefined, "admin-activity-list");
                activities.forEach(item => {
                    const row = node("li", undefined, "admin-activity-item");
                    const left = document.createElement("div");
                    left.append(
                        node("strong", `${item.action}`, "admin-cell-primary"),
                        node("span", `${item.admin_name || "Admin"} → ${item.entity_type}${item.entity_id ? ` #${item.entity_id}` : ""}`, "admin-cell-secondary")
                    );
                    row.append(left, node("time", formatDate(item.created_at)));
                    actList.append(row);
                });
                actPanel.append(actList);
            }

            lowerGrid.append(reqPanel, actPanel);
            root.append(lowerGrid);
            content.removeAttribute("aria-busy");
            content.replaceChildren(root);
        } catch (error) {
            showState(errorText(error), true);
        }
    }

    // =========================================================================
    // 2. Users, Farmer Accounts & Machinery Owners Sections
    // =========================================================================
    async function openUserDetailsDrawer(userId) {
        openDrawer("USER PROFILE", `Account #${userId}`, node("div", "Loading profile from database…", "admin-state"));
        try {
            const data = await api(`/admin/users/${encodeURIComponent(userId)}`);
            const u = data?.user || {};
            const blocks = [];

            const profileGrid = node("div", undefined, "admin-profile-grid");
            const roles = (u.permitted_roles || u.allowed_roles || [u.role]).filter(Boolean);
            [
                ["Full Name", displayValue(u.name)],
                ["Email", displayValue(u.email)],
                ["Phone", displayValue(u.phone)],
                ["Account Status", u.is_suspended ? "Suspended" : "Active"],
                ["Permitted Roles", roles.join(", ") || "—"],
                ["Registered", formatDate(u.created_at)],
                ["Selected Location", displayValue(u.selected_location || u.farm_location)],
                ["Coordinates", u.selected_latitude != null ? `${u.selected_latitude}, ${u.selected_longitude}` : "—"]
            ].forEach(([k, v]) => {
                const item = node("div", undefined, "admin-profile-item");
                item.append(node("span", k), node("strong", v));
                profileGrid.append(item);
            });
            blocks.push(profileGrid);

            // Role management form
            const roleSection = node("section", undefined, "admin-drawer-section");
            roleSection.append(node("h3", "Marketplace Role Permissions"));
            const roleForm = node("form", undefined, "admin-role-options");
            ["farmer", "owner"].forEach(role => {
                const label = document.createElement("label");
                const cb = document.createElement("input");
                cb.type = "checkbox";
                cb.value = role;
                cb.checked = roles.includes(role);
                label.append(cb, document.createTextNode(` ${role[0].toUpperCase()}${role.slice(1)}`));
                roleForm.append(label);
            });
            roleForm.append(button("Update Roles", "admin-button-primary admin-button-sm", null, "submit"));
            roleForm.addEventListener("submit", async event => {
                event.preventDefault();
                const nextRoles = [...roleForm.querySelectorAll("input:checked")].map(i => i.value);
                if (!nextRoles.length) {
                    showToast("Select at least one role.", "error");
                    return;
                }
                const modal = await openModal({
                    title: "Update User Roles",
                    message: `Save roles [${nextRoles.join(", ")}] for ${u.name || u.email}?`,
                    confirmLabel: "Save Roles"
                });
                if (!modal.confirmed) return;
                await performAction(
                    () => api(`/admin/users/${encodeURIComponent(userId)}/roles`, sendJson("PATCH", { roles: nextRoles })),
                    "User roles updated.",
                    async () => {
                        await openUserDetailsDrawer(userId);
                        if (["users", "farmers", "owners"].includes(currentSection)) {
                            await renderUsersView(currentSection);
                        }
                    }
                );
            });
            roleSection.append(roleForm);
            blocks.push(roleSection);

            // Machinery & Bookings summary
            const mSection = node("section", undefined, "admin-drawer-section");
            mSection.append(node("h3", `Machinery Listings (${(data.machinery || []).length})`));
            if (!(data.machinery || []).length) {
                mSection.append(node("p", "No machinery listings owned by this account.", "admin-panel-sub"));
            } else {
                const list = node("ul", undefined, "admin-drawer-list");
                data.machinery.slice(0, 10).forEach(m => {
                    list.append(node("li", `#${m.id} · ${m.name} (${m.type}) · ${formatCurrency(m.price)}/${m.price_unit} · ${m.verification_status || "approved"}`));
                });
                mSection.append(list);
            }
            blocks.push(mSection);

            const bSection = node("section", undefined, "admin-drawer-section");
            bSection.append(node("h3", `Booking History (${(data.bookings || []).length})`));
            if (!(data.bookings || []).length) {
                bSection.append(node("p", "No bookings found for this account.", "admin-panel-sub"));
            } else {
                const list = node("ul", undefined, "admin-drawer-list");
                data.bookings.slice(0, 10).forEach(b => {
                    list.append(node("li", `Booking #${b.id} · ${b.machinery_name} · ${formatDate(b.booking_date, true)} · ${b.status} · ${formatCurrency(b.estimated_total)}`));
                });
                bSection.append(list);
            }
            blocks.push(bSection);

            // Action strip
            const actionStrip = node("div", undefined, "admin-row-actions");
            const suspended = Boolean(u.is_suspended);
            actionStrip.append(
                button(suspended ? "Activate Account" : "Deactivate Account", suspended ? "admin-button-primary" : "admin-button-danger", async () => {
                    const modal = await openModal({
                        title: suspended ? "Activate User Account" : "Deactivate User Account",
                        message: `${suspended ? "Restore platform access" : "Suspend platform access"} for ${u.name || u.email}?`,
                        confirmLabel: suspended ? "Activate Account" : "Deactivate Account",
                        confirmClass: suspended ? "admin-button-primary" : "admin-button-danger"
                    });
                    if (!modal.confirmed) return;
                    await performAction(
                        () => api(`/admin/users/${encodeURIComponent(userId)}/status`, sendJson("PATCH", { suspended: !suspended })),
                        `Account ${suspended ? "activated" : "suspended"}.`,
                        async () => {
                            await openUserDetailsDrawer(userId);
                            if (["users", "farmers", "owners"].includes(currentSection)) {
                                await renderUsersView(currentSection);
                            }
                        }
                    );
                }),
                button("Report User", "admin-button-gold", () => openCreateReportModal({ reportType: "user_report", targetUserId: userId, defaultSubject: `Report on user #${userId} (${u.name || u.email})` }))
            );
            blocks.push(actionStrip);

            openDrawer("USER PROFILE", displayValue(u.name, `User #${userId}`), blocks);
        } catch (error) {
            openDrawer("USER PROFILE", `Account #${userId}`, node("div", errorText(error), "admin-state admin-error"));
        }
    }

    async function renderUsersView(mode = "users") {
        const sectionKey = mode === "owner-requests" ? "owners" : mode;
        const state = ensureState(sectionKey);
        showSectionSkeleton("table");
        try {
            const params = new URLSearchParams();
            if (state.search) params.set("search", state.search);
            params.set("page", String(state.page));
            if (mode === "farmers") params.set("role", "farmer");
            else if (mode === "owners" || mode === "owner-requests") params.set("role", "owner");
            else if (state.role) params.set("role", state.role);
            if (state.status) params.set("status", state.status);
            params.set("sort", state.sort);
            params.set("order", state.order);

            const requestsPromise = (mode === "owners" || mode === "owner-requests")
                ? api(`/admin/owner-requests?status=${encodeURIComponent(state.type || "pending")}&page=1&limit=10`).catch(() => ({ items: [] }))
                : Promise.resolve(null);

            const [data, ownerRequestsData] = await Promise.all([
                api(`/admin/users?${params.toString()}`),
                requestsPromise
            ]);

            const root = document.createDocumentFragment();
            const headingMap = {
                users: ["User Management", "Search all marketplace users, inspect activity, manage roles, and activate or suspend accounts."],
                farmers: ["Farmer Accounts", "Registered farmers, farm service locations, and booking activity across AgriMachConnect."],
                owners: ["Machinery Owners", "Manage equipment owners and review Farmer requests for Machinery Owner permissions."]
            };
            const [title, desc] = headingMap[sectionKey] || headingMap.users;
            root.append(pageHeading(title, desc));

            // Pending Owner Requests panel at top of Machinery Owners section
            if (ownerRequestsData) {
                const reqPanel = node("section", undefined, "admin-panel");
                reqPanel.style.marginBottom = "18px";
                const reqHead = node("div", undefined, "admin-panel-head");
                const reqTitleWrap = document.createElement("div");
                reqTitleWrap.append(
                    node("h2", "Owner Access Requests"),
                    node("p", "Review applications from existing Farmers requesting Owner listing access.", "admin-panel-sub")
                );
                const reqStatusFilter = makeControl("Filter", state.type || "pending", {
                    choices: [
                        ["pending", "Pending"],
                        ["approved", "Approved"],
                        ["rejected", "Rejected"],
                        ["revoked", "Revoked"],
                        ["all", "All requests"]
                    ],
                    className: "admin-filter"
                });
                reqStatusFilter.control.addEventListener("change", () => {
                    state.type = reqStatusFilter.control.value;
                    renderUsersView("owners");
                });
                reqHead.append(reqTitleWrap, reqStatusFilter.label);
                reqPanel.append(reqHead);

                const reqItems = getItems(ownerRequestsData);
                if (!reqItems.length) {
                    reqPanel.append(node("div", "No owner access requests match this filter.", "admin-state"));
                } else {
                    const reqScroll = node("div", undefined, "admin-table-scroll");
                    const reqTable = node("table", undefined, "admin-table");
                    const thead = document.createElement("thead");
                    const hr = document.createElement("tr");
                    ["Applicant", "Phone", "Current Roles", "Requested", "Status", "Actions"].forEach(h => hr.append(node("th", h)));
                    thead.append(hr);
                    reqTable.append(thead);
                    const tbody = document.createElement("tbody");
                    reqItems.forEach(item => {
                        const row = document.createElement("tr");
                        const appCell = document.createElement("td");
                        appCell.append(node("span", pick(item, ["name"], "Applicant"), "admin-cell-primary"), node("span", pick(item, ["email"], "—"), "admin-cell-secondary"));
                        row.append(appCell);
                        textCell(row, pick(item, ["phone"], "—"));
                        textCell(row, Array.isArray(item.current_roles) ? item.current_roles.join(", ") : "—");
                        textCell(row, formatDate(item.requested_at));
                        const stCell = document.createElement("td");
                        stCell.append(badge(item.status || "pending"));
                        row.append(stCell);

                        const actions = [{
                            label: "Inspect",
                            handler: () => openUserDetailsDrawer(item.user_id)
                        }];
                        if (String(item.status || "").toLowerCase() === "pending") {
                            actions.push({
                                label: "Approve",
                                className: "admin-button-primary",
                                handler: async () => {
                                    const modal = await openModal({
                                        title: "Approve Owner Access",
                                        message: `Grant Machinery Owner access to ${item.name || item.email}?`,
                                        confirmLabel: "Approve"
                                    });
                                    if (!modal.confirmed) return;
                                    await performAction(
                                        () => api(`/admin/owner-requests/${encodeURIComponent(item.id)}/approve`, sendJson("POST", {})),
                                        "Owner access approved.",
                                        () => renderUsersView("owners")
                                    );
                                }
                            });
                            actions.push({
                                label: "Reject",
                                className: "admin-button-danger",
                                handler: async () => {
                                    const modal = await openModal({
                                        title: "Reject Owner Request",
                                        message: `Provide a reason for rejecting ${item.name || item.email}.`,
                                        confirmLabel: "Reject",
                                        confirmClass: "admin-button-danger",
                                        fields: [{ name: "reason", label: "Rejection reason", type: "textarea", required: true }]
                                    });
                                    if (!modal.confirmed) return;
                                    await performAction(
                                        () => api(`/admin/owner-requests/${encodeURIComponent(item.id)}/reject`, sendJson("POST", { reason: modal.values.reason.trim() })),
                                        "Owner request rejected.",
                                        () => renderUsersView("owners")
                                    );
                                }
                            });
                        }
                        actionCell(row, actions);
                        tbody.append(row);
                    });
                    reqTable.append(tbody);
                    reqScroll.append(reqTable);
                    reqPanel.append(reqScroll);
                }
                root.append(reqPanel);
            }

            const toolbarRoot = document.createElement("div");
            const filters = [
                { key: "status", label: "Account status", choices: [["", "All statuses"], ["active", "Active"], ["suspended", "Suspended"]] }
            ];
            if (sectionKey === "users") {
                filters.unshift({ key: "role", label: "Role", choices: [["", "All roles"], ["farmer", "Farmer"], ["owner", "Owner"]] });
            }
            setToolbar(toolbarRoot, state, () => renderUsersView(sectionKey), {
                searchPlaceholder: "Name, email, location or user ID",
                filters,
                sortChoices: [
                    ["created", "Registration Date"],
                    ["name", "Name"],
                    ["email", "Email"],
                    ["status", "Status"]
                ]
            });
            root.append(toolbarRoot);

            const items = getItems(data);
            const pagination = getPagination(data, items.length, state.page);
            root.append(tablePanel(["User Profile", "Role", "Registration Date", "Account Status", "Location", "Actions"], items, (row, item) => {
                const id = pick(item, ["id", "userId"], "");
                const userName = pick(item, ["name", "fullName"], "Unknown user");

                const profileTd = document.createElement("td");
                const cellWrap = node("div", undefined, "admin-user-cell");
                const avatarBox = node("span", undefined, "admin-user-avatar-sm");
                const safeAvatar = safeAdminImageSrc(item.avatar_url);
                if (safeAvatar) {
                    const img = document.createElement("img");
                    img.src = safeAvatar;
                    img.alt = userName;
                    avatarBox.append(img);
                } else {
                    avatarBox.textContent = userName.slice(0, 1).toUpperCase();
                }
                const info = document.createElement("div");
                info.append(node("span", userName, "admin-cell-primary"), node("span", `${pick(item, ["email"], "—")}${item.phone ? ` · ${item.phone}` : ""}`, "admin-cell-secondary"));
                cellWrap.append(avatarBox, info);
                profileTd.append(cellWrap);
                row.append(profileTd);

                const roles = Array.isArray(item.permitted_roles) ? item.permitted_roles
                    : Array.isArray(item.allowed_roles) ? item.allowed_roles
                        : [item.role].filter(Boolean);
                const roleTd = document.createElement("td");
                roleTd.append(badge(roles.map(r => r[0].toUpperCase() + r.slice(1)).join(" + "), roles.includes("owner") ? "approved" : "pending"));
                row.append(roleTd);

                textCell(row, formatDate(pick(item, ["created_at", "createdAt"], ""), true));

                const suspended = Boolean(item.is_suspended);
                const statusTd = document.createElement("td");
                statusTd.append(badge(suspended ? "Suspended" : "Active", suspended ? "suspended" : "active"));
                row.append(statusTd);

                textCell(row, pick(item, ["location", "selected_location", "farm_location"], "Not set"));

                actionCell(row, [
                    {
                        label: "View Profile",
                        handler: () => openUserDetailsDrawer(id)
                    },
                    {
                        label: suspended ? "Activate" : "Deactivate",
                        className: suspended ? "admin-button-primary" : "admin-button-danger",
                        handler: async () => {
                            const modal = await openModal({
                                title: suspended ? "Activate User Account" : "Deactivate User Account",
                                message: `Are you sure you want to ${suspended ? "reactivate" : "suspend"} ${userName}?`,
                                confirmLabel: suspended ? "Activate" : "Deactivate",
                                confirmClass: suspended ? "admin-button-primary" : "admin-button-danger"
                            });
                            if (!modal.confirmed) return;
                            await performAction(
                                () => api(`/admin/users/${encodeURIComponent(id)}/status`, sendJson("PATCH", { suspended: !suspended })),
                                `User ${suspended ? "activated" : "deactivated"}.`,
                                () => renderUsersView(sectionKey)
                            );
                        }
                    }
                ]);
            }, pagination, () => renderUsersView(sectionKey)));

            content.removeAttribute("aria-busy");
            content.replaceChildren(root);
        } catch (error) {
            showState(errorText(error), true);
        }
    }

    // =========================================================================
    // 3. Machinery Management & Details Drawer + AI Verification Workspace
    // =========================================================================
    async function openMachineryDetailsDrawer(machineryId, onUpdated) {
        openDrawer("MACHINERY LISTING", `Listing #${machineryId}`, node("div", "Loading machinery details and review history…", "admin-state"));
        try {
            const data = await api(`/admin/machinery/${encodeURIComponent(machineryId)}`);
            const m = data?.machinery || {};
            const blocks = [];

            const safeSrc = safeAdminImageSrc(m.image_url);
            if (safeSrc) {
                const img = document.createElement("img");
                img.src = safeSrc;
                img.alt = m.name || "Machinery image";
                img.className = "admin-drawer-image";
                blocks.push(img);
            }

            const verMeta = formatVerificationBadgeInfo(m);
            const grid = node("div", undefined, "admin-profile-grid");
            [
                ["Machinery Title", displayValue(m.name)],
                ["Category", displayValue(m.type)],
                ["Owner", `${displayValue(m.owner_name)} (#${displayValue(m.owner_id)})`],
                ["Owner Contact", `${displayValue(m.owner_email)}${m.owner_phone ? ` · ${m.owner_phone}` : ""}`],
                ["Rental Rate", `${formatCurrency(m.price)} / ${m.price_unit || "day"}`],
                ["Location", displayValue(m.location)],
                ["Verification Result", verMeta.label],
                ["Processing Duration", formatDurationMs(m.verification_elapsed_ms ?? m.verification_duration_ms)],
                ["Verification Date", formatDate(m.verified_at || m.verification_completed_at || m.verification_started_at || m.created_at)],
                ["Availability", m.availability ? "Available" : "Unavailable"],
                ["Publication", m.admin_active ? "Published" : "Hidden / Blocked"]
            ].forEach(([k, v]) => {
                const card = node("div", undefined, "admin-profile-item");
                card.append(node("span", k), node("strong", v));
                grid.append(card);
            });
            blocks.push(grid);

            if (m.description || m.ai_detected_category || m.verification_confidence != null || m.score_explanation) {
                const aiSec = node("section", undefined, "admin-drawer-section");
                aiSec.append(node("h3", "Listing & AI Verification Metadata"));
                if (m.description) aiSec.append(node("p", m.description, "admin-panel-sub"));
                const scorePct = m.verification_confidence != null ? `${Math.round(Number(m.verification_confidence) * 100)}%` : "Not scored";
                aiSec.append(node("p", `Detected Category: ${displayValue(m.ai_detected_category, "—")} · Model Similarity Score: ${scorePct} (heuristic model score, not a guaranteed probability)`));
                if (m.score_explanation) {
                    aiSec.append(node("p", m.score_explanation, "admin-panel-sub"));
                }
                if (m.admin_verification_note || m.verification_reason || m.verification_last_error) {
                    aiSec.append(node("p", `Latest Note: ${m.admin_verification_note || m.verification_last_error || m.verification_reason}`, "admin-panel-sub"));
                }
                if (m.is_flagged) {
                    aiSec.append(node("p", `Flagged Reason: ${m.flag_reason || "Flagged by admin"}`, "admin-message is-error"));
                }
                blocks.push(aiSec);
            }

            const histSec = node("section", undefined, "admin-drawer-section");
            histSec.append(node("h3", `Preserved Review & Verification History (${(data.verificationHistory || []).length})`));
            if (!(data.verificationHistory || []).length) {
                histSec.append(node("p", "No verification history records yet.", "admin-panel-sub"));
            } else {
                const ul = node("ul", undefined, "admin-drawer-list");
                data.verificationHistory.forEach(entry => {
                    const scoreStr = entry.confidence != null ? ` · Model score: ${Math.round(Number(entry.confidence) * 100)}%` : "";
                    const durStr = entry.processing_duration_ms != null ? ` · ${formatDurationMs(entry.processing_duration_ms)}` : "";
                    const attStr = entry.attempt_number ? ` · Attempt #${entry.attempt_number}` : "";
                    ul.append(node("li", `${formatDate(entry.created_at)} · ${entry.verification_status}${scoreStr}${durStr}${attStr} — ${displayValue(entry.error_message || entry.reason || entry.admin_note, "No note")}`));
                });
                histSec.append(ul);
            }
            blocks.push(histSec);

            const reloadBoth = async () => {
                await openMachineryDetailsDrawer(machineryId, onUpdated);
                if (onUpdated) await onUpdated();
            };

            const actionStrip = node("div", undefined, "admin-row-actions");
            actionStrip.append(
                button("Approve & Publish", "admin-button-primary admin-button-sm", async () => {
                    const modal = await openModal({
                        title: "Approve Machinery Listing",
                        message: `Verify and publish "${m.name}" to the marketplace?`,
                        confirmLabel: "Approve & Publish"
                    });
                    if (!modal.confirmed) return;
                    await performAction(
                        () => api(`/admin/machinery/${encodeURIComponent(machineryId)}/verify`, sendJson("POST", { status: "approved" })),
                        "Machinery approved and published.",
                        reloadBoth
                    );
                }),
                button("Reject Listing", "admin-button-danger admin-button-sm", async () => {
                    const modal = await openModal({
                        title: "Reject Machinery Listing",
                        message: `Reject "${m.name}"? The record and images will be preserved for review history, but hidden from Farmers.`,
                        confirmLabel: "Reject Listing",
                        confirmClass: "admin-button-danger",
                        fields: [{ name: "note", label: "Rejection reason", type: "textarea", required: true, placeholder: "Explain why this listing was rejected…" }]
                    });
                    if (!modal.confirmed) return;
                    await performAction(
                        () => api(`/admin/machinery/${encodeURIComponent(machineryId)}/verify`, sendJson("POST", { status: "rejected", note: modal.values.note.trim() })),
                        "Machinery listing rejected and preserved in review history.",
                        reloadBoth
                    );
                }),
                button(m.is_flagged ? "Clear Flag" : "Flag Suspicious", "admin-button-gold admin-button-sm", async () => {
                    if (m.is_flagged) {
                        const modal = await openModal({
                            title: "Clear Listing Flag",
                            message: `Remove suspicious flag from "${m.name}"?`,
                            confirmLabel: "Clear Flag"
                        });
                        if (!modal.confirmed) return;
                        await performAction(
                            () => api(`/admin/machinery/${encodeURIComponent(machineryId)}/flag`, sendJson("PATCH", { flagged: false })),
                            "Flag cleared.",
                            reloadBoth
                        );
                    } else {
                        const modal = await openModal({
                            title: "Flag Suspicious Listing",
                            message: `Flag "${m.name}" for moderation investigation?`,
                            confirmLabel: "Flag Listing",
                            confirmClass: "admin-button-gold",
                            fields: [{ name: "reason", label: "Flag reason", type: "textarea", required: true, placeholder: "Duplicate photo, misleading price, etc." }]
                        });
                        if (!modal.confirmed) return;
                        await performAction(
                            () => api(`/admin/machinery/${encodeURIComponent(machineryId)}/flag`, sendJson("PATCH", { flagged: true, reason: modal.values.reason.trim() })),
                            "Listing flagged for investigation.",
                            reloadBoth
                        );
                    }
                })
            );
            blocks.push(actionStrip);

            openDrawer("MACHINERY LISTING", displayValue(m.name, `Listing #${machineryId}`), blocks);
        } catch (error) {
            openDrawer("MACHINERY LISTING", `Listing #${machineryId}`, node("div", errorText(error), "admin-state admin-error"));
        }
    }

    async function renderMachinery() {
        const section = "machinery";
        const state = ensureState(section);
        showSectionSkeleton("table");
        try {
            const params = new URLSearchParams();
            if (state.search) params.set("search", state.search);
            if (state.category) params.set("category", state.category);
            if (state.verification_status) params.set("verification_status", state.verification_status);
            if (state.status) params.set("status", state.status);
            params.set("page", String(state.page));

            const data = await api(`/admin/machinery?${params.toString()}`);
            const items = getItems(data);
            const pagination = getPagination(data, items.length, state.page);

            const root = document.createDocumentFragment();
            root.append(pageHeading("Machinery Management", "Monitor equipment listings, filter categories, flag suspicious items, and manage approvals.", [
                button("Open AI Verification Queue", "admin-button-primary", () => renderSection("ai-verification"))
            ]));

            const toolbarRoot = document.createElement("div");
            setToolbar(toolbarRoot, state, renderMachinery, {
                searchPlaceholder: "Machinery name, owner, location or ID",
                filters: [
                    {
                        key: "category",
                        label: "Category",
                        choices: [["", "All categories"], ...MACHINERY_CATEGORIES.map(c => [c, c])]
                    },
                    {
                        key: "verification_status",
                        label: "Verification",
                        choices: [
                            ["", "All verification states"],
                            ["needs_review", "Needs Review"],
                            ["processing", "Processing"],
                            ["failed", "Failed Jobs"],
                            ["approved", "Approved"],
                            ["pending_review", "Pending Review"],
                            ["manual_review", "Manual Review"],
                            ["rejected", "Rejected (Preserved)"]
                        ]
                    },
                    {
                        key: "status",
                        label: "State",
                        choices: [
                            ["", "All states"],
                            ["active", "Published"],
                            ["inactive", "Hidden / Deactivated"],
                            ["flagged", "Flagged Suspicious"]
                        ]
                    }
                ]
            });
            root.append(toolbarRoot);

            root.append(tablePanel(["Machinery", "Owner", "Category", "Location", "Rental Price", "Verification", "Availability", "Actions"], items, (row, item) => {
                const id = pick(item, ["id", "machineryId"], "");
                const title = pick(item, ["name", "title"], "Machinery listing");

                const listTd = document.createElement("td");
                const wrap = node("div", undefined, "admin-listing-cell");
                const safeSrc = safeAdminImageSrc(pick(item, ["image_url", "imageUrl"], ""));
                if (safeSrc) {
                    const img = document.createElement("img");
                    img.src = safeSrc;
                    img.alt = title;
                    img.loading = "lazy";
                    img.className = "admin-listing-thumbnail";
                    wrap.append(img);
                } else {
                    const fallback = node("span", undefined, "admin-listing-thumb-fallback");
                    fallback.append(svgIcon("tractor", ""));
                    wrap.append(fallback);
                }
                const titleInfo = document.createElement("div");
                titleInfo.append(node("span", title, "admin-cell-primary"));
                titleInfo.append(node("span", `#${id}${item.brand ? ` · ${item.brand}` : ""}${item.is_flagged ? " · FLAGGED" : ""}`, "admin-cell-secondary"));
                wrap.append(titleInfo);
                listTd.append(wrap);
                row.append(listTd);

                const ownerTd = document.createElement("td");
                ownerTd.append(node("span", displayValue(item.owner_name, "—"), "admin-cell-primary"), node("span", displayValue(item.owner_email, `#${item.owner_id}`), "admin-cell-secondary"));
                row.append(ownerTd);

                textCell(row, pick(item, ["type", "category"], "—"));
                textCell(row, displayValue(item.location, "—"));
                textCell(row, `${formatCurrency(item.price)} / ${item.price_unit || "day"}`);

                const verTd = document.createElement("td");
                const verStatus = String(item.verification_status || "approved").toLowerCase();
                const verMeta = formatVerificationBadgeInfo(item);
                verTd.append(badge(verMeta.label, verMeta.variant));
                if (item.is_flagged) {
                    const fl = badge("Flagged", "flagged");
                    fl.style.marginLeft = "4px";
                    verTd.append(fl);
                }
                row.append(verTd);

                const availTd = document.createElement("td");
                const active = item.admin_active !== false;
                availTd.append(badge(active && item.availability ? "Available" : active ? "Unavailable" : "Blocked", active && item.availability ? "active" : "inactive"));
                row.append(availTd);

                const actions = [
                    {
                        label: "View",
                        handler: () => openMachineryDetailsDrawer(id, renderMachinery)
                    }
                ];
                if (verStatus !== "approved") {
                    actions.push({
                        label: "Approve",
                        className: "admin-button-primary",
                        handler: async () => {
                            const modal = await openModal({
                                title: "Approve Machinery",
                                message: `Approve and publish "${title}"?`,
                                confirmLabel: "Approve"
                            });
                            if (!modal.confirmed) return;
                            await performAction(
                                () => api(`/admin/machinery/${encodeURIComponent(id)}/verify`, sendJson("POST", { status: "approved" })),
                                "Machinery approved and published.",
                                renderMachinery
                            );
                        }
                    });
                }
                if (verStatus !== "rejected") {
                    actions.push({
                        label: "Reject",
                        className: "admin-button-danger",
                        handler: async () => {
                            const modal = await openModal({
                                title: "Reject Machinery",
                                message: `Reject "${title}"? The listing record and photo remain preserved in history.`,
                                confirmLabel: "Reject",
                                confirmClass: "admin-button-danger",
                                fields: [{ name: "note", label: "Rejection reason", type: "textarea", placeholder: "Non-agricultural equipment, blurry or mismatched image…" }]
                            });
                            if (!modal.confirmed) return;
                            await performAction(
                                () => api(`/admin/machinery/${encodeURIComponent(id)}/verify`, sendJson("POST", { status: "rejected", note: modal.values.note.trim() })),
                                "Machinery listing rejected and blocked.",
                                renderMachinery
                            );
                        }
                    });
                }
                actions.push({
                    label: item.is_flagged ? "Unflag" : "Flag",
                    className: "admin-button-gold",
                    handler: async () => {
                        if (item.is_flagged) {
                            const modal = await openModal({
                                title: "Clear Suspicious Flag",
                                message: `Clear suspicious listing flag on "${title}"?`,
                                confirmLabel: "Clear Flag"
                            });
                            if (!modal.confirmed) return;
                            await performAction(
                                () => api(`/admin/machinery/${encodeURIComponent(id)}/flag`, sendJson("PATCH", { flagged: false })),
                                "Flag cleared.",
                                renderMachinery
                            );
                        } else {
                            const modal = await openModal({
                                title: "Flag Suspicious Listing",
                                message: `Flag "${title}" as suspicious for admin review.`,
                                confirmLabel: "Flag Listing",
                                confirmClass: "admin-button-gold",
                                fields: [{ name: "reason", label: "Reason", type: "textarea", required: true, placeholder: "Describe suspicious behavior or mismatch…" }]
                            });
                            if (!modal.confirmed) return;
                            await performAction(
                                () => api(`/admin/machinery/${encodeURIComponent(id)}/flag`, sendJson("PATCH", { flagged: true, reason: modal.values.reason.trim() })),
                                "Listing flagged for review.",
                                renderMachinery
                            );
                        }
                    }
                });
                actionCell(row, actions);
            }, pagination, renderMachinery));

            content.removeAttribute("aria-busy");
            content.replaceChildren(root);
        } catch (error) {
            showState(errorText(error), true);
        }
    }

    // =========================================================================
    // 4. Dedicated AI Machinery Verification Workspace
    // =========================================================================
    let aiVerifyPollInFlight = false;

    async function renderAiVerification(options = {}) {
        const silent = Boolean(options && options.silent);
        const section = "ai-verification";
        const state = ensureState(section);
        if (!state.verification_status) {
            state.verification_status = "all";
        }
        if (silent) {
            if (currentSection !== section || aiVerifyPollInFlight) return;
            const modalOpen = !document.getElementById("adminModalBackdrop")?.hidden;
            const drawerOpen = !document.getElementById("adminDrawer")?.hidden;
            const toolbarHost = document.getElementById("adminAiToolbarHost");
            if (modalOpen || drawerOpen) return;
            if (toolbarHost && toolbarHost.contains(document.activeElement)) return;
        } else {
            showSectionSkeleton("table");
        }

        aiVerifyPollInFlight = true;
        try {
            const filterVal = state.verification_status === "all" ? "" : state.verification_status;
            const params = new URLSearchParams();
            if (state.search) params.set("search", state.search);
            if (filterVal) params.set("verification_status", filterVal);
            params.set("page", String(state.page));

            const data = await api(`/admin/ai-verification?${params.toString()}`);
            if (currentSection !== section) return;

            const summary = data?.summary || {};
            const queueHealth = data?.queueHealth || {};
            const aiHealth = data?.aiHealth || { online: false, status: "offline", model: "openai/clip-vit-large-patch14" };
            const items = getItems(data);
            const pagination = getPagination(data, items.length, state.page);

            const renderBodyContent = targetHost => {
                const bodyFrag = document.createDocumentFragment();

                // 6 Summary KPI Cards (clickable to filter queue)
                const kpiGrid = node("div", undefined, "admin-ai-stats-grid");
                const kpiDefs = [
                    {
                        label: "Total Verified",
                        value: summary.totalVerified ?? 0,
                        sub: `${summary.totalTracked ?? 0} total machinery records`,
                        filter: "all"
                    },
                    {
                        label: "Approved Listings",
                        value: summary.approved ?? 0,
                        sub: "High-confidence agri equipment",
                        filter: "approved"
                    },
                    {
                        label: "Pending Review",
                        value: summary.pendingReview ?? 0,
                        sub: "Uncertain · awaiting admin",
                        iconClass: (summary.pendingReview || 0) > 0 ? "is-gold" : "",
                        filter: "pending_review"
                    },
                    {
                        label: "Rejected Listings",
                        value: summary.rejected ?? 0,
                        sub: "Blocked · images preserved",
                        iconClass: (summary.rejected || 0) > 0 ? "is-danger" : "",
                        filter: "rejected"
                    },
                    {
                        label: "Processing",
                        value: summary.processing ?? 0,
                        sub: (summary.processingOver60s || 0) > 0
                            ? `⚠ ${summary.processingOver60s} over 60s target`
                            : "Target completion < 60s",
                        filter: "processing"
                    },
                    {
                        label: "Failed Jobs",
                        value: summary.failed ?? 0,
                        sub: `${queueHealth.avgDurationMs ? `Avg ${formatDurationMs(queueHealth.avgDurationMs)} · ` : ""}Retry or review`,
                        iconClass: (summary.failed || 0) > 0 ? "is-danger" : "",
                        filter: "failed"
                    }
                ];

                kpiDefs.forEach(kpi => {
                    const card = node("article", undefined, "admin-stat-card is-clickable");
                    if (state.verification_status === kpi.filter) {
                        card.style.borderColor = "var(--adm-emerald)";
                    }
                    const top = node("div", undefined, "admin-stat-top");
                    top.append(node("span", kpi.label, "admin-stat-label"));
                    const valRow = node("div", undefined, "admin-stat-value-row");
                    valRow.append(node("strong", String(kpi.value), "admin-stat-value"));
                    card.append(top, valRow, node("span", kpi.sub, "admin-stat-sub"));
                    card.addEventListener("click", () => {
                        state.verification_status = kpi.filter;
                        state.page = 1;
                        renderAiVerification();
                    });
                    kpiGrid.append(card);
                });
                bodyFrag.append(kpiGrid);

                const healthBar = node("div", undefined, "admin-ai-header-bar");
                const leftHealth = document.createElement("div");
                leftHealth.append(
                    badge(aiHealth?.online ? "Local CLIP Verifier Online" : "Local CLIP Offline — Queue Retrying / Manual Review Active", aiHealth?.online ? "approved" : "pending"),
                    node(
                        "p",
                        `Model: ${aiHealth?.model || "openai/clip-vit-large-patch14"} (${aiHealth?.device || "cpu"}) · Queue: ${queueHealth.queuedJobs || 0} queued, ${queueHealth.runningJobs || 0} running · Similarity scores are heuristic indicators, never guaranteed probabilities.`,
                        "admin-panel-sub"
                    )
                );
                const rightActions = node("div", undefined, "admin-ai-header-actions");
                const livePill = node("span", "Live Sync: Every 3s", "admin-ai-live-pill");
                rightActions.append(livePill, button("Refresh Queue", "admin-button-subtle admin-button-sm", () => renderAiVerification()));
                healthBar.append(leftHealth, rightActions);
                bodyFrag.append(healthBar);

                if (!items.length) {
                    const emptyPanel = node("section", undefined, "admin-panel");
                    emptyPanel.append(node("div", "No machinery listings match this verification filter.", "admin-state"));
                    bodyFrag.append(emptyPanel);
                } else {
                    const grid = node("div", undefined, "admin-ai-queue-grid");
                    items.forEach(item => {
                        const id = item.id;
                        const title = displayValue(item.name, `Listing #${id}`);
                        const card = node("article", undefined, "admin-ai-card");

                        const media = node("div", undefined, "admin-ai-media");
                        const safeSrc = safeAdminImageSrc(item.image_url);
                        if (safeSrc) {
                            const img = document.createElement("img");
                            img.src = safeSrc;
                            img.alt = title;
                            img.loading = "lazy";
                            media.append(img);
                        } else {
                            const ph = node("div", undefined, "admin-ai-media-placeholder");
                            ph.append(svgIcon("tractor", "admin-nav-svg"), node("span", "No photo uploaded"));
                            media.append(ph);
                        }
                        const mediaBadges = node("div", undefined, "admin-ai-media-badges");
                        const verMeta = formatVerificationBadgeInfo(item);
                        const verStatus = String(item.verification_status || "approved").toLowerCase();
                        mediaBadges.append(badge(item.type || "Equipment", "active"), badge(verMeta.label, verMeta.variant));
                        media.append(mediaBadges);

                        const subImgs = Array.isArray(item.submitted_images) ? item.submitted_images : [];
                        if (subImgs.length > 1) {
                            media.append(node("span", `${subImgs.length} photos`, "admin-ai-photo-count"));
                        }

                        const body = node("div", undefined, "admin-ai-body");
                        const headerBlock = document.createElement("div");
                        headerBlock.append(
                            node("strong", `${title}${item.brand || item.model ? ` (${[item.brand, item.model].filter(Boolean).join(" ")})` : ""}`, "admin-cell-primary"),
                            node("span", `#${id} · ${displayValue(item.type)} · ${formatCurrency(item.price)}/${item.price_unit || "day"} · ${displayValue(item.location)}`, "admin-cell-secondary")
                        );
                        body.append(headerBlock);

                        const ownerBox = node("div", undefined, "admin-ai-owner-meta");
                        ownerBox.append(
                            node("strong", `Owner: ${displayValue(item.owner_name, "Unknown")} (#${displayValue(item.owner_id)})`),
                            node("span", `${displayValue(item.owner_email, "No email")}${item.owner_phone ? ` · ${item.owner_phone}` : ""}`)
                        );
                        body.append(ownerBox);

                        if (item.description) {
                            body.append(node("p", item.description, "admin-panel-sub"));
                        }

                        const timingRow = node("div", undefined, "admin-ai-timing-row");
                        const dateVal = item.verified_at || item.verification_completed_at || item.verification_started_at || item.created_at;
                        const durVal = formatDurationMs(item.verification_elapsed_ms ?? item.verification_duration_ms);
                        const attemptsLabel = item.verification_attempts ? ` · Attempts: ${item.verification_attempts}` : "";
                        timingRow.append(
                            node("span", `${verStatus === "processing" ? "Started" : "Verified"}: ${formatDate(dateVal)}`),
                            node("strong", `Duration: ${durVal}${attemptsLabel}`)
                        );
                        body.append(timingRow);

                        const scoreBox = node("div", undefined, "admin-ai-score-box");
                        const hasScore = item.verification_confidence != null && Number.isFinite(Number(item.verification_confidence));
                        const scorePct = verStatus === "processing"
                            ? (item.verification_over_60s ? "Processing (>60s)" : "Processing…")
                            : hasScore
                                ? `${Math.round(Number(item.verification_confidence) * 100)}%`
                                : "Not scored";
                        const scoreHead = node("div", undefined, "admin-ai-score-head");
                        scoreHead.append(
                            node("span", `AI Detection: ${displayValue(item.ai_detected_category, "Awaiting inference")}`),
                            node("strong", scorePct)
                        );
                        const scoreTrack = node("span", undefined, "admin-booking-chart-track");
                        const scoreBar = node("span", undefined, "admin-booking-chart-bar");
                        scoreBar.style.width = hasScore && verStatus !== "processing"
                            ? `${Math.max(4, Math.min(100, Math.round(Number(item.verification_confidence) * 100)))}%`
                            : "0%";
                        scoreTrack.append(scoreBar);
                        scoreBox.append(
                            scoreHead,
                            scoreTrack,
                            node("span", item.score_explanation || "CLIP similarity score (heuristic indicator — never treated as a guaranteed probability).", "admin-ai-score-disclaimer")
                        );
                        const reasonText = item.correction_note || item.admin_verification_note || item.verification_last_error || item.verification_reason;
                        if (reasonText) {
                            scoreBox.append(node("span", reasonText, "admin-ai-reason"));
                        }
                        body.append(scoreBox);

                        const actions = node("div", undefined, "admin-ai-actions");
                        actions.append(
                            button("Approve", "admin-button-primary admin-button-sm", async () => {
                                const modal = await openModal({
                                    title: "Approve Machinery Verification",
                                    message: `Approve "${title}" and publish it on the AgriMachConnect marketplace?`,
                                    confirmLabel: "Approve & Publish"
                                });
                                if (!modal.confirmed) return;
                                await performAction(
                                    () => api(`/admin/machinery/${encodeURIComponent(id)}/verify`, sendJson("POST", { status: "approved" })),
                                    "Listing approved and published.",
                                    () => renderAiVerification()
                                );
                            }),
                            button("Request Correction", "admin-button-gold admin-button-sm", async () => {
                                const modal = await openModal({
                                    title: "Request Listing Correction",
                                    message: `Hold "${title}" and record correction feedback without deleting the listing or photo.`,
                                    confirmLabel: "Send Correction Note",
                                    confirmClass: "admin-button-gold",
                                    fields: [{ name: "note", label: "Correction needed from owner", type: "textarea", required: true, placeholder: "e.g. Upload a clearer full-machine side photo matching the selected category…" }]
                                });
                                if (!modal.confirmed) return;
                                await performAction(
                                    () => api(`/admin/machinery/${encodeURIComponent(id)}/verify`, sendJson("POST", { status: "correction", note: modal.values.note.trim() })),
                                    "Correction requested and recorded in review history.",
                                    () => renderAiVerification()
                                );
                            }),
                            button("Reject", "admin-button-danger admin-button-sm", async () => {
                                const modal = await openModal({
                                    title: "Reject Machinery Verification",
                                    message: `Reject "${title}"? Listing and images will remain preserved in history.`,
                                    confirmLabel: "Reject Listing",
                                    confirmClass: "admin-button-danger",
                                    fields: [{ name: "note", label: "Rejection reason", type: "textarea", required: true, placeholder: "Reason for rejecting this listing…" }]
                                });
                                if (!modal.confirmed) return;
                                await performAction(
                                    () => api(`/admin/machinery/${encodeURIComponent(id)}/verify`, sendJson("POST", { status: "rejected", note: modal.values.note.trim() })),
                                    "Listing rejected and archived in verification history.",
                                    () => renderAiVerification()
                                );
                            })
                        );
                        if (verStatus === "failed" || verStatus === "pending_review" || verStatus === "manual_review" || verStatus === "rejected") {
                            actions.append(
                                button("Retry AI", "admin-button-subtle admin-button-sm", async () => {
                                    await performAction(
                                        () => api(`/admin/machinery/${encodeURIComponent(id)}/reverify`, sendJson("POST", { force: true })),
                                        "AI re-verification job queued.",
                                        () => renderAiVerification()
                                    );
                                })
                            );
                        }
                        actions.append(
                            button("Details", "admin-button-sm", () => openMachineryDetailsDrawer(id, () => renderAiVerification()))
                        );

                        card.append(media, body, actions);
                        grid.append(card);
                    });
                    bodyFrag.append(grid);
                    const pagPanel = node("section", undefined, "admin-table-panel");
                    pagPanel.style.marginTop = "16px";
                    pagPanel.append(makePagination(pagination, () => renderAiVerification()));
                    bodyFrag.append(pagPanel);
                }

                targetHost.replaceChildren(bodyFrag);
            };

            const existingResultsHost = document.getElementById("adminAiResultsHost");
            if (silent && existingResultsHost && document.getElementById("adminAiToolbarHost")) {
                renderBodyContent(existingResultsHost);
                return;
            }

            const root = document.createDocumentFragment();
            root.append(pageHeading(
                "AI Machinery Verification",
                "Real-time verification queue monitoring local CLIP vision checks, turnaround metrics, and admin review actions."
            ));

            const toolbarHost = node("div");
            toolbarHost.id = "adminAiToolbarHost";
            setToolbar(toolbarHost, state, () => renderAiVerification(), {
                searchPlaceholder: "Search listing title, owner, category, or ID",
                filters: [{
                    key: "verification_status",
                    label: "Queue",
                    choices: [
                        ["all", "All Listings"],
                        ["needs_review", "Needs Review (Pending / Failed)"],
                        ["processing", "Processing"],
                        ["pending_review", "Pending Admin Review"],
                        ["failed", "Failed Jobs"],
                        ["approved", "Approved"],
                        ["rejected", "Rejected (Preserved)"]
                    ]
                }]
            });

            const resultsHost = node("div");
            resultsHost.id = "adminAiResultsHost";
            renderBodyContent(resultsHost);

            root.append(toolbarHost, resultsHost);
            content.removeAttribute("aria-busy");
            content.replaceChildren(root);
        } catch (error) {
            if (!silent) {
                showState(errorText(error), true);
            }
        } finally {
            aiVerifyPollInFlight = false;
        }
    }

    // =========================================================================
    // 5. Booking Management & Side Panel Drawer
    // =========================================================================
    async function openBookingDetailsDrawer(bookingId) {
        openDrawer("BOOKING RECORD", `Booking #${bookingId}`, node("div", "Loading booking details…", "admin-state"));
        try {
            const data = await api(`/admin/bookings/${encodeURIComponent(bookingId)}`);
            const b = data?.booking || {};
            const blocks = [];

            const grid = node("div", undefined, "admin-profile-grid");
            const dateRange = b.booking_end_date && b.booking_end_date !== b.booking_date
                ? `${b.booking_date} → ${b.booking_end_date}`
                : displayValue(b.booking_date);
            [
                ["Booking ID", `#${b.id}`],
                ["Status", displayValue(b.status)],
                ["Farmer", `${displayValue(b.farmer_name)} (${displayValue(b.farmer_email)})`],
                ["Farmer Phone", displayValue(b.farmer_phone)],
                ["Machinery", `${displayValue(b.machinery_name)} (${displayValue(b.machinery_type)})`],
                ["Owner", `${displayValue(b.owner_name)} (${displayValue(b.owner_email)})`],
                ["Booking Dates", dateRange],
                ["Time Window", `${displayValue(b.start_time)} – ${displayValue(b.end_time)}`],
                ["Rate & Unit", `${formatCurrency(b.rental_rate)} / ${displayValue(b.rental_unit, "day")}`],
                ["Operator Requested", b.operator_selected ? `Yes (${formatCurrency(b.operator_price_snapshot ?? 0)}/${displayValue(b.operator_price_unit_snapshot, "day")})` : "No"],
                ["Machinery Amount", formatCurrency(b.machinery_amount ?? b.estimated_total)],
                ["Operator Amount", formatCurrency(b.operator_amount ?? 0)],
                ["Total Price", formatCurrency(b.total_amount ?? b.estimated_total)],
                ["Created Date", formatDate(b.created_at)],
                ["Pickup Location", displayValue(b.machinery_location)]
            ].forEach(([k, v]) => {
                const item = node("div", undefined, "admin-profile-item");
                item.append(node("span", k), node("strong", v));
                grid.append(item);
            });
            blocks.push(grid);

            const auditSec = node("section", undefined, "admin-drawer-section");
            auditSec.append(node("h3", `Admin Audit History (${(data.auditHistory || []).length})`));
            if (!(data.auditHistory || []).length) {
                auditSec.append(node("p", "No administrative interventions on this booking.", "admin-panel-sub"));
            } else {
                const ul = node("ul", undefined, "admin-drawer-list");
                data.auditHistory.forEach(a => ul.append(node("li", `${formatDate(a.created_at)} · ${a.action} (${a.admin_name})`)));
                auditSec.append(ul);
            }
            blocks.push(auditSec);

            const actionStrip = node("div", undefined, "admin-row-actions");
            if (["pending", "accepted"].includes(String(b.status || "").toLowerCase())) {
                actionStrip.append(button("Cancel Booking", "admin-button-danger admin-button-sm", async () => {
                    const modal = await openModal({
                        title: "Cancel Booking",
                        message: `Cancel Booking #${b.id} (${b.machinery_name})?`,
                        confirmLabel: "Cancel Booking",
                        confirmClass: "admin-button-danger",
                        fields: [{ name: "reason", label: "Cancellation reason", type: "textarea", required: true }]
                    });
                    if (!modal.confirmed) return;
                    await performAction(
                        () => api(`/admin/bookings/${encodeURIComponent(b.id)}/status`, sendJson("PATCH", { status: "cancelled", reason: modal.values.reason.trim() })),
                        "Booking cancelled.",
                        async () => {
                            await openBookingDetailsDrawer(bookingId);
                            if (currentSection === "bookings") await renderBookings();
                        }
                    );
                }));
            }
            actionStrip.append(button("Log Complaint", "admin-button-gold admin-button-sm", () => openCreateReportModal({
                reportType: "booking_complaint",
                targetBookingId: b.id,
                defaultSubject: `Complaint on Booking #${b.id} (${b.machinery_name})`
            })));
            blocks.push(actionStrip);

            openDrawer("BOOKING RECORD", `Booking #${b.id}`, blocks);
        } catch (error) {
            openDrawer("BOOKING RECORD", `Booking #${bookingId}`, node("div", errorText(error), "admin-state admin-error"));
        }
    }

    async function renderBookings() {
        const section = "bookings";
        const state = ensureState(section);
        showSectionSkeleton("table");
        try {
            const params = new URLSearchParams();
            if (state.search) params.set("search", state.search);
            if (state.status) params.set("status", state.status);
            params.set("sort", state.sort);
            params.set("order", state.order);
            params.set("page", String(state.page));

            const data = await api(`/admin/bookings?${params.toString()}`);
            const items = getItems(data);
            const pagination = getPagination(data, items.length, state.page);

            const root = document.createDocumentFragment();
            root.append(pageHeading("Booking Management", "Track rental bookings, filter statuses, inspect full booking breakdowns, and intervene when needed."));

            // Quick status filter chips
            const chipBar = node("div", undefined, "admin-chip-filter-bar");
            [
                ["", "All Bookings"],
                ["pending", "Pending"],
                ["accepted", "Accepted"],
                ["rejected", "Rejected"],
                ["cancelled", "Cancelled"],
                ["completed", "Completed"]
            ].forEach(([val, lbl]) => {
                const chip = node("button", lbl, `admin-filter-chip${state.status === val ? " is-active" : ""}`);
                chip.type = "button";
                chip.addEventListener("click", () => {
                    state.status = val;
                    state.page = 1;
                    renderBookings();
                });
                chipBar.append(chip);
            });
            root.append(chipBar);

            const toolbarRoot = document.createElement("div");
            setToolbar(toolbarRoot, state, renderBookings, {
                searchPlaceholder: "Booking ID, farmer, owner, or machinery",
                sortChoices: [
                    ["created", "Created Date"],
                    ["date", "Booking Date"],
                    ["rental", "Total Price"],
                    ["status", "Status"]
                ]
            });
            root.append(toolbarRoot);

            root.append(tablePanel(["Booking ID", "Farmer", "Machinery", "Machinery Owner", "Booking Dates", "Total Price", "Status", "Created Date", "Actions"], items, (row, item) => {
                const id = pick(item, ["id", "bookingId"], "");
                textCell(row, `#${id}`, "admin-cell-primary");

                const fTd = document.createElement("td");
                fTd.append(node("span", displayValue(item.farmer_name, "—"), "admin-cell-primary"), node("span", displayValue(item.farmer_email, `#${item.farmer_id}`), "admin-cell-secondary"));
                row.append(fTd);

                const mTd = document.createElement("td");
                mTd.append(node("span", displayValue(item.machinery_name, "—"), "admin-cell-primary"), node("span", displayValue(item.machinery_type, `#${item.machinery_id}`), "admin-cell-secondary"));
                row.append(mTd);

                const oTd = document.createElement("td");
                oTd.append(node("span", displayValue(item.owner_name, "—"), "admin-cell-primary"), node("span", displayValue(item.owner_email, `#${item.owner_id}`), "admin-cell-secondary"));
                row.append(oTd);

                const dateLabel = item.booking_end_date && item.booking_end_date !== item.booking_date
                    ? `${item.booking_date} → ${item.booking_end_date}`
                    : displayValue(item.booking_date, "—");
                textCell(row, `${dateLabel}${item.start_time ? ` · ${item.start_time.slice(0, 5)}–${(item.end_time || "").slice(0, 5)}` : ""}`);
                textCell(row, `${formatCurrency(item.total_amount ?? item.estimated_total)} (${formatCurrency(item.rental_rate)}/${item.rental_unit || "day"}${item.operator_selected ? ` + Op ${formatCurrency(item.operator_amount ?? 0)}` : ""})`);

                const st = pick(item, ["status"], "unknown");
                const stTd = document.createElement("td");
                stTd.append(badge(st));
                row.append(stTd);

                textCell(row, formatDate(item.created_at, true));

                const actions = [{ label: "Details", handler: () => openBookingDetailsDrawer(id) }];
                if (["pending", "accepted"].includes(String(st).toLowerCase())) {
                    actions.push({
                        label: "Cancel",
                        className: "admin-button-danger",
                        handler: async () => {
                            const modal = await openModal({
                                title: "Cancel Booking",
                                message: `Cancel Booking #${id} between ${item.farmer_name} and ${item.owner_name}?`,
                                confirmLabel: "Cancel Booking",
                                confirmClass: "admin-button-danger",
                                fields: [{ name: "reason", label: "Cancellation reason", type: "textarea", required: true }]
                            });
                            if (!modal.confirmed) return;
                            await performAction(
                                () => api(`/admin/bookings/${encodeURIComponent(id)}/status`, sendJson("PATCH", { status: "cancelled", reason: modal.values.reason.trim() })),
                                "Booking cancelled.",
                                renderBookings
                            );
                        }
                    });
                }
                actionCell(row, actions);
            }, pagination, renderBookings));

            content.removeAttribute("aria-busy");
            content.replaceChildren(root);
        } catch (error) {
            showState(errorText(error), true);
        }
    }

    // =========================================================================
    // 6. Messages & Reports Workspace
    // =========================================================================
    async function openCreateReportModal(defaults = {}) {
        const modal = await openModal({
            title: "Log Moderation Report / Issue",
            message: "Record a user report, listing issue, or booking complaint into the PostgreSQL reports ledger.",
            confirmLabel: "Create Report",
            fields: [
                {
                    name: "reportType",
                    label: "Report Type",
                    type: "select",
                    value: defaults.reportType || "platform_issue",
                    options: [
                        ["user_report", "User Report"],
                        ["listing_report", "Listing Report"],
                        ["booking_complaint", "Booking Complaint"],
                        ["platform_issue", "Platform Issue"]
                    ]
                },
                {
                    name: "severity",
                    label: "Severity",
                    type: "select",
                    value: "medium",
                    options: [
                        ["low", "Low"],
                        ["medium", "Medium"],
                        ["high", "High"],
                        ["critical", "Critical"]
                    ]
                },
                { name: "subject", label: "Subject", type: "text", required: true, value: defaults.defaultSubject || "" },
                { name: "description", label: "Description", type: "textarea", required: true, placeholder: "Describe the issue or complaint details…" }
            ]
        });
        if (!modal.confirmed) return;
        await performAction(
            () => api("/admin/reports", sendJson("POST", {
                ...modal.values,
                targetUserId: defaults.targetUserId || null,
                targetMachineryId: defaults.targetMachineryId || null,
                targetBookingId: defaults.targetBookingId || null
            })),
            "Report recorded in moderation queue.",
            async () => {
                if (currentSection === "reports-messages") await renderReportsAndMessages();
            }
        );
    }

    async function openConversationDrawer(conversationId) {
        openDrawer("PLATFORM THREAD", `Conversation #${conversationId}`, node("div", "Loading thread messages…", "admin-state"));
        try {
            const data = await api(`/admin/messages/${encodeURIComponent(conversationId)}`);
            const conv = data?.conversation || {};
            const msgs = data?.messages || [];
            const blocks = [];

            const grid = node("div", undefined, "admin-profile-grid");
            [
                ["Farmer", displayValue(conv.farmer_name)],
                ["Owner", displayValue(conv.owner_name)],
                ["Machinery", displayValue(conv.machinery_name, "Direct chat")],
                ["Updated", formatDate(conv.updated_at)]
            ].forEach(([k, v]) => {
                const item = node("div", undefined, "admin-profile-item");
                item.append(node("span", k), node("strong", v));
                grid.append(item);
            });
            blocks.push(grid);

            const threadWrap = node("div", undefined, "admin-drawer-section");
            threadWrap.append(node("h3", `Messages (${msgs.length})`));
            if (!msgs.length) {
                threadWrap.append(node("p", "No messages in this thread.", "admin-panel-sub"));
            } else {
                const stack = node("div", undefined, "admin-drawer-list");
                stack.style.paddingLeft = "0";
                msgs.forEach(m => {
                    const bubble = node("div", undefined, "admin-thread-bubble");
                    bubble.append(
                        node("strong", `${m.sender_name || `User #${m.sender_id}`} · ${formatDate(m.created_at)}`),
                        node("span", m.message_text)
                    );
                    stack.append(bubble);
                });
                threadWrap.append(stack);
            }
            blocks.push(threadWrap);
            openDrawer("PLATFORM THREAD", `Thread #${conversationId}`, blocks);
        } catch (error) {
            openDrawer("PLATFORM THREAD", `Conversation #${conversationId}`, node("div", errorText(error), "admin-state admin-error"));
        }
    }

    async function renderReportsAndMessages() {
        const section = "reports-messages";
        const state = ensureState(section);
        if (!["reports", "inquiries", "messages"].includes(state.tab)) state.tab = "reports";
        showSectionSkeleton("table");
        try {
            const root = document.createDocumentFragment();
            const newReportBtn = button("Log Report", "admin-button-primary", () => openCreateReportModal());
            newReportBtn.prepend(svgIcon("plus"));
            root.append(pageHeading("Messages & Reports", "Manage user/listing/booking reports, support inquiries, and inspect platform conversations.", [newReportBtn]));

            const tabBar = node("div", undefined, "admin-tabs");
            [
                ["reports", "User & Listing Reports"],
                ["inquiries", "Support Inquiries"],
                ["messages", "Platform Conversations"]
            ].forEach(([tabKey, tabLabel]) => {
                const btn = node("button", tabLabel, `admin-tab-btn${state.tab === tabKey ? " is-active" : ""}`);
                btn.type = "button";
                btn.addEventListener("click", () => {
                    state.tab = tabKey;
                    state.page = 1;
                    state.status = "";
                    renderReportsAndMessages();
                });
                tabBar.append(btn);
            });
            root.append(tabBar);

            const params = new URLSearchParams();
            if (state.search) params.set("search", state.search);
            if (state.status) params.set("status", state.status);
            if (state.type && state.tab === "reports") params.set("type", state.type);
            if (state.severity && state.tab === "reports") params.set("severity", state.severity);
            params.set("page", String(state.page));

            if (state.tab === "reports") {
                const data = await api(`/admin/reports?${params.toString()}`);
                const items = getItems(data);
                const pagination = getPagination(data, items.length, state.page);
                const tbRoot = document.createElement("div");
                setToolbar(tbRoot, state, renderReportsAndMessages, {
                    searchPlaceholder: "Search subject, reporter, user or listing",
                    filters: [
                        { key: "type", label: "Type", choices: [["", "All types"], ["user_report", "User Report"], ["listing_report", "Listing Report"], ["booking_complaint", "Booking Complaint"], ["platform_issue", "Platform Issue"]] },
                        { key: "status", label: "Status", choices: [["", "All statuses"], ["open", "Open"], ["in_review", "In Review"], ["resolved", "Resolved"], ["dismissed", "Dismissed"]] },
                        { key: "severity", label: "Severity", choices: [["", "All severities"], ["low", "Low"], ["medium", "Medium"], ["high", "High"], ["critical", "Critical"]] }
                    ]
                });
                root.append(tbRoot);
                root.append(tablePanel(["Type", "Subject", "Target", "Severity", "Status", "Created", "Actions"], items, (row, item) => {
                    textCell(row, item.report_type.replaceAll("_", " "));
                    const subTd = document.createElement("td");
                    subTd.append(node("span", item.subject, "admin-cell-primary"), node("span", item.description.slice(0, 90), "admin-cell-secondary"));
                    row.append(subTd);
                    const target = item.target_user_name || item.target_machinery_name || (item.target_booking_id ? `Booking #${item.target_booking_id}` : "General");
                    textCell(row, target);
                    const sevTd = document.createElement("td");
                    sevTd.append(badge(item.severity, item.severity));
                    row.append(sevTd);
                    const stTd = document.createElement("td");
                    stTd.append(badge(item.status, item.status));
                    row.append(stTd);
                    textCell(row, formatDate(item.created_at));
                    actionCell(row, [{
                        label: "Update Status",
                        className: "admin-button-primary",
                        handler: async () => {
                            const modal = await openModal({
                                title: `Update Report #${item.id}`,
                                message: item.subject,
                                confirmLabel: "Save Update",
                                fields: [
                                    {
                                        name: "status",
                                        label: "New Status",
                                        type: "select",
                                        value: item.status === "open" ? "in_review" : "resolved",
                                        options: [["open", "Open"], ["in_review", "In Review"], ["resolved", "Resolved"], ["dismissed", "Dismissed"]]
                                    },
                                    {
                                        name: "resolutionNote",
                                        label: "Resolution / Review Note",
                                        type: "textarea",
                                        value: item.resolution_note || ""
                                    }
                                ]
                            });
                            if (!modal.confirmed) return;
                            await performAction(
                                () => api(`/admin/reports/${encodeURIComponent(item.id)}`, sendJson("PATCH", modal.values)),
                                "Report updated.",
                                renderReportsAndMessages
                            );
                        }
                    }]);
                }, pagination, renderReportsAndMessages));
            } else if (state.tab === "inquiries") {
                const data = await api(`/admin/inquiries?${params.toString()}`);
                const items = getItems(data);
                const pagination = getPagination(data, items.length, state.page);
                const tbRoot = document.createElement("div");
                setToolbar(tbRoot, state, renderReportsAndMessages, {
                    searchPlaceholder: "Search inquiry ID, sender, email or subject",
                    filters: [
                        { key: "status", label: "Status", choices: [["", "All statuses"], ["received", "Received"], ["in_review", "In Review"], ["resolved", "Resolved"], ["dismissed", "Dismissed"]] }
                    ]
                });
                root.append(tbRoot);
                root.append(tablePanel(["Inquiry ID", "Sender", "Role & Category", "Subject", "Status", "Submitted", "Actions"], items, (row, item) => {
                    textCell(row, item.inquiry_id, "admin-cell-primary");
                    const sndTd = document.createElement("td");
                    sndTd.append(node("span", item.name, "admin-cell-primary"), node("span", item.email, "admin-cell-secondary"));
                    row.append(sndTd);
                    textCell(row, `${item.role} · ${item.category}`);
                    const subTd = document.createElement("td");
                    subTd.append(node("span", item.subject, "admin-cell-primary"), node("span", String(item.message || "").slice(0, 80), "admin-cell-secondary"));
                    row.append(subTd);
                    const stTd = document.createElement("td");
                    stTd.append(badge(item.status || "received", item.status));
                    row.append(stTd);
                    textCell(row, formatDate(item.created_at));
                    actionCell(row, [
                        {
                            label: "Read",
                            handler: () => openDrawer("SUPPORT INQUIRY", item.inquiry_id, [
                                node("p", `${item.name} (${item.email}${item.phone ? ` · ${item.phone}` : ""})`),
                                node("p", `Category: ${item.category} · Role: ${item.role}`, "admin-panel-sub"),
                                node("div", item.message, "admin-drawer-section")
                            ])
                        },
                        {
                            label: "Update Status",
                            className: "admin-button-primary",
                            handler: async () => {
                                const modal = await openModal({
                                    title: `Inquiry ${item.inquiry_id}`,
                                    message: item.subject,
                                    confirmLabel: "Save Status",
                                    fields: [{
                                        name: "status",
                                        label: "Status",
                                        type: "select",
                                        value: item.status === "received" ? "in_review" : "resolved",
                                        options: [["received", "Received"], ["in_review", "In Review"], ["resolved", "Resolved"], ["dismissed", "Dismissed"]]
                                    }]
                                });
                                if (!modal.confirmed) return;
                                await performAction(
                                    () => api(`/admin/inquiries/${encodeURIComponent(item.id)}`, sendJson("PATCH", modal.values)),
                                    "Inquiry status updated.",
                                    renderReportsAndMessages
                                );
                            }
                        }
                    ]);
                }, pagination, renderReportsAndMessages));
            } else {
                const data = await api(`/admin/messages?${params.toString()}`);
                const items = getItems(data);
                const pagination = getPagination(data, items.length, state.page);
                const tbRoot = document.createElement("div");
                setToolbar(tbRoot, state, renderReportsAndMessages, {
                    searchPlaceholder: "Search farmer, owner or machinery name"
                });
                root.append(tbRoot);
                root.append(tablePanel(["Thread", "Farmer", "Machinery Owner", "Machinery", "Messages", "Last Activity", "Actions"], items, (row, item) => {
                    textCell(row, `#${item.id}`, "admin-cell-primary");
                    const fTd = document.createElement("td");
                    fTd.append(node("span", item.farmer_name, "admin-cell-primary"), node("span", item.farmer_email, "admin-cell-secondary"));
                    row.append(fTd);
                    const oTd = document.createElement("td");
                    oTd.append(node("span", item.owner_name, "admin-cell-primary"), node("span", item.owner_email, "admin-cell-secondary"));
                    row.append(oTd);
                    textCell(row, displayValue(item.machinery_name, "General inquiry"));
                    textCell(row, `${item.message_count} total (${item.unread_count} unread)`);
                    textCell(row, formatDate(item.updated_at));
                    actionCell(row, [{ label: "Inspect Thread", className: "admin-button-primary", handler: () => openConversationDrawer(item.id) }]);
                }, pagination, renderReportsAndMessages));
            }

            content.removeAttribute("aria-busy");
            content.replaceChildren(root);
        } catch (error) {
            showState(errorText(error), true);
        }
    }

    // =========================================================================
    // 7. Analytics Section
    // =========================================================================
    async function renderAnalytics() {
        const section = "analytics";
        const state = ensureState(section);
        showSectionSkeleton("analytics");
        try {
            const months = state.months || "6";
            const data = await api(`/admin/analytics?months=${encodeURIComponent(months)}`);
            const series = data?.monthlySeries || [];
            const roles = data?.roleDistribution || {};
            const categories = data?.machineryCategories || [];
            const bookingDist = data?.bookingStatusDistribution || {};

            const root = document.createDocumentFragment();
            const rangeSelect = makeControl("Window", months, {
                choices: [["3", "Last 3 Months"], ["6", "Last 6 Months"], ["12", "Last 12 Months"]],
                className: "admin-filter"
            });
            rangeSelect.control.addEventListener("change", () => {
                state.months = rangeSelect.control.value;
                renderAnalytics();
            });
            root.append(pageHeading("Platform Analytics", "Aggregated PostgreSQL trends across registrations, fleet categories, and booking lifecycles.", [rangeSelect.label]));

            const grid = node("div", undefined, "admin-analytics-grid");

            // 1. User registration trends
            const userPanel = node("section", undefined, "admin-panel");
            userPanel.append(node("h2", "User Registration Trends"), node("p", "Monthly Farmer & Owner onboarding", "admin-panel-sub"));
            if (series.length) {
                userPanel.append(createTrendLineChart(series, [
                    { key: "newUsers", label: "All New Users", color: "#103D30" },
                    { key: "newFarmers", label: "Farmers", color: "#087F5B" },
                    { key: "newOwners", label: "Owners", color: "#F2C14E" }
                ]));
            } else {
                userPanel.append(node("div", "No user registration history found.", "admin-state"));
            }

            // 2. Farmer vs Owner distribution
            const rolePanel = node("section", undefined, "admin-panel");
            rolePanel.append(node("h2", "Farmer vs Owner Distribution"), node("p", "Active account role breakdown", "admin-panel-sub"));
            rolePanel.append(createDonutChart([
                { label: "Farmer Only", value: roles.farmers_only || 0, color: "#087F5B" },
                { label: "Dual (Farmer + Owner)", value: roles.dual_role || 0, color: "#F2C14E" },
                { label: "Owner Only", value: roles.owners_only || 0, color: "#103D30" },
                { label: "Suspended", value: roles.suspended_users || 0, color: "#D66A63" }
            ], "ACCOUNTS"));

            // 3. Machinery category distribution
            const catPanel = node("section", undefined, "admin-panel");
            catPanel.append(node("h2", "Machinery Category Distribution"), node("p", "Equipment count, availability & average listed price", "admin-panel-sub"));
            if (!categories.length) {
                catPanel.append(node("div", "No machinery listings recorded.", "admin-state"));
            } else {
                const maxCat = Math.max(1, ...categories.map(c => Number(c.count) || 0));
                const list = node("ul", undefined, "admin-booking-chart");
                categories.forEach(cat => {
                    const row = node("li", undefined, "admin-booking-chart-row");
                    const meta = node("div", undefined, "admin-booking-chart-meta");
                    meta.append(
                        node("span", `${cat.category} (${cat.approvedCount} verified)`),
                        node("strong", `${cat.count} · avg ${formatCurrency(cat.avgPrice)}`)
                    );
                    const track = node("span", undefined, "admin-booking-chart-track");
                    const bar = node("span", undefined, "admin-booking-chart-bar");
                    bar.style.width = `${Math.max(4, (cat.count / maxCat) * 100)}%`;
                    track.append(bar);
                    row.append(meta, track);
                    list.append(row);
                });
                catPanel.append(list);
            }

            // 4. Booking activity
            const bookActivityPanel = node("section", undefined, "admin-panel");
            bookActivityPanel.append(node("h2", "Booking Activity"), node("p", "Monthly booking requests vs accepted/completed bookings", "admin-panel-sub"));
            if (series.length) {
                bookActivityPanel.append(createGroupedBarChart(series, [
                    { key: "newBookings", label: "Total Bookings", color: "#103D30" },
                    { key: "confirmedBookings", label: "Accepted / Completed", color: "#087F5B" }
                ]));
            } else {
                bookActivityPanel.append(node("div", "No booking activity found.", "admin-state"));
            }

            // 5. Booking status distribution
            const bookStatusPanel = node("section", undefined, "admin-panel");
            bookStatusPanel.append(node("h2", "Booking Status Distribution"), node("p", "Status volume across all platform bookings", "admin-panel-sub"));
            bookStatusPanel.append(createDonutChart([
                { label: "Pending", value: bookingDist.pending?.count || 0, color: "#F2C14E" },
                { label: "Accepted", value: bookingDist.accepted?.count || 0, color: "#087F5B" },
                { label: "Completed", value: bookingDist.completed?.count || 0, color: "#103D30" },
                { label: "Rejected", value: bookingDist.rejected?.count || 0, color: "#D66A63" },
                { label: "Cancelled", value: bookingDist.cancelled?.count || 0, color: "#8B9B93" }
            ], "BOOKINGS"));

            // 6. Monthly platform growth table
            const monthlyPanel = node("section", undefined, "admin-panel");
            monthlyPanel.append(node("h2", "Monthly Platform Growth"), node("p", "Users, machinery & booking value by month", "admin-panel-sub"));
            const scroll = node("div", undefined, "admin-table-scroll");
            const tbl = node("table", undefined, "admin-table");
            const thead = document.createElement("thead");
            const hr = document.createElement("tr");
            ["Month", "New Users", "Total Users", "New Machinery", "Bookings", "Confirmed Value"].forEach(h => hr.append(node("th", h)));
            thead.append(hr);
            tbl.append(thead);
            const tbody = document.createElement("tbody");
            series.forEach(sRow => {
                const tr = document.createElement("tr");
                textCell(tr, sRow.label, "admin-cell-primary");
                textCell(tr, `+${sRow.newUsers}`);
                textCell(tr, sRow.cumulativeUsers);
                textCell(tr, `+${sRow.newMachinery}`);
                textCell(tr, `${sRow.newBookings} (${sRow.confirmedBookings} ok)`);
                textCell(tr, formatCurrency(sRow.bookingValue));
                tbody.append(tr);
            });
            tbl.append(tbody);
            scroll.append(tbl);
            monthlyPanel.append(scroll);

            grid.append(userPanel, rolePanel, catPanel, bookActivityPanel, bookStatusPanel, monthlyPanel);
            root.append(grid);
            content.removeAttribute("aria-busy");
            content.replaceChildren(root);
        } catch (error) {
            showState(errorText(error), true);
        }
    }

    // =========================================================================
    // 8. Activity Logs Section
    // =========================================================================
    async function renderAudit() {
        const section = "audit";
        const state = ensureState(section);
        showSectionSkeleton("table");
        try {
            const params = new URLSearchParams();
            if (state.search) params.set("search", state.search);
            if (state.entityType) params.set("entityType", state.entityType);
            if (state.outcome) params.set("outcome", state.outcome);
            params.set("page", String(state.page));

            const data = await api(`/admin/audit?${params.toString()}`);
            const items = getItems(data);
            const pagination = getPagination(data, items.length, state.page);

            const root = document.createDocumentFragment();
            root.append(pageHeading("Activity Logs", "Immutable audit trail of sensitive administrative actions across AgriMachConnect."));

            const tbRoot = document.createElement("div");
            setToolbar(tbRoot, state, renderAudit, {
                searchPlaceholder: "Search actor, action, entity or payload",
                filters: [
                    {
                        key: "entityType",
                        label: "Entity",
                        choices: [
                            ["", "All entities"],
                            ["user", "Users"],
                            ["machinery", "Machinery"],
                            ["booking", "Bookings"],
                            ["report", "Reports"],
                            ["inquiry", "Inquiries"],
                            ["admin", "Admin Security"]
                        ]
                    },
                    {
                        key: "outcome",
                        label: "Outcome",
                        choices: [["", "All outcomes"], ["success", "Success"], ["rejected", "Rejected"]]
                    }
                ]
            });
            root.append(tbRoot);

            root.append(tablePanel(["Timestamp", "Administrator", "Action", "Target Entity", "Outcome", "Details"], items, (row, item) => {
                textCell(row, formatDate(item.created_at));
                const actorTd = document.createElement("td");
                actorTd.append(node("span", displayValue(item.admin_name, "—"), "admin-cell-primary"), node("span", displayValue(item.admin_email, `#${item.admin_id}`), "admin-cell-secondary"));
                row.append(actorTd);
                textCell(row, item.action, "admin-cell-primary");
                textCell(row, item.entity_id ? `${item.entity_type} #${item.entity_id}` : item.entity_type);
                const outTd = document.createElement("td");
                outTd.append(badge(item.outcome || "success", item.outcome || "success"));
                row.append(outTd);
                const detail = item?.details && typeof item.details === "object"
                    ? (Object.keys(item.details).length ? JSON.stringify(item.details) : "—")
                    : displayValue(item.details);
                textCell(row, detail);
            }, pagination, renderAudit));

            content.removeAttribute("aria-busy");
            content.replaceChildren(root);
        } catch (error) {
            showState(errorText(error), true);
        }
    }

    // =========================================================================
    // 9. Settings Section
    // =========================================================================
    function renderSettings() {
        const root = document.createDocumentFragment();
        root.append(pageHeading("Admin Settings", "Manage your administrator credentials and security posture."));

        const admin = readAdmin() || {};
        const grid = node("div", undefined, "admin-settings-grid");

        const profileCard = node("section", undefined, "admin-settings-card");
        profileCard.append(node("h2", "Administrator Profile"), node("p", "Verified session identity stored in PostgreSQL admin_accounts."));
        const pGrid = node("div", undefined, "admin-profile-grid");
        [
            ["Admin ID", `#${displayValue(admin.id)}`],
            ["Role", displayValue(admin.role, "admin").toUpperCase()],
            ["Full Name", displayValue(admin.name)],
            ["Email", displayValue(admin.email)]
        ].forEach(([k, v]) => {
            const box = node("div", undefined, "admin-profile-item");
            box.append(node("span", k), node("strong", v));
            pGrid.append(box);
        });
        profileCard.append(pGrid);
        profileCard.append(node("p", "All sensitive administrative operations (role changes, suspensions, AI overrides, report resolutions, cancellations) are recorded automatically in admin_audit_logs.", "admin-panel-sub"));

        const pwCard = node("section", undefined, "admin-settings-card");
        pwCard.append(node("h2", "Change Password"), node("p", "Minimum 12 characters with uppercase, lowercase, number, and special character. Password is hashed with bcrypt (12 salt rounds)."));
        const form = document.createElement("form");
        [
            ["Current password", "currentPassword", "current-password"],
            ["New password (min 12 chars)", "newPassword", "new-password"],
            ["Confirm new password", "confirmPassword", "new-password"]
        ].forEach(([labelText, name, autocomplete]) => {
            const label = node("label", undefined, "admin-field");
            label.append(node("span", labelText));
            const input = document.createElement("input");
            input.className = "admin-control";
            input.type = "password";
            input.name = name;
            input.autocomplete = autocomplete;
            input.required = true;
            if (name === "newPassword") input.minLength = 12;
            label.append(input);
            form.append(label);
        });
        const feedback = node("p", "", "admin-message");
        feedback.setAttribute("role", "status");
        form.append(feedback, button("Update Password", "admin-button-primary", null, "submit"));
        form.addEventListener("submit", async event => {
            event.preventDefault();
            const fd = new FormData(form);
            const currentPassword = fd.get("currentPassword");
            const newPassword = fd.get("newPassword");
            const confirmPassword = fd.get("confirmPassword");
            const pwPolicy = window.AgriMachPasswordPolicy?.validatePasswordStrength(newPassword, { minLength: 12 });
            if (pwPolicy && !pwPolicy.valid) {
                feedback.className = "admin-message is-error";
                feedback.textContent = pwPolicy.message;
                return;
            }
            if (newPassword !== confirmPassword) {
                feedback.className = "admin-message is-error";
                feedback.textContent = "The new passwords do not match.";
                return;
            }
            const modal = await openModal({
                title: "Confirm Password Change",
                message: "Update your administrator password now?",
                confirmLabel: "Change Password"
            });
            if (!modal.confirmed) return;
            const submitBtn = form.querySelector('button[type="submit"]');
            submitBtn.disabled = true;
            try {
                await api("/admin/change-password", sendJson("POST", { currentPassword, newPassword }));
                form.reset();
                feedback.className = "admin-message is-success";
                feedback.textContent = "Password changed successfully.";
                showToast("Administrator password updated.", "success");
            } catch (error) {
                feedback.className = "admin-message is-error";
                feedback.textContent = errorText(error);
            } finally {
                submitBtn.disabled = false;
            }
        });
        pwCard.append(form);

        grid.append(pwCard, profileCard);
        root.append(grid);
        content.removeAttribute("aria-busy");
        content.replaceChildren(root);
    }

    // =========================================================================
    // Section Router, Sidebar & Session Bootstrap
    // =========================================================================
    function renderSection(section) {
        const normalized = section === "owner-requests" ? "owners" : (SECTIONS[section] ? section : "overview");
        currentSection = normalized;

        const sectionMeta = SECTIONS[normalized];
        const localizedTitle = t(sectionMeta.i18n, sectionMeta.label);
        document.getElementById("adminSectionName").textContent = localizedTitle;
        const bcCurrent = document.getElementById("adminBreadcrumbCurrent");
        if (bcCurrent) bcCurrent.textContent = localizedTitle;

        navLinks.forEach(link => {
            const active = link.dataset.section === normalized;
            link.classList.toggle("is-active", active);
            link.setAttribute("aria-current", active ? "page" : "false");
        });

        closeMenu();
        closeDrawer();

        const renderers = {
            overview: renderOverview,
            users: () => renderUsersView("users"),
            farmers: () => renderUsersView("farmers"),
            owners: () => renderUsersView("owners"),
            machinery: renderMachinery,
            bookings: renderBookings,
            "reports-messages": renderReportsAndMessages,
            "ai-verification": renderAiVerification,
            analytics: renderAnalytics,
            audit: renderAudit,
            settings: renderSettings
        };
        (renderers[normalized] || renderOverview)();
    }

    navLinks.forEach(link => link.addEventListener("click", () => renderSection(link.dataset.section)));

    async function handleLogout() {
        const modal = await openModal({
            title: "Log Out of Admin Console",
            message: "End this administrator session and revoke the active bearer token?",
            confirmLabel: "Log out",
            confirmClass: "admin-button-danger"
        });
        if (!modal.confirmed) return;
        api("/admin/logout", sendJson("POST", {}))
            .catch(error => {
                console.error("Admin logout could not revoke the server-side session:", error);
            })
            .finally(() => {
                clearAdminSession();
            });
    }

    document.getElementById("adminLogout").addEventListener("click", handleLogout);

    // Desktop sidebar collapse toggle
    const collapseBtn = document.getElementById("adminSidebarCollapse");
    try {
        if (localStorage.getItem("adminSidebarCollapsed") === "1") {
            appShell?.classList.add("is-sidebar-collapsed");
            collapseBtn?.setAttribute("aria-pressed", "true");
        }
    } catch {
        // ignore storage restrictions
    }
    collapseBtn?.addEventListener("click", () => {
        const collapsed = appShell.classList.toggle("is-sidebar-collapsed");
        collapseBtn.setAttribute("aria-pressed", String(collapsed));
        try {
            localStorage.setItem("adminSidebarCollapsed", collapsed ? "1" : "0");
        } catch {
            // ignore
        }
    });

    // Mobile drawer menu toggle
    const sidebar = document.getElementById("adminSidebar");
    const scrim = document.getElementById("adminScrim");
    const menuToggle = document.getElementById("adminMenuToggle");
    function closeMenu() {
        sidebar.classList.remove("is-open");
        scrim.hidden = true;
        menuToggle.setAttribute("aria-expanded", "false");
    }
    menuToggle.addEventListener("click", () => {
        const open = !sidebar.classList.contains("is-open");
        sidebar.classList.toggle("is-open", open);
        scrim.hidden = !open;
        menuToggle.setAttribute("aria-expanded", String(open));
    });
    scrim.addEventListener("click", closeMenu);

    window.addEventListener("languageChanged", () => {
        const meta = SECTIONS[currentSection];
        if (meta) {
            const localizedTitle = t(meta.i18n, meta.label);
            document.getElementById("adminSectionName").textContent = localizedTitle;
            const bcCurrent = document.getElementById("adminBreadcrumbCurrent");
            if (bcCurrent) bcCurrent.textContent = localizedTitle;
        }
    });

    let adminLiveAiTimer = null;
    let adminNotifTimer = null;

    function startLiveAdminPolling() {
        if (!adminLiveAiTimer) {
            adminLiveAiTimer = window.setInterval(() => {
                if (document.visibilityState === "visible" && currentSection === "ai-verification") {
                    renderAiVerification({ silent: true });
                }
            }, 3000);
        }
        if (!adminNotifTimer) {
            adminNotifTimer = window.setInterval(() => {
                if (document.visibilityState === "visible") {
                    refreshNotificationsBadge();
                }
            }, 8000);
        }
    }

    window.addEventListener("beforeunload", () => {
        if (adminLiveAiTimer) window.clearInterval(adminLiveAiTimer);
        if (adminNotifTimer) window.clearInterval(adminNotifTimer);
    });

    async function start() {
        try {
            const session = await api("/admin/session");
            if (!session?.admin || session.admin.role !== "admin") {
                clearAdminSession();
                return;
            }
            localStorage.setItem("adminUser", JSON.stringify(session.admin));
            setAdminIdentity(session.admin);
            refreshNotificationsBadge();
            startLiveAdminPolling();
            renderSection("overview");
        } catch (error) {
            if (error?.status !== 401 && error?.status !== 403) {
                showState(errorText(error), true);
            }
        }
    }

    setAdminIdentity(readAdmin());
    start();
    window.AgriMachNetwork?.registerRefresh?.("admin-dashboard", () => renderSection(currentSection));
})();
