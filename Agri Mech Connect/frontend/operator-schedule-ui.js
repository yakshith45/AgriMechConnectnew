(function () {
    "use strict";

    function getIndiaTodayStr() {
        return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
    }

    function addDaysIso(isoDate, deltaDays) {
        if (!isoDate) return "";
        const [y, m, d] = String(isoDate).slice(0, 10).split("-").map(Number);
        const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
        return dt.toISOString().slice(0, 10);
    }

    function enumerateDates(startIso, endIso, maxDays = 90) {
        if (!startIso || !endIso || endIso < startIso) return [];
        const dates = [];
        let cursor = startIso;
        for (let i = 0; i < maxDays && cursor <= endIso; i += 1) {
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

    function formatTimeLabel(hhmm) {
        if (!hhmm) return "";
        const [hRaw, mRaw] = String(hhmm).slice(0, 5).split(":").map(Number);
        if (!Number.isFinite(hRaw)) return String(hhmm).slice(0, 5);
        const suffix = hRaw >= 12 ? "PM" : "AM";
        const h12 = hRaw % 12 || 12;
        return `${h12}:${String(mRaw || 0).padStart(2, "0")} ${suffix}`;
    }

    function escapeText(el, text) {
        el.textContent = text == null ? "" : String(text);
        return el;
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
        const startTimeEl = document.getElementById("availabilityStartTime");
        const endTimeEl = document.getElementById("availabilityEndTime");
        const today = getIndiaTodayStr();
        const rawStart = startEl?.value ? String(startEl.value).slice(0, 10) : "";
        const rawEnd = endEl?.value ? String(endEl.value).slice(0, 10) : "";
        const hasExplicitDates = Boolean(rawStart && rawEnd && rawEnd >= rawStart);
        const effectiveStart = hasExplicitDates ? rawStart : (rawStart || today);
        const effectiveEnd = hasExplicitDates ? rawEnd : addDaysIso(effectiveStart, 13);
        const defaultStartTime = startTimeEl?.value ? String(startTimeEl.value).slice(0, 5) : "08:00";
        const defaultEndTime = endTimeEl?.value ? String(endTimeEl.value).slice(0, 5) : "18:00";
        return {
            hasExplicitDates,
            startDate: effectiveStart,
            endDate: effectiveEnd >= effectiveStart ? effectiveEnd : effectiveStart,
            defaultStartTime: defaultEndTime > defaultStartTime ? defaultStartTime : "08:00",
            defaultEndTime: defaultEndTime > defaultStartTime ? defaultEndTime : "18:00"
        };
    }

    function cloneScheduleEntry(entry) {
        return {
            available_date: entry.available_date,
            start_time: String(entry.start_time || "08:00").slice(0, 5),
            end_time: String(entry.end_time || "18:00").slice(0, 5),
            breaks: Array.isArray(entry.breaks)
                ? entry.breaks.map(b => ({
                    start_time: String(b.start_time || "13:00").slice(0, 5),
                    end_time: String(b.end_time || "14:00").slice(0, 5),
                    label: String(b.label || "Lunch break").trim()
                }))
                : [],
            blocked_slots: Array.isArray(entry.blocked_slots)
                ? entry.blocked_slots.map(s => ({
                    start_time: String(s.start_time || "15:00").slice(0, 5),
                    end_time: String(s.end_time || "16:00").slice(0, 5),
                    reason: String(s.reason || "Personal work").trim()
                }))
                : [],
            is_blocked: Boolean(entry.is_blocked),
            block_reason: entry.block_reason || ""
        };
    }

    /**
     * Reusable calendar + per-date editor mounted into any container.
     * Supports both Owner Add/Edit Machinery form mode and Live Dashboard API mode.
     */
    function createScheduleCalendarWidget(container, options = {}) {
        if (!container) return null;

        const state = {
            bounds: options.bounds || getFormListingBounds(),
            entriesByDate: new Map(),
            bookedRanges: Array.isArray(options.bookedRanges) ? options.bookedRanges : [],
            selectedDate: null,
            initializedDates: false,
            onChange: typeof options.onChange === "function" ? options.onChange : null
        };

        container.replaceChildren();
        container.classList.add("op-cal-widget");

        const headerBar = document.createElement("div");
        headerBar.className = "op-cal-toolbar";

        const boundsBadge = document.createElement("span");
        boundsBadge.className = "op-cal-bounds-badge";

        const actionBtns = document.createElement("div");
        actionBtns.className = "op-cal-quick-actions";

        const markAllBtn = document.createElement("button");
        markAllBtn.type = "button";
        markAllBtn.className = "btn btn-sm btn-outline op-cal-btn";
        markAllBtn.textContent = "Mark All Dates Available";

        const clearAllBtn = document.createElement("button");
        clearAllBtn.type = "button";
        clearAllBtn.className = "btn btn-sm btn-outline op-cal-btn";
        clearAllBtn.textContent = "Mark All Unavailable";

        const defaultHoursWrap = document.createElement("div");
        defaultHoursWrap.className = "op-cal-default-hours";
        defaultHoursWrap.innerHTML = `
            <label>Default Start <input type="time" class="op-cal-def-start" value="08:00"></label>
            <label>End <input type="time" class="op-cal-def-end" value="18:00"></label>
            <button type="button" class="btn btn-sm btn-outline op-cal-apply-hours">Apply Hours to All</button>
        `;

        actionBtns.append(markAllBtn, clearAllBtn);
        headerBar.append(boundsBadge, actionBtns);

        const legendBar = document.createElement("div");
        legendBar.className = "op-cal-legend";
        legendBar.innerHTML = `
            <span class="op-leg-item"><i class="op-leg-dot is-available"></i> Available</span>
            <span class="op-leg-item"><i class="op-leg-dot is-blocked"></i> Blocked / Unavailable</span>
            <span class="op-leg-item"><i class="op-leg-dot is-booked"></i> Operator Booked</span>
            <span class="op-leg-item"><i class="op-leg-dot is-outside"></i> Outside Listing Dates</span>
        `;

        const layoutWrap = document.createElement("div");
        layoutWrap.className = "op-cal-layout";

        const gridWrap = document.createElement("div");
        gridWrap.className = "op-cal-grid";
        gridWrap.setAttribute("role", "grid");

        const detailCard = document.createElement("div");
        detailCard.className = "op-cal-detail-card";

        layoutWrap.append(gridWrap, detailCard);
        container.append(headerBar, defaultHoursWrap, legendBar, layoutWrap);

        const defStartInput = defaultHoursWrap.querySelector(".op-cal-def-start");
        const defEndInput = defaultHoursWrap.querySelector(".op-cal-def-end");
        const applyHoursBtn = defaultHoursWrap.querySelector(".op-cal-apply-hours");

        function getBookedForDate(dateStr) {
            return state.bookedRanges.filter(b => {
                if (!b) return false;
                const s = String(b.booking_date || "").slice(0, 10);
                const e = String(b.booking_end_date || s).slice(0, 10);
                return (b.operator_selected !== false) &&
                    ["pending", "accepted"].includes(String(b.status || "").toLowerCase()) &&
                    s <= dateStr && e >= dateStr;
            });
        }

        function ensureInRangeEntries({ fillAvailable = false } = {}) {
            const dates = enumerateDates(state.bounds.startDate, state.bounds.endDate, 90);
            const validSet = new Set(dates);
            // Prune strictly outside machinery listing bounds
            for (const key of Array.from(state.entriesByDate.keys())) {
                if (!validSet.has(key)) {
                    state.entriesByDate.delete(key);
                }
            }
            if (!state.initializedDates || fillAvailable) {
                const startT = defStartInput.value || state.bounds.defaultStartTime || "08:00";
                const endT = defEndInput.value > startT ? defEndInput.value : "18:00";
                for (const d of dates) {
                    if (!state.entriesByDate.has(d)) {
                        state.entriesByDate.set(d, {
                            available_date: d,
                            start_time: startT,
                            end_time: endT,
                            breaks: [],
                            blocked_slots: [],
                            is_blocked: false,
                            block_reason: ""
                        });
                    }
                }
                state.initializedDates = true;
            }
            if (!state.selectedDate || !validSet.has(state.selectedDate)) {
                state.selectedDate = dates[0] || null;
            }
        }

        function renderDetailPanel() {
            detailCard.replaceChildren();
            const dateStr = state.selectedDate;
            if (!dateStr) {
                const p = document.createElement("p");
                p.className = "op-cal-empty-note";
                p.textContent = "Set machinery listing start and end dates to configure operator working days.";
                detailCard.append(p);
                return;
            }

            const existing = state.entriesByDate.get(dateStr);
            const entry = existing || {
                available_date: dateStr,
                start_time: defStartInput.value || "08:00",
                end_time: defEndInput.value || "18:00",
                breaks: [],
                blocked_slots: [],
                is_blocked: true,
                block_reason: ""
            };
            if (!existing) {
                state.entriesByDate.set(dateStr, entry);
            }

            const title = document.createElement("div");
            title.className = "op-cal-detail-header";
            const heading = document.createElement("h4");
            escapeText(heading, formatShortDateLabel(dateStr) + ` (${dateStr})`);
            const statusPill = document.createElement("span");
            statusPill.className = `op-cal-day-status ${entry.is_blocked ? "is-blocked" : "is-available"}`;
            statusPill.textContent = entry.is_blocked ? "Unavailable / Blocked" : "Available";
            title.append(heading, statusPill);

            const bookedToday = getBookedForDate(dateStr);
            const bookedBox = document.createElement("div");
            if (bookedToday.length) {
                bookedBox.className = "op-cal-booked-list";
                const bHead = document.createElement("strong");
                bHead.textContent = "Scheduled Operator Bookings:";
                bookedBox.append(bHead);
                bookedToday.forEach(b => {
                    const row = document.createElement("div");
                    row.className = "op-cal-booked-row";
                    row.textContent = `${formatTimeLabel(b.start_time)} – ${formatTimeLabel(b.end_time)} · ${b.farmer_name || "Farmer"} (${b.status})`;
                    bookedBox.append(row);
                });
            }

            const toggleLabel = document.createElement("label");
            toggleLabel.className = "op-cal-day-toggle";
            const dayCheckbox = document.createElement("input");
            dayCheckbox.type = "checkbox";
            dayCheckbox.checked = !entry.is_blocked;
            const dayToggleText = document.createElement("span");
            dayToggleText.textContent = "Operator Available on this Date";
            toggleLabel.append(dayCheckbox, dayToggleText);

            const controlsWrap = document.createElement("div");
            controlsWrap.className = "op-cal-day-controls";

            const blockReasonLabel = document.createElement("label");
            blockReasonLabel.className = "op-cal-field";
            blockReasonLabel.hidden = !entry.is_blocked;
            blockReasonLabel.innerHTML = "<span>Block Reason (optional, e.g. Holiday / Personal work)</span>";
            const blockReasonInput = document.createElement("input");
            blockReasonInput.type = "text";
            blockReasonInput.maxLength = 250;
            blockReasonInput.placeholder = "e.g. Village festival or personal leave";
            blockReasonInput.value = entry.block_reason || "";
            blockReasonLabel.append(blockReasonInput);

            const hoursGrid = document.createElement("div");
            hoursGrid.className = "op-cal-hours-row";
            hoursGrid.hidden = Boolean(entry.is_blocked);

            const startField = document.createElement("label");
            startField.className = "op-cal-field";
            startField.innerHTML = "<span>Working Start</span>";
            const startInput = document.createElement("input");
            startInput.type = "time";
            startInput.value = entry.start_time || "08:00";
            startField.append(startInput);

            const endField = document.createElement("label");
            endField.className = "op-cal-field";
            endField.innerHTML = "<span>Working End</span>";
            const endInput = document.createElement("input");
            endInput.type = "time";
            endInput.value = entry.end_time || "18:00";
            endField.append(endInput);
            hoursGrid.append(startField, endField);

            // Breaks Editor
            const breaksSection = document.createElement("div");
            breaksSection.className = "op-cal-sublist";
            breaksSection.hidden = Boolean(entry.is_blocked);
            const breaksHeader = document.createElement("div");
            breaksHeader.className = "op-cal-sublist-head";
            breaksHeader.innerHTML = "<span>Break Windows (e.g. Lunch)</span>";
            const addBreakBtn = document.createElement("button");
            addBreakBtn.type = "button";
            addBreakBtn.className = "btn btn-sm btn-outline";
            addBreakBtn.textContent = "+ Add Break";
            breaksHeader.append(addBreakBtn);

            const breaksRows = document.createElement("div");
            breaksRows.className = "op-cal-windows-list";

            function renderBreakRows() {
                breaksRows.replaceChildren();
                entry.breaks.forEach((brk, idx) => {
                    const row = document.createElement("div");
                    row.className = "op-cal-window-row";
                    const bStart = document.createElement("input");
                    bStart.type = "time";
                    bStart.value = brk.start_time || "13:00";
                    const bEnd = document.createElement("input");
                    bEnd.type = "time";
                    bEnd.value = brk.end_time || "14:00";
                    const bLbl = document.createElement("input");
                    bLbl.type = "text";
                    bLbl.placeholder = "Lunch break";
                    bLbl.value = brk.label || "";
                    const remBtn = document.createElement("button");
                    remBtn.type = "button";
                    remBtn.className = "op-cal-remove-btn";
                    remBtn.textContent = "Remove";

                    bStart.addEventListener("change", () => { brk.start_time = bStart.value; emitChange(); });
                    bEnd.addEventListener("change", () => { brk.end_time = bEnd.value; emitChange(); });
                    bLbl.addEventListener("input", () => { brk.label = bLbl.value; emitChange(); });
                    remBtn.addEventListener("click", () => {
                        entry.breaks.splice(idx, 1);
                        renderBreakRows();
                        renderCalendarGrid();
                        emitChange();
                    });
                    row.append(bStart, bEnd, bLbl, remBtn);
                    breaksRows.append(row);
                });
            }
            addBreakBtn.addEventListener("click", () => {
                entry.breaks.push({ start_time: "13:00", end_time: "14:00", label: "Lunch Break" });
                renderBreakRows();
                renderCalendarGrid();
                emitChange();
            });
            renderBreakRows();
            breaksSection.append(breaksHeader, breaksRows);

            // Blocked Time Slots Editor
            const slotsSection = document.createElement("div");
            slotsSection.className = "op-cal-sublist";
            slotsSection.hidden = Boolean(entry.is_blocked);
            const slotsHeader = document.createElement("div");
            slotsHeader.className = "op-cal-sublist-head";
            slotsHeader.innerHTML = "<span>Blocked Time Slots (Partial Day)</span>";
            const addSlotBtn = document.createElement("button");
            addSlotBtn.type = "button";
            addSlotBtn.className = "btn btn-sm btn-outline";
            addSlotBtn.textContent = "+ Block Time Window";
            slotsHeader.append(addSlotBtn);

            const slotsRows = document.createElement("div");
            slotsRows.className = "op-cal-windows-list";

            function renderSlotRows() {
                slotsRows.replaceChildren();
                entry.blocked_slots.forEach((slot, idx) => {
                    const row = document.createElement("div");
                    row.className = "op-cal-window-row";
                    const sStart = document.createElement("input");
                    sStart.type = "time";
                    sStart.value = slot.start_time || "15:00";
                    const sEnd = document.createElement("input");
                    sEnd.type = "time";
                    sEnd.value = slot.end_time || "16:30";
                    const sReason = document.createElement("input");
                    sReason.type = "text";
                    sReason.placeholder = "Personal work";
                    sReason.value = slot.reason || "";
                    const remBtn = document.createElement("button");
                    remBtn.type = "button";
                    remBtn.className = "op-cal-remove-btn";
                    remBtn.textContent = "Remove";

                    sStart.addEventListener("change", () => { slot.start_time = sStart.value; emitChange(); });
                    sEnd.addEventListener("change", () => { slot.end_time = sEnd.value; emitChange(); });
                    sReason.addEventListener("input", () => { slot.reason = sReason.value; emitChange(); });
                    remBtn.addEventListener("click", () => {
                        entry.blocked_slots.splice(idx, 1);
                        renderSlotRows();
                        renderCalendarGrid();
                        emitChange();
                    });
                    row.append(sStart, sEnd, sReason, remBtn);
                    slotsRows.append(row);
                });
            }
            addSlotBtn.addEventListener("click", () => {
                entry.blocked_slots.push({ start_time: "15:00", end_time: "17:00", reason: "Personal work" });
                renderSlotRows();
                renderCalendarGrid();
                emitChange();
            });
            renderSlotRows();
            slotsSection.append(slotsHeader, slotsRows);

            dayCheckbox.addEventListener("change", () => {
                entry.is_blocked = !dayCheckbox.checked;
                renderCalendarGrid();
                renderDetailPanel();
                emitChange();
            });
            blockReasonInput.addEventListener("input", () => {
                entry.block_reason = blockReasonInput.value;
                emitChange();
            });
            startInput.addEventListener("change", () => {
                entry.start_time = startInput.value || "08:00";
                renderCalendarGrid();
                emitChange();
            });
            endInput.addEventListener("change", () => {
                entry.end_time = endInput.value || "18:00";
                renderCalendarGrid();
                emitChange();
            });

            controlsWrap.append(toggleLabel, blockReasonLabel, hoursGrid, breaksSection, slotsSection);
            detailCard.append(title);
            if (bookedToday.length) detailCard.append(bookedBox);
            detailCard.append(controlsWrap);
        }

        function emitChange() {
            if (state.onChange) {
                state.onChange(getSchedulesArray());
            }
        }

        function renderCalendarGrid() {
            const dates = enumerateDates(state.bounds.startDate, state.bounds.endDate, 90);
            boundsBadge.textContent = state.bounds.hasExplicitDates
                ? `Listing Window: ${state.bounds.startDate} to ${state.bounds.endDate} (Operator dates constrained inside this window)`
                : `Schedule Window: ${state.bounds.startDate} to ${state.bounds.endDate} (Set Machinery From/Through dates in Availability to lock dates)`;

            gridWrap.replaceChildren();
            if (!dates.length) {
                const empty = document.createElement("p");
                empty.className = "op-cal-empty-note";
                empty.textContent = "Listing dates appear invalid (end date before start date).";
                gridWrap.append(empty);
                return;
            }

            dates.forEach(dateStr => {
                const entry = state.entriesByDate.get(dateStr);
                const booked = getBookedForDate(dateStr);
                const isAvailable = Boolean(entry && !entry.is_blocked);
                const isSelected = state.selectedDate === dateStr;

                const cell = document.createElement("button");
                cell.type = "button";
                cell.dataset.date = dateStr;
                cell.className = [
                    "op-cal-day",
                    isAvailable ? "is-available" : "is-blocked",
                    booked.length ? "is-booked" : "",
                    isSelected ? "is-selected" : ""
                ].filter(Boolean).join(" ");

                const dateLabel = document.createElement("span");
                dateLabel.className = "op-cal-day-date";
                dateLabel.textContent = formatShortDateLabel(dateStr);

                const subLabel = document.createElement("span");
                subLabel.className = "op-cal-day-meta";
                if (booked.length) {
                    subLabel.textContent = `${booked.length} booking${booked.length > 1 ? "s" : ""}`;
                } else if (isAvailable) {
                    const brkCount = (entry.breaks || []).length;
                    const blkCount = (entry.blocked_slots || []).length;
                    const suffix = brkCount || blkCount ? ` · ${brkCount + blkCount} pause` : "";
                    subLabel.textContent = `${entry.start_time}–${entry.end_time}${suffix}`;
                } else {
                    subLabel.textContent = entry?.block_reason ? entry.block_reason.slice(0, 18) : "Unavailable";
                }

                cell.append(dateLabel, subLabel);
                cell.addEventListener("click", () => {
                    state.selectedDate = dateStr;
                    renderCalendarGrid();
                    renderDetailPanel();
                });
                gridWrap.append(cell);
            });
        }

        markAllBtn.addEventListener("click", () => {
            const dates = enumerateDates(state.bounds.startDate, state.bounds.endDate, 90);
            const startT = defStartInput.value || state.bounds.defaultStartTime || "08:00";
            const endT = defEndInput.value > startT ? defEndInput.value : "18:00";
            dates.forEach(d => {
                const cur = state.entriesByDate.get(d);
                state.entriesByDate.set(d, {
                    available_date: d,
                    start_time: cur?.start_time || startT,
                    end_time: cur?.end_time || endT,
                    breaks: cur?.breaks || [],
                    blocked_slots: cur?.blocked_slots || [],
                    is_blocked: false,
                    block_reason: ""
                });
            });
            state.initializedDates = true;
            renderCalendarGrid();
            renderDetailPanel();
            emitChange();
        });

        clearAllBtn.addEventListener("click", () => {
            const dates = enumerateDates(state.bounds.startDate, state.bounds.endDate, 90);
            dates.forEach(d => {
                const cur = state.entriesByDate.get(d);
                state.entriesByDate.set(d, {
                    available_date: d,
                    start_time: cur?.start_time || defStartInput.value || "08:00",
                    end_time: cur?.end_time || defEndInput.value || "18:00",
                    breaks: cur?.breaks || [],
                    blocked_slots: cur?.blocked_slots || [],
                    is_blocked: true,
                    block_reason: cur?.block_reason || "Marked unavailable"
                });
            });
            state.initializedDates = true;
            renderCalendarGrid();
            renderDetailPanel();
            emitChange();
        });

        applyHoursBtn.addEventListener("click", () => {
            const startT = defStartInput.value || "08:00";
            const endT = defEndInput.value || "18:00";
            if (endT <= startT) {
                notifyUser("Operator end time must be later than start time.", true);
                return;
            }
            for (const entry of state.entriesByDate.values()) {
                entry.start_time = startT;
                entry.end_time = endT;
            }
            renderCalendarGrid();
            renderDetailPanel();
            emitChange();
        });

        function getSchedulesArray() {
            const dates = enumerateDates(state.bounds.startDate, state.bounds.endDate, 90);
            const validSet = new Set(dates);
            return Array.from(state.entriesByDate.values())
                .filter(e => validSet.has(e.available_date))
                .map(cloneScheduleEntry)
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
                    const cloned = cloneScheduleEntry(item);
                    if (cloned.available_date) {
                        state.entriesByDate.set(cloned.available_date, cloned);
                    }
                });
                state.initializedDates = true;
            } else {
                state.initializedDates = false;
            }
            ensureInRangeEntries({ fillAvailable: true });
            renderCalendarGrid();
            renderDetailPanel();
        }

        function syncBounds(bounds) {
            state.bounds = bounds || getFormListingBounds();
            ensureInRangeEntries({ fillAvailable: false });
            renderCalendarGrid();
            renderDetailPanel();
        }

        ensureInRangeEntries({ fillAvailable: true });
        renderCalendarGrid();
        renderDetailPanel();

        return {
            setState,
            syncBounds,
            getSchedulesArray
        };
    }

    let formWidget = null;

    function initFormOperatorCalendar() {
        const host = document.getElementById("operatorScheduleCalendarHost");
        if (!host) return;
        formWidget = createScheduleCalendarWidget(host, {
            bounds: getFormListingBounds()
        });

        ["availabilityStartDate", "availabilityEndDate", "availabilityStartTime", "availabilityEndTime"].forEach(id => {
            document.getElementById(id)?.addEventListener("change", () => {
                if (formWidget) {
                    formWidget.syncBounds(getFormListingBounds());
                }
            });
        });

        window.getOperatorSchedulesPayload = () => {
            const opChecked = document.getElementById("operatorAvailable")?.checked === true;
            if (!opChecked || !formWidget) return [];
            return formWidget.getSchedulesArray();
        };

        window.setOperatorSchedulesState = (schedules = [], bookedRanges = [], bounds = null) => {
            if (!formWidget) return;
            formWidget.setState({
                schedules,
                bookedRanges,
                bounds: bounds || getFormListingBounds()
            });
        };
    }

    // Dedicated Owner Dashboard Operator Schedule Management Workspace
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
        const controlsBar = document.getElementById("ownerOpScheduleControls");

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
                if (controlsBar) controlsBar.hidden = true;
                if (calHost) {
                    calHost.replaceChildren();
                    const msg = document.createElement("p");
                    msg.className = "op-cal-empty-note";
                    msg.textContent = "Enable 'Operator Available' on any machinery listing to manage its operator working calendar and assignments here.";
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

            if (controlsBar) controlsBar.hidden = false;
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
        if (!listing || !calHost) return;

        const today = getIndiaTodayStr();
        const boundsStart = listing.availability_start_date ? String(listing.availability_start_date).slice(0, 10) : today;
        const boundsEnd = listing.availability_end_date ? String(listing.availability_end_date).slice(0, 10) : addDaysIso(boundsStart, 13);

        const matchingSchedules = dashboardOverview.schedules.filter(s => String(s.machinery_id) === String(listing.id));
        const matchingBookings = dashboardOverview.operator_bookings.filter(b => String(b.machinery_id) === String(listing.id));

        if (!dashboardCalWidget) {
            dashboardCalWidget = createScheduleCalendarWidget(calHost, {
                bounds: {
                    hasExplicitDates: Boolean(listing.availability_start_date && listing.availability_end_date),
                    startDate: boundsStart,
                    endDate: boundsEnd >= boundsStart ? boundsEnd : boundsStart,
                    defaultStartTime: String(listing.availability_start_time || "08:00").slice(0, 5),
                    defaultEndTime: String(listing.availability_end_time || "18:00").slice(0, 5)
                },
                bookedRanges: matchingBookings
            });
        }
        dashboardCalWidget.setState({
            schedules: matchingSchedules,
            bookedRanges: matchingBookings,
            bounds: {
                hasExplicitDates: Boolean(listing.availability_start_date && listing.availability_end_date),
                startDate: boundsStart,
                endDate: boundsEnd >= boundsStart ? boundsEnd : boundsStart,
                defaultStartTime: String(listing.availability_start_time || "08:00").slice(0, 5),
                defaultEndTime: String(listing.availability_end_time || "18:00").slice(0, 5)
            }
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
            meta.textContent = `${dateText} · ${formatTimeLabel(b.start_time)} – ${formatTimeLabel(b.end_time)} · Farmer: ${b.farmer_name || "Farmer"}`;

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
        const quickBlockBtn = document.getElementById("ownerQuickBlockDateBtn");
        const quickDateEl = document.getElementById("ownerQuickBlockDate");
        const quickReasonEl = document.getElementById("ownerQuickBlockReason");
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
                const payload = { schedules: dashboardCalWidget.getSchedulesArray() };
                const res = await AgriMachApi.request(`/machinery-owner/${machineryId}/operator-schedule`, {
                    method: "PUT",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`
                    },
                    body: JSON.stringify(payload)
                });
                notifyUser(res?.message || "Operator schedule saved.", false, statusEl);
                await loadDashboardScheduleOverview(machineryId);
            } catch (err) {
                notifyUser(err.message || "Failed to save operator schedule.", true, statusEl);
            } finally {
                saveBtn.disabled = false;
            }
        });

        quickBlockBtn?.addEventListener("click", async () => {
            const machineryId = selectEl?.value;
            const dateVal = quickDateEl?.value;
            if (!machineryId || !dateVal) {
                notifyUser("Select a machinery and date to block.", true, statusEl);
                return;
            }
            const token = typeof AgriMachApi.getToken === "function" ? AgriMachApi.getToken() : localStorage.getItem("token");
            quickBlockBtn.disabled = true;
            try {
                const res = await AgriMachApi.request(`/machinery-owner/${machineryId}/operator-schedule/block`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        date: dateVal,
                        is_blocked: true,
                        block_reason: quickReasonEl?.value.trim() || "Holiday / Personal work"
                    })
                });
                notifyUser(res?.message || `Blocked ${dateVal}.`, false, statusEl);
                await loadDashboardScheduleOverview(machineryId);
            } catch (err) {
                notifyUser(err.message || "Could not block operator date.", true, statusEl);
            } finally {
                quickBlockBtn.disabled = false;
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
