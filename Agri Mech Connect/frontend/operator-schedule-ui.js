(function () {
    "use strict";

    const MAX_CALENDAR_DAYS = 366;

    function getIndiaTodayStr() {
        return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
    }

    function addDaysIso(isoDate, deltaDays) {
        if (!isoDate) return "";
        const [y, m, d] = String(isoDate).slice(0, 10).split("-").map(Number);
        const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
        return dt.toISOString().slice(0, 10);
    }

    function enumerateDates(startIso, endIso, maxDays = MAX_CALENDAR_DAYS) {
        if (!startIso || !endIso || endIso < startIso) return [];
        const dates = [];
        let cursor = String(startIso).slice(0, 10);
        const endStr = String(endIso).slice(0, 10);
        for (let i = 0; i < maxDays && cursor <= endStr; i += 1) {
            dates.push(cursor);
            cursor = addDaysIso(cursor, 1);
        }
        return dates;
    }

    function formatShortDateLabel(isoDate) {
        if (!isoDate) return "";
        const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
        const dt = new Date(Date.UTC(y, m - 1, d));
        return dt.toLocaleDateString("en-IN", {
            timeZone: "UTC",
            weekday: "short",
            day: "numeric",
            month: "short"
        });
    }

    function notifyUser(message, isError = false, fallbackEl = null) {
        if (typeof window.showOwnerFormToast === "function") {
            window.showOwnerFormToast(message, isError);
        }
        if (fallbackEl) {
            fallbackEl.textContent = message;
            fallbackEl.className = `form-feedback ${isError ? "error" : "success"}`;
        }
    }

    function getFormListingBounds() {
        const startEl = document.getElementById("availabilityStartDate");
        const endEl = document.getElementById("availabilityEndDate");
        const rawStart = startEl?.value ? String(startEl.value).slice(0, 10) : "";
        const rawEnd = endEl?.value ? String(endEl.value).slice(0, 10) : "";
        const hasExplicitDates = Boolean(
            rawStart &&
            rawEnd &&
            /^\d{4}-\d{2}-\d{2}$/.test(rawStart) &&
            /^\d{4}-\d{2}-\d{2}$/.test(rawEnd) &&
            rawEnd >= rawStart
        );
        return {
            hasExplicitDates,
            startDate: hasExplicitDates ? rawStart : "",
            endDate: hasExplicitDates ? rawEnd : ""
        };
    }

    function cloneSimpleScheduleEntry(entry) {
        const dateStr = String(entry.available_date || entry.date || "").slice(0, 10);
        const isBlocked = entry.is_blocked === true || entry.isBlocked === true || entry.available === false;
        return {
            available_date: dateStr,
            start_time: "00:00",
            end_time: "23:59",
            breaks: [],
            blocked_slots: [],
            is_blocked: isBlocked,
            block_reason: isBlocked ? (entry.block_reason || "Operator unavailable on this date") : null,
            exception_type: isBlocked ? "blocked" : "available"
        };
    }

    /**
     * Simple date-checkbox calendar scoped strictly to the machinery listing availability period.
     * Supports both the Add/Edit Machinery form and the Owner Dashboard management panel.
     */
    function createScheduleCalendarWidget(container, options = {}) {
        if (!container) return null;

        const state = {
            bounds: options.bounds || getFormListingBounds(),
            entriesByDate: new Map(),
            bookedRanges: Array.isArray(options.bookedRanges) ? options.bookedRanges : [],
            initializedDates: false,
            onChange: typeof options.onChange === "function" ? options.onChange : null
        };

        container.replaceChildren();
        container.className = "op-cal-widget";

        const headerBar = document.createElement("div");
        headerBar.className = "op-cal-toolbar";

        const boundsBadge = document.createElement("span");
        boundsBadge.className = "op-cal-bounds-badge";

        const actionBtns = document.createElement("div");
        actionBtns.className = "op-cal-quick-actions";

        const selectAllBtn = document.createElement("button");
        selectAllBtn.type = "button";
        selectAllBtn.id = options.selectAllBtnId || "opCalSelectAllBtn";
        selectAllBtn.className = "btn btn-sm btn-outline op-cal-btn op-cal-select-all";
        selectAllBtn.textContent = "Select All";

        const clearAllBtn = document.createElement("button");
        clearAllBtn.type = "button";
        clearAllBtn.id = options.clearAllBtnId || "opCalClearAllBtn";
        clearAllBtn.className = "btn btn-sm btn-outline op-cal-btn op-cal-clear-all";
        clearAllBtn.textContent = "Clear All";

        actionBtns.append(selectAllBtn, clearAllBtn);
        headerBar.append(boundsBadge, actionBtns);

        const legendBar = document.createElement("div");
        legendBar.className = "op-cal-legend";
        legendBar.innerHTML = `
            <span class="op-leg-item"><i class="op-leg-dot is-available"></i> Operator Available (Full Day)</span>
            <span class="op-leg-item"><i class="op-leg-dot is-blocked"></i> Operator Unavailable</span>
            <span class="op-leg-item"><i class="op-leg-dot is-booked"></i> Confirmed Booking</span>
        `;

        const gridWrap = document.createElement("div");
        gridWrap.className = "op-cal-grid op-cal-simple-grid";
        gridWrap.setAttribute("role", "group");
        gridWrap.setAttribute("aria-label", "Select available operator dates");

        container.append(headerBar, legendBar, gridWrap);

        function getBookedForDate(dateStr) {
            return state.bookedRanges.filter(b => {
                if (!b || b.operator_selected === false) return false;
                const st = String(b.status || "").toLowerCase();
                if (!["pending", "accepted"].includes(st)) return false;
                const s = String(b.booking_date || "").slice(0, 10);
                const e = String(b.booking_end_date || s).slice(0, 10);
                return s <= dateStr && e >= dateStr;
            });
        }

        function ensureInRangeEntries({ defaultAvailable = true } = {}) {
            if (!state.bounds?.hasExplicitDates) {
                state.entriesByDate.clear();
                return [];
            }
            const dates = enumerateDates(state.bounds.startDate, state.bounds.endDate, MAX_CALENDAR_DAYS);
            const validSet = new Set(dates);
            for (const key of Array.from(state.entriesByDate.keys())) {
                if (!validSet.has(key)) {
                    state.entriesByDate.delete(key);
                }
            }
            for (const d of dates) {
                if (!state.entriesByDate.has(d)) {
                    state.entriesByDate.set(d, cloneSimpleScheduleEntry({
                        available_date: d,
                        is_blocked: !defaultAvailable
                    }));
                }
            }
            state.initializedDates = true;
            return dates;
        }

        function emitChange() {
            if (state.onChange) {
                state.onChange(getSchedulesArray(), getAvailableDates());
            }
        }

        function renderCalendarGrid() {
            gridWrap.replaceChildren();

            if (!state.bounds?.hasExplicitDates) {
                boundsBadge.textContent = "Enter listing Start Date & End Date to generate operator calendar";
                selectAllBtn.disabled = true;
                clearAllBtn.disabled = true;

                const promptBox = document.createElement("div");
                promptBox.className = "op-cal-empty-prompt";
                const msg = document.createElement("p");
                msg.className = "op-cal-empty-note";
                msg.textContent = "Set your machinery listing Start Date and End Date first. Only dates inside that listing window will appear here for operator selection.";
                promptBox.append(msg);

                const step3Btn = document.querySelector('[data-step-nav="3"], [data-jump-step="3"]');
                if (step3Btn) {
                    const jumpBtn = document.createElement("button");
                    jumpBtn.type = "button";
                    jumpBtn.className = "btn btn-sm btn-outline";
                    jumpBtn.textContent = "Set Listing Dates";
                    jumpBtn.addEventListener("click", () => step3Btn.click());
                    promptBox.append(jumpBtn);
                }
                gridWrap.append(promptBox);
                return;
            }

            const dates = enumerateDates(state.bounds.startDate, state.bounds.endDate, MAX_CALENDAR_DAYS);
            selectAllBtn.disabled = dates.length === 0;
            clearAllBtn.disabled = dates.length === 0;

            const availableCount = dates.filter(d => {
                const entry = state.entriesByDate.get(d);
                return entry && !entry.is_blocked;
            }).length;

            boundsBadge.textContent = `Listing Dates: ${state.bounds.startDate} to ${state.bounds.endDate} · ${availableCount} of ${dates.length} date${dates.length === 1 ? "" : "s"} selected`;

            if (!dates.length) {
                const empty = document.createElement("p");
                empty.className = "op-cal-empty-note";
                empty.textContent = "Machinery listing end date cannot be earlier than start date.";
                gridWrap.append(empty);
                return;
            }

            dates.forEach(dateStr => {
                const entry = state.entriesByDate.get(dateStr) || cloneSimpleScheduleEntry({ available_date: dateStr, is_blocked: false });
                state.entriesByDate.set(dateStr, entry);

                const booked = getBookedForDate(dateStr);
                const confirmedBookings = booked.filter(b => String(b.status || "").toLowerCase() === "accepted");
                const pendingBookings = booked.filter(b => String(b.status || "").toLowerCase() === "pending");
                const isAvailable = !entry.is_blocked;
                const isConfirmedLocked = confirmedBookings.length > 0 && isAvailable;

                const cell = document.createElement("label");
                cell.dataset.date = dateStr;
                cell.className = [
                    "op-cal-day",
                    "op-cal-date-card",
                    isAvailable ? "is-available" : "is-blocked",
                    confirmedBookings.length ? "is-booked" : "",
                    (!confirmedBookings.length && pendingBookings.length) ? "is-pending" : ""
                ].filter(Boolean).join(" ");

                const topRow = document.createElement("div");
                topRow.className = "op-cal-card-top";

                const cb = document.createElement("input");
                cb.type = "checkbox";
                cb.className = "op-date-checkbox";
                cb.dataset.date = dateStr;
                cb.checked = isAvailable;
                cb.setAttribute("aria-label", `Operator available on ${dateStr}`);

                const statusTag = document.createElement("span");
                statusTag.className = `op-cal-card-status ${isAvailable ? "is-available" : "is-blocked"}`;
                if (confirmedBookings.length) {
                    statusTag.textContent = `Booked (${confirmedBookings.length})`;
                } else if (pendingBookings.length) {
                    statusTag.textContent = `Pending (${pendingBookings.length})`;
                } else {
                    statusTag.textContent = isAvailable ? "Available" : "Unavailable";
                }

                topRow.append(cb, statusTag);

                const dateLabel = document.createElement("span");
                dateLabel.className = "op-cal-day-date";
                dateLabel.textContent = formatShortDateLabel(dateStr);

                const isoLabel = document.createElement("span");
                isoLabel.className = "op-cal-day-meta";
                isoLabel.textContent = dateStr;

                cb.addEventListener("change", () => {
                    if (isConfirmedLocked && !cb.checked) {
                        cb.checked = true;
                        notifyUser(`Cannot remove ${dateStr}: an accepted operator booking already exists on this date.`, true);
                        return;
                    }
                    const nextAvailable = Boolean(cb.checked);
                    state.entriesByDate.set(dateStr, cloneSimpleScheduleEntry({
                        available_date: dateStr,
                        is_blocked: !nextAvailable
                    }));
                    renderCalendarGrid();
                    emitChange();
                });

                cell.append(topRow, dateLabel, isoLabel);
                gridWrap.append(cell);
            });
        }

        selectAllBtn.addEventListener("click", () => {
            if (!state.bounds?.hasExplicitDates) return;
            const dates = enumerateDates(state.bounds.startDate, state.bounds.endDate, MAX_CALENDAR_DAYS);
            dates.forEach(d => {
                state.entriesByDate.set(d, cloneSimpleScheduleEntry({
                    available_date: d,
                    is_blocked: false
                }));
            });
            state.initializedDates = true;
            renderCalendarGrid();
            emitChange();
        });

        clearAllBtn.addEventListener("click", () => {
            if (!state.bounds?.hasExplicitDates) return;
            const dates = enumerateDates(state.bounds.startDate, state.bounds.endDate, MAX_CALENDAR_DAYS);
            let skippedConfirmed = 0;
            dates.forEach(d => {
                const confirmed = getBookedForDate(d).some(b => String(b.status || "").toLowerCase() === "accepted");
                if (confirmed) {
                    skippedConfirmed += 1;
                    return;
                }
                state.entriesByDate.set(d, cloneSimpleScheduleEntry({
                    available_date: d,
                    is_blocked: true
                }));
            });
            state.initializedDates = true;
            renderCalendarGrid();
            emitChange();
            if (skippedConfirmed > 0) {
                notifyUser(`Kept ${skippedConfirmed} date(s) with confirmed bookings selected.`, false);
            }
        });

        function getAvailableDates() {
            if (!state.bounds?.hasExplicitDates) return [];
            const dates = enumerateDates(state.bounds.startDate, state.bounds.endDate, MAX_CALENDAR_DAYS);
            return dates.filter(d => {
                const entry = state.entriesByDate.get(d);
                return Boolean(entry && !entry.is_blocked);
            });
        }

        function getSchedulesArray() {
            if (!state.bounds?.hasExplicitDates) return [];
            const dates = enumerateDates(state.bounds.startDate, state.bounds.endDate, MAX_CALENDAR_DAYS);
            const validSet = new Set(dates);
            return Array.from(state.entriesByDate.values())
                .filter(e => validSet.has(e.available_date))
                .map(cloneSimpleScheduleEntry)
                .sort((a, b) => a.available_date.localeCompare(b.available_date));
        }

        function setState({ schedules = [], bookedRanges = [], bounds = null } = {}) {
            if (bounds) {
                state.bounds = bounds;
            }
            state.bookedRanges = Array.isArray(bookedRanges) ? bookedRanges : [];
            state.entriesByDate.clear();
            if (Array.isArray(schedules) && schedules.length > 0) {
                schedules.forEach(item => {
                    const cloned = cloneSimpleScheduleEntry(item);
                    if (cloned.available_date) {
                        state.entriesByDate.set(cloned.available_date, cloned);
                    }
                });
                state.initializedDates = true;
            } else {
                state.initializedDates = false;
            }
            ensureInRangeEntries({ defaultAvailable: true });
            renderCalendarGrid();
        }

        function syncBounds(bounds) {
            state.bounds = bounds || getFormListingBounds();
            ensureInRangeEntries({ defaultAvailable: true });
            renderCalendarGrid();
        }

        ensureInRangeEntries({ defaultAvailable: true });
        renderCalendarGrid();

        return {
            setState,
            syncBounds,
            getSchedulesArray,
            getAvailableDates
        };
    }

    let formWidget = null;

    function initFormOperatorCalendar() {
        const host = document.getElementById("operatorScheduleCalendarHost");
        if (host) {
            formWidget = createScheduleCalendarWidget(host, {
                bounds: getFormListingBounds(),
                selectAllBtnId: "opCalSelectAllBtn",
                clearAllBtnId: "opCalClearAllBtn",
                onChange: () => {
                    const errEl = document.getElementById("operatorScheduleError");
                    if (errEl) {
                        errEl.textContent = "";
                        errEl.classList.remove("is-visible");
                    }
                }
            });
        }

        const refreshFromBounds = () => {
            if (formWidget) {
                formWidget.syncBounds(getFormListingBounds());
            }
        };

        ["availabilityStartDate", "availabilityEndDate"].forEach(id => {
            const el = document.getElementById(id);
            el?.addEventListener("change", refreshFromBounds);
            el?.addEventListener("input", refreshFromBounds);
        });
        document.getElementById("operatorAvailable")?.addEventListener("change", refreshFromBounds);
        window.addEventListener("owner-operator-sync", refreshFromBounds);

        window.getOperatorSchedulesPayload = () => {
            const opChecked = document.getElementById("operatorAvailable")?.checked === true;
            if (!opChecked || !formWidget) return [];
            return formWidget.getSchedulesArray();
        };

        window.getOperatorAvailableDatesPayload = () => {
            const opChecked = document.getElementById("operatorAvailable")?.checked === true;
            if (!opChecked || !formWidget) return [];
            return formWidget.getAvailableDates();
        };

        window.setOperatorSchedulesState = (schedules = [], bookedRanges = [], bounds = null) => {
            if (!formWidget) return;
            formWidget.setState({
                schedules,
                bookedRanges,
                bounds: bounds || getFormListingBounds()
            });
        };

        window.syncOperatorFormCalendarBounds = refreshFromBounds;

        // Backward-compatibility no-op shims
        window.getOperatorWeeklySchedulePayload = () => null;
        window.setOperatorWeeklyScheduleState = () => {};
    }

    // Owner Dashboard Operator Date Management Workspace
    let dashboardOverview = { listings: [], schedules: [], operator_bookings: [] };
    let dashboardCalWidget = null;

    async function loadDashboardScheduleOverview(preferredMachineryId = null) {
        const panel = document.getElementById("ownerOperatorSchedulePanel");
        if (!panel || typeof AgriMachApi === "undefined") return;
        const token = typeof AgriMachApi.getToken === "function" ? AgriMachApi.getToken() : localStorage.getItem("token");
        if (!token) return;

        const selectEl = document.getElementById("ownerOpScheduleMachineSelect");
        const calHost = document.getElementById("ownerDashboardOpCalendar");
        const statusEl = document.getElementById("ownerOpScheduleStatus");
        const assignmentsList = document.getElementById("ownerOpAssignmentsList");
        const mgmtBar = panel.querySelector(".owner-op-management-bar");

        try {
            const data = await AgriMachApi.request("/machinery-owner/operator-schedule/overview", {
                headers: { Authorization: `Bearer ${token}` }
            });
            dashboardOverview = {
                listings: Array.isArray(data?.listings) ? data.listings : [],
                schedules: Array.isArray(data?.schedules) ? data.schedules : [],
                operator_bookings: Array.isArray(data?.operator_bookings) ? data.operator_bookings : []
            };

            if (!dashboardOverview.listings.length) {
                if (selectEl) {
                    selectEl.replaceChildren();
                    const opt = document.createElement("option");
                    opt.value = "";
                    opt.textContent = "No machinery with Operator Service enabled";
                    selectEl.append(opt);
                }
                if (mgmtBar) mgmtBar.hidden = true;
                if (calHost) {
                    calHost.replaceChildren();
                    const msg = document.createElement("p");
                    msg.className = "op-cal-empty-note";
                    msg.textContent = "Enable 'Operator Available' on any machinery listing to select operator-available dates here.";
                    calHost.append(msg);
                }
                if (assignmentsList) {
                    assignmentsList.replaceChildren();
                    const p = document.createElement("p");
                    p.className = "op-cal-empty-note";
                    p.textContent = "No upcoming operator assignments.";
                    assignmentsList.append(p);
                }
                if (statusEl) statusEl.textContent = "";
                return;
            }

            if (mgmtBar) mgmtBar.hidden = false;
            if (selectEl) {
                const previousId = preferredMachineryId || selectEl.value;
                selectEl.replaceChildren();
                dashboardOverview.listings.forEach(m => {
                    const opt = document.createElement("option");
                    opt.value = String(m.id);
                    opt.textContent = `${m.name} (${m.type}) · ₹${Number(m.operator_price || 0).toLocaleString("en-IN")}/${m.operator_price_unit || "day"}`;
                    selectEl.append(opt);
                });
                const chosen = dashboardOverview.listings.find(m => String(m.id) === String(previousId)) || dashboardOverview.listings[0];
                selectEl.value = String(chosen.id);
                renderSelectedDashboardListing(chosen.id);
            }
            renderDashboardAssignments();
        } catch (err) {
            if (statusEl) {
                statusEl.textContent = err.message || "Could not load operator schedules.";
                statusEl.className = "form-feedback error";
            }
        }
    }

    function renderSelectedDashboardListing(machineryId) {
        const listing = dashboardOverview.listings.find(m => String(m.id) === String(machineryId));
        const calHost = document.getElementById("ownerDashboardOpCalendar");
        const statusBadgeEl = document.getElementById("ownerOpServiceStatusBadge");
        const quickPriceEl = document.getElementById("ownerOpQuickPrice");
        const quickUnitEl = document.getElementById("ownerOpQuickPriceUnit");
        const toggleServiceBtn = document.getElementById("ownerOpToggleServiceBtn");
        if (!listing || !calHost) return;

        if (statusBadgeEl) {
            const on = listing.operator_available !== false;
            statusBadgeEl.textContent = on ? "Operator Service Enabled" : "Operator Service Disabled";
            statusBadgeEl.className = `op-service-status-pill ${on ? "is-on" : "is-off"}`;
        }
        if (quickPriceEl) quickPriceEl.value = listing.operator_price != null ? String(listing.operator_price) : "";
        if (quickUnitEl) quickUnitEl.value = listing.operator_price_unit || "day";
        if (toggleServiceBtn) {
            const on = listing.operator_available !== false;
            toggleServiceBtn.textContent = on ? "Disable Operator Service" : "Enable Operator Service";
            toggleServiceBtn.dataset.operatorEnabled = String(on);
        }

        const today = getIndiaTodayStr();
        const boundsStart = listing.availability_start_date ? String(listing.availability_start_date).slice(0, 10) : today;
        const boundsEnd = listing.availability_end_date ? String(listing.availability_end_date).slice(0, 10) : addDaysIso(boundsStart, 13);

        const matchingSchedules = dashboardOverview.schedules.filter(s => String(s.machinery_id) === String(listing.id));
        const matchingBookings = dashboardOverview.operator_bookings.filter(b => String(b.machinery_id) === String(listing.id));

        const nextBounds = {
            hasExplicitDates: Boolean(boundsStart && boundsEnd && boundsEnd >= boundsStart),
            startDate: boundsStart,
            endDate: boundsEnd >= boundsStart ? boundsEnd : boundsStart
        };

        if (!dashboardCalWidget) {
            dashboardCalWidget = createScheduleCalendarWidget(calHost, {
                bounds: nextBounds,
                bookedRanges: matchingBookings,
                selectAllBtnId: "ownerDashSelectAllOpDates",
                clearAllBtnId: "ownerDashClearAllOpDates"
            });
        }
        dashboardCalWidget.setState({
            schedules: matchingSchedules,
            bookedRanges: matchingBookings,
            bounds: nextBounds
        });
    }

    function renderDashboardAssignments() {
        const listEl = document.getElementById("ownerOpAssignmentsList");
        if (!listEl) return;
        listEl.replaceChildren();

        const bookings = dashboardOverview.operator_bookings || [];
        if (!bookings.length) {
            const p = document.createElement("p");
            p.className = "op-cal-empty-note";
            p.textContent = "No confirmed or pending operator assignments right now.";
            listEl.append(p);
            return;
        }

        bookings.forEach(b => {
            const item = document.createElement("article");
            item.className = "op-assignment-card";
            const dateText = b.booking_end_date && b.booking_end_date !== b.booking_date
                ? `${b.booking_date} to ${b.booking_end_date}`
                : b.booking_date;
            const statusClass = b.status === "accepted" ? "is-accepted" : "is-pending";
            const statusText = b.status === "accepted" ? "Confirmed" : "Pending";

            const top = document.createElement("div");
            top.className = "op-assignment-top";
            const machineEl = document.createElement("strong");
            machineEl.textContent = b.machinery_name || "Machinery";
            const badge = document.createElement("span");
            badge.className = `op-assignment-badge ${statusClass}`;
            badge.textContent = statusText;
            top.append(machineEl, badge);

            const meta = document.createElement("p");
            meta.className = "op-assignment-meta";
            meta.textContent = `${dateText} · Farmer: ${b.farmer_name || "Farmer"}`;

            const fee = document.createElement("p");
            fee.className = "op-assignment-fee";
            fee.textContent = `Operator Fee: ₹${Number(b.operator_amount || 0).toLocaleString("en-IN")} · Total Booking: ₹${Number(b.total_amount || 0).toLocaleString("en-IN")}`;

            item.append(top, meta, fee);
            listEl.append(item);
        });
    }

    function initOwnerScheduleDashboard() {
        const panel = document.getElementById("ownerOperatorSchedulePanel");
        if (!panel) return;

        const selectEl = document.getElementById("ownerOpScheduleMachineSelect");
        const saveBtn = document.getElementById("ownerSaveOperatorScheduleBtn");
        const updatePriceBtn = document.getElementById("ownerOpQuickPriceSaveBtn");
        const quickPriceEl = document.getElementById("ownerOpQuickPrice");
        const quickUnitEl = document.getElementById("ownerOpQuickPriceUnit");
        const toggleServiceBtn = document.getElementById("ownerOpToggleServiceBtn");
        const statusEl = document.getElementById("ownerOpScheduleStatus");

        selectEl?.addEventListener("change", () => {
            if (selectEl.value) renderSelectedDashboardListing(selectEl.value);
        });

        saveBtn?.addEventListener("click", async () => {
            const machineryId = selectEl?.value;
            if (!machineryId || !dashboardCalWidget) return;
            const token = typeof AgriMachApi.getToken === "function" ? AgriMachApi.getToken() : localStorage.getItem("token");
            saveBtn.disabled = true;
            try {
                const res = await AgriMachApi.request(`/machinery-owner/${machineryId}/operator-schedule`, {
                    method: "PUT",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        schedules: dashboardCalWidget.getSchedulesArray(),
                        operator_weekly_schedule: null
                    })
                });
                notifyUser(res?.message || "Operator available dates saved.", false, statusEl);
                await loadDashboardScheduleOverview(machineryId);
            } catch (err) {
                notifyUser(err.message || "Failed to save operator available dates.", true, statusEl);
            } finally {
                saveBtn.disabled = false;
            }
        });

        updatePriceBtn?.addEventListener("click", async () => {
            const machineryId = selectEl?.value;
            const newPrice = Number(quickPriceEl?.value);
            const newUnit = quickUnitEl?.value || "day";
            if (!machineryId || !Number.isFinite(newPrice) || newPrice <= 0) {
                notifyUser("Enter a valid positive operator charge per day.", true, statusEl);
                return;
            }
            const token = typeof AgriMachApi.getToken === "function" ? AgriMachApi.getToken() : localStorage.getItem("token");
            updatePriceBtn.disabled = true;
            try {
                await AgriMachApi.request(`/machinery-owner/${machineryId}`, {
                    method: "PUT",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        operator_available: true,
                        operator_price: newPrice,
                        operator_price_unit: newUnit
                    })
                });
                notifyUser(`Updated future operator charge to ₹${newPrice}/${newUnit}. Existing confirmed bookings remain unchanged.`, false, statusEl);
                await loadDashboardScheduleOverview(machineryId);
                if (typeof window.reloadOwnerListings === "function") window.reloadOwnerListings();
            } catch (err) {
                notifyUser(err.message || "Could not update operator charge.", true, statusEl);
            } finally {
                updatePriceBtn.disabled = false;
            }
        });

        toggleServiceBtn?.addEventListener("click", async () => {
            const machineryId = selectEl?.value;
            if (!machineryId) return;
            const currentlyOn = toggleServiceBtn.dataset.operatorEnabled !== "false";
            const token = typeof AgriMachApi.getToken === "function" ? AgriMachApi.getToken() : localStorage.getItem("token");
            toggleServiceBtn.disabled = true;
            try {
                await AgriMachApi.request(`/machinery-owner/${machineryId}`, {
                    method: "PUT",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`
                    },
                    body: JSON.stringify({ operator_available: !currentlyOn })
                });
                notifyUser(
                    currentlyOn
                        ? "Operator service disabled for new bookings. Existing confirmed bookings preserve their operator snapshots."
                        : "Operator service enabled.",
                    false,
                    statusEl
                );
                await loadDashboardScheduleOverview(machineryId);
                if (typeof window.reloadOwnerListings === "function") window.reloadOwnerListings();
            } catch (err) {
                notifyUser(err.message || "Could not update operator status.", true, statusEl);
            } finally {
                toggleServiceBtn.disabled = false;
            }
        });

        window.refreshOwnerOperatorScheduleDashboard = async (preferredId = null) => {
            await loadDashboardScheduleOverview(preferredId);
            if (preferredId) {
                panel.scrollIntoView({ behavior: "smooth", block: "start" });
            }
        };

        loadDashboardScheduleOverview();
    }

    document.addEventListener("DOMContentLoaded", () => {
        initFormOperatorCalendar();
        initOwnerScheduleDashboard();
    });
})();
