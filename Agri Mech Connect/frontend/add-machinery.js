/**
 * AgriMachConnect - 6-Step Add Machinery Wizard Controller
 * Handles URL-routed multi-screen steps (?step=1..6), per-step validation,
 * category icon cards, drag-and-drop photo gallery with reorder/replace/remove,
 * quantity & pricing calculator, machinery blocked-dates calendar, operator schedule sync,
 * Leaflet Sullia 25 km map refresh, full Review & Edit jumps,
 * PostgreSQL + localStorage draft sync, and View Listing success actions.
 */

(function () {
    "use strict";

    const DRAFT_KEY = "agrimach_machinery_draft";
    const SULLIA_CENTER = [12.561, 75.387];
    const TOTAL_STEPS = 6;
    const STEP_META = [
        { step: 1, title: "Machinery Details", subtitle: "Category, brand, model, photos, and supported specifications." },
        { step: 2, title: "Quantity & Pricing", subtitle: "Set identical machine quantity, rental rate, billing unit, and deposit." },
        { step: 3, title: "Machinery Availability", subtitle: "Configure open rental dates, hours, and block holidays or personal-use dates." },
        { step: 4, title: "Operator Details", subtitle: "Optionally enable an operator with charges, weekly hours, breaks, and exceptions." },
        { step: 5, title: "Delivery & Location", subtitle: "Pinpoint your 25 km Sullia location and set delivery or self-pickup options." },
        { step: 6, title: "Review & Publish", subtitle: "Verify every section, edit any step if needed, confirm, and publish live." }
    ];

    const CATEGORY_CARDS = [
        { value: "Tractor", label: "Tractor", svg: '<path d="m10 11 11 .9a1 1 0 0 1 .8 1.1l-.665 4.158a1 1 0 0 1-.988.842H20"/><path d="M16 18h-5"/><path d="M18 5a1 1 0 0 0-1 1v5.573"/><path d="M3 4h8.129a1 1 0 0 1 .99.863L13 11.246"/><path d="M4 11V4"/><circle cx="18" cy="18" r="2"/><circle cx="7" cy="15" r="5"/>' },
        { value: "Mini Tractor", label: "Mini Tractor", svg: '<path d="M4 12h8l2 4H4z"/><circle cx="17" cy="16" r="2.5"/><circle cx="7" cy="16" r="4"/><path d="M13 7h4v5"/>' },
        { value: "Harvester", label: "Harvester", svg: '<rect x="3" y="7" width="13" height="9" rx="2"/><path d="M16 12h5l-1 4h-4"/><circle cx="7" cy="17" r="2.5"/><circle cx="15" cy="17" r="2"/>' },
        { value: "Rice Harvester", label: "Rice Harvester", svg: '<rect x="4" y="6" width="12" height="9" rx="2"/><path d="M16 11h5l-2 4h-3"/><path d="M5 17h12v2H5z"/>' },
        { value: "Tiller / Rotavator", label: "Tiller / Rotavator", svg: '<circle cx="8" cy="15" r="3.5"/><path d="M11 13l7-5 2 3"/><path d="M14 15l5 3"/>' },
        { value: "Rotavator", label: "Rotavator", svg: '<rect x="5" y="10" width="14" height="5" rx="1.5"/><path d="M7 15l-1 4M11 15v4M15 15v4M18 15l1 4M9 10l3-4 3 4"/>' },
        { value: "Power Tiller", label: "Power Tiller", svg: '<circle cx="7" cy="15" r="3"/><path d="M10 15h7l3-6"/><path d="M17 6l3 3"/>' },
        { value: "Grass Cutter", label: "Grass Cutter", svg: '<path d="M4 19l12-12"/><path d="M14 5l5 5"/><circle cx="18" cy="18" r="3"/><path d="M16 18h4"/>' },
        { value: "Water Pump", label: "Water Pump", svg: '<rect x="6" y="10" width="10" height="8" rx="2"/><path d="M3 14h3M16 14h3M11 10V6h6"/>' },
        { value: "Power Sprayer", label: "Power Sprayer", svg: '<rect x="6" y="7" width="9" height="12" rx="2"/><path d="M15 12h4l2-4"/><path d="M9 7V4h3v3"/>' },
        { value: "Adike (Arecanut) Sprayer", label: "Adike Sprayer", svg: '<path d="M12 20V8"/><path d="M12 8c-3-2-6-1-7 1"/><path d="M12 8c3-2 6-1 7 1"/><path d="M5 17l7-4"/>' },
        { value: "Agricultural Drone", label: "Agri Drone", svg: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8 8l8 8M16 8l-8 8"/>' },
        { value: "Seed Drill", label: "Seed Drill", svg: '<rect x="5" y="6" width="14" height="5" rx="1"/><path d="M8 11v6M12 11v6M16 11v6M6 17h12"/>' },
        { value: "Trailer", label: "Trailer", svg: '<rect x="3" y="7" width="15" height="8" rx="1.5"/><path d="M18 13h3"/><circle cx="8" cy="17" r="2.5"/><circle cx="14" cy="17" r="2.5"/>' },
        { value: "Other Machinery", label: "Other Machinery", svg: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>' }
    ];

    const CATEGORY_FEATURES = {
        "Tractor": ["4WD Drive", "Power Steering", "Dual Clutch", "AC Cabin", "Hydraulic Lift", "Front Loader Ready"],
        "Mini Tractor": ["20–30 HP Compact", "4WD Traction", "Narrow Track", "Orchard Friendly"],
        "Harvester": ["Multi-Crop Cutter", "Grain Tank", "GPS Guidance", "Air Conditioned Cabin", "Straw Chopper"],
        "Rice Harvester": ["Rubber Crawler", "Low Grain Loss", "Muddy Field Ready", "Bagging Platform"],
        "Tiller / Rotavator": ["Heavy Duty Blades", "Adjustable Depth Skid", "Multi-Speed Gearbox", "Side Gear Drive"],
        "Rotavator": ["48 L-Blades", "Gear Transmission", "Depth Skid Shoes", "3-Point Hitch"],
        "Power Tiller": ["Electric Start", "Rotary Attachment", "Lugged Tyres", "Headlight Included", "Reversible Handlebar"],
        "Grass Cutter": ["Petrol 2/4-Stroke", "Nylon & Metal Blade", "Shoulder Harness", "Brush Clearing"],
        "Water Pump": ["Diesel/Petrol Engine", "High Head Delivery", "Self-Priming", "3-Inch Suction"],
        "Power Sprayer": ["Triplex Plunger Pump", "High Pressure Jet", "30m Delivery Hose", "Adjustable Nozzle"],
        "Adike (Arecanut) Sprayer": ["High Pressure Pump", "Long Reach Nozzle", "Areca Canopy Mist Head", "Twin Hose Reel"],
        "Agricultural Drone": ["Multi-Spectral Camera", "Radar Obstacle Avoidance", "Autonomous Waypoint", "High Flow Atomizer"],
        "Seed Drill": ["Zero-Till Tines", "Fertilizer Hopper", "Uniform Seed Rate", "Depth Control"],
        "Trailer": ["Hydraulic Tipping", "Heavy Duty Axle", "Removable Side Gates", "Reflective Markings"],
        "Other Machinery": ["Field Ready", "Regularly Serviced", "Low Fuel Consumption"]
    };

    let currentStep = 1;
    let highestCompletedStep = 0;
    let uploadedImagesList = [];
    let existingListingPhotoUrl = "";
    let machineryBlockedDates = [];
    let activeConfirmedBookingDates = new Set();
    let calendarMonthCursor = null;
    let activeBackendDraftId = null;
    let draftSaveInFlight = false;
    let lastSavedListingResult = null;
    let autoDraftTimer = null;

    // Expose globals consumed by owner.js
    window.getPrimaryUploadedPhotoDataUrl = function () {
        const primary = uploadedImagesList.find(i => i.isPrimary) || uploadedImagesList[0];
        return primary ? primary.dataUrl : null;
    };

    window.getAllUploadedPhotosDataUrls = function () {
        return uploadedImagesList.map(i => i.dataUrl);
    };

    window.getUploadedPhotosCount = function () {
        return uploadedImagesList.length;
    };

    window.getMachineryBlockedDatesPayload = function () {
        return machineryBlockedDates.map(item => ({ ...item }));
    };

    window.setMachineryBlockedDatesState = function (entries) {
        if (!Array.isArray(entries)) {
            machineryBlockedDates = [];
        } else {
            const seen = new Map();
            entries.forEach(item => {
                if (typeof item === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item)) {
                    seen.set(item, { date: item, type: "blocked", reason: "Blocked by owner" });
                } else if (item && typeof item === "object" && /^\d{4}-\d{2}-\d{2}$/.test(String(item.date || ""))) {
                    const d = String(item.date).slice(0, 10);
                    seen.set(d, {
                        date: d,
                        type: ["holiday", "personal", "blocked"].includes(item.type) ? item.type : "blocked",
                        reason: String(item.reason || "Blocked by owner").slice(0, 120)
                    });
                }
            });
            machineryBlockedDates = Array.from(seen.values()).sort((a, b) => a.date.localeCompare(b.date));
        }
        renderMachineryBlockedCalendar();
        renderBlockedDatePills();
        updateLivePreviewAside();
    };

    window.getActiveDraftBackendId = function () {
        return activeBackendDraftId;
    };

    function formatInr(num) {
        const n = Number(num);
        if (!Number.isFinite(n)) return "₹0";
        return `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
    }

    function escapeHtml(text) {
        return String(text ?? "").replace(/[&<>"']/g, ch => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[ch]);
    }

    function getAuthUser() {
        try {
            return JSON.parse(localStorage.getItem("user") || "null");
        } catch {
            return null;
        }
    }

    function getAuthToken() {
        return localStorage.getItem("token") || "";
    }

    function setDraftStatusIndicator(text, mode = "idle") {
        const wrap = document.getElementById("wizardDraftStatus");
        const txtEl = document.getElementById("wizardDraftStatusText");
        if (!wrap || !txtEl) return;
        wrap.className = `wizard-draft-status${mode === "saving" ? " is-saving" : (mode === "error" ? " is-error" : "")}`;
        txtEl.textContent = text;
    }

    /* ==========================================================================
       1. Six-Step Multi-Screen Router & Animations
       ========================================================================== */
    function readStepFromUrl() {
        const sp = new URLSearchParams(window.location.search);
        const s = Number.parseInt(sp.get("step") || "1", 10);
        return Number.isInteger(s) && s >= 1 && s <= TOTAL_STEPS ? s : 1;
    }

    function syncStepUrl(step, { replace = false } = {}) {
        try {
            const url = new URL(window.location.href);
            url.searchParams.set("step", String(step));
            if (replace) {
                window.history.replaceState({ step }, "", url.toString());
            } else {
                window.history.pushState({ step }, "", url.toString());
            }
        } catch {
            // ignore non-http file protocol URL edge cases
        }
    }

    function updateStepperChrome(step) {
        const meta = STEP_META[step - 1] || STEP_META[0];
        const pct = Math.round((step / TOTAL_STEPS) * 100);

        const fill = document.getElementById("wizardProgressFill");
        if (fill) fill.style.width = `${((step / TOTAL_STEPS) * 100).toFixed(2)}%`;

        const mobTitle = document.getElementById("wizardMobileStepTitle");
        if (mobTitle) mobTitle.textContent = `Step ${step} of ${TOTAL_STEPS}: ${meta.title}`;

        const mobPct = document.getElementById("wizardMobileStepPct");
        if (mobPct) mobPct.textContent = `${pct}%`;

        const mobFill = document.getElementById("wizardMobileBarFill");
        if (mobFill) mobFill.style.width = `${pct}%`;

        const counter = document.getElementById("wizardStepCounterLabel");
        if (counter) counter.textContent = `Step ${step} of ${TOTAL_STEPS}`;

        document.querySelectorAll(".wizard-stepper .step-item").forEach(item => {
            const itemStep = Number(item.dataset.step);
            const isCurr = itemStep === step;
            const isComp = itemStep < step || itemStep <= highestCompletedStep;
            item.classList.toggle("is-active", isCurr);
            item.classList.toggle("is-complete", !isCurr && isComp);
            item.setAttribute("aria-selected", String(isCurr));
            const circle = item.querySelector(".step-circle");
            if (circle) {
                circle.textContent = !isCurr && isComp ? "✓" : String(itemStep);
            }
        });

        const prevBtn = document.getElementById("wizardPrevBtn");
        const nextBtn = document.getElementById("wizardNextBtn");
        const previewBtn = document.getElementById("previewListingBtn");
        const submitBtn = document.getElementById("submitListing");

        if (prevBtn) prevBtn.hidden = step === 1;
        if (nextBtn) nextBtn.hidden = step === TOTAL_STEPS;
        if (previewBtn) previewBtn.hidden = step !== TOTAL_STEPS;
        if (submitBtn) submitBtn.hidden = step !== TOTAL_STEPS;
    }

    function goToStep(targetStep, { pushHistory = true, skipScroll = false } = {}) {
        const clamped = Math.max(1, Math.min(TOTAL_STEPS, Number(targetStep) || 1));
        currentStep = clamped;

        for (let i = 1; i <= TOTAL_STEPS; i++) {
            const sec = document.getElementById(`step${i}Section`);
            if (!sec) continue;
            const active = i === currentStep;
            sec.hidden = !active;
            sec.classList.toggle("is-active", active);
            if (active) {
                sec.classList.remove("is-in-view");
                void sec.offsetWidth;
                sec.classList.add("is-in-view");
            }
        }

        updateStepperChrome(currentStep);
        if (pushHistory) syncStepUrl(currentStep);

        if (currentStep === 3) {
            renderMachineryBlockedCalendar();
        }
        if (currentStep === 4) {
            if (typeof window.syncOperatorFormCalendarBounds === "function") {
                window.syncOperatorFormCalendarBounds();
            }
        }
        if (currentStep === 5) {
            window.dispatchEvent(new Event("owner-add-section-open"));
            window.setTimeout(() => {
                if (typeof window.refreshPickupMap === "function") {
                    window.refreshPickupMap();
                } else if (window.pickupMap?.invalidateSize) {
                    window.pickupMap.invalidateSize();
                }
                updateLocationSummaryCard();
            }, 160);
        }
        if (currentStep === 6) {
            renderReviewSummary();
        }

        updateLivePreviewAside();
        if (!skipScroll) {
            const targetTop = document.querySelector(".wizard-stepper");
            targetTop?.scrollIntoView({ behavior: "smooth", block: "start" });
        }
    }

    function clearInlineError(errorId) {
        const el = document.getElementById(errorId);
        if (el) el.classList.remove("is-visible");
    }

    function showInlineError(errorId, message, focusEl = null) {
        const el = document.getElementById(errorId);
        if (el) {
            if (message) el.textContent = message;
            el.classList.add("is-visible");
            el.scrollIntoView({ behavior: "smooth", block: "center" });
        }
        if (focusEl && typeof focusEl.focus === "function") {
            focusEl.focus();
        }
    }

    function validateWizardStep(step) {
        const msgEl = document.getElementById("machineMessage");
        if (msgEl) msgEl.textContent = "";

        if (step === 1) {
            clearInlineError("typeError");
            clearInlineError("nameError");
            const errorBox = document.getElementById("photoUploadError");
            if (errorBox) errorBox.style.display = "none";

            const typeVal = document.getElementById("type")?.value || "";
            if (!typeVal) {
                showInlineError("typeError", "Please select a machinery category card above.");
                return false;
            }
            const nameInput = document.getElementById("name");
            if (!nameInput?.value.trim()) {
                showInlineError("nameError", "Please enter your machinery name.", nameInput);
                return false;
            }
            const isEditingExisting = Boolean(typeof window.getActiveEditingListingId === "function" && window.getActiveEditingListingId());
            const hasPhoto = uploadedImagesList.length > 0 || (isEditingExisting && Boolean(existingListingPhotoUrl));
            if (!hasPhoto) {
                if (errorBox) {
                    errorBox.innerHTML = `<span class="photo-error-icon" aria-hidden="true"><svg class="mach-svg-icon" viewBox="0 0 24 24"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg></span> <span>Please upload at least one clear machinery photo before continuing.</span>`;
                    errorBox.style.display = "flex";
                    errorBox.scrollIntoView({ behavior: "smooth", block: "center" });
                }
                return false;
            }
            return true;
        }

        if (step === 2) {
            clearInlineError("quantityError");
            clearInlineError("priceError");
            clearInlineError("depositError");

            const qtyInput = document.getElementById("totalQuantity");
            const qty = Number(qtyInput?.value);
            if (!Number.isInteger(qty) || qty < 1 || qty > 10000) {
                showInlineError("quantityError", "Total quantity must be a whole number of at least 1 unit.", qtyInput);
                return false;
            }

            const priceInput = document.getElementById("price");
            const priceVal = Number(priceInput?.value);
            if (!priceInput?.value || !Number.isFinite(priceVal) || priceVal <= 0) {
                showInlineError("priceError", "Please enter a valid positive rental rate greater than ₹0.", priceInput);
                return false;
            }

            const depInput = document.getElementById("securityDeposit");
            if (depInput && depInput.value !== "") {
                const depVal = Number(depInput.value);
                if (!Number.isFinite(depVal) || depVal < 0) {
                    showInlineError("depositError", "Security deposit cannot be negative.", depInput);
                    return false;
                }
            }
            return true;
        }

        if (step === 3) {
            clearInlineError("dateRangeError");
            clearInlineError("timeRangeError");

            const sDate = document.getElementById("availabilityStartDate")?.value || "";
            const eDate = document.getElementById("availabilityEndDate")?.value || "";
            if (sDate && eDate && sDate > eDate) {
                showInlineError("dateRangeError", "Availability end date cannot be before the start date.", document.getElementById("availabilityEndDate"));
                return false;
            }
            const sTime = document.getElementById("availabilityStartTime")?.value || "";
            const eTime = document.getElementById("availabilityEndTime")?.value || "";
            if (sTime && eTime && sTime >= eTime) {
                showInlineError("timeRangeError", "Daily operational end time must be later than the start time.", document.getElementById("availabilityEndTime"));
                return false;
            }
            const outOfWindowBlocked = machineryBlockedDates.find(b =>
                (sDate && b.date < sDate) || (eDate && b.date > eDate)
            );
            if (outOfWindowBlocked) {
                showInlineError("dateRangeError", `Blocked date ${outOfWindowBlocked.date} lies outside ${sDate || "..."} to ${eDate || "..."}. Remove that block or adjust dates.`);
                return false;
            }
            return true;
        }

        if (step === 4) {
            clearInlineError("operatorPriceError");
            clearInlineError("operatorScheduleError");

            const opChecked = document.getElementById("operatorAvailable")?.checked === true;
            if (!opChecked) return true;

            const opPriceInput = document.getElementById("operatorPrice");
            const opPriceVal = Number(opPriceInput?.value);
            if (!opPriceInput?.value || !Number.isFinite(opPriceVal) || opPriceVal <= 0) {
                showInlineError("operatorPriceError", "Please enter a valid positive operator daily charge greater than ₹0.", opPriceInput);
                return false;
            }

            if (typeof window.getOperatorAvailableDatesPayload === "function") {
                const sDate = document.getElementById("availabilityStartDate")?.value || "";
                const eDate = document.getElementById("availabilityEndDate")?.value || "";
                if (!sDate || !eDate || eDate < sDate) {
                    showInlineError(
                        "operatorScheduleError",
                        "Set your machinery listing Start Date and End Date in Step 3 before selecting operator-available dates."
                    );
                    return false;
                }
                const selectedOpDates = window.getOperatorAvailableDatesPayload();
                if (!Array.isArray(selectedOpDates) || selectedOpDates.length === 0) {
                    showInlineError(
                        "operatorScheduleError",
                        "Select at least one operator-available date (or click Select All), or uncheck Operator Available."
                    );
                    return false;
                }
            }
            return true;
        }

        if (step === 5) {
            clearInlineError("locationError");
            clearInlineError("deliveryPriceError");
            clearInlineError("deliveryDistError");

            const locInput = document.getElementById("location");
            const lat = Number(document.getElementById("latitude")?.value);
            const lng = Number(document.getElementById("longitude")?.value);
            if (!locInput?.value.trim()) {
                showInlineError("locationError", "Please search or click on the map to set your pickup location.", locInput);
                return false;
            }
            if (!Number.isFinite(lat) || !Number.isFinite(lng) || calculateDistanceFromSullia(lat, lng) > 25) {
                showInlineError("locationError", "Pickup location must be within the 25 km Sullia service radius.");
                return false;
            }

            const delivChecked = document.getElementById("deliveryAvailable")?.checked === true;
            if (delivChecked) {
                const dPriceInput = document.getElementById("deliveryPrice");
                const dPriceVal = Number(dPriceInput?.value);
                if (dPriceInput?.value === "" || !Number.isFinite(dPriceVal) || dPriceVal < 0) {
                    showInlineError("deliveryPriceError", "Please enter a valid non-negative delivery charge (₹).", dPriceInput);
                    return false;
                }
                const dDistInput = document.getElementById("deliveryMaxDistanceKm");
                if (dDistInput?.value !== "") {
                    const distVal = Number(dDistInput.value);
                    if (!Number.isFinite(distVal) || distVal <= 0 || distVal > 25) {
                        showInlineError("deliveryDistError", "Delivery distance must be between 1 and 25 km.", dDistInput);
                        return false;
                    }
                }
            }
            return true;
        }

        if (step === 6) {
            clearInlineError("publishConfirmError");
            for (let s = 1; s <= 5; s++) {
                if (!validateWizardStep(s)) {
                    goToStep(s);
                    return false;
                }
            }
            const confirmCheck = document.getElementById("publishConfirmCheck");
            if (confirmCheck && !confirmCheck.checked) {
                showInlineError("publishConfirmError", "Please confirm that all listing details are accurate before publishing.", confirmCheck);
                return false;
            }
            return true;
        }
        return true;
    }

    function initWizardNavigation() {
        const nextBtn = document.getElementById("wizardNextBtn");
        const prevBtn = document.getElementById("wizardPrevBtn");
        const saveExitBtn = document.getElementById("wizardSaveExitBtn");
        const saveExitTopBtn = document.getElementById("wizardSaveExitTopBtn");

        nextBtn?.addEventListener("click", () => {
            if (!validateWizardStep(currentStep)) return;
            highestCompletedStep = Math.max(highestCompletedStep, currentStep);
            const target = Math.min(TOTAL_STEPS, currentStep + 1);
            goToStep(target);
            scheduleDraftAutoSave({ syncServer: true });
        });

        prevBtn?.addEventListener("click", () => {
            if (currentStep <= 1) return;
            goToStep(currentStep - 1);
            scheduleDraftAutoSave({ syncServer: false });
        });

        document.querySelectorAll(".wizard-stepper .step-item").forEach(item => {
            item.addEventListener("click", (e) => {
                e.preventDefault();
                const targetStep = Number(item.dataset.step || "1");
                if (targetStep === currentStep) return;
                if (targetStep < currentStep || targetStep <= highestCompletedStep) {
                    goToStep(targetStep);
                    return;
                }
                for (let s = currentStep; s < targetStep; s++) {
                    if (!validateWizardStep(s)) {
                        if (s !== currentStep) goToStep(s);
                        return;
                    }
                    highestCompletedStep = Math.max(highestCompletedStep, s);
                }
                goToStep(targetStep);
                scheduleDraftAutoSave({ syncServer: true });
            });
        });

        const handleSaveAndExit = async () => {
            await persistDraftEverywhere({ syncServer: true, showToast: true });
            window.location.href = "owner-dashboard.html#myMachinery";
        };
        saveExitBtn?.addEventListener("click", handleSaveAndExit);
        saveExitTopBtn?.addEventListener("click", handleSaveAndExit);

        window.addEventListener("popstate", (e) => {
            const target = e.state?.step || readStepFromUrl();
            goToStep(target, { pushHistory: false, skipScroll: true });
        });

        const submitBtn = document.getElementById("submitListing");
        submitBtn?.addEventListener("click", (e) => {
            if (!validateWizardStep(6)) {
                e.preventDefault();
                e.stopImmediatePropagation();
            }
        });
    }

    /* ==========================================================================
       2. Category Icon Cards & Dynamic Specs Sync
       ========================================================================== */
    function initCategoryCards() {
        const grid = document.getElementById("categoryCardsGrid");
        const typeSelect = document.getElementById("type");
        if (!grid || !typeSelect) return;

        function renderCards() {
            const activeValue = typeSelect.value;
            grid.replaceChildren();
            CATEGORY_CARDS.forEach(cat => {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = `category-card-btn${activeValue === cat.value ? " is-selected" : ""}`;
                btn.setAttribute("role", "radio");
                btn.setAttribute("aria-checked", String(activeValue === cat.value));
                btn.dataset.category = cat.value;
                btn.innerHTML = `
                    <span class="category-card-icon" aria-hidden="true">
                        <svg class="mach-svg-icon" viewBox="0 0 24 24">${cat.svg}</svg>
                    </span>
                    <span>${escapeHtml(cat.label)}</span>
                `;
                btn.addEventListener("click", () => {
                    typeSelect.value = cat.value;
                    typeSelect.dispatchEvent(new Event("change", { bubbles: true }));
                    renderCards();
                    clearInlineError("typeError");
                    updateLivePreviewAside();
                });
                grid.appendChild(btn);
            });
        }

        typeSelect.addEventListener("change", () => {
            renderCards();
            updateLivePreviewAside();
        });

        renderCards();
    }

    function initCharCounter() {
        const descInput = document.getElementById("description");
        const countSpan = document.getElementById("descCharCount");
        const countWrap = document.querySelector(".char-count-wrap");
        if (!descInput || !countSpan) return;

        function update() {
            const length = descInput.value.length;
            countSpan.textContent = String(length);
            if (countWrap) {
                countWrap.classList.toggle("near-limit", length >= 1800 && length < 2000);
                countWrap.classList.toggle("at-limit", length >= 2000);
            }
        }

        descInput.addEventListener("input", update);
        update();
    }

    function initQuickFeatureChips() {
        const chipsContainer = document.getElementById("featureChipsContainer");
        const supportedFeaturesInput = document.getElementById("supportedFeatures");
        const categorySelect = document.getElementById("type");
        if (!chipsContainer || !supportedFeaturesInput) return;

        function renderChipsForCategory(category) {
            chipsContainer.replaceChildren();
            const list = CATEGORY_FEATURES[category] || CATEGORY_FEATURES["Other Machinery"];
            const currentFeatures = supportedFeaturesInput.value.split(",").map(s => s.trim().toLowerCase());

            list.forEach(feat => {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = `feature-chip-btn${currentFeatures.includes(feat.toLowerCase()) ? " is-active" : ""}`;
                const isSelected = currentFeatures.includes(feat.toLowerCase());
                btn.innerHTML = `<span class="chip-plus">${isSelected ? "✓" : "+"}</span> <span>${escapeHtml(feat)}</span>`;
                btn.addEventListener("click", () => {
                    const parts = supportedFeaturesInput.value.split(",").map(s => s.trim()).filter(Boolean);
                    const idx = parts.findIndex(p => p.toLowerCase() === feat.toLowerCase());
                    if (idx >= 0) {
                        parts.splice(idx, 1);
                        btn.classList.remove("is-active");
                        btn.querySelector(".chip-plus").textContent = "+";
                    } else {
                        parts.push(feat);
                        btn.classList.add("is-active");
                        btn.querySelector(".chip-plus").textContent = "✓";
                    }
                    supportedFeaturesInput.value = parts.join(", ");
                    updateLivePreviewAside();
                });
                chipsContainer.appendChild(btn);
            });
        }

        categorySelect?.addEventListener("change", () => renderChipsForCategory(categorySelect.value));
        supportedFeaturesInput.addEventListener("input", () => renderChipsForCategory(categorySelect?.value || ""));
        renderChipsForCategory(categorySelect?.value || "");
    }

    /* ==========================================================================
       3. Step 1 Multiple Photo Upload with Reorder, Replace, Set Primary, Remove
       ========================================================================== */
    function initMultiplePhotoUpload() {
        const dropzone = document.getElementById("photoDropzone");
        const fileInput = document.getElementById("machinePhoto");
        const uploadPhotosBtn = document.getElementById("uploadPhotosBtn");
        const addMorePhotosBtn = document.getElementById("addMorePhotosBtn");
        const clearAllPhotosBtn = document.getElementById("clearAllPhotosBtn");
        const galleryHeader = document.getElementById("photoGalleryHeader");
        const photoCountText = document.getElementById("photoCountText");
        const multiGrid = document.getElementById("multiPhotoGrid");
        const progressBar = document.getElementById("uploadProgressBar");
        const progressFill = document.getElementById("uploadProgressFill");
        const errorBox = document.getElementById("photoUploadError");
        const defaultPlaceholderWrap = document.getElementById("photoDefaultPlaceholderWrap");

        if (!dropzone || !fileInput || !multiGrid) return;

        function showPhotoError(message) {
            if (!errorBox) return;
            errorBox.innerHTML = `<span class="photo-error-icon" aria-hidden="true"><svg class="mach-svg-icon" viewBox="0 0 24 24"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg></span> <span>${message}</span>`;
            errorBox.style.display = "flex";
        }

        function clearPhotoError() {
            if (!errorBox) return;
            errorBox.innerHTML = "";
            errorBox.style.display = "none";
        }

        function isValidImageFile(f) {
            if (!f) return false;
            const validMimes = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
            if (f.type && validMimes.includes(f.type.toLowerCase())) return true;
            return /\.(jpe?g|png|webp)$/i.test(f.name);
        }

        function formatFileSize(bytes) {
            if (!bytes || bytes <= 0) return "Saved image";
            if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
            return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
        }

        function updatePhotoCounter() {
            const count = uploadedImagesList.length;
            if (galleryHeader && photoCountText) {
                if (count > 0) {
                    galleryHeader.style.display = "flex";
                    const primary = uploadedImagesList.find(i => i.isPrimary) || uploadedImagesList[0];
                    const primaryName = primary ? primary.name : "Primary";
                    photoCountText.textContent = `${count} ${count === 1 ? "Photo" : "Photos"} Uploaded (Primary: ${primaryName})`;
                } else {
                    galleryHeader.style.display = "none";
                    photoCountText.textContent = "0 Photos Uploaded";
                }
            }
        }

        function renderThumbnails() {
            multiGrid.replaceChildren();
            if (!uploadedImagesList.length) {
                multiGrid.hidden = true;
                if (galleryHeader) galleryHeader.style.display = "none";
                if (defaultPlaceholderWrap) defaultPlaceholderWrap.hidden = false;
                updatePhotoCounter();
                updateLivePreviewAside();
                return;
            }

            multiGrid.hidden = false;
            if (defaultPlaceholderWrap) defaultPlaceholderWrap.hidden = true;
            updatePhotoCounter();

            uploadedImagesList.forEach((imgObj, index) => {
                const card = document.createElement("div");
                card.className = `photo-thumb-card ${imgObj.isPrimary ? "is-primary" : ""}`;

                if (imgObj.isPrimary) {
                    const badge = document.createElement("span");
                    badge.className = "photo-thumb-badge";
                    badge.textContent = "COVER PHOTO";
                    card.appendChild(badge);
                }

                const img = document.createElement("img");
                img.src = imgObj.dataUrl;
                img.alt = `${imgObj.name || "Machinery photo"} (${index + 1})`;
                card.appendChild(img);

                const removeBtn = document.createElement("button");
                removeBtn.type = "button";
                removeBtn.className = "photo-thumb-remove";
                removeBtn.setAttribute("aria-label", `Remove ${imgObj.name}`);
                removeBtn.setAttribute("title", "Remove photo");
                removeBtn.textContent = "✕";
                removeBtn.addEventListener("click", (e) => {
                    e.stopPropagation();
                    uploadedImagesList.splice(index, 1);
                    if (imgObj.isPrimary && uploadedImagesList.length > 0) {
                        uploadedImagesList[0].isPrimary = true;
                    }
                    renderThumbnails();
                    syncPrimaryWithForm();
                    scheduleDraftAutoSave();
                });
                card.appendChild(removeBtn);

                const bottomBar = document.createElement("div");
                bottomBar.className = "photo-thumb-bottom-bar";

                const infoBox = document.createElement("div");
                infoBox.className = "photo-thumb-info";
                const filenameLabel = document.createElement("span");
                filenameLabel.className = "photo-thumb-filename";
                filenameLabel.textContent = imgObj.name || `Photo ${index + 1}`;
                const sizeLabel = document.createElement("span");
                sizeLabel.className = "photo-thumb-size";
                sizeLabel.textContent = formatFileSize(imgObj.size);
                infoBox.append(filenameLabel, sizeLabel);
                bottomBar.appendChild(infoBox);

                const btnGroup = document.createElement("div");
                btnGroup.className = "photo-thumb-btn-group";

                // Reorder Left / Right buttons
                if (index > 0) {
                    const moveLeftBtn = document.createElement("button");
                    moveLeftBtn.type = "button";
                    moveLeftBtn.className = "btn-thumb-reorder";
                    moveLeftBtn.setAttribute("title", "Move photo earlier");
                    moveLeftBtn.setAttribute("aria-label", `Move photo ${index + 1} left`);
                    moveLeftBtn.textContent = "←";
                    moveLeftBtn.addEventListener("click", (e) => {
                        e.stopPropagation();
                        const [moved] = uploadedImagesList.splice(index, 1);
                        uploadedImagesList.splice(index - 1, 0, moved);
                        renderThumbnails();
                        syncPrimaryWithForm();
                        scheduleDraftAutoSave();
                    });
                    btnGroup.appendChild(moveLeftBtn);
                }

                if (index < uploadedImagesList.length - 1) {
                    const moveRightBtn = document.createElement("button");
                    moveRightBtn.type = "button";
                    moveRightBtn.className = "btn-thumb-reorder";
                    moveRightBtn.setAttribute("title", "Move photo later");
                    moveRightBtn.setAttribute("aria-label", `Move photo ${index + 1} right`);
                    moveRightBtn.textContent = "→";
                    moveRightBtn.addEventListener("click", (e) => {
                        e.stopPropagation();
                        const [moved] = uploadedImagesList.splice(index, 1);
                        uploadedImagesList.splice(index + 1, 0, moved);
                        renderThumbnails();
                        syncPrimaryWithForm();
                        scheduleDraftAutoSave();
                    });
                    btnGroup.appendChild(moveRightBtn);
                }

                if (!imgObj.isPrimary) {
                    const setPrimaryBtn = document.createElement("button");
                    setPrimaryBtn.type = "button";
                    setPrimaryBtn.className = "btn-thumb-action";
                    setPrimaryBtn.textContent = "Set Cover";
                    setPrimaryBtn.addEventListener("click", (e) => {
                        e.stopPropagation();
                        uploadedImagesList.forEach(item => { item.isPrimary = false; });
                        imgObj.isPrimary = true;
                        // Move cover photo to position 0 for consistent gallery order
                        const currIdx = uploadedImagesList.indexOf(imgObj);
                        if (currIdx > 0) {
                            uploadedImagesList.splice(currIdx, 1);
                            uploadedImagesList.unshift(imgObj);
                        }
                        renderThumbnails();
                        syncPrimaryWithForm();
                        scheduleDraftAutoSave();
                    });
                    btnGroup.appendChild(setPrimaryBtn);
                }

                const replaceBtn = document.createElement("button");
                replaceBtn.type = "button";
                replaceBtn.className = "btn-thumb-action";
                replaceBtn.textContent = "Replace";
                replaceBtn.addEventListener("click", (e) => {
                    e.stopPropagation();
                    const replaceInput = document.createElement("input");
                    replaceInput.type = "file";
                    replaceInput.accept = "image/jpeg,image/png,image/webp,image/jpg";
                    replaceInput.addEventListener("change", async () => {
                        const file = replaceInput.files?.[0];
                        if (!file) return;
                        if (!isValidImageFile(file)) {
                            showPhotoError(`"${file.name}" must be JPG, JPEG, PNG, or WebP.`);
                            return;
                        }
                        if (file.size > 3 * 1024 * 1024) {
                            showPhotoError(`"${file.name}" exceeds the 3 MB limit.`);
                            return;
                        }
                        clearPhotoError();
                        const dataUrl = await readFileAsDataUrl(file);
                        uploadedImagesList[index] = {
                            id: Date.now() + Math.random().toString(),
                            dataUrl,
                            name: file.name,
                            size: file.size,
                            lastModified: file.lastModified,
                            isPrimary: imgObj.isPrimary
                        };
                        renderThumbnails();
                        syncPrimaryWithForm();
                        scheduleDraftAutoSave();
                    });
                    replaceInput.click();
                });
                btnGroup.appendChild(replaceBtn);

                bottomBar.appendChild(btnGroup);
                card.appendChild(bottomBar);
                multiGrid.appendChild(card);
            });

            updateLivePreviewAside();
        }

        function syncPrimaryWithForm() {
            const primary = uploadedImagesList.find(i => i.isPrimary) || uploadedImagesList[0];
            const removeBtn = document.getElementById("removeMachinePhoto");
            if (primary) {
                window.renderMachineryPhotoPreview?.(document.getElementById("type")?.value || "", primary.dataUrl);
                if (removeBtn) removeBtn.hidden = false;
            } else {
                window.renderMachineryPhotoPreview?.(document.getElementById("type")?.value || "", existingListingPhotoUrl || "");
                if (removeBtn) removeBtn.hidden = true;
            }
            updateLivePreviewAside();
        }

        function readFileAsDataUrl(file) {
            return new Promise((resolve) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result);
                reader.onerror = () => resolve("");
                reader.readAsDataURL(file);
            });
        }

        async function processFiles(files) {
            if (!files || !files.length) return;
            clearPhotoError();

            const validFiles = [];
            const invalidTypes = [];
            const oversizedFiles = [];
            const duplicateFiles = [];

            for (const f of Array.from(files)) {
                if (!isValidImageFile(f)) {
                    invalidTypes.push(f.name);
                    continue;
                }
                if (f.size > 3 * 1024 * 1024) {
                    oversizedFiles.push(`${f.name} (${formatFileSize(f.size)})`);
                    continue;
                }
                const isDup = uploadedImagesList.some(item =>
                    item.name === f.name && item.size === f.size && item.lastModified === f.lastModified
                );
                if (isDup) {
                    duplicateFiles.push(f.name);
                    continue;
                }
                validFiles.push(f);
            }

            const errs = [];
            if (invalidTypes.length) errs.push(`Unsupported format: "${invalidTypes.join('", "')}". Upload JPG, JPEG, PNG, or WebP.`);
            if (oversizedFiles.length) errs.push(`Exceeds 3 MB size limit: ${oversizedFiles.join(", ")}.`);
            if (duplicateFiles.length) errs.push(`Already added: "${duplicateFiles.join('", "')}".`);
            if (errs.length) showPhotoError(errs.join("<br>"));
            if (!validFiles.length) return;

            if (progressBar && progressFill) {
                progressBar.hidden = false;
                progressFill.style.width = "35%";
            }

            for (let i = 0; i < validFiles.length; i++) {
                const f = validFiles[i];
                const dataUrl = await readFileAsDataUrl(f);
                if (dataUrl) {
                    const isFirst = uploadedImagesList.length === 0;
                    uploadedImagesList.push({
                        id: Date.now() + Math.random().toString(),
                        dataUrl,
                        name: f.name,
                        size: f.size,
                        lastModified: f.lastModified,
                        isPrimary: isFirst
                    });
                }
                if (progressFill) progressFill.style.width = `${Math.round(((i + 1) / validFiles.length) * 100)}%`;
            }

            window.setTimeout(() => {
                if (progressBar) progressBar.hidden = true;
                if (progressFill) progressFill.style.width = "0%";
            }, 300);

            renderThumbnails();
            syncPrimaryWithForm();
            scheduleDraftAutoSave();
        }

        window.restoreWizardImages = function (urls = [], fallbackPrimaryUrl = "") {
            uploadedImagesList = [];
            const list = Array.isArray(urls) && urls.length ? urls : (fallbackPrimaryUrl ? [fallbackPrimaryUrl] : []);
            list.forEach((src, idx) => {
                if (typeof src === "string" && src.trim()) {
                    uploadedImagesList.push({
                        id: `restored-${idx}-${Date.now()}`,
                        dataUrl: src.trim(),
                        name: `Photo ${idx + 1}`,
                        size: 0,
                        isPrimary: idx === 0
                    });
                }
            });
            existingListingPhotoUrl = fallbackPrimaryUrl || (uploadedImagesList[0]?.dataUrl || "");
            renderThumbnails();
            syncPrimaryWithForm();
        };

        uploadPhotosBtn?.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            fileInput.click();
        });
        addMorePhotosBtn?.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            fileInput.click();
        });
        clearAllPhotosBtn?.addEventListener("click", (e) => {
            e.preventDefault();
            uploadedImagesList = [];
            existingListingPhotoUrl = "";
            clearPhotoError();
            renderThumbnails();
            syncPrimaryWithForm();
            scheduleDraftAutoSave();
        });
        dropzone.addEventListener("click", (e) => {
            if (!e.target.closest("button") && !e.target.closest("input") && !e.target.closest(".photo-thumb-card")) {
                fileInput.click();
            }
        });
        dropzone.addEventListener("keydown", (e) => {
            if ((e.key === "Enter" || e.key === " ") && e.target === dropzone) {
                e.preventDefault();
                fileInput.click();
            }
        });
        ["dragenter", "dragover"].forEach(evt => {
            dropzone.addEventListener(evt, (e) => {
                e.preventDefault();
                e.stopPropagation();
                dropzone.classList.add("is-dragover");
            });
        });
        ["dragleave", "drop"].forEach(evt => {
            dropzone.addEventListener(evt, (e) => {
                e.preventDefault();
                e.stopPropagation();
                dropzone.classList.remove("is-dragover");
            });
        });
        dropzone.addEventListener("drop", (e) => {
            if (e.dataTransfer?.files?.length) processFiles(e.dataTransfer.files);
        });
        fileInput.addEventListener("change", () => {
            if (fileInput.files?.length) {
                processFiles(fileInput.files);
                fileInput.value = "";
            }
        });
        document.getElementById("removeMachinePhoto")?.addEventListener("click", () => {
            uploadedImagesList = [];
            existingListingPhotoUrl = "";
            renderThumbnails();
            syncPrimaryWithForm();
        });
    }

    /* ==========================================================================
       4. Step 2 Quantity Stepper, Unit Cards & Live Pricing Summary
       ========================================================================== */
    function initQuantityAndPricingControls() {
        const qtyInput = document.getElementById("totalQuantity");
        const decBtn = document.getElementById("qtyDecBtn");
        const incBtn = document.getElementById("qtyIncBtn");
        const qtyCaption = document.getElementById("qtyUnitCaption");
        const unitSelect = document.getElementById("priceUnit");
        const unitCards = document.getElementById("pricingUnitCards");
        const priceInput = document.getElementById("price");
        const depositInput = document.getElementById("securityDeposit");
        const insightText = document.getElementById("pricingInsightText");
        const breakdownEl = document.getElementById("livePricingSummaryBreakdown");

        function syncQuantityCaption() {
            const qty = Math.max(1, Number.parseInt(qtyInput?.value || "1", 10) || 1);
            if (qtyCaption) {
                qtyCaption.textContent = qty === 1
                    ? "1 unit available in listing inventory"
                    : `${qty} identical units available for concurrent farmer bookings`;
            }
        }

        function syncUnitCards() {
            const val = unitSelect?.value || "day";
            unitCards?.querySelectorAll(".pricing-unit-card").forEach(btn => {
                const isSel = btn.dataset.unit === val;
                btn.classList.toggle("is-selected", isSel);
                btn.setAttribute("aria-checked", String(isSel));
            });
        }

        function updatePricingSummary() {
            syncQuantityCaption();
            syncUnitCards();
            clearInlineError("quantityError");
            clearInlineError("priceError");
            clearInlineError("depositError");

            const price = Number(priceInput?.value);
            const qty = Math.max(1, Number.parseInt(qtyInput?.value || "1", 10) || 1);
            const unit = unitSelect?.value || "day";
            const deposit = Number(depositInput?.value);

            if (insightText) {
                if (!priceInput?.value || !Number.isFinite(price) || price <= 0) {
                    insightText.textContent = "Enter a positive rental rate to see single-unit and fleet capacity earnings projections.";
                } else if (unit === "hour") {
                    insightText.textContent = `At ${formatInr(price)}/hr per machine, an 8-hr shift yields ${formatInr(price * 8)}/unit (${formatInr(price * 8 * qty)} if all ${qty} units booked).`;
                } else if (unit === "week") {
                    insightText.textContent = `At ${formatInr(price)}/week (7-day cycle), effective daily value is ~${formatInr(Math.round(price / 7))}/day per machine.`;
                } else {
                    insightText.textContent = `At ${formatInr(price)}/day per machine, a 3-day booking earns ${formatInr(price * 3)} per unit (${formatInr(price * 3 * qty)} across ${qty} units).`;
                }
            }

            if (breakdownEl) {
                const chips = [];
                if (Number.isFinite(price) && price > 0) {
                    chips.push(`<span class="wizard-pricing-chip">Unit Rate: ${formatInr(price)}/${unit}</span>`);
                    chips.push(`<span class="wizard-pricing-chip">Full Fleet (${qty}x): ${formatInr(price * qty)}/${unit}</span>`);
                }
                if (depositInput?.value !== "" && Number.isFinite(deposit) && deposit >= 0) {
                    chips.push(`<span class="wizard-pricing-chip">Security Deposit: ${deposit === 0 ? "None" : formatInr(deposit)}</span>`);
                }
                breakdownEl.innerHTML = chips.join("");
            }

            updateLivePreviewAside();
        }

        decBtn?.addEventListener("click", () => {
            const cur = Math.max(1, Number.parseInt(qtyInput?.value || "1", 10) || 1);
            if (qtyInput) qtyInput.value = String(Math.max(1, cur - 1));
            updatePricingSummary();
        });
        incBtn?.addEventListener("click", () => {
            const cur = Math.max(1, Number.parseInt(qtyInput?.value || "1", 10) || 1);
            if (qtyInput) qtyInput.value = String(Math.min(10000, cur + 1));
            updatePricingSummary();
        });
        unitCards?.querySelectorAll(".pricing-unit-card").forEach(btn => {
            btn.addEventListener("click", () => {
                if (unitSelect) {
                    unitSelect.value = btn.dataset.unit || "day";
                    unitSelect.dispatchEvent(new Event("change"));
                }
                updatePricingSummary();
            });
        });

        [qtyInput, priceInput, unitSelect, depositInput].forEach(el => {
            el?.addEventListener("input", updatePricingSummary);
            el?.addEventListener("change", updatePricingSummary);
        });
        updatePricingSummary();
    }

    /* ==========================================================================
       5. Step 3 Interactive Machinery Blocked-Dates Calendar
       ========================================================================== */
    function renderBlockedDatePills() {
        const listEl = document.getElementById("blockedDatesSummaryList");
        if (!listEl) return;
        listEl.replaceChildren();
        machineryBlockedDates.forEach(entry => {
            const pill = document.createElement("span");
            pill.className = "wizard-blocked-pill";
            const label = document.createElement("span");
            label.textContent = `${entry.date} · ${entry.reason || entry.type}`;
            const rm = document.createElement("button");
            rm.type = "button";
            rm.setAttribute("aria-label", `Unblock ${entry.date}`);
            rm.textContent = "✕";
            rm.addEventListener("click", () => {
                machineryBlockedDates = machineryBlockedDates.filter(b => b.date !== entry.date);
                renderMachineryBlockedCalendar();
                renderBlockedDatePills();
                updateLivePreviewAside();
                scheduleDraftAutoSave();
            });
            pill.append(label, rm);
            listEl.appendChild(pill);
        });
    }

    function renderMachineryBlockedCalendar() {
        const host = document.getElementById("machineryBlockedCalendarHost");
        if (!host) return;

        const now = new Date();
        if (!calendarMonthCursor) {
            const startVal = document.getElementById("availabilityStartDate")?.value;
            if (startVal && /^\d{4}-\d{2}-\d{2}$/.test(startVal)) {
                const [y, m] = startVal.split("-").map(Number);
                calendarMonthCursor = new Date(Date.UTC(y, m - 1, 1));
            } else {
                calendarMonthCursor = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
            }
        }

        const year = calendarMonthCursor.getUTCFullYear();
        const month = calendarMonthCursor.getUTCMonth();
        const firstDayOfWeek = new Date(Date.UTC(year, month, 1)).getUTCDay();
        const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
        const todayIso = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

        const startDate = document.getElementById("availabilityStartDate")?.value || "";
        const endDate = document.getElementById("availabilityEndDate")?.value || "";
        const blockedMap = new Map(machineryBlockedDates.map(b => [b.date, b]));

        host.replaceChildren();

        const nav = document.createElement("div");
        nav.className = "wizard-cal-nav";
        const prevM = document.createElement("button");
        prevM.type = "button";
        prevM.className = "wizard-cal-month-btn";
        prevM.textContent = "← Prev";
        prevM.addEventListener("click", () => {
            calendarMonthCursor = new Date(Date.UTC(year, month - 1, 1));
            renderMachineryBlockedCalendar();
        });
        const monthLabel = document.createElement("strong");
        monthLabel.textContent = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" })
            .format(calendarMonthCursor);
        const nextM = document.createElement("button");
        nextM.type = "button";
        nextM.className = "wizard-cal-month-btn";
        nextM.textContent = "Next →";
        nextM.addEventListener("click", () => {
            calendarMonthCursor = new Date(Date.UTC(year, month + 1, 1));
            renderMachineryBlockedCalendar();
        });
        nav.append(prevM, monthLabel, nextM);

        const grid = document.createElement("div");
        grid.className = "wizard-cal-grid";
        ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].forEach(wd => {
            const h = document.createElement("div");
            h.className = "wizard-cal-weekday";
            h.textContent = wd;
            grid.appendChild(h);
        });

        for (let blank = 0; blank < firstDayOfWeek; blank++) {
            const cell = document.createElement("span");
            cell.className = "wizard-cal-day is-empty";
            grid.appendChild(cell);
        }

        for (let d = 1; d <= daysInMonth; d++) {
            const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
            const isPast = iso < todayIso;
            const outOfBounds = (startDate && iso < startDate) || (endDate && iso > endDate);
            const isBooked = activeConfirmedBookingDates.has(iso);
            const blockedEntry = blockedMap.get(iso);

            const dayBtn = document.createElement("button");
            dayBtn.type = "button";
            dayBtn.textContent = String(d);
            dayBtn.dataset.date = iso;

            if (isBooked) {
                dayBtn.className = "wizard-cal-day is-booked";
                dayBtn.disabled = true;
                dayBtn.title = "Confirmed farmer booking — protected";
            } else if (isPast || outOfBounds) {
                dayBtn.className = "wizard-cal-day is-outside";
                dayBtn.disabled = true;
                dayBtn.title = isPast ? "Past date" : "Outside listing availability window";
            } else if (blockedEntry) {
                dayBtn.className = "wizard-cal-day is-blocked";
                dayBtn.title = `Blocked (${blockedEntry.reason}). Click to unblock.`;
            } else {
                dayBtn.className = "wizard-cal-day is-available";
                dayBtn.title = `Available on ${iso}. Click to block for holiday/personal use.`;
            }

            dayBtn.addEventListener("click", () => {
                if (blockedMap.has(iso)) {
                    machineryBlockedDates = machineryBlockedDates.filter(b => b.date !== iso);
                } else {
                    const typeSel = document.getElementById("machineryBlockTypeSelect")?.value || "holiday";
                    const noteIn = document.getElementById("machineryBlockReasonInput")?.value.trim();
                    const reason = noteIn || (typeSel === "holiday" ? "Holiday / Festival" : (typeSel === "personal" ? "Personal Farm Use" : "Unavailable"));
                    machineryBlockedDates.push({ date: iso, type: typeSel, reason });
                    machineryBlockedDates.sort((a, b) => a.date.localeCompare(b.date));
                }
                clearInlineError("dateRangeError");
                renderMachineryBlockedCalendar();
                renderBlockedDatePills();
                updateAvailabilitySummary();
                updateLivePreviewAside();
                scheduleDraftAutoSave();
            });

            grid.appendChild(dayBtn);
        }

        host.append(nav, grid);
    }

    function updateAvailabilitySummary() {
        const fromDate = document.getElementById("availabilityStartDate")?.value || "";
        const toDate = document.getElementById("availabilityEndDate")?.value || "";
        const fromTime = document.getElementById("availabilityStartTime")?.value || "";
        const toTime = document.getElementById("availabilityEndTime")?.value || "";
        const isAvail = document.getElementById("availability")?.checked !== false;
        const summaryText = document.getElementById("availabilitySummaryText");
        if (!summaryText) return;

        if (!isAvail) {
            summaryText.innerHTML = `<strong>Status:</strong> <span style="color:#dc2626;">Unavailable (Hidden from farmer search)</span>`;
            return;
        }
        const parts = [`<strong>Status:</strong> <span style="color:#087F5B;">Instant Booking Enabled</span>`];
        if (fromDate && toDate) parts.push(`· <strong>Dates:</strong> ${fromDate} to ${toDate}`);
        else if (fromDate) parts.push(`· <strong>From:</strong> ${fromDate}`);
        if (fromTime && toTime) parts.push(`· <strong>Hours:</strong> ${fromTime} – ${toTime}`);
        if (machineryBlockedDates.length) parts.push(`· <strong>Blocked:</strong> ${machineryBlockedDates.length} day(s)`);
        summaryText.innerHTML = parts.join(" ");
    }

    function initAvailabilitySummaryAndCalendar() {
        const fields = ["availabilityStartDate", "availabilityEndDate", "availabilityStartTime", "availabilityEndTime", "availability"];
        fields.forEach(id => {
            document.getElementById(id)?.addEventListener("change", () => {
                clearInlineError("dateRangeError");
                clearInlineError("timeRangeError");
                if (id === "availabilityStartDate" && document.getElementById("availabilityStartDate")?.value) {
                    const [y, m] = document.getElementById("availabilityStartDate").value.split("-").map(Number);
                    calendarMonthCursor = new Date(Date.UTC(y, m - 1, 1));
                }
                renderMachineryBlockedCalendar();
                updateAvailabilitySummary();
                updateLivePreviewAside();
            });
        });
        renderMachineryBlockedCalendar();
        renderBlockedDatePills();
        updateAvailabilitySummary();
    }

    /* ==========================================================================
       6. Step 5 Location & Distance Calculation
       ========================================================================== */
    function calculateDistanceFromSullia(lat, lng) {
        const rad = deg => deg * Math.PI / 180;
        const [cLat, cLng] = SULLIA_CENTER;
        const dLat = rad(lat - cLat);
        const dLng = rad(lng - cLng);
        const a = Math.sin(dLat / 2) ** 2 +
            Math.cos(rad(cLat)) * Math.cos(rad(lat)) * Math.sin(dLng / 2) ** 2;
        return 6371 * (2 * Math.asin(Math.sqrt(a)));
    }

    function updateLocationSummaryCard(latOverride, lngOverride, addressOverride) {
        const lat = latOverride != null ? Number(latOverride) : Number(document.getElementById("latitude")?.value);
        const lng = lngOverride != null ? Number(lngOverride) : Number(document.getElementById("longitude")?.value);
        const locInput = document.getElementById("location");
        const addrEl = document.getElementById("selectedAddressDisplay");
        const coordsEl = document.getElementById("selectedCoordinatesDisplay");
        const distEl = document.getElementById("selectedDistanceDisplay");
        const badgeEl = document.getElementById("radiusStatusBadge");

        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
        const addr = addressOverride || locInput?.value?.trim() || "Selected Sullia Area";
        if (addrEl) addrEl.textContent = addr;
        if (coordsEl) coordsEl.textContent = `${lat.toFixed(5)}° N, ${lng.toFixed(5)}° E`;

        const distance = calculateDistanceFromSullia(lat, lng);
        if (distEl) distEl.textContent = `${distance.toFixed(1)} km from Sullia Center`;
        const isWithin = distance <= 25;
        if (badgeEl) {
            badgeEl.className = `radius-badge ${isWithin ? "valid" : "invalid"}`;
            badgeEl.innerHTML = isWithin
                ? `<span aria-hidden="true">✓</span> Within 25 km Service Area`
                : `<span aria-hidden="true">✕</span> Outside 25 km Service Area`;
        }
        updateLivePreviewAside();
    }

    function initInteractiveMapEnhancements() {
        const checkTimer = window.setInterval(() => {
            if (window.pickupMap) {
                window.clearInterval(checkTimer);
                document.getElementById("mapLoadingOverlay")?.classList.add("is-hidden");
                updateLocationSummaryCard();
            }
        }, 300);
        window.setTimeout(() => window.clearInterval(checkTimer), 10000);

        window.addEventListener("owner-location-updated", (e) => {
            clearInlineError("locationError");
            const detail = e?.detail || {};
            updateLocationSummaryCard(detail.latitude, detail.longitude, detail.address);
        });
        document.getElementById("location")?.addEventListener("input", () => {
            clearInlineError("locationError");
            updateLivePreviewAside();
        });
    }

    /* ==========================================================================
       7. Live Desktop Sidebar Preview & Completion Checklist
       ========================================================================== */
    function updateLivePreviewAside() {
        const name = document.getElementById("name")?.value.trim() || "Untitled Machinery";
        const type = document.getElementById("type")?.value || "Select Category";
        const brand = document.getElementById("brand")?.value.trim() || "";
        const model = document.getElementById("model")?.value.trim() || "";
        const desc = document.getElementById("description")?.value.trim() || "Enter a description and key specifications to attract local farmers.";
        const qty = Math.max(1, Number.parseInt(document.getElementById("totalQuantity")?.value || "1", 10) || 1);
        const price = Number(document.getElementById("price")?.value);
        const unit = document.getElementById("priceUnit")?.value || "day";
        const dep = document.getElementById("securityDeposit")?.value;
        const availOn = document.getElementById("availability")?.checked !== false;
        const opOn = document.getElementById("operatorAvailable")?.checked === true;
        const opPrice = Number(document.getElementById("operatorPrice")?.value);
        const opUnit = document.getElementById("operatorPriceUnit")?.value || "day";
        const delivOn = document.getElementById("deliveryAvailable")?.checked === true;
        const delivPrice = document.getElementById("deliveryPrice")?.value;
        const loc = document.getElementById("location")?.value.trim() || "Sullia, Karnataka (Within 25 km)";

        const titleEl = document.getElementById("asidePreviewTitle");
        if (titleEl) titleEl.textContent = name;
        const catBadge = document.getElementById("asidePreviewCategoryBadge");
        if (catBadge) catBadge.textContent = type;
        const qtyBadge = document.getElementById("asidePreviewQtyBadge");
        if (qtyBadge) qtyBadge.textContent = `${qty} ${qty === 1 ? "Unit" : "Units"}`;
        const bmEl = document.getElementById("asidePreviewBrandModel");
        if (bmEl) bmEl.textContent = [brand, model].filter(Boolean).join(" · ") || "Brand · Model";
        const priceEl = document.getElementById("asidePreviewPrice");
        if (priceEl) priceEl.textContent = Number.isFinite(price) && price > 0 ? formatInr(price) : "₹0";
        const unitEl = document.getElementById("asidePreviewPriceUnit");
        if (unitEl) unitEl.textContent = `/${unit}`;
        const descEl = document.getElementById("asidePreviewDesc");
        if (descEl) descEl.textContent = desc;
        const locEl = document.getElementById("asidePreviewLocation");
        if (locEl) locEl.textContent = loc;

        const imgEl = document.getElementById("asidePreviewImage");
        const primaryPhoto = uploadedImagesList.find(i => i.isPrimary) || uploadedImagesList[0];
        if (imgEl) {
            imgEl.src = primaryPhoto?.dataUrl || existingListingPhotoUrl || "images/All Machinery_ Modern Farm Lineup.png";
        }

        const availChip = document.getElementById("asidePreviewAvailPill");
        if (availChip) {
            availChip.className = `aside-meta-chip ${availOn ? "is-emerald" : ""}`;
            availChip.textContent = availOn ? "Instant Booking On" : "Currently Hidden";
        }
        const opChip = document.getElementById("asidePreviewOpPill");
        if (opChip) {
            opChip.className = `aside-meta-chip ${opOn ? "is-gold" : ""}`;
            opChip.textContent = opOn
                ? (Number.isFinite(opPrice) && opPrice > 0 ? `Operator +${formatInr(opPrice)}/${opUnit}` : "Operator Available")
                : "No Operator";
        }
        const delivChip = document.getElementById("asidePreviewDelivPill");
        if (delivChip) {
            delivChip.className = `aside-meta-chip ${delivOn ? "is-emerald" : ""}`;
            delivChip.textContent = delivOn
                ? (delivPrice !== "" && Number.isFinite(Number(delivPrice)) ? `Delivery +${formatInr(delivPrice)}` : "Delivery Offered")
                : "Self-Pickup Only";
        }
        const depChip = document.getElementById("asidePreviewDepositPill");
        if (depChip) {
            if (dep !== "" && dep != null && Number.isFinite(Number(dep)) && Number(dep) > 0) {
                depChip.hidden = false;
                depChip.textContent = `Deposit ${formatInr(dep)}`;
            } else {
                depChip.hidden = true;
            }
        }

        // Checklist checks
        const lat = Number(document.getElementById("latitude")?.value);
        const lng = Number(document.getElementById("longitude")?.value);
        const hasPhoto = uploadedImagesList.length > 0 || Boolean(existingListingPhotoUrl);
        const checks = {
            1: Boolean(document.getElementById("type")?.value && document.getElementById("name")?.value.trim() && hasPhoto),
            2: Number.isInteger(qty) && qty >= 1 && Number.isFinite(price) && price > 0,
            3: !((document.getElementById("availabilityStartDate")?.value && document.getElementById("availabilityEndDate")?.value) &&
                 document.getElementById("availabilityStartDate").value > document.getElementById("availabilityEndDate").value),
            4: !opOn || (Number.isFinite(opPrice) && opPrice > 0),
            5: Boolean(document.getElementById("location")?.value.trim() && Number.isFinite(lat) && Number.isFinite(lng) && calculateDistanceFromSullia(lat, lng) <= 25)
        };
        document.querySelectorAll("#asideChecklistItems li").forEach(li => {
            const s = Number(li.dataset.checkStep);
            li.classList.toggle("is-done", Boolean(checks[s]));
        });
    }

    /* ==========================================================================
       8. Step 6 Review Summary Builder (with per-section Edit buttons)
       ========================================================================== */
    function renderReviewSummary() {
        const host = document.getElementById("wizardReviewSummaryHost");
        if (!host) return;

        const name = document.getElementById("name")?.value.trim() || "—";
        const type = document.getElementById("type")?.value || "—";
        const brand = document.getElementById("brand")?.value.trim() || "—";
        const model = document.getElementById("model")?.value.trim() || "—";
        const condition = document.getElementById("condition")?.value.trim() || "Standard condition";
        const desc = document.getElementById("description")?.value.trim() || "No description provided.";
        const features = document.getElementById("supportedFeatures")?.value.trim() || "None specified";

        const qty = Math.max(1, Number.parseInt(document.getElementById("totalQuantity")?.value || "1", 10) || 1);
        const price = Number(document.getElementById("price")?.value);
        const unit = document.getElementById("priceUnit")?.value || "day";
        const depositRaw = document.getElementById("securityDeposit")?.value;
        const depositStr = depositRaw !== "" && depositRaw != null && Number.isFinite(Number(depositRaw))
            ? formatInr(depositRaw)
            : "None";

        const sDate = document.getElementById("availabilityStartDate")?.value || "Flexible start";
        const eDate = document.getElementById("availabilityEndDate")?.value || "Open-ended";
        const sTime = document.getElementById("availabilityStartTime")?.value || "08:00";
        const eTime = document.getElementById("availabilityEndTime")?.value || "18:00";
        const instantOn = document.getElementById("availability")?.checked !== false;

        const opOn = document.getElementById("operatorAvailable")?.checked === true;
        const opPrice = Number(document.getElementById("operatorPrice")?.value);
        const opUnit = document.getElementById("operatorPriceUnit")?.value || "day";
        const opExp = document.getElementById("operatorExperience")?.value.trim() || "—";
        const opDesc = document.getElementById("operatorDescription")?.value.trim() || "—";

        const delivOn = document.getElementById("deliveryAvailable")?.checked === true;
        const delivPrice = document.getElementById("deliveryPrice")?.value;
        const delivDist = document.getElementById("deliveryMaxDistanceKm")?.value;
        const delivArea = document.getElementById("deliveryServiceArea")?.value.trim() || "Sullia area";
        const loc = document.getElementById("location")?.value.trim() || "Sullia";
        const pickupLoc = document.getElementById("pickupLocation")?.value.trim() || loc;
        const pickupInst = document.getElementById("pickupInstructions")?.value.trim() || "—";
        const delivInst = document.getElementById("deliveryInstructions")?.value.trim() || "—";

        const photosHtml = uploadedImagesList.length
            ? `<div class="review-photos-strip">${uploadedImagesList.map(p => `<img src="${escapeHtml(p.dataUrl)}" alt="Photo">`).join("")}</div>`
            : (existingListingPhotoUrl ? `<div class="review-photos-strip"><img src="${escapeHtml(existingListingPhotoUrl)}" alt="Photo"></div>` : "");

        const blockedStr = machineryBlockedDates.length
            ? machineryBlockedDates.map(b => `${b.date} (${b.type})`).join(", ")
            : "None";

        let availableDatesSummary = "Machinery only";
        if (opOn && typeof window.getOperatorAvailableDatesPayload === "function") {
            const availDates = window.getOperatorAvailableDatesPayload();
            const totalInCal = typeof window.getOperatorSchedulesPayload === "function"
                ? window.getOperatorSchedulesPayload().length
                : availDates.length;
            availableDatesSummary = availDates.length
                ? `${availDates.length} of ${Math.max(availDates.length, totalInCal)} dates selected (${availDates.slice(0, 4).join(", ")}${availDates.length > 4 ? ` +${availDates.length - 4} more` : ""})`
                : "No operator dates selected";
        } else if (opOn) {
            availableDatesSummary = "Full listing availability window";
        }

        const specItems = [];
        document.querySelectorAll("#categorySpecificationFields [data-specification]").forEach(inp => {
            if (inp.value) specItems.push(`${inp.dataset.specification.replaceAll("_", " ")}: ${inp.value}`);
        });

        host.innerHTML = `
            <article class="review-section-card">
                <div class="review-section-head">
                    <h3>1. Machinery Details &amp; Photos</h3>
                    <button type="button" class="btn-review-edit" data-jump-step="1">Edit</button>
                </div>
                ${photosHtml}
                <div class="review-kv-grid">
                    <div class="review-kv-item"><small>Category</small><strong>${escapeHtml(type)}</strong></div>
                    <div class="review-kv-item"><small>Machinery Name</small><strong>${escapeHtml(name)}</strong></div>
                    <div class="review-kv-item"><small>Brand &amp; Model</small><strong>${escapeHtml([brand, model].filter(v => v !== "—").join(" · ") || "Not specified")}</strong></div>
                    <div class="review-kv-item"><small>Condition</small><strong>${escapeHtml(condition)}</strong></div>
                    <div class="review-kv-item"><small>Features &amp; Specs</small><strong>${escapeHtml([...specItems, features].filter(Boolean).join(" | "))}</strong></div>
                    <div class="review-kv-item"><small>Description</small><strong>${escapeHtml(desc)}</strong></div>
                </div>
            </article>

            <article class="review-section-card">
                <div class="review-section-head">
                    <h3>2. Quantity &amp; Pricing</h3>
                    <button type="button" class="btn-review-edit" data-jump-step="2">Edit</button>
                </div>
                <div class="review-kv-grid">
                    <div class="review-kv-item"><small>Total Identical Units</small><strong>${qty} Unit${qty === 1 ? "" : "s"}</strong></div>
                    <div class="review-kv-item"><small>Rental Rate</small><strong>${Number.isFinite(price) && price > 0 ? `${formatInr(price)} / ${escapeHtml(unit)}` : "—"}</strong></div>
                    <div class="review-kv-item"><small>Security Deposit</small><strong>${escapeHtml(depositStr)}</strong></div>
                </div>
            </article>

            <article class="review-section-card">
                <div class="review-section-head">
                    <h3>3. Availability &amp; Blocked Dates</h3>
                    <button type="button" class="btn-review-edit" data-jump-step="3">Edit</button>
                </div>
                <div class="review-kv-grid">
                    <div class="review-kv-item"><small>Listing Dates</small><strong>${escapeHtml(sDate)} → ${escapeHtml(eDate)}</strong></div>
                    <div class="review-kv-item"><small>Daily Operational Hours</small><strong>${escapeHtml(sTime)} – ${escapeHtml(eTime)}</strong></div>
                    <div class="review-kv-item"><small>Booking Mode</small><strong>${instantOn ? "Instant Booking Active" : "Draft / Hidden"}</strong></div>
                    <div class="review-kv-item"><small>Blocked Holidays / Personal Dates</small><strong>${escapeHtml(blockedStr)}</strong></div>
                </div>
            </article>

            <article class="review-section-card">
                <div class="review-section-head">
                    <h3>4. Operator Details</h3>
                    <button type="button" class="btn-review-edit" data-jump-step="4">Edit</button>
                </div>
                <div class="review-kv-grid">
                    <div class="review-kv-item"><small>Operator Offered</small><strong>${opOn ? `Yes (${Number.isFinite(opPrice) && opPrice > 0 ? `${formatInr(opPrice)}/${opUnit}` : "Rate pending"})` : "No (Machinery Only)"}</strong></div>
                    ${opOn ? `
                        <div class="review-kv-item"><small>Experience</small><strong>${escapeHtml(opExp)}</strong></div>
                        <div class="review-kv-item"><small>Available Operator Dates</small><strong>${escapeHtml(availableDatesSummary)}</strong></div>
                        <div class="review-kv-item"><small>Notes</small><strong>${escapeHtml(opDesc)}</strong></div>
                    ` : ""}
                </div>
            </article>

            <article class="review-section-card">
                <div class="review-section-head">
                    <h3>5. Location, Pickup &amp; Delivery</h3>
                    <button type="button" class="btn-review-edit" data-jump-step="5">Edit</button>
                </div>
                <div class="review-kv-grid">
                    <div class="review-kv-item"><small>Sullia Map Location</small><strong>${escapeHtml(loc)}</strong></div>
                    <div class="review-kv-item"><small>Fulfillment Option</small><strong>${delivOn ? `Owner Delivery (+${formatInr(delivPrice || 0)}${delivDist ? ` · ${delivDist} km` : ""}) &amp; Self-Pickup` : "Self-Pickup Only"}</strong></div>
                    <div class="review-kv-item"><small>Pickup Yard</small><strong>${escapeHtml(pickupLoc)}</strong></div>
                    <div class="review-kv-item"><small>Pickup Instructions</small><strong>${escapeHtml(pickupInst)}</strong></div>
                    ${delivOn ? `
                        <div class="review-kv-item"><small>Service Area</small><strong>${escapeHtml(delivArea)}</strong></div>
                        <div class="review-kv-item"><small>Delivery Instructions</small><strong>${escapeHtml(delivInst)}</strong></div>
                    ` : ""}
                </div>
            </article>
        `;

        host.querySelectorAll("[data-jump-step]").forEach(btn => {
            btn.addEventListener("click", () => {
                goToStep(Number(btn.dataset.jumpStep || "1"));
            });
        });
    }

    /* ==========================================================================
       9. LocalStorage + PostgreSQL Backend Draft Sync & Restoration
       ========================================================================== */
    function collectWizardStatePayload() {
        const specs = {};
        document.querySelectorAll("#categorySpecificationFields [data-specification]").forEach(inp => {
            if (inp.value !== "") {
                specs[inp.dataset.specification] = inp.type === "number" ? Number(inp.value) : inp.value.trim();
            }
        });
        const cond = document.getElementById("condition")?.value.trim();
        if (cond) specs.condition = cond;
        const supFeat = document.getElementById("supportedFeatures")?.value
            .split(",").map(s => s.trim()).filter(Boolean);
        if (supFeat?.length) specs.supported_features = supFeat;

        const opAvail = document.getElementById("operatorAvailable")?.checked === true;
        const delivAvail = document.getElementById("deliveryAvailable")?.checked === true;
        const imgs = window.getAllUploadedPhotosDataUrls();

        return {
            id: activeBackendDraftId || undefined,
            draft_step: currentStep,
            name: document.getElementById("name")?.value || "",
            type: document.getElementById("type")?.value || "",
            brand: document.getElementById("brand")?.value || "",
            model: document.getElementById("model")?.value || "",
            description: document.getElementById("description")?.value || "",
            condition: document.getElementById("condition")?.value || "",
            supportedFeatures: document.getElementById("supportedFeatures")?.value || "",
            specifications: specs,
            total_quantity: Math.max(1, Number.parseInt(document.getElementById("totalQuantity")?.value || "1", 10) || 1),
            price: document.getElementById("price")?.value || "",
            price_unit: document.getElementById("priceUnit")?.value || "day",
            security_deposit: document.getElementById("securityDeposit")?.value || "",
            availability_start_date: document.getElementById("availabilityStartDate")?.value || "",
            availability_end_date: document.getElementById("availabilityEndDate")?.value || "",
            availability_start_time: document.getElementById("availabilityStartTime")?.value || "",
            availability_end_time: document.getElementById("availabilityEndTime")?.value || "",
            availability: document.getElementById("availability")?.checked !== false,
            blocked_dates: window.getMachineryBlockedDatesPayload(),
            operator_available: opAvail,
            operator_price: opAvail ? (document.getElementById("operatorPrice")?.value || "") : "",
            operator_price_unit: document.getElementById("operatorPriceUnit")?.value || "day",
            operator_experience: opAvail ? (document.getElementById("operatorExperience")?.value || "") : "",
            operator_description: opAvail ? (document.getElementById("operatorDescription")?.value || "") : "",
            operator_weekly_schedule: null,
            operator_schedules: opAvail && typeof window.getOperatorSchedulesPayload === "function"
                ? window.getOperatorSchedulesPayload()
                : [],
            delivery_available: delivAvail,
            delivery_price: delivAvail ? (document.getElementById("deliveryPrice")?.value || "") : "",
            delivery_max_distance_km: delivAvail ? (document.getElementById("deliveryMaxDistanceKm")?.value || "") : "",
            delivery_service_area: delivAvail ? (document.getElementById("deliveryServiceArea")?.value || "") : "",
            pickup_location: document.getElementById("pickupLocation")?.value || "",
            pickup_instructions: document.getElementById("pickupInstructions")?.value || "",
            delivery_instructions: document.getElementById("deliveryInstructions")?.value || "",
            location: document.getElementById("location")?.value || "",
            latitude: document.getElementById("latitude")?.value || "",
            longitude: document.getElementById("longitude")?.value || "",
            images: imgs,
            image_url: imgs[0] || existingListingPhotoUrl || null,
            savedAt: new Date().toISOString()
        };
    }

    function saveDraftToLocalStorage(draft) {
        try {
            localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
            return true;
        } catch {
            // Fallback without heavy base64 image payloads if storage quota exceeded
            try {
                const slim = { ...draft, images: [], image_url: null };
                localStorage.setItem(DRAFT_KEY, JSON.stringify(slim));
                return true;
            } catch {
                return false;
            }
        }
    }

    async function persistDraftEverywhere({ syncServer = false, showToast = false } = {}) {
        const draft = collectWizardStatePayload();
        saveDraftToLocalStorage(draft);

        const user = getAuthUser();
        const token = getAuthToken();
        const editingId = typeof window.getActiveEditingListingId === "function" ? window.getActiveEditingListingId() : null;

        if (!syncServer || !token || user?.role !== "owner" || (editingId && editingId !== activeBackendDraftId)) {
            setDraftStatusIndicator("Saved locally in browser", "idle");
            if (showToast) {
                window.showOwnerFormToast?.("Draft saved locally. Sign in as Owner to sync across devices.");
            }
            return { local: true, remote: false };
        }

        if (draftSaveInFlight) return { local: true, remote: false };
        draftSaveInFlight = true;
        setDraftStatusIndicator("Saving draft to server…", "saving");

        try {
            const endpoint = activeBackendDraftId
                ? `/machinery-owner/${encodeURIComponent(activeBackendDraftId)}/draft`
                : "/machinery-owner/drafts";
            const method = activeBackendDraftId ? "PUT" : "POST";
            const resp = await window.AgriMachApi.request(endpoint, {
                method,
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify(draft)
            });
            if (resp?.draft?.id) {
                activeBackendDraftId = resp.draft.id;
                draft.id = activeBackendDraftId;
                saveDraftToLocalStorage(draft);
            }
            const timeTxt = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
            setDraftStatusIndicator(`Draft saved at ${timeTxt}`, "idle");
            if (showToast) {
                window.showOwnerFormToast?.(`Draft saved at ${timeTxt}. You can safely resume anytime.`);
            }
            return { local: true, remote: true, draft: resp?.draft };
        } catch (err) {
            console.warn("Server draft save failed (kept local copy):", err?.message || err);
            setDraftStatusIndicator("Saved locally (offline fallback)", "error");
            if (showToast) {
                window.showOwnerFormToast?.("Draft saved locally. Server sync will retry when online.");
            }
            return { local: true, remote: false };
        } finally {
            draftSaveInFlight = false;
        }
    }

    function scheduleDraftAutoSave({ syncServer = false } = {}) {
        saveDraftToLocalStorage(collectWizardStatePayload());
        window.clearTimeout(autoDraftTimer);
        if (syncServer) {
            autoDraftTimer = window.setTimeout(() => {
                void persistDraftEverywhere({ syncServer: true, showToast: false });
            }, 350);
        }
    }

    function applyDraftStateToForm(rawDraft) {
        if (!rawDraft || typeof rawDraft !== "object") return;
        const d = rawDraft.draft_data && typeof rawDraft.draft_data === "object"
            ? { ...rawDraft, ...rawDraft.draft_data, id: rawDraft.id ?? rawDraft.draft_data.id }
            : rawDraft;

        if (d.id && (!rawDraft.listing_status || rawDraft.listing_status === "draft")) {
            activeBackendDraftId = d.id;
        }

        const fieldMap = {
            name: d.name,
            type: d.type,
            brand: d.brand,
            model: d.model,
            description: d.description,
            condition: d.condition ?? d.specifications?.condition,
            supportedFeatures: d.supportedFeatures ?? (Array.isArray(d.specifications?.supported_features) ? d.specifications.supported_features.join(", ") : ""),
            price: d.price === 0 ? "" : d.price,
            priceUnit: d.price_unit ?? d.priceUnit ?? "day",
            totalQuantity: d.total_quantity ?? d.totalQuantity ?? "1",
            securityDeposit: d.security_deposit ?? d.securityDeposit ?? "",
            operatorPrice: d.operator_price ?? d.operatorPrice ?? "",
            operatorPriceUnit: d.operator_price_unit ?? d.operatorPriceUnit ?? "day",
            operatorExperience: d.operator_experience ?? d.operatorExperience ?? "",
            operatorDescription: d.operator_description ?? d.operatorDescription ?? "",
            deliveryPrice: d.delivery_price ?? d.deliveryPrice ?? "",
            deliveryMaxDistanceKm: d.delivery_max_distance_km ?? d.deliveryMaxDistanceKm ?? "",
            deliveryServiceArea: d.delivery_service_area ?? d.deliveryServiceArea ?? "",
            pickupLocation: d.pickup_location ?? d.pickupLocation ?? "",
            pickupInstructions: d.pickup_instructions ?? d.pickupInstructions ?? "",
            deliveryInstructions: d.delivery_instructions ?? d.deliveryInstructions ?? "",
            location: d.location,
            latitude: d.latitude,
            longitude: d.longitude,
            availabilityStartDate: d.availability_start_date ?? d.availabilityStartDate ?? "",
            availabilityEndDate: d.availability_end_date ?? d.availabilityEndDate ?? "",
            availabilityStartTime: d.availability_start_time ?? d.availabilityStartTime ?? "",
            availabilityEndTime: d.availability_end_time ?? d.availabilityEndTime ?? ""
        };

        for (const [id, val] of Object.entries(fieldMap)) {
            const el = document.getElementById(id);
            if (el && val != null && val !== undefined) el.value = String(val);
        }

        const catInput = document.getElementById("type");
        if (catInput && catInput.value) {
            catInput.dispatchEvent(new Event("change"));
            // Fill specification fields after category change renders them
            const specObj = d.specifications || {};
            document.querySelectorAll("#categorySpecificationFields [data-specification]").forEach(inp => {
                const key = inp.dataset.specification;
                if (specObj[key] != null) inp.value = String(specObj[key]);
            });
        }

        const availCb = document.getElementById("availability");
        if (availCb && typeof d.availability === "boolean") availCb.checked = d.availability;

        const opCb = document.getElementById("operatorAvailable");
        if (opCb) {
            opCb.checked = Boolean(d.operator_available ?? d.operatorAvailable);
            opCb.dispatchEvent(new Event("change"));
        }

        const delivCb = document.getElementById("deliveryAvailable");
        if (delivCb) {
            delivCb.checked = Boolean(d.delivery_available ?? d.deliveryAvailable);
            delivCb.dispatchEvent(new Event("change"));
        }

        if (Array.isArray(d.operator_schedules) && typeof window.setOperatorSchedulesState === "function") {
            const hasBounds = Boolean(
                fieldMap.availabilityStartDate &&
                fieldMap.availabilityEndDate &&
                fieldMap.availabilityEndDate >= fieldMap.availabilityStartDate
            );
            window.setOperatorSchedulesState(d.operator_schedules, [], {
                hasExplicitDates: hasBounds,
                startDate: hasBounds ? fieldMap.availabilityStartDate : "",
                endDate: hasBounds ? fieldMap.availabilityEndDate : ""
            });
        } else if (typeof window.syncOperatorFormCalendarBounds === "function") {
            window.syncOperatorFormCalendarBounds();
        }

        window.setMachineryBlockedDatesState(d.blocked_dates || []);

        const imgList = Array.isArray(d.images) && d.images.length
            ? d.images
            : (Array.isArray(d.submitted_images) ? d.submitted_images : []);
        if (imgList.length || d.image_url) {
            window.restoreWizardImages?.(imgList, d.image_url || "");
        }

        if (d.latitude && d.longitude && typeof window.updatePickupMarker === "function") {
            window.updatePickupMarker({ centerMap: true });
            updateLocationSummaryCard(d.latitude, d.longitude, d.location);
        }

        document.getElementById("totalQuantity")?.dispatchEvent(new Event("change"));
        document.getElementById("description")?.dispatchEvent(new Event("input"));
        updateAvailabilitySummary();
        updateLivePreviewAside();

        const targetStep = Number(d.draft_step || 1);
        if (targetStep > 1 && targetStep <= TOTAL_STEPS) {
            highestCompletedStep = Math.max(highestCompletedStep, targetStep - 1);
            goToStep(targetStep);
        }
    }

    function initDraftSystem() {
        const saveDraftBtn = document.getElementById("saveDraftBtn");
        const draftBanner = document.getElementById("draftNoticeBanner");
        const restoreDraftBtn = document.getElementById("restoreDraftBtn");
        const discardDraftBtn = document.getElementById("discardDraftBtn");

        saveDraftBtn?.addEventListener("click", () => {
            void persistDraftEverywhere({ syncServer: true, showToast: true });
        });

        let pendingServerDraft = null;

        restoreDraftBtn?.addEventListener("click", () => {
            if (pendingServerDraft) {
                applyDraftStateToForm(pendingServerDraft);
            } else {
                try {
                    const raw = localStorage.getItem(DRAFT_KEY);
                    if (raw) applyDraftStateToForm(JSON.parse(raw));
                } catch {}
            }
            if (draftBanner) draftBanner.hidden = true;
            window.showOwnerFormToast?.("Saved draft restored into the wizard.");
        });

        discardDraftBtn?.addEventListener("click", async () => {
            localStorage.removeItem(DRAFT_KEY);
            const idToDelete = activeBackendDraftId || pendingServerDraft?.id;
            activeBackendDraftId = null;
            pendingServerDraft = null;
            if (idToDelete && getAuthToken()) {
                try {
                    await window.AgriMachApi.request(`/machinery-owner/drafts/${encodeURIComponent(idToDelete)}`, {
                        method: "DELETE",
                        headers: { Authorization: `Bearer ${getAuthToken()}` }
                    });
                } catch {}
            }
            if (draftBanner) draftBanner.hidden = true;
            setDraftStatusIndicator("Draft discarded", "idle");
            window.showOwnerFormToast?.("Saved draft discarded.");
        });

        // Listen for edits on key fields to auto-save local draft & refresh sidebar
        document.getElementById("machineryForm")?.addEventListener("input", () => {
            updateLivePreviewAside();
            scheduleDraftAutoSave({ syncServer: false });
        });

        // Hydrate on load if local or server draft exists (unless URL already opens ?edit= or ?draft=)
        const sp = new URLSearchParams(window.location.search);
        if (!sp.get("edit") && !sp.get("draft")) {
            let localDraft = null;
            try {
                const raw = localStorage.getItem(DRAFT_KEY);
                if (raw) localDraft = JSON.parse(raw);
            } catch {}

            const urlStep = readStepFromUrl();
            if (localDraft && urlStep > 1 && (localDraft.name || localDraft.type || localDraft.price)) {
                applyDraftStateToForm({ ...localDraft, draft_step: urlStep });
                setDraftStatusIndicator("Restored active session draft", "idle");
            } else if (localDraft && (localDraft.name || localDraft.type || localDraft.price)) {
                if (draftBanner) {
                    draftBanner.hidden = false;
                    const timeEl = document.getElementById("draftSavedTime");
                    if (timeEl && localDraft.savedAt) {
                        timeEl.textContent = new Date(localDraft.savedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
                    }
                }
            }

            // Also check authenticated backend drafts seamlessly
            const token = getAuthToken();
            const user = getAuthUser();
            if (token && user?.role === "owner" && window.AgriMachApi) {
                window.AgriMachApi.request("/machinery-owner/drafts", {
                    headers: { Authorization: `Bearer ${token}` }
                }).then(res => {
                    const latest = Array.isArray(res?.drafts) ? res.drafts[0] : null;
                    if (!latest) return;
                    pendingServerDraft = latest;
                    if (urlStep > 1 && !localDraft?.name) {
                        applyDraftStateToForm({ ...latest, draft_step: urlStep });
                        setDraftStatusIndicator("Restored saved account draft", "idle");
                    } else if (draftBanner && !localDraft?.name) {
                        draftBanner.hidden = false;
                        const timeEl = document.getElementById("draftSavedTime");
                        if (timeEl && (latest.updated_at || latest.created_at)) {
                            timeEl.textContent = new Date(latest.updated_at || latest.created_at)
                                .toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
                        }
                    }
                }).catch(() => {});
            }
        }
    }

    /* ==========================================================================
       10. Preview Modal, Edit Hook, Success Screen & View Listing
       ========================================================================== */
    function populatePreviewModalFromForm(overrideData = null) {
        const d = overrideData || {
            name: document.getElementById("name")?.value || "Untitled Machinery",
            type: document.getElementById("type")?.value || "Agricultural Equipment",
            brand: document.getElementById("brand")?.value || "",
            model: document.getElementById("model")?.value || "",
            description: document.getElementById("description")?.value || "No description provided.",
            condition: document.getElementById("condition")?.value || "Good working condition",
            price: document.getElementById("price")?.value || "0",
            price_unit: document.getElementById("priceUnit")?.value || "day",
            location: document.getElementById("location")?.value || "Sullia, Dakshina Kannada",
            total_quantity: Math.max(1, Number.parseInt(document.getElementById("totalQuantity")?.value || "1", 10) || 1),
            operator_available: document.getElementById("operatorAvailable")?.checked === true,
            operator_price: document.getElementById("operatorPrice")?.value,
            operator_price_unit: document.getElementById("operatorPriceUnit")?.value || "day",
            delivery_available: document.getElementById("deliveryAvailable")?.checked === true,
            delivery_price: document.getElementById("deliveryPrice")?.value,
            delivery_max_distance_km: document.getElementById("deliveryMaxDistanceKm")?.value,
            supportedFeatures: document.getElementById("supportedFeatures")?.value || "",
            image_url: uploadedImagesList[0]?.dataUrl || existingListingPhotoUrl || "images/All Machinery_ Modern Farm Lineup.png"
        };

        document.getElementById("previewCardTitle").textContent = d.name || "Untitled Machinery";
        document.getElementById("previewCardCategoryBadge").textContent = d.type || "Machinery";
        document.getElementById("previewCardConditionBadge").textContent = d.condition || d.specifications?.condition || "Good working condition";
        document.getElementById("previewCardSubtitle").textContent = [d.brand, d.model].filter(Boolean).join(" · ") || d.type;
        document.getElementById("previewCardLocation").textContent = d.location || "Sullia, Karnataka";

        const qtyEl = document.getElementById("previewCardQuantity");
        const qtyVal = Math.max(1, Number(d.total_quantity ?? 1));
        if (qtyEl) qtyEl.textContent = `${qtyVal} unit${qtyVal === 1 ? "" : "s"} available`;

        document.getElementById("previewCardPrice").textContent = formatInr(d.price || 0);
        document.getElementById("previewCardPriceUnit").textContent = `/${d.price_unit || "day"}`;
        document.getElementById("previewCardDesc").textContent = d.description || "No description provided.";

        const previewOpEl = document.getElementById("previewCardOperatorInfo");
        if (previewOpEl) {
            if (d.operator_available && Number(d.operator_price) > 0) {
                previewOpEl.textContent = `Operator Available (+${formatInr(d.operator_price)}/${d.operator_price_unit || "day"})`;
            } else if (d.operator_available) {
                previewOpEl.textContent = "Operator Available";
            } else {
                previewOpEl.textContent = "Operator Not Available";
            }
        }

        const previewDelivEl = document.getElementById("previewCardDeliveryInfo");
        if (previewDelivEl) {
            if (d.delivery_available && d.delivery_price !== "" && d.delivery_price != null && Number.isFinite(Number(d.delivery_price))) {
                const distTag = d.delivery_max_distance_km ? ` · Within ${d.delivery_max_distance_km} km` : "";
                previewDelivEl.textContent = `Delivery Available (+${formatInr(d.delivery_price)}${distTag}) & Self-Pickup`;
            } else if (d.delivery_available) {
                previewDelivEl.textContent = "Delivery Available & Self-Pickup";
            } else {
                previewDelivEl.textContent = "Self-Pickup Only";
            }
        }

        const featWrap = document.getElementById("previewCardFeatures");
        if (featWrap) {
            featWrap.replaceChildren();
            const featList = Array.isArray(d.specifications?.supported_features)
                ? d.specifications.supported_features
                : String(d.supportedFeatures || "").split(",").map(s => s.trim()).filter(Boolean);
            featList.forEach(f => {
                const pill = document.createElement("span");
                pill.className = "hero-feature-pill";
                pill.style.background = "#ecfdf5";
                pill.style.color = "#087F5B";
                pill.textContent = `✓ ${f}`;
                featWrap.appendChild(pill);
            });
        }

        const previewImg = document.getElementById("previewCardImage");
        if (previewImg) previewImg.src = d.image_url || "images/All Machinery_ Modern Farm Lineup.png";
    }

    function initPreviewModal() {
        const previewBtn = document.getElementById("previewListingBtn");
        const modal = document.getElementById("listingPreviewModal");
        const closeBtn = document.getElementById("closePreviewModalBtn");
        const publishFromPreviewBtn = document.getElementById("publishFromPreviewBtn");
        const editFurtherBtn = document.getElementById("editFurtherBtn");
        if (!previewBtn || !modal) return;

        function openModal(override = null) {
            populatePreviewModalFromForm(override);
            modal.classList.add("is-open");
        }
        function closeModal() {
            modal.classList.remove("is-open");
        }
        window.openWizardPreviewModal = openModal;

        previewBtn.addEventListener("click", () => openModal(null));
        closeBtn?.addEventListener("click", closeModal);
        editFurtherBtn?.addEventListener("click", closeModal);
        publishFromPreviewBtn?.addEventListener("click", () => {
            closeModal();
            document.getElementById("submitListing")?.click();
        });
        modal.addEventListener("click", (e) => {
            if (e.target === modal) closeModal();
        });
        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape" && modal.classList.contains("is-open")) closeModal();
        });
    }

    function initValidationAndSuccess() {
        const successModal = document.getElementById("publishSuccessModal");
        const addAnotherBtn = document.getElementById("successAddAnotherBtn");
        const viewMyMachineryBtn = document.getElementById("successViewMyMachineryBtn");
        const viewListingBtn = document.getElementById("successViewListingBtn");

        window.addEventListener("owner-listing-saved", (e) => {
            const payload = e?.detail || {};
            if (payload.machinery) {
                lastSavedListingResult = {
                    ...payload.machinery,
                    verification_status: payload.verification_status || payload.machinery.verification_status
                };
            }
            activeBackendDraftId = null;
            try {
                localStorage.removeItem(DRAFT_KEY);
            } catch {}
            setDraftStatusIndicator("Listing published successfully", "idle");
        });

        window.addEventListener("owner-edit-loaded", (e) => {
            const listing = e?.detail;
            if (!listing) return;
            activeConfirmedBookingDates = new Set();
            (listing.active_bookings || []).forEach(b => {
                if (b.status === "accepted" && b.booking_date) {
                    let cur = String(b.booking_date).slice(0, 10);
                    const end = String(b.booking_end_date || b.booking_date).slice(0, 10);
                    while (cur <= end) {
                        activeConfirmedBookingDates.add(cur);
                        const [y, m, d] = cur.split("-").map(Number);
                        const nxt = new Date(Date.UTC(y, m - 1, d + 1));
                        cur = nxt.toISOString().slice(0, 10);
                    }
                }
            });

            if (listing.listing_status === "draft") {
                applyDraftStateToForm(listing);
            } else {
                const imgs = Array.isArray(listing.submitted_images) && listing.submitted_images.length
                    ? listing.submitted_images
                    : (listing.image_url ? [listing.image_url] : []);
                window.restoreWizardImages?.(imgs, listing.image_url || "");
                window.setMachineryBlockedDatesState(listing.blocked_dates || []);
                document.getElementById("totalQuantity")?.dispatchEvent(new Event("change"));
                document.getElementById("description")?.dispatchEvent(new Event("input"));
                updateAvailabilitySummary();
                updateLivePreviewAside();
                highestCompletedStep = 5;
                goToStep(1);
            }
        });

        viewListingBtn?.addEventListener("click", () => {
            successModal?.classList.remove("is-open");
            if (lastSavedListingResult && typeof window.openWizardPreviewModal === "function") {
                window.openWizardPreviewModal(lastSavedListingResult);
            } else {
                document.getElementById("ownerListingsSection")?.scrollIntoView({ behavior: "smooth" });
            }
        });

        addAnotherBtn?.addEventListener("click", () => {
            successModal?.classList.remove("is-open");
            activeBackendDraftId = null;
            lastSavedListingResult = null;
            highestCompletedStep = 0;
            uploadedImagesList = [];
            existingListingPhotoUrl = "";
            machineryBlockedDates = [];
            activeConfirmedBookingDates = new Set();
            window.resetListingForm?.();
            window.restoreWizardImages?.([], "");
            const confirmCheck = document.getElementById("publishConfirmCheck");
            if (confirmCheck) confirmCheck.checked = false;
            goToStep(1);
        });

        viewMyMachineryBtn?.addEventListener("click", () => {
            successModal?.classList.remove("is-open");
            window.location.href = "owner-dashboard.html#myMachinery";
        });

        if (successModal) {
            const circleEl = successModal.querySelector(".success-check-circle");
            const titleEl = document.getElementById("successModalTitle");
            const bodyParaEl = successModal.querySelector(".success-modal-content > p");
            const bulletsBox = successModal.querySelector(".success-modal-content > div[style*='F6F8F5'], .success-modal-content > div[style*='f0fdf4']");

            const setBulletTexts = items => {
                if (!bulletsBox) return;
                const spans = [...bulletsBox.querySelectorAll("div > span:last-child")];
                items.forEach((txt, idx) => {
                    if (spans[idx]) spans[idx].textContent = txt;
                });
            };

            window.addEventListener("owner-verification-update", event => {
                const detail = event?.detail || {};
                const st = String(detail.verification_status || "processing").toLowerCase();
                const machineName = detail.name || lastSavedListingResult?.name || document.getElementById("name")?.value || "Your machinery";
                const elapsedMs = Number(detail.verification_elapsed_ms ?? detail.verification_duration_ms ?? 0);
                const secText = elapsedMs >= 1000 ? `${Math.round(elapsedMs / 1000)}s` : `${(elapsedMs / 1000).toFixed(1)}s`;
                const over60s = Boolean(detail.verification_over_60s || (st === "processing" && elapsedMs >= 60000));

                try {
                    localStorage.removeItem(DRAFT_KEY);
                } catch {}

                if (st === "processing") {
                    if (circleEl) {
                        circleEl.textContent = "⏳";
                        circleEl.style.background = over60s ? "#fef3c7" : "#dbeafe";
                        circleEl.style.color = over60s ? "#b45309" : "#1d4ed8";
                    }
                    if (titleEl) {
                        titleEl.textContent = over60s
                            ? "Still Processing (>60s Elapsed)"
                            : "Verifying Machinery with Local AI…";
                    }
                    if (bodyParaEl) {
                        bodyParaEl.replaceChildren();
                        const strong = document.createElement("strong");
                        strong.id = "successModalMachineryName";
                        strong.textContent = machineName;
                        bodyParaEl.append(
                            strong,
                            over60s
                                ? ` is still processing (${secText} elapsed). Background verification continues automatically.`
                                : ` was submitted (${secText} / 60s target). AI vision & category check is running in the background.`
                        );
                    }
                    setBulletTexts([
                        "Verification validates machinery category, photos, and agricultural match.",
                        "Your listing stays private until AI or Admin verification approves it.",
                        "You can safely view your listing preview or manage all machines anytime."
                    ]);
                    successModal.classList.add("is-open");
                } else if (st === "approved") {
                    if (circleEl) {
                        circleEl.textContent = "✓";
                        circleEl.style.background = "";
                        circleEl.style.color = "";
                    }
                    if (titleEl) titleEl.textContent = "Machinery Published Successfully!";
                    if (bodyParaEl) {
                        bodyParaEl.replaceChildren();
                        const strong = document.createElement("strong");
                        strong.id = "successModalMachineryName";
                        strong.textContent = machineName;
                        bodyParaEl.append(
                            strong,
                            ` passed AI verification in ${secText} and is now live across the 25 km Sullia marketplace.`
                        );
                    }
                    setBulletTexts([
                        "Farmers near Sullia can now book available units and optional operator shifts.",
                        "You will receive instant booking notifications and in-app chat inquiries.",
                        "You can pause, update pricing, or block holiday dates anytime."
                    ]);
                    successModal.classList.add("is-open");
                } else if (st === "pending_review" || st === "manual_review") {
                    if (circleEl) {
                        circleEl.textContent = "!";
                        circleEl.style.background = "#fef3c7";
                        circleEl.style.color = "#b45309";
                    }
                    if (titleEl) titleEl.textContent = "Submitted for Admin Review";
                    if (bodyParaEl) {
                        bodyParaEl.replaceChildren();
                        const strong = document.createElement("strong");
                        strong.id = "successModalMachineryName";
                        strong.textContent = machineName;
                        bodyParaEl.append(
                            strong,
                            ` finished automatic check (${secText}) and is queued for Admin approval: ${detail.verification_reason || "manual review requested"}.`
                        );
                    }
                    setBulletTexts([
                        "All listing photos, pricing, and schedule details are preserved in PostgreSQL.",
                        "An administrator has been notified to approve and publish it.",
                        "Track approval status live in Your Machinery below."
                    ]);
                    successModal.classList.add("is-open");
                } else if (st === "rejected" || st === "failed") {
                    if (circleEl) {
                        circleEl.textContent = st === "rejected" ? "✕" : "⚠";
                        circleEl.style.background = "#fee2e2";
                        circleEl.style.color = "#b91c1c";
                    }
                    if (titleEl) {
                        titleEl.textContent = st === "rejected" ? "Listing Rejected — Action Needed" : "AI Verification Failed";
                    }
                    if (bodyParaEl) {
                        bodyParaEl.replaceChildren();
                        const strong = document.createElement("strong");
                        strong.id = "successModalMachineryName";
                        strong.textContent = machineName;
                        bodyParaEl.append(
                            strong,
                            st === "rejected"
                                ? ` was not published (${secText}): ${detail.verification_reason || "Please upload clearer agricultural machinery photos."}`
                                : ` encountered an error (${detail.verification_last_error || "service timeout"}). Edit details below or retry.`
                        );
                    }
                    setBulletTexts([
                        "Nothing was lost — all listing details remain saved.",
                        "Edit photos, category, or description and resubmit anytime.",
                        "Admins can also inspect and manually approve listings if needed."
                    ]);
                    successModal.classList.add("is-open");
                }
            });
        }
    }

    function initScrollReveal() {
        const targets = document.querySelectorAll(".listing-section-card, #ownerListingsSection");
        if (!targets.length || typeof window.IntersectionObserver !== "function") return;
        const reduceMotion = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (reduceMotion) return;

        const observer = new IntersectionObserver((entries, obs) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add("is-in-view");
                    obs.unobserve(entry.target);
                }
            });
        }, { threshold: 0.08, rootMargin: "0px 0px -30px 0px" });

        targets.forEach(el => observer.observe(el));
    }

    function initAuthBannerAndGuards() {
        const user = getAuthUser();
        const token = getAuthToken();
        if (user?.role === "farmer") {
            window.location.replace("farmer-dashboard.html");
            return;
        }
        const guardBanner = document.getElementById("ownerAuthGuardBanner");
        if (guardBanner) {
            guardBanner.hidden = Boolean(token && user?.role === "owner");
        }
    }

    function init() {
        initAuthBannerAndGuards();
        initCategoryCards();
        initCharCounter();
        initQuickFeatureChips();
        initMultiplePhotoUpload();
        initQuantityAndPricingControls();
        initAvailabilitySummaryAndCalendar();
        initInteractiveMapEnhancements();
        initWizardNavigation();
        initDraftSystem();
        initPreviewModal();
        initValidationAndSuccess();
        initScrollReveal();

        const initialStep = readStepFromUrl();
        goToStep(initialStep, { pushHistory: false, skipScroll: true });
        syncStepUrl(initialStep, { replace: true });
        updateLivePreviewAside();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})();
