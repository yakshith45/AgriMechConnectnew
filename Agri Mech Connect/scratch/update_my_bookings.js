const fs = require('fs');
const path = require('path');

// 1. Update css/my-bookings.css
const cssPath = path.resolve('Agri Mech Connect/frontend/css/my-bookings.css');
let css = fs.readFileSync(cssPath, 'utf8');

const oldActionsCSSRegex = /\/\* Card Actions Container \*\/[\s\S]*?\.cancel-booking-btn:disabled \{[\s\S]*?\}/;
const newActionsCSS = `/* Card Actions Container */
.card-actions-row {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-top: 12px;
    padding-top: 12px;
    border-top: 1px dashed #e2e8f0;
}

.card-main-actions {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    width: 100%;
    flex-wrap: wrap;
}

.btn-message-owner {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 7px 14px;
    font-size: 0.8rem;
    font-weight: 700;
    background: #064e3b;
    color: #ffffff;
    border-radius: 8px;
    border: none;
    cursor: pointer;
    transition: all 180ms ease;
}

.btn-message-owner:hover {
    background: #04382a;
    transform: translateY(-1px);
}

.btn-message-owner svg {
    width: 14px;
    height: 14px;
    stroke: currentColor;
    fill: none;
    stroke-width: 2.2;
}

.btn-view-details {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 7px 14px;
    font-size: 0.8rem;
    font-weight: 700;
    background: #f8fafc;
    border: 1px solid #cbd5e1;
    color: #1e293b;
    border-radius: 8px;
    cursor: pointer;
    transition: all 180ms ease;
}

.btn-view-details:hover {
    background: #e2e8f0;
    border-color: #94a3b8;
}

.btn-view-details svg {
    width: 14px;
    height: 14px;
    stroke: currentColor;
    fill: none;
    stroke-width: 2;
}

/* Cancellation Action Row */
.card-cancel-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    width: 100%;
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 12px;
    padding: 9px 12px;
    transition: all 200ms ease;
    box-sizing: border-box;
}

.card-cancel-row.is-active-window {
    background: #fffbeb;
    border-color: #fde68a;
}

.card-cancel-row.is-expired-window {
    background: #f8fafc;
    border-color: #e2e8f0;
}

.card-cancel-info {
    display: flex;
    flex-direction: column;
    gap: 3px;
    flex: 1;
    min-width: 0;
}

.cancellation-countdown {
    font-size: 0.8rem;
    color: #92400e;
    font-weight: 700;
    margin: 0;
    line-height: 1.35;
}

.cancellation-countdown.text-muted,
.cancellation-countdown.is-expired {
    color: #64748b;
    font-weight: 600;
}

.cancellation-deadline-badge {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 0.72rem;
    color: #475569;
    font-weight: 500;
}

.cancellation-deadline-badge strong {
    color: #0f172a;
    font-weight: 700;
}

.cancel-booking-btn {
    padding: 7px 14px;
    font-size: 0.8rem;
    font-weight: 700;
    border: 1px solid #fca5a5;
    color: #b91c1c;
    border-radius: 8px;
    background: #ffffff;
    cursor: pointer;
    white-space: nowrap;
    transition: all 180ms ease;
    flex-shrink: 0;
}

.cancel-booking-btn:hover:not(:disabled) {
    background: #fee2e2;
    border-color: #f87171;
    color: #991b1b;
}

.cancel-booking-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
    background: #f1f5f9;
    border-color: #e2e8f0;
    color: #94a3b8;
}`;

css = css.replace(oldActionsCSSRegex, newActionsCSS);
fs.writeFileSync(cssPath, css, 'utf8');
console.log('my-bookings.css updated successfully');

// 2. Update frontend/my-bookings.js
const jsPath = path.resolve('Agri Mech Connect/frontend/my-bookings.js');
let js = fs.readFileSync(jsPath, 'utf8');

// A. Insert formatExactCancellationDeadline after formatRemaining
const formatRemainingEnd = `        return \`\${minutes}m \${seconds}s\`;\r\n    }`;
const formatRemainingEndLF = `        return \`\${minutes}m \${seconds}s\`;\n    }`;

const deadlineHelperCode = `

    /**
     * Format exact cancellation deadline for clear farmer visibility (e.g., "07 Nov 2026, 07:26 PM")
     */
    function formatExactCancellationDeadline(deadlineStr) {
        if (!deadlineStr) return "";
        const d = new Date(deadlineStr);
        if (isNaN(d.getTime())) return "";
        const day = String(d.getDate()).padStart(2, "0");
        const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        const month = months[d.getMonth()];
        const year = d.getFullYear();
        let hours = d.getHours();
        const minutes = String(d.getMinutes()).padStart(2, "0");
        const ampm = hours >= 12 ? "PM" : "AM";
        hours = hours % 12;
        hours = hours ? hours : 12;
        const formattedHours = String(hours).padStart(2, "0");
        return \`\${day} \${month} \${year}, \${formattedHours}:\${minutes} \${ampm}\`;
    }`;

if (js.includes(formatRemainingEnd)) {
    js = js.replace(formatRemainingEnd, formatRemainingEnd + deadlineHelperCode);
} else if (js.includes(formatRemainingEndLF)) {
    js = js.replace(formatRemainingEndLF, formatRemainingEndLF + deadlineHelperCode);
}

