/**
 * AgriMachConnect - Professional Farmer Bookings Page JavaScript
 * Handles dynamic status summary cards, search & date filters, card rendering,
 * privacy-safe owner contact display, integrated owner chat system, view details modal,
 * cancellation countdown, confirmation dialog, and responsive pagination.
 */

(function () {
    "use strict";

    // Application state
    let allBookings = [];
    let filteredBookings = [];
    let currentStatusFilter = "all";
    let currentPage = 1;
    const PAGE_SIZE = 6;
    let pendingCancelBookingId = null;

    // Authentication & Current User
    const token = localStorage.getItem("token");
    let currentUser = null;
    try {
        currentUser = JSON.parse(localStorage.getItem("user") || "null");
    } catch (e) {
        currentUser = null;
    }

    // DOM Elements - Bookings Grid & Controls
    const bookingList = document.getElementById("bookingList");
    const bookingSkeletons = document.getElementById("bookingSkeletons");
    const bookingMessage = document.getElementById("bookingMessage");
    const searchInput = document.getElementById("bookingSearchInput");
    const fromDateInput = document.getElementById("bookingFromDate");
    const toDateInput = document.getElementById("bookingToDate");
    const applyFiltersBtn = document.getElementById("applyFiltersBtn");
    const resetFiltersBtn = document.getElementById("resetFiltersBtn");
    const paginationBar = document.getElementById("bookingsPaginationBar");
    const countLabel = document.getElementById("bookingsCountLabel");
    const paginationControls = document.getElementById("paginationControls");

    // Status Tab Summary Badges
    const countAll = document.getElementById("countAll");
    const countPending = document.getElementById("countPending");
    const countAccepted = document.getElementById("countAccepted");
    const countRejected = document.getElementById("countRejected");
    const countCancelled = document.getElementById("countCancelled");
    const statusTabs = document.querySelectorAll(".status-tab");

    // Cancellation Modal Elements
    const cancelModal = document.getElementById("cancelConfirmModal");
    const cancelModalDetails = document.getElementById("cancelModalDetails");
    const keepBookingBtn = document.getElementById("keepBookingBtn");
    const confirmCancelBtn = document.getElementById("confirmCancelBtn");

    // Booking Details Modal Elements
    const detailsModal = document.getElementById("bookingDetailsModal");
    const detailsModalTitle = document.getElementById("bookingDetailsTitle");
    const detailsModalContent = document.getElementById("bookingDetailsContent");
    const detailsModalClose = document.getElementById("bookingDetailsClose");


    // Toast Elements
    const bookingToast = document.getElementById("bookingToast");
    const toastMessage = document.getElementById("toastMessage");

    // Header & Navigation Elements
    const mobileToggle = document.getElementById("mobileToggle");
    const mainNavLinks = document.getElementById("mainNavLinks");
    const navUserName = document.getElementById("navUserName");
    const navUserAvatar = document.getElementById("navUserAvatar");
    const navUserMenuBtn = document.getElementById("navUserMenuBtn");
    const navUserMenu = document.getElementById("navUserMenu");
    const menuUserFullName = document.getElementById("menuUserFullName");
    const menuUserEmail = document.getElementById("menuUserEmail");
    const menuUserLocation = document.getElementById("menuUserLocation");
    const logoutBtn = document.getElementById("logoutBtn");
    const unreadMessagesBadge = document.getElementById("unreadMessagesBadge");
    const navMessagesLink = document.getElementById("navMessagesLink");

    /**
     * API request headers with Bearer token
     */
    function farmerHeaders(isJson = false) {
        return {
            ...(isJson ? { "Content-Type": "application/json" } : {}),
            Authorization: `Bearer ${token}`
        };
    }

    /**
     * Display a transient floating toast notification
     */
    let toastTimeout = null;
    function showToast(text, duration = 3000) {
        if (!bookingToast || !toastMessage) return;
        toastMessage.textContent = text;
        bookingToast.style.display = "flex";
        if (toastTimeout) clearTimeout(toastTimeout);
        toastTimeout = setTimeout(() => {
            bookingToast.style.display = "none";
        }, duration);
    }

    /**
     * Display or hide status banner message
     */
    function showMessage(text, isError = false) {
        if (!bookingMessage) return;
        if (!text) {
            bookingMessage.style.display = "none";
            bookingMessage.textContent = "";
            return;
        }
        bookingMessage.className = `form-feedback ${isError ? "error" : "success"}`;
        bookingMessage.textContent = text;
        bookingMessage.style.display = "block";
    }

    /**
     * Machinery category icons and readable labels
     */
    function getMachineryCategory(type) {
        const normalized = String(type || "").toLowerCase();
        const i18n = window.AgriMachI18n;
        if (normalized.includes("adike") || normalized.includes("arecanut") || normalized.includes("areca")) {
            return { icon: "🌴", label: i18n ? i18n.t("categories.adikeSprayer", "Adike Sprayer") : "Adike Sprayer" };
        }
        if (normalized.includes("power tiller") || normalized.includes("powertiller")) {
            return { icon: "⚙️", label: i18n ? i18n.t("categories.powerTiller", "Power Tiller") : "Power Tiller" };
        }
        if (normalized.includes("tractor")) {
            return { icon: "🚜", label: i18n ? i18n.t("categories.tractor", "Tractor") : "Tractor" };
        }
        if (normalized.includes("harvester") || normalized.includes("combine")) {
            return { icon: "🌾", label: i18n ? i18n.t("categories.harvester", "Harvester") : "Harvester" };
        }
        if (normalized.includes("tiller") || normalized.includes("rotavator") || normalized.includes("cultivator")) {
            return { icon: "⚙️", label: i18n ? i18n.t("categories.tiller", "Tiller / Rotavator") : "Tiller / Rotavator" };
        }
        if (normalized.includes("drone")) {
            return { icon: "🛸", label: i18n ? i18n.t("categories.drone", "Agricultural Drone") : "Agricultural Drone" };
        }
        if (normalized.includes("trailer")) {
            return { icon: "🚛", label: i18n ? i18n.t("categories.trailer", "Trailer") : "Trailer" };
        }
        return { icon: "🚜", label: type || (i18n ? i18n.t("categories.legacy", "Machinery") : "Machinery") };
    }

    /**
     * Format calendar date string to "20 Nov 2026"
     */
    function formatDateDisplay(dateStr) {
        if (!dateStr) return "N/A";
        const parts = String(dateStr).split("T")[0].split("-");
        if (parts.length === 3) {
            const year = parseInt(parts[0], 10);
            const monthIndex = parseInt(parts[1], 10) - 1;
            const day = parseInt(parts[2], 10);
            const date = new Date(year, monthIndex, day);
            if (!isNaN(date.getTime())) {
                return date.toLocaleDateString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric"
                });
            }
        }
        return dateStr;
    }

    /**
     * Format time string "HH:MM:SS" or "HH:MM" to 12-hour "10:00 AM"
     */
    function formatTime12Hour(timeStr) {
        if (!timeStr) return "";
        const parts = String(timeStr).split(":");
        if (parts.length < 2) return timeStr;
        let hours = parseInt(parts[0], 10);
        const minutes = parts[1].padStart(2, "0");
        if (isNaN(hours)) return timeStr;
        const ampm = hours >= 12 ? "PM" : "AM";
        hours = hours % 12;
        hours = hours ? hours : 12;
        const paddedHours = String(hours).padStart(2, "0");
        return `${paddedHours}:${minutes} ${ampm}`;
    }

    /**
     * Format currency in Indian Rupees
     */
    function formatRupees(amount) {
        const num = Number(amount) || 0;
        return new Intl.NumberFormat("en-IN", {
            style: "currency",
            currency: "INR",
            maximumFractionDigits: 2
        }).format(num);
    }

    /**
     * Calculate remaining cancellation time in milliseconds
     */
    function getRemainingCancellationTime(booking) {
        if (!booking.cancellation_deadline) return 0;
        const deadline = Date.parse(booking.cancellation_deadline);
        return Number.isFinite(deadline) ? Math.max(0, deadline - Date.now()) : 0;
    }

    /**
     * Format milliseconds into "Xh Ym Zs"
     */
    function formatRemaining(ms) {
        const totalSeconds = Math.max(0, Math.floor(ms / 1000));
        const hours = Math.floor(totalSeconds / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        const seconds = totalSeconds % 60;
        if (hours > 0) {
            return `${hours}h ${minutes}m ${seconds}s`;
        }
        return `${minutes}m ${seconds}s`;
    }

    /**
     * Initialize Farmer Profile in Top Navigation Bar
     */
    function initUserProfile() {
        if (!currentUser) return;
        const name = currentUser.name || "Farmer";
        if (navUserName) navUserName.textContent = name.split(" ")[0];
        if (navUserAvatar) navUserAvatar.textContent = name.charAt(0).toUpperCase();
        if (menuUserFullName) menuUserFullName.textContent = name;
        if (menuUserEmail) menuUserEmail.textContent = currentUser.email || "";
        if (menuUserLocation) {
            const loc = currentUser.selected_location || currentUser.farm_location || "Sullia, Dakshina Kannada";
            menuUserLocation.textContent = `📍 ${loc}`;
        }
    }

    /**
     * Fetch unread message count and update navigation badge
     */
    async function loadUnreadCount() {
        if (!token) return;
        try {
            const data = await AgriMachApi.request("/chat/unread-count", {
                headers: farmerHeaders()
            });
            if (data && typeof data.total_unread === "number" && data.total_unread > 0) {
                if (unreadMessagesBadge) {
                    unreadMessagesBadge.textContent = data.total_unread;
                    unreadMessagesBadge.style.display = "inline-flex";
                }
            } else if (unreadMessagesBadge) {
                unreadMessagesBadge.style.display = "none";
            }
        } catch (e) {
            // Non-blocking
        }
    }

    /**
     * Update Live Dynamic Count Badges on Status Summary Cards
     */
    function updateTabCounts() {
        const total = allBookings.length;
        const pending = allBookings.filter(b => b.status === "pending").length;
        const accepted = allBookings.filter(b => b.status === "accepted").length;
        const rejected = allBookings.filter(b => b.status === "rejected").length;
        const cancelled = allBookings.filter(b => b.status === "cancelled").length;

        if (countAll) countAll.textContent = total;
        if (countPending) countPending.textContent = pending;
        if (countAccepted) countAccepted.textContent = accepted;
        if (countRejected) countRejected.textContent = rejected;
        if (countCancelled) countCancelled.textContent = cancelled;
    }

    /**
     * Show / Hide Skeleton Loaders
     */
    function toggleSkeletons(show) {
        if (!bookingSkeletons) return;
        bookingSkeletons.style.display = show ? "grid" : "none";
    }

    /**
     * Filter bookings by status, keyword, and date range
     */
    function applyCurrentFilters() {
        const query = (searchInput?.value || "").trim().toLowerCase();
        const fromDate = fromDateInput?.value || "";
        const toDate = toDateInput?.value || "";

        filteredBookings = allBookings.filter(booking => {
            // 1. Status Filter
            if (currentStatusFilter !== "all" && booking.status !== currentStatusFilter) {
                return false;
            }

            // 2. Keyword Search (machinery name, booking ID, owner name, category, location)
            if (query) {
                const bookingIdStr = `#bk${booking.id}`.toLowerCase();
                const rawIdStr = String(booking.id).toLowerCase();
                const nameStr = String(booking.machinery_name || "").toLowerCase();
                const typeStr = String(booking.machinery_type || "").toLowerCase();
                const ownerStr = String(booking.owner_name || "").toLowerCase();
                const locStr = String(booking.location || "").toLowerCase();

                const matchesQuery = bookingIdStr.includes(query) ||
                    rawIdStr.includes(query) ||
                    nameStr.includes(query) ||
                    typeStr.includes(query) ||
                    ownerStr.includes(query) ||
                    locStr.includes(query);

                if (!matchesQuery) return false;
            }

            // 3. Date Range Filter
            if (fromDate || toDate) {
                const bDate = String(booking.booking_date || "").split("T")[0];
                if (fromDate && bDate < fromDate) return false;
                if (toDate && bDate > toDate) return false;
            }

            return true;
        });

        currentPage = 1;
        renderCurrentPage();
    }

    /**
     * Render the paginated booking cards
     */
    function renderCurrentPage() {
        if (!bookingList) return;
        bookingList.innerHTML = "";

        const totalItems = filteredBookings.length;

        if (totalItems === 0) {
            renderEmptyState();
            if (paginationBar) paginationBar.style.display = "none";
            return;
        }

        const totalPages = Math.ceil(totalItems / PAGE_SIZE) || 1;
        if (currentPage > totalPages) currentPage = totalPages;
        if (currentPage < 1) currentPage = 1;

        const startIndex = (currentPage - 1) * PAGE_SIZE;
        const endIndex = Math.min(startIndex + PAGE_SIZE, totalItems);
        const pageItems = filteredBookings.slice(startIndex, endIndex);

        pageItems.forEach((booking, index) => {
            const card = createBookingCard(booking, index);
            bookingList.appendChild(card);
        });

        renderPagination(totalItems, totalPages, startIndex + 1, endIndex);
    }

    /**
     * Render empty state card when no bookings match
     */
    function renderEmptyState() {
        const emptyDiv = document.createElement("div");
        emptyDiv.className = "bookings-empty-state";

        let title = "No Bookings Found";
        let desc = "You don't have any machinery rental bookings under this category.";

        if (currentStatusFilter !== "all") {
            title = `No ${currentStatusFilter.charAt(0).toUpperCase() + currentStatusFilter.slice(1)} Bookings`;
            desc = `You do not have any bookings currently marked as ${currentStatusFilter}.`;
        }

        if (searchInput?.value?.trim() || fromDateInput?.value || toDateInput?.value) {
            title = "No Matching Bookings";
            desc = "Try adjusting your search keywords or date range filters to view more records.";
        }

        emptyDiv.innerHTML = `
            <div class="empty-icon-circle" aria-hidden="true">
                <svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
            </div>
            <h3>${title}</h3>
            <p>${desc}</p>
            <div class="empty-actions">
                <button type="button" class="btn btn-outline" id="emptyResetBtn">Reset All Filters</button>
                <a href="farmer-dashboard.html" class="btn btn-accent">Browse Available Machinery</a>
            </div>
        `;

        emptyDiv.querySelector("#emptyResetBtn")?.addEventListener("click", () => {
            resetAllFilters();
        });

        bookingList.appendChild(emptyDiv);
    }

    /**
     * Render pagination controls
     */
    function renderPagination(totalItems, totalPages, startNum, endNum) {
        if (!paginationBar || !countLabel || !paginationControls) return;

        paginationBar.style.display = "flex";
        countLabel.textContent = `Showing ${startNum}–${endNum} of ${totalItems} bookings`;
        paginationControls.innerHTML = "";

        if (totalPages <= 1) {
            return;
        }

        // Previous button
        const prevBtn = document.createElement("button");
        prevBtn.type = "button";
        prevBtn.className = "pagination-btn";
        prevBtn.innerHTML = `‹`;
        prevBtn.title = "Previous page";
        prevBtn.disabled = currentPage === 1;
        prevBtn.addEventListener("click", () => {
            if (currentPage > 1) {
                currentPage--;
                renderCurrentPage();
                window.scrollTo({ top: 320, behavior: "smooth" });
            }
        });
        paginationControls.appendChild(prevBtn);

        // Page number buttons
        for (let i = 1; i <= totalPages; i++) {
            const pageBtn = document.createElement("button");
            pageBtn.type = "button";
            pageBtn.className = `pagination-btn ${i === currentPage ? "active" : ""}`;
            pageBtn.textContent = i;
            pageBtn.addEventListener("click", () => {
                currentPage = i;
                renderCurrentPage();
                window.scrollTo({ top: 320, behavior: "smooth" });
            });
            paginationControls.appendChild(pageBtn);
        }

        // Next button
        const nextBtn = document.createElement("button");
        nextBtn.type = "button";
        nextBtn.className = "pagination-btn";
        nextBtn.innerHTML = `›`;
        nextBtn.title = "Next page";
        nextBtn.disabled = currentPage === totalPages;
        nextBtn.addEventListener("click", () => {
            if (currentPage < totalPages) {
                currentPage++;
                renderCurrentPage();
                window.scrollTo({ top: 320, behavior: "smooth" });
            }
        });
        paginationControls.appendChild(nextBtn);
    }

    /**
     * Create single Booking Card element
     */
    function createBookingCard(booking, cardIndex = 0) {
        const card = document.createElement("article");
        card.className = `booking-card ${booking.status === "accepted" ? "card-accepted" : ""}`.trim();
        card.id = `booking-card-${booking.id}`;
        card.style.animationDelay = `${cardIndex * 0.05}s`;

        const { icon: catIcon, label: catLabel } = getMachineryCategory(booking.machinery_type);
        const formattedDate = formatDateDisplay(booking.booking_date);
        const startTime12 = formatTime12Hour(booking.start_time);
        const endTime12 = formatTime12Hour(booking.end_time);
        const timeDisplay = `${startTime12} – ${endTime12}`;
        const rentalEstimate = formatRupees(booking.estimated_total);
        const rateUnit = booking.rental_unit || booking.price_unit || "day";

        // Internationalized labels and notices
        const i18n = window.AgriMachI18n;
        const acceptedBadgeLabel = i18n ? i18n.t("status.accepted", "Accepted") : "Accepted";
        const pendingBadgeLabel = i18n ? i18n.t("status.pending", "Pending") : "Pending";
        const rejectedBadgeLabel = i18n ? i18n.t("status.rejected", "Rejected") : "Rejected";
        const cancelledBadgeLabel = i18n ? i18n.t("status.cancelled", "Cancelled") : "Cancelled";

        const noticeAcceptedText = i18n ? i18n.t("myBookings.noticeAccepted", "Booking successfully accepted. You can contact the owner directly for further details.") : "Booking successfully accepted. You can contact the owner directly for further details.";
        const noticePendingText = i18n ? i18n.t("myBookings.noticePending", "Your booking request is awaiting owner approval.") : "Your booking request is awaiting owner approval.";
        const noticeRejectedText = i18n ? i18n.t("myBookings.noticeRejected", "This booking request was declined by the owner.") : "This booking request was declined by the owner.";
        const noticeCancelledText = i18n ? i18n.t("myBookings.noticeCancelled", "This booking was cancelled.") : "This booking was cancelled.";

        const ownerLabel = i18n ? i18n.t("myBookings.owner", "Owner") : "Owner";
        const ownerContactLabel = i18n ? i18n.t("myBookings.ownerContact", "Owner Contact") : "Owner Contact";
        const bookingDateLabel = i18n ? i18n.t("myBookings.bookingDate", "Booking Date") : "Booking Date";
        const timeLabel = i18n ? i18n.t("myBookings.time", "Time") : "Time";
        const rentalEstimateLabel = i18n ? i18n.t("myBookings.rentalEstimate", "Rental Estimate") : "Rental Estimate";
        const pickupLocationLabel = i18n ? i18n.t("farmerDashboard.pickupLoc", "Pickup Location") : "Pickup Location";
        const bookingIdLabel = i18n ? i18n.t("myBookings.bookingId", "Booking ID") : "Booking ID";
        const chatBtnText = i18n ? i18n.t("common.chat", "Chat") : "Chat";
        const viewDetailsText = i18n ? i18n.t("common.viewDetails", "View Details") : "View Details";
        const detailsText = i18n ? i18n.t("common.details", "Details") : "Details";
        const cancelRequestText = i18n ? i18n.t("myBookings.cancelRequest", "Cancel Request") : "Cancel Request";
        const rateUnitDisplay = i18n ? i18n.t(`units.${rateUnit}Rate`, `${rateUnit}-rate`) : `${rateUnit}-rate`;

        // Status badge configuration
        let statusBadgeHtml = "";
        let statusNoticeHtml = "";

        if (booking.status === "accepted") {
            statusBadgeHtml = `
                <span class="card-status-badge status-accepted">
                    <svg viewBox="0 0 24 24"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
                    ${acceptedBadgeLabel}
                </span>
            `;
            statusNoticeHtml = `
                <div class="card-status-notice notice-accepted">
                    <svg viewBox="0 0 24 24"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
                    <span>${noticeAcceptedText}</span>
                </div>
            `;
        } else if (booking.status === "pending") {
            statusBadgeHtml = `
                <span class="card-status-badge status-pending">
                    <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
                    ${pendingBadgeLabel}
                </span>
            `;
            statusNoticeHtml = `
                <div class="card-status-notice notice-pending">
                    <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
                    <span>${noticePendingText}</span>
                </div>
            `;
        } else if (booking.status === "rejected") {
            statusBadgeHtml = `
                <span class="card-status-badge status-rejected">
                    <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>
                    ${rejectedBadgeLabel}
                </span>
            `;
            statusNoticeHtml = `
                <div class="card-status-notice notice-rejected">
                    <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>
                    <span>${noticeRejectedText}</span>
                </div>
            `;
        } else {
            // Cancelled
            statusBadgeHtml = `
                <span class="card-status-badge status-cancelled">
                    <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>
                    ${cancelledBadgeLabel}
                </span>
            `;
            statusNoticeHtml = `
                <div class="card-status-notice notice-cancelled">
                    <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>
                    <span>${noticeCancelledText}</span>
                </div>
            `;
        }

        // Privacy Guard: Owner Phone & Chat button ONLY if booking is accepted!
        let ownerContactHtml = "";
        if (booking.status === "accepted") {
            const phoneText = booking.owner_phone || (i18n ? i18n.t("myBookings.ownerContact", "Contact Available") : "Contact Available");
            const phonePillHtml = booking.owner_phone ? `
                <div class="owner-contact-pill">
                    <a href="tel:${booking.owner_phone}" class="owner-contact-link">${booking.owner_phone}</a>
                    <button type="button" class="contact-copy-btn" data-copy-phone="${booking.owner_phone}" title="Copy phone number" aria-label="Copy phone number">
                        <svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                    </button>
                </div>
            ` : `
                <div class="owner-contact-pill">
                    <span class="owner-contact-link">${phoneText}</span>
                </div>
            `;

            ownerContactHtml = `
                <div class="card-detail-item card-detail-contact">
                    <div class="detail-label">
                        <svg class="detail-icon" viewBox="0 0 24 24"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>
                        <span>${ownerContactLabel}</span>
                    </div>
                    <div class="detail-value detail-value-contact">
                        <div class="owner-contact-row">
                            ${phonePillHtml}
                            <button type="button" class="btn-card-chat"
                                    data-chat-machinery="${booking.machinery_id}"
                                    data-chat-booking="${booking.id}"
                                    data-chat-conversation="${booking.conversation_id || ""}"
                                    title="Chat with owner about this booking"
                                    aria-label="Chat with owner about booking #${booking.id}">
                                <svg viewBox="0 0 24 24" aria-hidden="true">
                                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
                                </svg>
                                <span>${chatBtnText}</span>
                            </button>
                        </div>
                    </div>
                </div>
            `;
        }

        // Action Buttons Row
        let actionsRowHtml = "";

        if (booking.status === "accepted") {
            actionsRowHtml = `
                <div class="card-actions-row">
                    <button type="button" class="btn-message-owner" data-chat-machinery="${booking.machinery_id}">
                        <svg viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
                        <span>${chatBtnText}</span>
                    </button>
                    <button type="button" class="btn-view-details" data-details-id="${booking.id}">
                        <svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
                        <span>${viewDetailsText}</span>
                    </button>
                </div>
            `;
        } else if (booking.status === "pending") {
            const remaining = getRemainingCancellationTime(booking);
            const isAllowed = booking.cancellation_allowed === true && remaining > 0;
            const deadlineMs = Date.parse(booking.cancellation_deadline) || 0;

            actionsRowHtml = `
                <div class="card-actions-row">
                    <div class="card-cancel-row">
                        <p class="cancellation-countdown ${!isAllowed ? "text-muted" : ""}"
                           data-booking-id="${booking.id}"
                           data-deadline="${deadlineMs}"
                           data-allowed="${isAllowed}">
                            ${isAllowed ? `⏱ ${formatRemaining(remaining)} to cancel` : (i18n ? i18n.t("myBookings.cancellationExpired", "Cancellation expired") : "Cancellation expired")}
                        </p>
                        <div style="display:flex;gap:6px;">
                            <button type="button" class="btn-view-details" data-details-id="${booking.id}" title="View listing details">
                                <svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>
                                <span>${detailsText}</span>
                            </button>
                            <button type="button" class="cancel-booking-btn"
                                    data-cancel-id="${booking.id}"
                                    ${!isAllowed ? "disabled" : ""}>
                                ${cancelRequestText}
                            </button>
                        </div>
                    </div>
                </div>
            `;
        } else {
            // Rejected or Cancelled
            actionsRowHtml = `
                <div class="card-actions-row" style="justify-content:flex-end;">
                    <button type="button" class="btn-view-details" data-details-id="${booking.id}">
                        <svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>
                        <span>${viewDetailsText}</span>
                    </button>
                </div>
            `;
        }

        // Build entire card inner HTML matching Image 2
        card.innerHTML = `
            <div class="card-top-row">
                ${statusBadgeHtml}
                <span class="card-booking-id">${bookingIdLabel}: #BK${booking.id}</span>
            </div>

            <div class="card-machine-banner-wrap">
                ${booking.image_url ? `
                    <img src="${booking.image_url}" alt="${booking.machinery_name || catLabel}" class="card-machine-banner-img" loading="lazy">
                ` : `
                    <div class="card-machine-banner-placeholder" aria-hidden="true">${catIcon}</div>
                `}
            </div>

            <div class="card-machine-header">
                <h2 class="card-machine-title">${booking.machinery_name || "sprn"} • ${catLabel}</h2>
                <div class="card-category-tag">
                    <span class="cat-tag-icon">🚜</span>
                    <span>${catLabel}</span>
                </div>
                <div class="card-pickup-location">
                    <div class="pickup-label">
                        <svg viewBox="0 0 24 24"><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"></path><circle cx="12" cy="10" r="2.5"></circle></svg>
                        <span>${pickupLocationLabel}</span>
                    </div>
                    <div class="pickup-address">${booking.location || "Mani - Mysore Road, Sulya taluk, Karnataka, India"}</div>
                </div>
            </div>

            <div class="card-details-list">
                <div class="card-detail-item">
                    <div class="detail-label">
                        <svg class="detail-icon" viewBox="0 0 24 24"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
                        <span>${ownerLabel}</span>
                    </div>
                    <div class="detail-value">${booking.owner_name || "Aj Sullia"}</div>
                </div>

                ${ownerContactHtml}

                <div class="card-detail-item">
                    <div class="detail-label">
                        <svg class="detail-icon" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
                        <span>${bookingDateLabel}</span>
                    </div>
                    <div class="detail-value">${formattedDate}</div>
                </div>

                <div class="card-detail-item">
                    <div class="detail-label">
                        <svg class="detail-icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
                        <span>${timeLabel}</span>
                    </div>
                    <div class="detail-value">${timeDisplay}</div>
                </div>

                <div class="card-detail-item">
                    <div class="detail-label">
                        <span class="detail-rupee-icon" aria-hidden="true">&#8377;</span>
                        <span>${rentalEstimateLabel}</span>
                    </div>
                    <div class="detail-value">${rentalEstimate} (${rateUnitDisplay})</div>
                </div>
            </div>

            ${statusNoticeHtml}
        `;

        // Image fallback handler
        const imgEl = card.querySelector(".card-machine-img");
        if (imgEl) {
            imgEl.addEventListener("error", () => {
                const wrap = imgEl.parentElement;
                if (wrap) {
                    wrap.innerHTML = `<div class="card-machine-placeholder" aria-hidden="true">${catIcon}</div>`;
                }
            }, { once: true });
        }

        // Copy contact button handler
        const copyBtn = card.querySelector("[data-copy-phone]");
        if (copyBtn) {
            copyBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                const phone = copyBtn.dataset.copyPhone;
                if (phone) {
                    navigator.clipboard.writeText(phone).then(() => {
                        showToast(`Copied phone number ${phone} to clipboard!`);
                    }).catch(() => {
                        showToast(`Phone: ${phone}`);
                    });
                }
            });
        }

        // Chat button in Owner Contact row handler
        const chatBtn = card.querySelector(".btn-card-chat");
        if (chatBtn) {
            chatBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                openFarmerConversation(booking);
            });
        }

        // Message Owner button handler
        const msgBtn = card.querySelector(".btn-message-owner");
        if (msgBtn) {
            msgBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                openFarmerConversation(booking);
            });
        }

        // View Details button handler
        const detailsBtn = card.querySelector(".btn-view-details");
        if (detailsBtn) {
            detailsBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                openBookingDetailsModal(booking);
            });
        }

        // Cancel button handler -> Opens confirmation dialog
        const cancelBtn = card.querySelector("[data-cancel-id]");
        if (cancelBtn) {
            cancelBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                openCancelConfirmationModal(booking);
            });
        }

        return card;
    }

    /**
     * Open View Details Modal
     */
    function openBookingDetailsModal(booking) {
        if (!detailsModal || !detailsModalContent) return;

        const { icon: catIcon, label: catLabel } = getMachineryCategory(booking.machinery_type);
        const formattedDate = formatDateDisplay(booking.booking_date);
        const startTime12 = formatTime12Hour(booking.start_time);
        const endTime12 = formatTime12Hour(booking.end_time);
        const rentalEstimate = formatRupees(booking.estimated_total);

        // Parse specifications if available
        let specsObj = {};
        if (booking.specifications) {
            try {
                specsObj = typeof booking.specifications === "string"
                    ? JSON.parse(booking.specifications)
                    : booking.specifications;
            } catch (e) {
                specsObj = {};
            }
        }

        let specsItemsHtml = "";
        for (const [key, value] of Object.entries(specsObj)) {
            if (value != null && value !== "") {
                const readableKey = key.replace(/_/g, " ").replace(/\b\w/g, l => l.toUpperCase());
                specsItemsHtml += `
                    <div class="details-spec-item">
                        <strong>${readableKey}</strong>
                        <span>${value}</span>
                    </div>
                `;
            }
        }

        // Privacy: Show owner phone ONLY if accepted
        const phoneDisplay = (booking.status === "accepted" && booking.owner_phone)
            ? `<a href="tel:${booking.owner_phone}" style="color:#059669;font-weight:700;">${booking.owner_phone}</a>`
            : `<em style="color:#64748b;font-size:0.85rem;">${(window.AgriMachI18n ? AgriMachI18n.t("myBookings.hiddenForPrivacy", "Hidden for privacy until booking acceptance") : "Hidden for privacy until booking acceptance")}</em>`;

        const bIdLabel = window.AgriMachI18n ? AgriMachI18n.t("myBookings.bookingId", "Booking ID") : "Booking ID";
        const statusLabel = window.AgriMachI18n ? AgriMachI18n.t("bookings.status", "Status") : "Status";
        const statusVal = window.AgriMachI18n ? AgriMachI18n.t("status." + booking.status, booking.status) : booking.status;
        const bDateLabel = window.AgriMachI18n ? AgriMachI18n.t("bookings.bookingDate", "Booking Date") : "Booking Date";
        const timeLabel = window.AgriMachI18n ? AgriMachI18n.t("bookings.time", "Reserved Time Window") : "Reserved Time Window";
        const rentalLabel = window.AgriMachI18n ? AgriMachI18n.t("bookings.rentalEstimate", "Rental Total") : "Rental Total";
        const ownerLabel = window.AgriMachI18n ? AgriMachI18n.t("roles.owner", "Owner") : "Owner";
        const contactLabel = window.AgriMachI18n ? AgriMachI18n.t("bookings.ownerContact", "Owner Contact") : "Owner Contact";
        const pickupLabel = window.AgriMachI18n ? AgriMachI18n.t("bookings.pickupLocation", "Pickup Location") : "Pickup Location";
        const equipSpecsLabel = window.AgriMachI18n ? AgriMachI18n.t("machinery.specifications", "Equipment Specifications") : "Equipment Specifications";
        const msgOwnerLabel = window.AgriMachI18n ? AgriMachI18n.t("bookings.chatWithOwner", "💬 Message Owner") : "💬 Message Owner";
        const closeLabel = window.AgriMachI18n ? AgriMachI18n.t("common.close", "Close Details") : "Close Details";

        detailsModalContent.innerHTML = `
            <div style="display:flex;gap:18px;align-items:flex-start;margin-bottom:18px;">
                <div style="width:140px;height:100px;border-radius:12px;overflow:hidden;background:#eef3ec;flex-shrink:0;">
                    ${booking.image_url ? `
                        <img src="${booking.image_url}" alt="${booking.machinery_name || catLabel}" style="width:100%;height:100%;object-fit:cover;">
                    ` : `
                        <div style="width:100%;height:100%;display:grid;place-items:center;font-size:2rem;">${catIcon}</div>
                    `}
                </div>
                <div>
                    <span class="card-category-pill">${catLabel}</span>
                    <h3 style="margin:6px 0 4px;font-size:1.3rem;color:#0f172a;">${booking.machinery_name || "Machinery"}</h3>
                    <p style="margin:0;color:#64748b;font-size:0.88rem;">${bIdLabel}: <strong>#BK${booking.id}</strong></p>
                </div>
            </div>

            <div class="details-specs-grid">
                <div class="details-spec-item">
                    <strong>${statusLabel}</strong>
                    <span style="text-transform:capitalize;">${statusVal}</span>
                </div>
                <div class="details-spec-item">
                    <strong>${bDateLabel}</strong>
                    <span>${formattedDate}</span>
                </div>
                <div class="details-spec-item">
                    <strong>${timeLabel}</strong>
                    <span>${startTime12} – ${endTime12}</span>
                </div>
                <div class="details-spec-item">
                    <strong>${rentalLabel}</strong>
                    <span>${rentalEstimate} (${booking.rental_unit || booking.price_unit || "day"}-rate)</span>
                </div>
                <div class="details-spec-item">
                    <strong>${ownerLabel}</strong>
                    <span>${booking.owner_name || "Machinery Owner"}</span>
                </div>
                <div class="details-spec-item">
                    <strong>${contactLabel}</strong>
                    <span>${phoneDisplay}</span>
                </div>
                <div class="details-spec-item" style="grid-column: 1 / -1;">
                    <strong>${pickupLabel}</strong>
                    <span>📍 ${booking.location || "Recorded with owner"}</span>
                </div>
            </div>

            ${specsItemsHtml ? `
                <h4 style="margin:16px 0 8px;font-size:0.95rem;color:#064e3b;">${equipSpecsLabel}</h4>
                <div class="details-specs-grid">
                    ${specsItemsHtml}
                </div>
            ` : ""}

            <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:20px;">
                ${booking.status === "accepted" ? `
                    <button type="button" class="btn btn-accent" id="modalMessageOwnerBtn">
                        ${msgOwnerLabel}
                    </button>
                ` : ""}
                <button type="button" class="btn btn-outline" id="modalCloseBtn">
                    ${closeLabel}
                </button>
            </div>
        `;

        detailsModalContent.querySelector("#modalCloseBtn")?.addEventListener("click", () => {
            detailsModal.close();
        });

        detailsModalContent.querySelector("#modalMessageOwnerBtn")?.addEventListener("click", () => {
            detailsModal.close();
            openFarmerConversation(booking);
        });

        if (typeof detailsModal.showModal === "function") {
            detailsModal.showModal();
        } else {
            detailsModal.setAttribute("open", "");
        }
    }

    /**
     * Open Farmer-Owner Messenger on the full messages.html page
     */
    function openFarmerConversation(booking) {
        if (!booking) {
            window.location.href = "messages.html";
            return;
        }
        const params = new URLSearchParams();
        if (booking.machinery_id) params.set("machinery_id", booking.machinery_id);
        if (booking.id) params.set("booking_id", booking.id);
        if (booking.conversation_id) params.set("conversation_id", booking.conversation_id);
        window.location.href = `messages.html?${params.toString()}`;
    }

    /**
     * Open confirmation modal for booking cancellation
     */
    function openCancelConfirmationModal(booking) {
        if (!cancelModal) return;
        pendingCancelBookingId = booking.id;

        const startTime12 = formatTime12Hour(booking.start_time);
        const endTime12 = formatTime12Hour(booking.end_time);

        const bLabel = window.AgriMachI18n ? AgriMachI18n.t("myBookings.bookingId", "Booking") : "Booking";
        const dLabel = window.AgriMachI18n ? AgriMachI18n.t("bookings.bookingDate", "Date") : "Date";
        const tLabel = window.AgriMachI18n ? AgriMachI18n.t("bookings.time", "Time") : "Time";
        const lLabel = window.AgriMachI18n ? AgriMachI18n.t("bookings.pickupLocation", "Location") : "Location";

        cancelModalDetails.innerHTML = `
            <div><strong>${bLabel}:</strong> #BK${booking.id} (${booking.machinery_name || "Machinery"})</div>
            <div><strong>${dLabel}:</strong> ${formatDateDisplay(booking.booking_date)}</div>
            <div><strong>${tLabel}:</strong> ${startTime12} – ${endTime12}</div>
            <div><strong>${lLabel}:</strong> ${booking.location || "Confirmed location"}</div>
        `;

        if (typeof cancelModal.showModal === "function") {
            cancelModal.showModal();
        } else {
            cancelModal.setAttribute("open", "");
        }
    }

    /**
     * Close cancellation confirmation modal
     */
    function closeCancelConfirmationModal() {
        if (!cancelModal) return;
        pendingCancelBookingId = null;
        if (typeof cancelModal.close === "function") {
            cancelModal.close();
        } else {
            cancelModal.removeAttribute("open");
        }
    }

    /**
     * Execute booking cancellation via backend PUT /api/bookings/:id/status
     */
    async function executeBookingCancellation() {
        if (!pendingCancelBookingId) return;
        const idToCancel = pendingCancelBookingId;

        confirmCancelBtn.disabled = true;
        confirmCancelBtn.textContent = "Cancelling...";

        try {
            const result = await AgriMachApi.request(`/bookings/${idToCancel}/status`, {
                method: "PUT",
                headers: farmerHeaders(true),
                body: JSON.stringify({ status: "cancelled" })
            });

            closeCancelConfirmationModal();
            showToast(result.message || "Booking successfully cancelled.");
            showMessage(result.message || "Booking request cancelled.", false);

            await loadFarmerBookings();
        } catch (error) {
            console.error("Booking cancellation failed:", error);
            closeCancelConfirmationModal();
            showMessage(error.message || "Could not cancel this booking.", true);
            showToast(error.message || "Cancellation failed.", 4000);
        } finally {
            confirmCancelBtn.disabled = false;
            confirmCancelBtn.textContent = "Yes, Cancel Booking";
        }
    }

    /**
     * Fetch bookings from backend GET /api/bookings/farmer
     */
    async function loadFarmerBookings() {
        if (!token) {
            toggleSkeletons(false);
            showMessage("Please sign in as a Farmer to view your bookings.", true);
            return;
        }

        try {
            if (allBookings.length === 0) {
                toggleSkeletons(true);
            }

            const result = await AgriMachApi.request("/bookings/farmer", {
                headers: farmerHeaders()
            });

            allBookings = Array.isArray(result) ? result : [];
            toggleSkeletons(false);
            showMessage("");

            updateTabCounts();
            applyCurrentFilters();
        } catch (error) {
            console.error("Farmer bookings fetch failed:", error);
            toggleSkeletons(false);
            showMessage(error.message || "Could not load your machinery bookings.", true);
        }
    }

    /**
     * Reset all filters to default
     */
    function resetAllFilters() {
        if (searchInput) searchInput.value = "";
        if (fromDateInput) fromDateInput.value = "";
        if (toDateInput) toDateInput.value = "";

        currentStatusFilter = "all";
        statusTabs.forEach(tab => {
            const isAll = tab.dataset.status === "all";
            tab.classList.toggle("active", isAll);
            tab.setAttribute("aria-selected", isAll ? "true" : "false");
        });

        applyCurrentFilters();
        showToast("Filters reset to default.");
    }

    /**
     * Wire all event listeners
     */
    function setupEventListeners() {
        // Mobile Navigation Toggle
        if (mobileToggle && mainNavLinks) {
            mobileToggle.addEventListener("click", () => {
                mainNavLinks.classList.toggle("show");
            });
        }

        // Status Summary Tabs / Cards Click Handlers
        statusTabs.forEach(tab => {
            tab.addEventListener("click", () => {
                const status = tab.dataset.status;
                if (status === currentStatusFilter) return;

                currentStatusFilter = status;
                statusTabs.forEach(t => {
                    const match = t === tab;
                    t.classList.toggle("active", match);
                    t.setAttribute("aria-selected", match ? "true" : "false");
                });

                applyCurrentFilters();
            });
        });

        // Search and Date Filters
        if (applyFiltersBtn) {
            applyFiltersBtn.addEventListener("click", applyCurrentFilters);
        }

        if (resetFiltersBtn) {
            resetFiltersBtn.addEventListener("click", resetAllFilters);
        }

        if (searchInput) {
            searchInput.addEventListener("input", applyCurrentFilters);
            searchInput.addEventListener("keydown", (e) => {
                if (e.key === "Enter") {
                    e.preventDefault();
                    applyCurrentFilters();
                }
            });
        }

        if (fromDateInput) {
            fromDateInput.addEventListener("change", applyCurrentFilters);
        }

        if (toDateInput) {
            toDateInput.addEventListener("change", applyCurrentFilters);
        }

        // Cancellation Modal Actions
        if (keepBookingBtn) {
            keepBookingBtn.addEventListener("click", closeCancelConfirmationModal);
        }

        if (confirmCancelBtn) {
            confirmCancelBtn.addEventListener("click", executeBookingCancellation);
        }

        if (cancelModal) {
            cancelModal.addEventListener("cancel", (e) => {
                e.preventDefault();
                closeCancelConfirmationModal();
            });
        }

        // Details Modal Actions
        if (detailsModalClose) {
            detailsModalClose.addEventListener("click", () => detailsModal.close());
        }

        // Messages Nav Link
        if (navMessagesLink) {
            navMessagesLink.addEventListener("click", () => {
                window.location.href = "messages.html";
            });
        }

        // User Profile Dropdown
        if (navUserMenuBtn && navUserMenu) {
            navUserMenuBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                const isHidden = navUserMenu.hasAttribute("hidden");
                if (isHidden) {
                    navUserMenu.removeAttribute("hidden");
                    navUserMenuBtn.setAttribute("aria-expanded", "true");
                } else {
                    navUserMenu.setAttribute("hidden", "");
                    navUserMenuBtn.setAttribute("aria-expanded", "false");
                }
            });

            document.addEventListener("click", (e) => {
                if (!navUserMenu.contains(e.target) && !navUserMenuBtn.contains(e.target)) {
                    navUserMenu.setAttribute("hidden", "");
                    navUserMenuBtn.setAttribute("aria-expanded", "false");
                }
            });
        }

        // Logout Button
        if (logoutBtn) {
            logoutBtn.addEventListener("click", () => {
                localStorage.removeItem("token");
                localStorage.removeItem("user");
                window.location.href = "login.html";
            });
        }

        // Live Countdown Timer (Ticks every 1 second)
        window.setInterval(() => {
            const countElements = document.querySelectorAll(".cancellation-countdown[data-deadline]");
            countElements.forEach(el => {
                const deadline = Number(el.dataset.deadline);
                const allowed = el.dataset.allowed === "true";
                const remaining = deadline - Date.now();

                if (allowed && remaining > 0) {
                    el.textContent = `⏱ ${formatRemaining(remaining)} to cancel`;
                    const card = el.closest(".booking-card");
                    const btn = card?.querySelector(".cancel-booking-btn");
                    if (btn) btn.disabled = false;
                } else {
                    el.textContent = "Cancellation expired";
                    el.classList.add("text-muted");
                    const card = el.closest(".booking-card");
                    const btn = card?.querySelector(".cancel-booking-btn");
                    if (btn) btn.disabled = true;
                }
            });
        }, 1000);

        // Listen for language change events
        window.addEventListener("languageChanged", () => {
            renderBookingsList();
            updateTabCounts();
        });

        // Auto-refresh bookings list every 30 seconds
        const refreshTimer = window.setInterval(loadFarmerBookings, 30000);
        window.addEventListener("beforeunload", () => {
            window.clearInterval(refreshTimer);
        });
    }

    // Initialize application
    initUserProfile();
    setupEventListeners();
    loadUnreadCount();
    loadFarmerBookings();

})();
