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
    let activeDetailsBookingId = null;
    const authorizedOwnerContacts = new Map();
    const pendingOwnerContactRequests = new Map();

    function escapeHtmlText(value) {
        return String(value ?? "").replace(/[&<>"']/g, ch => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            "\"": "&quot;",
            "'": "&#39;"
        }[ch]));
    }

    function pruneAuthorizedOwnerContacts(bookings = allBookings) {
        if (!Array.isArray(bookings)) {
            authorizedOwnerContacts.clear();
            return;
        }
        const acceptedIds = new Set(
            bookings
                .filter(b => b && b.id != null && String(b.status || "").toLowerCase() === "accepted")
                .map(b => String(b.id))
        );
        for (const key of authorizedOwnerContacts.keys()) {
            if (!acceptedIds.has(key)) {
                authorizedOwnerContacts.delete(key);
            }
        }
    }

    async function fetchAuthorizedOwnerContact(bookingId) {
        if (!token || bookingId == null) return null;
        const key = String(bookingId);
        const matchingBooking = allBookings.find(
            b => String(b.id) === key && String(b.status || "").toLowerCase() === "accepted"
        );
        if (!matchingBooking) {
            authorizedOwnerContacts.delete(key);
            return null;
        }
        if (pendingOwnerContactRequests.has(key)) {
            return pendingOwnerContactRequests.get(key);
        }

        const requestPromise = (async () => {
            try {
                const res = await AgriMachApi.request(
                    `/bookings/${encodeURIComponent(key)}/owner-contact`,
                    {
                        headers: farmerHeaders(),
                        noRetry: true
                    }
                );
                const phone = typeof res?.owner_phone === "string" && res.owner_phone.trim()
                    ? res.owner_phone.trim()
                    : null;
                const entry = {
                    authorized: true,
                    owner_name: res?.owner_name || matchingBooking.owner_name || null,
                    owner_phone: phone
                };
                authorizedOwnerContacts.set(key, entry);
                return entry;
            } catch (error) {
                if (error?.status === 401 || error?.status === 403 || error?.status === 404) {
                    authorizedOwnerContacts.delete(key);
                    return { authorized: false, owner_phone: null };
                }
                return null;
            } finally {
                pendingOwnerContactRequests.delete(key);
            }
        })();

        pendingOwnerContactRequests.set(key, requestPromise);
        return requestPromise;
    }

    function renderAcceptedPhoneOrNoticeHtml(booking, contactEntry, includeCopy = true) {
        if (String(booking?.status || "").toLowerCase() !== "accepted") {
            return `<span class="owner-contact-link">Contact details available after booking acceptance</span>`;
        }
        if (contactEntry?.authorized && contactEntry.owner_phone) {
            const safePhone = escapeHtmlText(contactEntry.owner_phone);
            const telHref = String(contactEntry.owner_phone).replace(/[^\d+]/g, "");
            return `
                <a href="tel:${telHref}" class="owner-contact-link">${safePhone}</a>
                ${includeCopy ? `
                    <button type="button" class="contact-copy-btn" data-copy-phone="${safePhone}" title="Copy phone number" aria-label="Copy phone number">
                        <svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                    </button>
                ` : ""}
            `;
        }
        if (contactEntry?.authorized && !contactEntry.owner_phone) {
            return `<span class="owner-contact-link">Phone number not registered by owner</span>`;
        }
        if (contactEntry && contactEntry.authorized === false) {
            return `<span class="owner-contact-link">Contact details available after booking acceptance</span>`;
        }
        return `<span class="owner-contact-link">Verifying owner contact...</span>`;
    }

    function bindCopyPhoneButton(rootEl) {
        const copyBtn = rootEl?.querySelector("[data-copy-phone]");
        if (!copyBtn || copyBtn.dataset.boundCopy === "true") return;
        copyBtn.dataset.boundCopy = "true";
        copyBtn.addEventListener("click", async (e) => {
            e.stopPropagation();
            const phone = copyBtn.dataset.copyPhone;
            if (!phone) return;

            let copied = false;
            try {
                if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
                    await navigator.clipboard.writeText(phone);
                    copied = true;
                }
            } catch (_) {}

            if (!copied) {
                try {
                    const temp = document.createElement("textarea");
                    temp.value = phone;
                    temp.style.position = "fixed";
                    temp.style.left = "-9999px";
                    temp.style.top = "-9999px";
                    document.body.appendChild(temp);
                    temp.select();
                    copied = document.execCommand("copy");
                    document.body.removeChild(temp);
                } catch (_) {}
            }

            showToast(copied ? `Copied phone number ${phone} to clipboard!` : `Phone: ${phone}`);
        });
    }

    // Authentication & Current User
    const token = localStorage.getItem("token");
    let currentUser = null;
    try {
        currentUser = JSON.parse(localStorage.getItem("user") || "null");
    } catch (e) {
        currentUser = null;
    }

    if (!token || !currentUser || !currentUser.id) {
        window.location.replace("login.html?redirect=my-bookings.html");
        return;
    }
    if (currentUser.role === "owner") {
        window.location.replace("owner-dashboard.html");
        return;
    }
    if (currentUser.role !== "farmer") {
        window.location.replace("login.html");
        return;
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
    const countCompleted = document.getElementById("countCompleted");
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

    // Route Map Modal Elements
    const routeModal = document.getElementById("pickupRouteModal");
    const routeModalCloseBtn = document.getElementById("routeModalCloseBtn");
    const routeCloseFooterBtn = document.getElementById("routeCloseFooterBtn");
    const useCurrentLocationBtn = document.getElementById("useCurrentLocationBtn");
    const openGoogleMapsBtn = document.getElementById("openGoogleMapsBtn");
    const routeStartLabel = document.getElementById("routeStartLabel");
    const routeDestLabel = document.getElementById("routeDestLabel");
    const routeDistanceVal = document.getElementById("routeDistanceVal");
    const routeDurationVal = document.getElementById("routeDurationVal");
    const routeStatusBadge = document.getElementById("routeStatusBadge");
    const routeStatusText = document.getElementById("routeStatusText");
    const routeMapLoading = document.getElementById("routeMapLoading");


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
    const menuUserAvatar = document.getElementById("menuUserAvatar");
    const menuUnreadBadge = document.getElementById("menuUnreadBadge");
    const navNotificationsBtn = document.getElementById("navNotificationsBtn");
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
    
    /**
     * Parse multiple listing images from image_url or specifications
     */
    function getMachineryImages(booking) {
        const images = [];
        if (booking && booking.image_url) {
            const raw = String(booking.image_url).trim();
            if (raw.startsWith("[") && raw.endsWith("]")) {
                try {
                    const parsed = JSON.parse(raw);
                    if (Array.isArray(parsed)) images.push(...parsed);
                } catch (e) {}
            } else if (raw.includes(",") && !raw.startsWith("data:")) {
                images.push(...raw.split(",").map(s => s.trim()).filter(Boolean));
            } else {
                images.push(raw);
            }
        }
        if (booking && booking.specifications) {
            let specs = booking.specifications;
            if (typeof specs === "string") {
                try { specs = JSON.parse(specs); } catch (e) { specs = {}; }
            }
            if (specs && Array.isArray(specs.images)) {
                images.push(...specs.images);
            } else if (specs && Array.isArray(specs.photos)) {
                images.push(...specs.photos);
            }
        }
        return [...new Set(images.filter(Boolean))];
    }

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
    /**
     * Parse "YYYY-MM-DD" safely into local Date object
     */
    function parseYMD(dateStr) {
        if (!dateStr) return null;
        const parts = String(dateStr).split("T")[0].split("-");
        if (parts.length === 3) {
            const year = parseInt(parts[0], 10);
            const monthIndex = parseInt(parts[1], 10) - 1;
            const day = parseInt(parts[2], 10);
            return new Date(year, monthIndex, day);
        }
        return null;
    }

    /**
     * Calculate inclusive duration in days between two YMD strings
     */
    function calculateInclusiveDays(startStr, endStr) {
        const d1 = parseYMD(startStr);
        const d2 = parseYMD(endStr || startStr);
        if (!d1 || !d2) return 1;
        const diffMs = d2.getTime() - d1.getTime();
        const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24)) + 1;
        return Math.max(1, diffDays);
    }

    /**
     * Format booking date range with inclusive days duration
     */
    function formatDateRangeCard(startStr, endStr) {
        const startFormatted = formatDateDisplay(startStr);
        const endFormatted = formatDateDisplay(endStr || startStr);
        const days = calculateInclusiveDays(startStr, endStr);
        const daysLabel = days === 1 ? "1 day" : `${days} days`;
        if (!endStr || String(startStr).split("T")[0] === String(endStr).split("T")[0]) {
            return {
                rangeText: startFormatted,
                durationText: daysLabel,
                days
            };
        }
        return {
            rangeText: `${startFormatted} – ${endFormatted}`,
            durationText: daysLabel,
            days
        };
    }

    /**
     * Haversine formula for straight-line distance fallback
     */
    function calculateHaversineKm(lat1, lon1, lat2, lon2) {
        const R = 6371; // Earth's radius in km
        const dLat = (lat2 - lat1) * Math.PI / 180;
        const dLon = (lon2 - lon1) * Math.PI / 180;
        const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                  Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
                  Math.sin(dLon / 2) * Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return parseFloat((R * c).toFixed(1));
    }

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
        return `${day} ${month} ${year}, ${formattedHours}:${minutes} ${ampm}`;
    }

    /**
     * Initialize Farmer Profile in Top Navigation Bar
     */
    function initUserProfile() {
        if (!currentUser) return;
        const name = currentUser.name || "Farmer";
        if (navUserName) navUserName.textContent = name.split(" ")[0];
        if (navUserAvatar) navUserAvatar.textContent = name.charAt(0).toUpperCase();
        if (menuUserAvatar) menuUserAvatar.textContent = name.charAt(0).toUpperCase();
        if (menuUserFullName) menuUserFullName.textContent = name;
        if (menuUserEmail) menuUserEmail.textContent = currentUser.email || "";
        if (menuUserLocation) {
            const loc = currentUser.selected_location || currentUser.farm_location || "Sullia, Dakshina Kannada, Karnataka";
            menuUserLocation.textContent = loc;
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
            const unread = (data && typeof data.total_unread === "number") ? data.total_unread : 0;
            const notifDot = document.querySelector(".nav-notification-dot");
            if (unread > 0) {
                if (unreadMessagesBadge) {
                    unreadMessagesBadge.textContent = unread;
                    unreadMessagesBadge.style.display = "inline-flex";
                }
                if (menuUnreadBadge) {
                    menuUnreadBadge.textContent = unread;
                    menuUnreadBadge.style.display = "inline-flex";
                }
                if (notifDot) {
                    notifDot.style.display = "block";
                    notifDot.classList.add("pulse-active");
                }
            } else {
                if (unreadMessagesBadge) unreadMessagesBadge.style.display = "none";
                if (menuUnreadBadge) menuUnreadBadge.style.display = "none";
                if (notifDot) {
                    notifDot.style.display = "none";
                    notifDot.classList.remove("pulse-active");
                }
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
        const completed = allBookings.filter(b => b.status === "completed").length;

        if (countAll) countAll.textContent = total;
        if (countPending) countPending.textContent = pending;
        if (countAccepted) countAccepted.textContent = accepted;
        if (countRejected) countRejected.textContent = rejected;
        if (countCancelled) countCancelled.textContent = cancelled;
        if (countCompleted) countCompleted.textContent = completed;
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
        card.className = `booking-card card-${booking.status || "pending"}`.trim();
        card.id = `booking-card-${booking.id}`;
        card.style.animationDelay = `${cardIndex * 0.05}s`;

        const { icon: catIcon, label: catLabel } = getMachineryCategory(booking.machinery_type);
        const formattedDate = formatDateDisplay(booking.booking_date);
        const dateRangeInfo = formatDateRangeCard(booking.booking_date, booking.booking_end_date);
        const startTime12 = formatTime12Hour(booking.start_time);
        const endTime12 = formatTime12Hour(booking.end_time);
        const timeDisplay = `${startTime12} – ${endTime12}`;
        const rateUnit = booking.rental_unit || booking.price_unit || "day";
        const opSelected = booking.operator_selected === true;
        const opAmountNum = Number(booking.operator_amount ?? 0);
        const deliveryMethod = booking.delivery_method === "delivery" ? "delivery" : "self_pickup";
        const deliveryMethodLabel = deliveryMethod === "delivery" ? "Owner Delivery" : "Self-Pickup";
        const deliveryChargeNum = Number(booking.delivery_charge_snapshot ?? 0);
        const totalAmountNum = Number(booking.total_amount ?? booking.estimated_total ?? 0);
        const machineryAmountNum = Number(
            booking.machinery_amount != null
                ? booking.machinery_amount
                : Math.max(0, totalAmountNum - opAmountNum - deliveryChargeNum)
        );
        const opRateSnapText = opSelected && booking.operator_price_snapshot != null
            ? `${formatRupees(booking.operator_price_snapshot)}/${booking.operator_price_unit_snapshot || booking.operator_price_unit || "day"}`
            : "";
        const rentalEstimate = formatRupees(totalAmountNum);
        const machineryAmountStr = formatRupees(machineryAmountNum);
        const operatorChargeStr = formatRupees(opAmountNum);
        const deliveryChargeStr = formatRupees(deliveryChargeNum);

        // Internationalized labels and notices
        const i18n = window.AgriMachI18n;
        const acceptedBadgeLabel = i18n ? i18n.t("status.accepted", "Accepted") : "Accepted";
        const pendingBadgeLabel = i18n ? i18n.t("status.pending", "Pending") : "Pending";
        const rejectedBadgeLabel = i18n ? i18n.t("status.rejected", "Rejected") : "Rejected";
        const cancelledBadgeLabel = i18n ? i18n.t("status.cancelled", "Cancelled") : "Cancelled";
        const completedBadgeLabel = i18n ? i18n.t("status.completed", "Completed") : "Completed";

        const noticeAcceptedText = i18n ? i18n.t("myBookings.noticeAccepted", "Booking successfully accepted. You can contact the owner directly for further details.") : "Booking successfully accepted. You can contact the owner directly for further details.";
        const noticePendingText = i18n ? i18n.t("myBookings.noticePending", "Your booking request is awaiting owner approval.") : "Your booking request is awaiting owner approval.";
        const noticeRejectedText = i18n ? i18n.t("myBookings.noticeRejected", "This booking request was declined by the owner.") : "This booking request was declined by the owner.";
        const noticeCancelledText = i18n ? i18n.t("myBookings.noticeCancelled", "This booking was cancelled.") : "This booking was cancelled.";
        const noticeCompletedText = i18n ? i18n.t("myBookings.noticeCompleted", "This booking was completed successfully.") : "This booking was completed successfully.";

        const images = getMachineryImages(booking);
        const mainImage = images[0] || booking.image_url || null;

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
        } else if (booking.status === "completed") {
            statusBadgeHtml = `
                <span class="card-status-badge status-completed">
                    <svg viewBox="0 0 24 24"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"></path></svg>
                    ${completedBadgeLabel}
                </span>
            `;
            statusNoticeHtml = `
                <div class="card-status-notice notice-completed">
                    <svg viewBox="0 0 24 24"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
                    <span>${noticeCompletedText}</span>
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

        // Privacy Guard: Always show Owner Contact row; reveal real phone ONLY if authorized by backend after acceptance
        const isAccepted = String(booking.status || "").toLowerCase() === "accepted";
        const contactEntry = isAccepted ? authorizedOwnerContacts.get(String(booking.id)) : null;
        const showChatButton = isAccepted && !(contactEntry && contactEntry.authorized === false);
        const phonePillContent = isAccepted
            ? renderAcceptedPhoneOrNoticeHtml(booking, contactEntry, true)
            : `<span class="owner-contact-link">Contact details available after booking acceptance</span>`;

        const ownerContactHtml = `
            <div class="card-detail-item card-detail-contact">
                <div class="detail-label">
                    <svg class="detail-icon" viewBox="0 0 24 24"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>
                    <span>${ownerContactLabel}</span>
                </div>
                <div class="detail-value detail-value-contact">
                    <div class="owner-contact-row">
                        <div class="owner-contact-pill">
                            ${phonePillContent}
                        </div>
                        ${showChatButton ? `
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
                        ` : ""}
                    </div>
                </div>
            </div>
        `;

        // Action Buttons Row (Unified Cancellation 2-Hour Window for Pending and Accepted)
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

            actionsRowHtml = `
                <div class="card-actions-row">
                    <div class="card-main-actions">
                        ${booking.status === "accepted" ? `
                            <button type="button" class="btn-message-owner" data-chat-machinery="${booking.machinery_id}">
                                <svg viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
                                <span>${chatBtnText}</span>
                            </button>
                        ` : ""}
                        <button type="button" class="btn-view-details" data-details-id="${booking.id}" title="View listing details">
                            <svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>
                            <span>${viewDetailsText}</span>
                        </button>
                    </div>
                    <div class="card-cancel-row ${isAllowed ? 'is-active-window' : 'is-expired-window'}">
                        <div class="card-cancel-info">
                            <p class="cancellation-countdown ${!isAllowed ? 'is-expired text-muted' : ''}"
                               data-booking-id="${booking.id}"
                               data-deadline="${deadlineMs}"
                               data-allowed="${isAllowed}">
                                ${isAllowed ? `⏱ ${formatRemaining(remaining)} remaining to cancel` : expiredNoticeText}
                            </p>
                            ${deadlineFormatted ? `
                                <div class="cancellation-deadline-badge" title="Exact Cancellation Deadline">
                                    <svg viewBox="0 0 24 24" width="12" height="12" stroke="currentColor" fill="none" stroke-width="2.2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
                                    <span>${deadlineLabel}: <strong>${deadlineFormatted}</strong></span>
                                </div>
                            ` : ""}
                        </div>
                        <button type="button" class="cancel-booking-btn"
                                data-cancel-id="${booking.id}"
                                ${!isAllowed ? "disabled" : ""}
                                title="${!isAllowed ? 'Cancellation time expired' : 'Cancel this booking request'}">
                            ${cancelRequestText}
                        </button>
                    </div>
                </div>
            `;
        } else {
            // Rejected or Cancelled or Completed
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
                ${mainImage ? `
                    <img src="${mainImage}" alt="${booking.machinery_name || catLabel}" class="card-machine-banner-img" loading="lazy">
                ` : `
                    <div class="card-machine-banner-placeholder" aria-hidden="true">${catIcon}</div>
                `}
            </div>
            ${images.length > 1 ? `
                <div class="card-thumbs-strip" aria-label="Machinery photo thumbnails">
                    ${images.slice(0, 4).map((img, idx) => `
                        <button type="button" class="card-thumb-btn ${idx === 0 ? "active" : ""}" data-thumb-src="${img}" title="Photo ${idx + 1}" aria-label="View photo ${idx + 1}">
                            <img src="${img}" alt="Thumbnail ${idx + 1}" class="card-thumb-img" loading="lazy">
                        </button>
                    `).join("")}
                </div>
            ` : ""}

            <div class="card-machine-header">
                <h2 class="card-machine-title">${booking.machinery_name || "Machinery"} • ${catLabel}</h2>
                <p class="card-machine-brand-model">${[booking.brand || booking.brand_snapshot, booking.model || booking.model_snapshot].filter(Boolean).join(" · ") || catLabel} · Qty: ${Math.max(1, Number(booking.quantity || 1))} unit${Number(booking.quantity || 1) === 1 ? "" : "s"}</p>
                <div class="card-category-tag">
                    <span class="cat-tag-icon">🚜</span>
                    <span>${catLabel}</span>
                </div>
                <div class="card-pickup-location">
                    <div class="pickup-header-row">
                        <div class="pickup-label">
                            <svg viewBox="0 0 24 24"><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"></path><circle cx="12" cy="10" r="2.5"></circle></svg>
                            <span>${pickupLocationLabel}</span>
                        </div>
                        <button type="button" class="btn-pickup-route" data-route-booking-id="${booking.id}" title="View Pickup Location & Route" aria-label="View Pickup Location & Route">
                            <svg viewBox="0 0 24 24" class="route-btn-icon"><polygon points="3 11 22 2 13 21 11 13 3 11"></polygon></svg>
                            <span>Route Map</span>
                            <span class="route-pulse-beacon" aria-hidden="true"></span>
                        </button>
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
                    <div class="detail-value">${dateRangeInfo.rangeText} <span class="card-duration-chip">(${dateRangeInfo.durationText})</span></div>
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
                        <svg class="detail-icon" viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><polyline points="16 11 18 13 22 9"></polyline></svg>
                        <span>Operator Selected</span>
                    </div>
                    <div class="detail-value">${opSelected ? `Yes${opRateSnapText ? ` (${opRateSnapText})` : ""}` : "No"}</div>
                </div>
                ${opSelected ? `
                <div class="card-detail-item">
                    <div class="detail-label">
                        <svg class="detail-icon" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2"></rect><path d="M16 2v4M8 2v4M3 10h18"></path></svg>
                        <span>Operator Schedule</span>
                    </div>
                    <div class="detail-value">${(() => {
                        const dates = booking.operator_schedule_snapshot?.dates || [];
                        if (!dates.length) return timeDisplay;
                        const allFull = dates.every(d => String(d.working_hours?.start_time || "").slice(0, 5) === "00:00" && String(d.working_hours?.end_time || "").slice(0, 5) === "23:59");
                        if (allFull) return dates.length === 1 ? `${dates[0].date} (Full Day)` : `${dates.length} available dates`;
                        return dates.length === 1 ? `${dates[0].date} (${String(dates[0].working_hours?.start_time || booking.start_time || "").slice(0, 5)}–${String(dates[0].working_hours?.end_time || booking.end_time || "").slice(0, 5)})` : `${dates.length} scheduled days`;
                    })()}</div>
                </div>` : ""}

                <div class="card-detail-item">
                    <div class="detail-label">
                        <span class="detail-rupee-icon" aria-hidden="true">&#8377;</span>
                        <span>Quantity &amp; Rate Snapshot</span>
                    </div>
                    <div class="detail-value">${Math.max(1, Number(booking.quantity || 1))} unit${Number(booking.quantity || 1) === 1 ? "" : "s"} @ ${formatRupees(booking.unit_price_snapshot ?? booking.rental_rate ?? booking.price ?? 0)}/${rateUnit}</div>
                </div>

                <div class="card-detail-item">
                    <div class="detail-label">
                        <span class="detail-rupee-icon" aria-hidden="true">&#8377;</span>
                        <span>Machinery Rental Amount</span>
                    </div>
                    <div class="detail-value">${machineryAmountStr} (${rateUnitDisplay})</div>
                </div>

                <div class="card-detail-item">
                    <div class="detail-label">
                        <span class="detail-rupee-icon" aria-hidden="true">&#8377;</span>
                        <span>Operator Charge</span>
                    </div>
                    <div class="detail-value">${operatorChargeStr}</div>
                </div>

                <div class="card-detail-item">
                    <div class="detail-label">
                        <svg class="detail-icon" viewBox="0 0 24 24"><rect x="1" y="3" width="15" height="13" rx="2"></rect><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"></polygon><circle cx="5.5" cy="18.5" r="2.5"></circle><circle cx="18.5" cy="18.5" r="2.5"></circle></svg>
                        <span>Delivery &amp; Pickup</span>
                    </div>
                    <div class="detail-value">${deliveryMethodLabel} (${deliveryChargeStr})</div>
                </div>

                <div class="card-detail-item">
                    <div class="detail-label">
                        <span class="detail-rupee-icon" aria-hidden="true">&#8377;</span>
                        <span>${booking.status === "completed" ? "Total Paid" : "Total Payable"} (${rentalEstimateLabel})</span>
                    </div>
                    <div class="detail-value"><strong>${rentalEstimate}</strong></div>
                </div>
            </div>

            ${statusNoticeHtml}
            ${actionsRowHtml}
        `;

        // Thumbnail click switcher
        const thumbBtns = card.querySelectorAll(".card-thumb-btn");
        const bannerImg = card.querySelector(".card-machine-banner-img");
        thumbBtns.forEach(btn => {
            btn.addEventListener("click", (e) => {
                e.stopPropagation();
                thumbBtns.forEach(b => b.classList.remove("active"));
                btn.classList.add("active");
                if (bannerImg && btn.dataset.thumbSrc) {
                    bannerImg.src = btn.dataset.thumbSrc;
                }
            });
        });

        // Image fallback handler
        const imgEl = card.querySelector(".card-machine-banner-img");
        if (imgEl) {
            imgEl.addEventListener("error", () => {
                const wrap = imgEl.parentElement;
                if (wrap) {
                    wrap.innerHTML = `<div class="card-machine-banner-placeholder" aria-hidden="true">${catIcon}</div>`;
                }
            }, { once: true });
        }

        // Copy contact button handler + live backend authorization check when accepted
        bindCopyPhoneButton(card);
        if (isAccepted && (!contactEntry || !contactEntry.authorized)) {
            void fetchAuthorizedOwnerContact(booking.id).then(resolved => {
                const pill = card.querySelector(".card-detail-contact .owner-contact-pill");
                if (pill) {
                    pill.innerHTML = renderAcceptedPhoneOrNoticeHtml(booking, resolved, true);
                    bindCopyPhoneButton(card);
                }
                if (resolved && resolved.authorized === false) {
                    card.querySelector(".btn-card-chat")?.remove();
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
        // Pickup Route Button handler -> Opens Interactive Leaflet Map Modal
        const routeBtn = card.querySelector(`[data-route-booking-id="${booking.id}"]`);
        if (routeBtn) {
            routeBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                openPickupRouteModal(booking);
            });
        }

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
        activeDetailsBookingId = booking.id;

        const { icon: catIcon, label: catLabel } = getMachineryCategory(booking.machinery_type);
        const formattedDate = formatDateDisplay(booking.booking_date);
        const dateRangeInfo = formatDateRangeCard(booking.booking_date, booking.booking_end_date);
        const startTime12 = formatTime12Hour(booking.start_time);
        const endTime12 = formatTime12Hour(booking.end_time);
        const rentalEstimate = formatRupees(booking.total_amount ?? booking.estimated_total);
        const modalOpSelected = booking.operator_selected === true;
        const modalOpAmountNum = Number(booking.operator_amount ?? 0);
        const modalDeliveryMethod = booking.delivery_method === "delivery" ? "delivery" : "self_pickup";
        const modalDeliveryChargeNum = Number(booking.delivery_charge_snapshot ?? 0);
        const modalTotalNum = Number(booking.total_amount ?? booking.estimated_total ?? 0);
        const modalMachineryAmountNum = Number(
            booking.machinery_amount != null
                ? booking.machinery_amount
                : Math.max(0, modalTotalNum - modalOpAmountNum - modalDeliveryChargeNum)
        );
        const modalOpRateLabel = modalOpSelected && booking.operator_price_snapshot != null
            ? ` (${formatRupees(booking.operator_price_snapshot)}/${booking.operator_price_unit_snapshot || booking.operator_price_unit || "day"})`
            : "";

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

        // Privacy: Show owner phone ONLY after backend confirms accepted booking
        const isAcceptedBooking = String(booking.status || "").toLowerCase() === "accepted";
        const modalContactEntry = isAcceptedBooking ? authorizedOwnerContacts.get(String(booking.id)) : null;
        const phoneDisplay = isAcceptedBooking
            ? (modalContactEntry?.authorized && modalContactEntry.owner_phone
                ? `<a href="tel:${String(modalContactEntry.owner_phone).replace(/[^\d+]/g, "")}" style="color:#059669;font-weight:700;">${escapeHtmlText(modalContactEntry.owner_phone)}</a>`
                : modalContactEntry?.authorized
                    ? `<em style="color:#64748b;font-size:0.85rem;">Phone number not registered by owner</em>`
                    : modalContactEntry && modalContactEntry.authorized === false
                        ? `<em style="color:#64748b;font-size:0.85rem;">Contact details available after booking acceptance</em>`
                        : `<em style="color:#64748b;font-size:0.85rem;">Verifying owner contact...</em>`)
            : `<em style="color:#64748b;font-size:0.85rem;">Contact details available after booking acceptance</em>`;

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
            ${(() => {
                const modalImages = getMachineryImages(booking);
                const modalMainImg = modalImages[0] || booking.image_url || null;
                return `
                    <div style="display:flex;gap:18px;align-items:flex-start;margin-bottom:14px;flex-wrap:wrap;">
                        <div style="width:180px;height:120px;border-radius:14px;overflow:hidden;background:radial-gradient(circle at 50% 45%, #0d422d 0%, #06281b 70%, #03170f 100%);border:1px solid rgba(5,150,105,0.3);flex-shrink:0;display:flex;align-items:center;justify-content:center;box-shadow:inset 0 2px 10px rgba(0,0,0,0.4);">
                            ${modalMainImg ? `
                                <img id="modalMainImage" src="${modalMainImg}" alt="${booking.machinery_name || catLabel}" style="width:100%;height:100%;object-fit:contain;padding:6px;transition:all 0.3s ease;">
                            ` : `
                                <div style="width:100%;height:100%;display:grid;place-items:center;font-size:2.4rem;">${catIcon}</div>
                            `}
                        </div>
                        <div style="flex:1;min-width:200px;">
                            <span class="card-category-pill">${catLabel}</span>
                            <h3 style="margin:6px 0 4px;font-size:1.4rem;color:#0f172a;font-weight:800;">${booking.machinery_name || "Machinery"}</h3>
                            <p style="margin:0 0 10px;color:#64748b;font-size:0.9rem;">${bIdLabel}: <strong>#BK${booking.id}</strong></p>
                            ${modalImages.length > 1 ? `
                                <div class="card-thumbs-strip" style="margin-top:4px;">
                                    ${modalImages.map((img, idx) => `
                                        <button type="button" class="card-thumb-btn ${idx === 0 ? "active" : ""}" data-modal-thumb="${img}" title="Photo ${idx + 1}" style="width:48px;height:36px;">
                                            <img src="${img}" alt="Thumb ${idx + 1}" class="card-thumb-img">
                                        </button>
                                    `).join("")}
                                </div>
                            ` : ""}
                        </div>
                    </div>
                `;
            })()}

            <!-- Booking Status Timeline -->
            <div class="booking-status-timeline">
                <div class="timeline-step is-completed">
                    <div class="timeline-dot">✓</div>
                    <span class="timeline-label">Requested</span>
                </div>
                <div class="timeline-line ${booking.status !== 'pending' ? 'is-completed' : ''}"></div>
                <div class="timeline-step ${booking.status === 'accepted' || booking.status === 'completed' ? 'is-completed' : (booking.status === 'rejected' ? 'is-rejected' : (booking.status === 'cancelled' ? 'is-cancelled' : 'is-current'))}">
                    <div class="timeline-dot">${booking.status === 'rejected' || booking.status === 'cancelled' ? '✕' : (booking.status === 'pending' ? '2' : '✓')}</div>
                    <span class="timeline-label">${booking.status === 'rejected' ? 'Declined' : (booking.status === 'cancelled' ? 'Cancelled' : (booking.status === 'pending' ? 'Pending' : 'Accepted'))}</span>
                </div>
                <div class="timeline-line ${booking.status === 'completed' ? 'is-completed' : ''}"></div>
                <div class="timeline-step ${booking.status === 'completed' ? 'is-completed' : ''}">
                    <div class="timeline-dot">${booking.status === 'completed' ? '✓' : '3'}</div>
                    <span class="timeline-label">Completed</span>
                </div>
            </div>

            <div class="details-specs-grid">
                <div class="details-spec-item">
                    <strong>${statusLabel}</strong>
                    <span style="text-transform:capitalize;">${statusVal}</span>
                </div>
                <div class="details-spec-item">
                    <strong>${bDateLabel}</strong>
                    <span>${dateRangeInfo.rangeText}</span>
                </div>
                <div class="details-spec-item">
                    <strong>Duration</strong>
                    <span>${dateRangeInfo.durationText} (${calculateInclusiveDays(booking.booking_date, booking.booking_end_date)} days)</span>
                </div>
                <div class="details-spec-item">
                    <strong>${timeLabel}</strong>
                    <span>${startTime12} – ${endTime12}</span>
                </div>
                <div class="details-spec-item">
                    <strong>Machinery Rate</strong>
                    <span>${formatRupees(booking.rental_rate || booking.price)} (${booking.rental_unit || booking.price_unit || "day"}-rate)</span>
                </div>
                <div class="details-spec-item">
                    <strong>Operator Selected</strong>
                    <span>${modalOpSelected ? `Yes${modalOpRateLabel}` : "No"}</span>
                </div>
                ${modalOpSelected ? `
                <div class="details-spec-item">
                    <strong>Operator Schedule</strong>
                    <span>${(() => {
                        const dates = booking.operator_schedule_snapshot?.dates || [];
                        if (!dates.length) return `${String(booking.start_time || "").slice(0, 5)}–${String(booking.end_time || "").slice(0, 5)}`;
                        const allFull = dates.every(d => String(d.working_hours?.start_time || "").slice(0, 5) === "00:00" && String(d.working_hours?.end_time || "").slice(0, 5) === "23:59");
                        if (allFull) return dates.length === 1 ? `${dates[0].date} (Full Day)` : `${dates.length} available dates`;
                        return dates.length === 1 ? `${booking.operator_schedule_snapshot.dates[0].date} (${String(booking.operator_schedule_snapshot.dates[0].working_hours?.start_time || booking.start_time || "").slice(0, 5)}–${String(booking.operator_schedule_snapshot.dates[0].working_hours?.end_time || booking.end_time || "").slice(0, 5)})` : `${dates.length} scheduled days`;
                    })()}</span>
                </div>` : ""}
                <div class="details-spec-item">
                    <strong>Machinery Rental Amount</strong>
                    <span>${formatRupees(modalMachineryAmountNum)}</span>
                </div>
                <div class="details-spec-item">
                    <strong>Operator Charge</strong>
                    <span>${formatRupees(modalOpAmountNum)}</span>
                </div>
                <div class="details-spec-item">
                    <strong>Delivery Method</strong>
                    <span>${modalDeliveryMethod === "delivery" ? "Owner Delivery" : "Self-Pickup"}</span>
                </div>
                <div class="details-spec-item">
                    <strong>Delivery Charge</strong>
                    <span>${formatRupees(modalDeliveryChargeNum)}</span>
                </div>
                <div class="details-spec-item">
                    <strong>${modalDeliveryMethod === "delivery" ? "Delivery Address" : "Owner Pickup Location"}</strong>
                    <span>${modalDeliveryMethod === "delivery" ? (booking.delivery_address || "Recorded on request") : (booking.pickup_location || booking.location || "Recorded with owner")}</span>
                </div>
                <div class="details-spec-item">
                    <strong>${booking.status === "completed" ? "Total Paid Amount" : "Total Payable Amount"} (${rentalLabel})</strong>
                    <span>${rentalEstimate}</span>
                </div>
                <div class="details-spec-item">
                    <strong>${ownerLabel}</strong>
                    <span>${booking.owner_name || "Machinery Owner"}</span>
                </div>
                <div class="details-spec-item">
                    <strong>${contactLabel}</strong>
                    <span id="modalOwnerContactVal">${phoneDisplay}</span>
                </div>
                <div class="details-spec-item" style="grid-column: 1 / -1;">
                    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
                        <div>
                            <strong>${pickupLabel}</strong>
                            <div>📍 ${booking.location || "Recorded with owner"}</div>
                        </div>
                        <button type="button" class="btn-pickup-route" id="modalRouteBtn" title="View Pickup Location & Route">
                            <svg viewBox="0 0 24 24" class="route-btn-icon"><polygon points="3 11 22 2 13 21 11 13 3 11"></polygon></svg>
                            <span>View Route Map</span>
                            <span class="route-pulse-beacon" aria-hidden="true"></span>
                        </button>
                    </div>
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

        // Modal thumbnail click switcher
        const modalThumbBtns = detailsModalContent.querySelectorAll("[data-modal-thumb]");
        const modalMainImgEl = detailsModalContent.querySelector("#modalMainImage");
        modalThumbBtns.forEach(btn => {
            btn.addEventListener("click", () => {
                modalThumbBtns.forEach(b => b.classList.remove("active"));
                btn.classList.add("active");
                if (modalMainImgEl && btn.dataset.modalThumb) {
                    modalMainImgEl.src = btn.dataset.modalThumb;
                }
            });
        });

        detailsModalContent.querySelector("#modalRouteBtn")?.addEventListener("click", () => {
            detailsModal.close();
            openPickupRouteModal(booking);
        });

        detailsModalContent.querySelector("#modalCloseBtn")?.addEventListener("click", () => {
            detailsModal.close();
        });

        detailsModalContent.querySelector("#modalMessageOwnerBtn")?.addEventListener("click", () => {
            detailsModal.close();
            openFarmerConversation(booking);
        });

        if (isAcceptedBooking) {
            void fetchAuthorizedOwnerContact(booking.id).then(resolved => {
                if (activeDetailsBookingId !== booking.id) return;
                const valEl = detailsModalContent.querySelector("#modalOwnerContactVal");
                if (!valEl) return;
                if (resolved?.authorized && resolved.owner_phone) {
                    const safePhone = escapeHtmlText(resolved.owner_phone);
                    const telHref = String(resolved.owner_phone).replace(/[^\d+]/g, "");
                    valEl.innerHTML = `<a href="tel:${telHref}" style="color:#059669;font-weight:700;">${safePhone}</a>`;
                } else if (resolved?.authorized) {
                    valEl.innerHTML = `<em style="color:#64748b;font-size:0.85rem;">Phone number not registered by owner</em>`;
                } else {
                    valEl.innerHTML = `<em style="color:#64748b;font-size:0.85rem;">Contact details available after booking acceptance</em>`;
                }
            });
        }

        if (typeof detailsModal.showModal === "function") {
            detailsModal.showModal();
        } else {
            detailsModal.setAttribute("open", "");
        }
    }

    /**
     * Open Farmer-Owner Messenger on the full messages.html page
     */
    
    // Leaflet Routing & Map State
    let pickupMap = null;
    let currentRouteLayer = null;
    let currentRouteDecoLayer = null;
    let currentFarmerMarker = null;
    let currentPickupMarker = null;
    let activeModalBooking = null;
    let userCustomGPS = null;

    /**
     * Open interactive pickup route modal and compute real single road route via OSRM
     */
    async function openPickupRouteModal(booking) {
        if (!routeModal) return;
        activeModalBooking = booking;

        // 1. Resolve Farmer Starting Coordinates
        let startLat = 12.5615;
        let startLng = 75.3872;
        let startName = "Your Confirmed Location";

        if (userCustomGPS) {
            startLat = userCustomGPS.lat;
            startLng = userCustomGPS.lng;
            startName = userCustomGPS.name || "Current GPS Location";
        } else if (currentUser) {
            const rawLat = parseFloat(currentUser.selected_latitude ?? currentUser.farm_latitude);
            const rawLng = parseFloat(currentUser.selected_longitude ?? currentUser.farm_longitude);
            if (!isNaN(rawLat) && !isNaN(rawLng)) {
                startLat = rawLat;
                startLng = rawLng;
            }
            startName = currentUser.selected_location || currentUser.farm_location || "Confirmed Farm Location";
        }

        // 2. Resolve Machinery Destination Coordinates
        let destLat = parseFloat(booking.pickup_latitude ?? booking.latitude);
        let destLng = parseFloat(booking.pickup_longitude ?? booking.longitude);
        const destName = booking.pickup_location || booking.location || (booking.machinery_name ? `${booking.machinery_name} Location` : "Machinery Pickup");

        if (isNaN(destLat) || isNaN(destLng)) {
            // Default offset near Sullia if not geocoded
            destLat = 12.5682;
            destLng = 75.3951;
        }

        // 3. Update summary text
        if (routeStartLabel) routeStartLabel.textContent = startName.split(",")[0] || "Your Location";
        if (routeDestLabel) routeDestLabel.textContent = (booking.machinery_name || "Equipment").slice(0, 18);
        if (routeDistanceVal) routeDistanceVal.textContent = "-- km";
        if (routeDurationVal) routeDurationVal.textContent = "-- mins";
        if (routeStatusText) routeStatusText.textContent = "Calculating Optimal Road Route...";
        if (routeStatusBadge) {
            routeStatusBadge.style.background = "#dcfce7";
            routeStatusBadge.style.color = "#065f46";
        }

        // 4. Update External Google Maps Link
        if (openGoogleMapsBtn) {
            openGoogleMapsBtn.href = `https://www.google.com/maps/dir/?api=1&origin=${startLat},${startLng}&destination=${destLat},${destLng}&travelmode=driving`;
        }

        // 5. Open Dialog
        if (typeof routeModal.showModal === "function") {
            routeModal.showModal();
        } else {
            routeModal.setAttribute("open", "");
        }

        // 6. Initialize / Render Leaflet Map
        if (typeof window.L === "undefined") {
            if (routeStatusText) routeStatusText.textContent = "Map library loading...";
            return;
        }

        if (!pickupMap) {
            pickupMap = L.map("pickupRouteMap", {
                zoomControl: true,
                attributionControl: true
            }).setView([destLat, destLng], 13);

            L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
                maxZoom: 19,
                attribution: '&copy; <a href="https://openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>'
            }).addTo(pickupMap);
        }

        // Clear previous layers
        if (currentRouteLayer) {
            pickupMap.removeLayer(currentRouteLayer);
            currentRouteLayer = null;
        }
        if (currentRouteDecoLayer) {
            pickupMap.removeLayer(currentRouteDecoLayer);
            currentRouteDecoLayer = null;
        }
        if (currentFarmerMarker) {
            pickupMap.removeLayer(currentFarmerMarker);
            currentFarmerMarker = null;
        }
        if (currentPickupMarker) {
            pickupMap.removeLayer(currentPickupMarker);
            currentPickupMarker = null;
        }

        // Custom Farmer Marker
        const farmerIcon = L.divIcon({
            className: "farmer-pin-marker",
            html: `<div class="farmer-marker-inner" title="${startName}">🏡</div>`,
            iconSize: [28, 28],
            iconAnchor: [14, 14]
        });
        currentFarmerMarker = L.marker([startLat, startLng], { icon: farmerIcon })
            .addTo(pickupMap)
            .bindPopup(`<strong>Your Starting Location</strong><br>${startName}`);

        // Custom Machinery Pickup Marker
        const { icon: catIcon } = getMachineryCategory(booking.machinery_type);
        const pickupIcon = L.divIcon({
            className: "pickup-pin-marker",
            html: `<div class="pickup-marker-inner" title="${destName}">${catIcon || "🚜"}</div>`,
            iconSize: [34, 34],
            iconAnchor: [17, 17]
        });
        currentPickupMarker = L.marker([destLat, destLng], { icon: pickupIcon })
            .addTo(pickupMap)
            .bindPopup(`<strong>${booking.machinery_name || "Machinery"}</strong><br>${destName}`);

        // Ensure Leaflet resizes properly inside modal
        setTimeout(() => {
            if (pickupMap) pickupMap.invalidateSize();
        }, 150);

        // 7. Fetch Single Recommended Route via OSRM
        if (routeMapLoading) routeMapLoading.style.display = "flex";

        try {
            const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${startLng},${startLat};${destLng},${destLat}?overview=full&geometries=geojson`;
            const response = await fetch(osrmUrl);
            if (!response.ok) throw new Error("Routing service returned status " + response.status);
            const data = await response.json();

            if (!data.routes || !data.routes.length) {
                throw new Error("No road route available between coordinates");
            }

            const route = data.routes[0];
            const roadDistKm = (route.distance / 1000).toFixed(1);
            const roadDurMins = Math.max(1, Math.round(route.duration / 60));

            // Update stats
            if (routeDistanceVal) routeDistanceVal.textContent = `${roadDistKm} km`;
            if (routeDurationVal) routeDurationVal.textContent = `${roadDurMins} mins`;
            if (routeStatusText) routeStatusText.textContent = "Optimal Road Route";

            // Leaflet LatLngs
            const routeLatLngs = route.geometry.coordinates.map(pt => [pt[1], pt[0]]);

            // Draw single emerald road route
            currentRouteLayer = L.polyline(routeLatLngs, {
                color: "#059669",
                weight: 6,
                opacity: 0.92,
                lineCap: "round",
                lineJoin: "round"
            }).addTo(pickupMap);

            currentRouteDecoLayer = L.polyline(routeLatLngs, {
                color: "#6ee7b7",
                weight: 2,
                opacity: 0.85,
                dashArray: "6, 10",
                lineCap: "round",
                lineJoin: "round"
            }).addTo(pickupMap);

            // Fit bounds to road route
            pickupMap.fitBounds(currentRouteLayer.getBounds(), { padding: [50, 50] });

        } catch (routeErr) {
            console.warn("OSRM routing unavailable, using direct fallback:", routeErr.message);
            const directDistKm = calculateHaversineKm(startLat, startLng, destLat, destLng);
            const estDriveMins = Math.max(1, Math.round(directDistKm * 2.2));

            if (routeDistanceVal) routeDistanceVal.textContent = `~${directDistKm} km (Direct)`;
            if (routeDurationVal) routeDurationVal.textContent = `~${estDriveMins} mins`;
            if (routeStatusText) routeStatusText.textContent = "Direct path (Road router offline)";
            if (routeStatusBadge) {
                routeStatusBadge.style.background = "#fef3c7";
                routeStatusBadge.style.color = "#92400e";
            }

            const fallbackBounds = L.latLngBounds([[startLat, startLng], [destLat, destLng]]);
            pickupMap.fitBounds(fallbackBounds, { padding: [60, 60] });
        } finally {
            if (routeMapLoading) routeMapLoading.style.display = "none";
            currentPickupMarker.openPopup();
        }
    }

    function closePickupRouteModal() {
        if (!routeModal) return;
        activeModalBooking = null;
        if (typeof routeModal.close === "function") {
            routeModal.close();
        } else {
            routeModal.removeAttribute("open");
        }
    }

    function handleUseCurrentGPS() {
        if (!navigator.geolocation) {
            showToast("Geolocation is not supported by your browser.");
            return;
        }

        if (useCurrentLocationBtn) {
            useCurrentLocationBtn.disabled = true;
            useCurrentLocationBtn.innerHTML = `
                <div class="route-spinner" style="width:14px;height:14px;border-width:2px;"></div>
                <span>Detecting GPS...</span>
            `;
        }

        navigator.geolocation.getCurrentPosition(
            (pos) => {
                userCustomGPS = {
                    lat: pos.coords.latitude,
                    lng: pos.coords.longitude,
                    name: "Current GPS Location"
                };

                if (useCurrentLocationBtn) {
                    useCurrentLocationBtn.disabled = false;
                    useCurrentLocationBtn.innerHTML = `
                        <svg viewBox="0 0 24 24" style="width:16px;height:16px;stroke:#059669;fill:none;stroke-width:2.2;"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v4M12 18v4M2 12h4M18 12h4"></path></svg>
                        <span>GPS Active ✓</span>
                    `;
                }

                showToast("GPS location confirmed. Recalculating route...");
                if (activeModalBooking) {
                    openPickupRouteModal(activeModalBooking);
                }
            },
            (err) => {
                console.warn("GPS error:", err.message);
                if (useCurrentLocationBtn) {
                    useCurrentLocationBtn.disabled = false;
                    useCurrentLocationBtn.innerHTML = `
                        <svg viewBox="0 0 24 24" style="width:16px;height:16px;stroke:#059669;fill:none;stroke-width:2.2;"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v4M12 18v4M2 12h4M18 12h4"></path></svg>
                        <span>Use My Current GPS</span>
                    `;
                }
                showToast("GPS permission denied or unavailable. Using saved location.", 3500);
            },
            { timeout: 10000, enableHighAccuracy: true }
        );
    }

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

            authorizedOwnerContacts.delete(String(idToCancel));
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

            const cacheWrap = bookingList?.parentElement;
            let result;
            if (typeof AgriMachApi.requestCached === "function") {
                const res = await AgriMachApi.requestCached("/bookings/farmer", {
                    headers: farmerHeaders(),
                    cacheKey: "/bookings/farmer"
                });
                result = res.data;
                if (res.fromCache) {
                    window.AgriMachNetwork?.showStaleBadge?.(cacheWrap, res.cachedAt, loadFarmerBookings);
                } else {
                    window.AgriMachNetwork?.clearStaleBadge?.(cacheWrap);
                }
            } else {
                result = await AgriMachApi.request("/bookings/farmer", {
                    headers: farmerHeaders()
                });
            }

            allBookings = Array.isArray(result) ? result : [];
            pruneAuthorizedOwnerContacts(allBookings);
            toggleSkeletons(false);
            showMessage("");

            updateTabCounts();
            applyCurrentFilters();
            if (detailsModal?.open && activeDetailsBookingId != null) {
                const refreshed = allBookings.find(b => String(b.id) === String(activeDetailsBookingId));
                if (refreshed) {
                    openBookingDetailsModal(refreshed);
                }
            }
        } catch (error) {
            console.error("Farmer bookings fetch failed:", error);
            toggleSkeletons(false);
            const errMsg = error instanceof Error ? error.message : "Could not load your machinery bookings.";
            showMessage(errMsg, true);
            if (allBookings.length === 0 && bookingList && window.AgriMachNetwork?.createErrorCard) {
                bookingList.replaceChildren(
                    window.AgriMachNetwork.createErrorCard({
                        title: "Could not load your bookings",
                        message: errMsg,
                        onRetry: loadFarmerBookings
                    })
                );
            }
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

        // Interactive Route Map Modal Actions
        if (routeModalCloseBtn) {
            routeModalCloseBtn.addEventListener("click", closePickupRouteModal);
        }
        if (routeCloseFooterBtn) {
            routeCloseFooterBtn.addEventListener("click", closePickupRouteModal);
        }
        if (useCurrentLocationBtn) {
            useCurrentLocationBtn.addEventListener("click", handleUseCurrentGPS);
        }
        if (routeModal) {
            routeModal.addEventListener("cancel", (e) => {
                e.preventDefault();
                closePickupRouteModal();
            });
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
        // Notifications button click handler
        if (navNotificationsBtn) {
            navNotificationsBtn.addEventListener("click", () => {
                const count = parseInt(unreadMessagesBadge?.textContent || "0", 10);
                if (count > 0) {
                    window.location.href = "messages.html";
                } else {
                    showToast("No unread messages or notifications.");
                }
            });
        }

        // Close dropdown on Escape key
        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape") {
                if (navUserMenu && !navUserMenu.hasAttribute("hidden")) {
                    navUserMenu.setAttribute("hidden", "");
                    navUserMenuBtn?.setAttribute("aria-expanded", "false");
                }
            }
        });

        if (logoutBtn) {
            logoutBtn.addEventListener("click", () => {
                AgriMachApi.clearUserCache?.();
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
                const card = el.closest(".booking-card");
                const cancelRow = el.closest(".card-cancel-row");
                const btn = card?.querySelector(".cancel-booking-btn");

                if (allowed && remaining > 0) {
                    el.textContent = `⏱ ${formatRemaining(remaining)} remaining to cancel`;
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
        }, 1000);

        // Listen for language change events
        window.addEventListener("languageChanged", () => {
            renderCurrentPage();
            updateTabCounts();
        });

        // Auto-refresh bookings list every 30 seconds
        // Auto-refresh bookings list every 30 seconds and on tab/focus/status broadcast
        const refreshTimer = window.setInterval(loadFarmerBookings, 30000);
        document.addEventListener("visibilitychange", () => {
            if (!document.hidden) void loadFarmerBookings();
        });
        window.addEventListener("focus", () => {
            void loadFarmerBookings();
        });
        window.addEventListener("storage", (event) => {
            if (event.key === "agri_mech_booking_sync") void loadFarmerBookings();
        });
        if (typeof BroadcastChannel !== "undefined") {
            try {
                const syncChannel = new BroadcastChannel("agri_mech_bookings");
                syncChannel.onmessage = () => void loadFarmerBookings();
            } catch (_) {}
        }
        window.addEventListener("beforeunload", () => {
            window.clearInterval(refreshTimer);
        });
    }

    // Initialize application
    initUserProfile();
    setupEventListeners();
    loadUnreadCount();
    loadFarmerBookings();
    window.AgriMachNetwork?.registerRefresh?.("my-bookings", async () => {
        await Promise.allSettled([loadFarmerBookings(), loadUnreadCount()]);
    });

})();