// B. Replace actionsRowHtml generation
const oldActionsRowRegex = /\/\/ Action Buttons Row[\s\S]*?let actionsRowHtml = "";[\s\S]*?\} else \{[\s\S]*?actionsRowHtml = `[\s\S]*?`;[\s\S]*?\}/;

const newActionsRowCode = `// Action Buttons Row (Unified Cancellation 2-Hour Window for Pending and Accepted)
        let actionsRowHtml = "";

        if (booking.status === "accepted" || booking.status === "pending") {
            const remaining = getRemainingCancellationTime(booking);
            const isAllowed = booking.cancellation_allowed === true && remaining > 0;
            const deadlineMs = Date.parse(booking.cancellation_deadline) || 0;
            const deadlineFormatted = formatExactCancellationDeadline(booking.cancellation_deadline);
            const expiredNoticeText = i18n
                ? i18n.t("myBookings.cancellationTimeExpired", "Cancellation time expired. You can no longer cancel this booking.")
                : "Cancellation time expired. You can no longer cancel this booking.";
            const deadlineLabel = i18n ? i18n.t("myBookings.cancellationDeadlinePrefix", "Cancellation Deadline") : "Cancellation Deadline";

            actionsRowHtml = \`
                <div class="card-actions-row">
                    <div class="card-main-actions">
                        \${booking.status === "accepted" ? \`
                            <button type="button" class="btn-message-owner" data-chat-machinery="\${booking.machinery_id}">
                                <svg viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
                                <span>\${chatBtnText}</span>
                            </button>
                        \` : ""}
                        <button type="button" class="btn-view-details" data-details-id="\${booking.id}" title="View listing details">
                            <svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>
                            <span>\${viewDetailsText}</span>
                        </button>
                    </div>
                    <div class="card-cancel-row \${isAllowed ? 'is-active-window' : 'is-expired-window'}">
                        <div class="card-cancel-info">
                            <p class="cancellation-countdown \${!isAllowed ? 'is-expired text-muted' : ''}"
                               data-booking-id="\${booking.id}"
                               data-deadline="\${deadlineMs}"
                               data-allowed="\${isAllowed}">
                                \${isAllowed ? \`⏱ \${formatRemaining(remaining)} remaining to cancel\` : expiredNoticeText}
                            </p>
                            \${deadlineFormatted ? \`
                                <div class="cancellation-deadline-badge" title="Exact Cancellation Deadline">
                                    <svg viewBox="0 0 24 24" width="12" height="12" stroke="currentColor" fill="none" stroke-width="2.2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
                                    <span>\${deadlineLabel}: <strong>\${deadlineFormatted}</strong></span>
                                </div>
                            \` : ""}
                        </div>
                        <button type="button" class="cancel-booking-btn"
                                data-cancel-id="\${booking.id}"
                                \${!isAllowed ? "disabled" : ""}
                                title="\${!isAllowed ? 'Cancellation time expired' : 'Cancel this booking request'}">
                            \${cancelRequestText}
                        </button>
                    </div>
                </div>
            \`;
        } else {
            // Rejected or Cancelled or Completed
            actionsRowHtml = \`
                <div class="card-actions-row" style="justify-content:flex-end;">
                    <button type="button" class="btn-view-details" data-details-id="\${booking.id}">
                        <svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>
                        <span>\${viewDetailsText}</span>
                    </button>
                </div>
            \`;
        }`;

js = js.replace(oldActionsRowRegex, newActionsRowCode);

// C. Update setInterval live countdown timer
const oldIntervalRegex = /\/\/ Live Countdown Timer \(Ticks every 1 second\)[\s\S]*?window\.setInterval\(\(\) => \{[\s\S]*?\}, 1000\);/;

const newIntervalCode = `// Live Countdown Timer (Ticks every 1 second)
        window.setInterval(() => {
            const countElements = document.querySelectorAll(".cancellation-countdown[data-deadline]");
            countElements.forEach(el => {
                const deadline = Number(el.dataset.deadline);
                const allowed = el.dataset.allowed === "true";
                const remaining = deadline - Date.now();
                const card = el.closest(".booking-card");
                const cancelRow = el.closest(".card-cancel-row");
                const btn = card?.querySelector(".cancel-booking-btn");

                if (allowed && remaining > 0) {
                    el.textContent = \`⏱ \${formatRemaining(remaining)} remaining to cancel\`;
                    el.classList.remove("is-expired", "text-muted");
                    if (cancelRow) {
                        cancelRow.classList.add("is-active-window");
                        cancelRow.classList.remove("is-expired-window");
                    }
                    if (btn) {
                        btn.disabled = false;
                        btn.title = "Cancel this booking request";
                    }
                } else {
                    const expiredNotice = window.AgriMachI18n
                        ? AgriMachI18n.t("myBookings.cancellationTimeExpired", "Cancellation time expired. You can no longer cancel this booking.")
                        : "Cancellation time expired. You can no longer cancel this booking.";
                    el.textContent = expiredNotice;
                    el.classList.add("is-expired", "text-muted");
                    if (cancelRow) {
                        cancelRow.classList.remove("is-active-window");
                        cancelRow.classList.add("is-expired-window");
                    }
                    if (btn) {
                        btn.disabled = true;
                        btn.title = "Cancellation time expired";
                    }
                }
            });
        }, 1000);`;

js = js.replace(oldIntervalRegex, newIntervalCode);

fs.writeFileSync(jsPath, js, 'utf8');
console.log('my-bookings.js updated successfully');

