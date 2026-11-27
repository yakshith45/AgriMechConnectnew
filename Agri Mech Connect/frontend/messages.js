/**
 * AgriMachConnect - Professional Full-Page Messaging Application
 * WhatsApp Web-style architecture for Farmers and Machinery Owners.
 * Fully integrated with PostgreSQL backend, JWT authentication, and booking workflows.
 */

(() => {
    "use strict";

    // -------------------------------------------------------------------------
    // 1. Authentication & Session State
    // -------------------------------------------------------------------------
    const token = localStorage.getItem("token");
    let currentUser = null;
    try {
        currentUser = JSON.parse(localStorage.getItem("user") || "{}");
    } catch {
        currentUser = {};
    }

    // Force sign-in if unauthenticated
    if (!token || !currentUser || !currentUser.id) {
        const currentPage = `${window.location.pathname.split("/").pop() || ""}${window.location.search || ""}`;
        const safeReturn = window.AgriMachApi?.getSafeRedirectTarget?.(currentPage);
        window.location.replace(safeReturn ? `login.html?redirect=${encodeURIComponent(safeReturn)}` : "login.html");
        return;
    }

    const isOwner = currentUser.role === "owner";

    // Application State
    let conversations = [];
    let filteredConversations = [];
    let activeConversation = null;
    let activeConversationId = null;
    let activeMessages = [];
    let lastPolledMessageId = 0;
    let chatPollTimer = null;
    let listPollTimer = null;
    let presenceTimer = null;
    let selfPresence = { is_online: true, chat_status: "auto", last_seen_at: null };
    let currentFilter = "all"; // "all" | "unread" | "online" | "role"
    let currentSearchTerm = "";
    let isSending = false;
    let attachedFile = null;

    // -------------------------------------------------------------------------
    // 2. DOM Elements
    // -------------------------------------------------------------------------
    const appContainer = document.getElementById("messagesAppContainer");
    const conversationsList = document.getElementById("conversationsList");
    const convSearchInput = document.getElementById("convSearchInput");
    const convSearchClear = document.getElementById("convSearchClear");
    const totalUnreadBadge = document.getElementById("totalUnreadBadge");
    const refreshConversationsBtn = document.getElementById("refreshConversationsBtn");
    const filterChips = document.querySelectorAll(".conv-filter-chip");
    const roleFilterChip = document.getElementById("roleFilterChip");

    // Chat Window Elements
    const chatWelcomeScreen = document.getElementById("chatWelcomeScreen");
    const chatActiveView = document.getElementById("chatActiveView");
    const chatBackBtn = document.getElementById("chatBackBtn");
    const chatHeaderAvatar = document.getElementById("chatHeaderAvatar");
    const chatHeaderInitials = document.getElementById("chatHeaderInitials");
    const chatHeaderOnlineDot = document.getElementById("chatHeaderOnlineDot");
    const chatHeaderName = document.getElementById("chatHeaderName");
    const chatHeaderRole = document.getElementById("chatHeaderRole");
    const chatHeaderStatus = document.getElementById("chatHeaderStatus");
    const chatHeaderStatusText = document.getElementById("chatHeaderStatusText");
    const chatOptionsBtn = document.getElementById("chatOptionsBtn");
    const chatOptionsMenu = document.getElementById("chatOptionsMenu");
    const chatOptionsStatusBadge = document.getElementById("chatOptionsStatusBadge");
    const chatOptionsLastOnline = document.getElementById("chatOptionsLastOnline");
    const chatOptDetailsBtn = document.getElementById("chatOptDetailsBtn");
    const chatOptRefreshBtn = document.getElementById("chatOptRefreshBtn");
    const chatOptScrollBtn = document.getElementById("chatOptScrollBtn");
    const chatOptTogglePresenceBtn = document.getElementById("chatOptTogglePresenceBtn");
    const chatOptTogglePresenceLabel = document.getElementById("chatOptTogglePresenceLabel");
    const selfPresenceToggleBtn = document.getElementById("selfPresenceToggleBtn");
    const selfPresenceLabel = document.getElementById("selfPresenceLabel");
    const chatMachineryBadge = document.getElementById("chatMachineryBadge");
    const chatMachineryThumb = document.getElementById("chatMachineryThumb");
    const chatMachineryTitle = document.getElementById("chatMachineryTitle");
    const chatBookingStatusTag = document.getElementById("chatBookingStatusTag");
    const chatBookingSubtext = document.getElementById("chatBookingSubtext");
    const chatContactPhoneBtn = document.getElementById("chatContactPhoneBtn");
    const chatContactPhoneText = document.getElementById("chatContactPhoneText");
    const chatMessagesArea = document.getElementById("chatMessagesArea");
    const chatMessageForm = document.getElementById("chatMessageForm");
    const chatMessageInput = document.getElementById("chatMessageInput");
    const chatCharCount = document.getElementById("chatCharCount");
    const chatSendBtn = document.getElementById("chatSendBtn");
    const chatErrorBanner = document.getElementById("chatErrorBanner");
    const chatQuickSuggestions = document.getElementById("chatQuickSuggestions");

    // Tool Elements (Emoji & Attachment)
    const chatEmojiBtn = document.getElementById("chatEmojiBtn");
    const chatEmojiPopover = document.getElementById("chatEmojiPopover");
    const chatAttachBtn = document.getElementById("chatAttachBtn");
    const chatFileInput = document.getElementById("chatFileInput");
    const chatAttachmentChip = document.getElementById("chatAttachmentChip");
    const chatAttachmentName = document.getElementById("chatAttachmentName");
    const chatRemoveAttachmentBtn = document.getElementById("chatRemoveAttachmentBtn");

    // Details Modal Dialog
    const bookingDetailsDialog = document.getElementById("bookingDetailsDialog");
    const bookingDialogBody = document.getElementById("bookingDialogBody");
    const bookingDialogCloseBtn = document.getElementById("bookingDialogCloseBtn");

    // Top Navigation Elements
    const currentUserAvatar = document.getElementById("currentUserAvatar");
    const currentUserName = document.getElementById("currentUserName");
    const currentUserRoleBadge = document.getElementById("currentUserRoleBadge");
    const navDashboardLink = document.getElementById("navDashboardLink");
    const navSecondaryLink = document.getElementById("navSecondaryLink");
    const navSecondaryText = document.getElementById("navSecondaryText");
    const brandHomeLink = document.getElementById("brandHomeLink");
    const logoutBtn = document.getElementById("logoutBtn");

    // -------------------------------------------------------------------------
    // 3. Helper Functions & Formatting
    // -------------------------------------------------------------------------
    function authHeaders() {
        return {
            "Authorization": `Bearer ${token}`,
            "Content-Type": "application/json"
        };
    }

    function escapeHtml(str) {
        if (!str) return "";
        return String(str)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }

    function getInitials(name) {
        if (!name) return "U";
        const parts = name.trim().split(/\s+/);
        if (parts.length >= 2) {
            return (parts[0][0] + parts[1][0]).toUpperCase();
        }
        return name.slice(0, 2).toUpperCase();
    }

    function getAvatarColor(name) {
        if (!name) return "#059669";
        const colors = [
            "#059669", "#0284c7", "#d97706", "#7c3aed",
            "#db2777", "#0d9488", "#4f46e5", "#b45309"
        ];
        let hash = 0;
        for (let i = 0; i < name.length; i++) {
            hash = name.charCodeAt(i) + ((hash << 5) - hash);
        }
        return colors[Math.abs(hash) % colors.length];
    }

    function formatTime(isoString) {
        if (!isoString) return "";
        const date = new Date(isoString);
        if (isNaN(date.getTime())) return "";
        return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    }

    function formatRelativeDate(isoString) {
        if (!isoString) return "";
        const date = new Date(isoString);
        if (isNaN(date.getTime())) return "";

        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const startOfMsgDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
        const diffDays = Math.round((startOfToday - startOfMsgDay) / (1000 * 60 * 60 * 24));

        if (diffDays === 0) {
            return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
        } else if (diffDays === 1) {
            return window.AgriMachI18n ? AgriMachI18n.t("messages.yesterday", "Yesterday") : "Yesterday";
        } else if (diffDays < 7) {
            return date.toLocaleDateString([], { weekday: "short" });
        } else {
            return date.toLocaleDateString([], { month: "short", day: "numeric" });
        }
    }

    function formatDateDivider(isoString) {
        if (!isoString) return "";
        const date = new Date(isoString);
        if (isNaN(date.getTime())) return "";

        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const startOfMsgDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
        const diffDays = Math.round((startOfToday - startOfMsgDay) / (1000 * 60 * 60 * 24));

        const tDate = window.AgriMachI18n ? AgriMachI18n.t : (k, fb) => fb;
        if (diffDays === 0) return tDate("messages.today", "Today");
        if (diffDays === 1) return tDate("messages.yesterday", "Yesterday");
        return date.toLocaleDateString([], { weekday: "long", month: "short", day: "numeric", year: "numeric" });
    }

    function getDayKey(isoString) {
        if (!isoString) return "";
        const d = new Date(isoString);
        return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    }

    function formatLastOnline(user) {
        if (user?.is_online) {
            return {
                isOnline: true,
                badgeText: "Online",
                shortText: "Online",
                headerText: "Online",
                dayTimeText: "Active now"
            };
        }

        const rawTimestamp = user?.last_seen_at;
        if (!rawTimestamp) {
            return {
                isOnline: false,
                badgeText: "Offline",
                shortText: "Offline",
                headerText: "Offline",
                dayTimeText: "No recent activity"
            };
        }

        const date = new Date(rawTimestamp);
        if (Number.isNaN(date.getTime())) {
            return {
                isOnline: false,
                badgeText: "Offline",
                shortText: "Offline",
                headerText: "Offline",
                dayTimeText: "No recent activity"
            };
        }

        const now = new Date();
        const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const startSeenDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
        const diffDays = Math.round((startToday - startSeenDay) / (1000 * 60 * 60 * 24));

        const tFn = window.AgriMachI18n ? AgriMachI18n.t : (k, fb) => fb;
        let dayLabel;
        if (diffDays === 0) {
            dayLabel = tFn("messages.today", "Today");
        } else if (diffDays === 1) {
            dayLabel = tFn("messages.yesterday", "Yesterday");
        } else if (diffDays > 1 && diffDays < 7) {
            dayLabel = date.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
        } else {
            dayLabel = date.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short", year: "numeric" });
        }

        const timeLabel = date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
        const dayTime = `${dayLabel}, ${timeLabel}`;

        return {
            isOnline: false,
            badgeText: "Offline",
            shortText: `Offline · ${dayTime}`,
            headerText: `Offline · Last seen ${dayTime}`,
            dayTimeText: dayTime
        };
    }

    function updateSelfPresenceUI(presence) {
        if (presence) {
            selfPresence = { ...selfPresence, ...presence };
        }
        const manualOffline = selfPresence.chat_status === "offline";
        const isOnline = !manualOffline && selfPresence.is_online !== false;

        if (selfPresenceToggleBtn) {
            selfPresenceToggleBtn.classList.toggle("is-online", isOnline);
            selfPresenceToggleBtn.classList.toggle("is-offline", !isOnline);
            selfPresenceToggleBtn.setAttribute("aria-pressed", isOnline ? "true" : "false");
            selfPresenceToggleBtn.title = isOnline
                ? "Your chat status is Online (click to appear Offline)"
                : "Your chat status is Offline (click to appear Online)";
        }
        if (selfPresenceLabel) {
            selfPresenceLabel.textContent = isOnline ? "Online" : "Offline";
        }
        if (chatOptTogglePresenceLabel) {
            chatOptTogglePresenceLabel.textContent = isOnline
                ? "Switch My Status to Offline"
                : "Switch My Status to Online";
        }
    }

    async function sendPresenceUpdate(status, manual = false, { keepalive = false } = {}) {
        try {
            if (keepalive && typeof fetch === "function") {
                const base = window.AgriMachApi?.baseUrl || "http://127.0.0.1:5000/api";
                await fetch(`${base}/chat/presence`, {
                    method: "POST",
                    headers: authHeaders(),
                    body: JSON.stringify({ status, manual }),
                    keepalive: true
                });
                return;
            }
            const res = await AgriMachApi.request("/chat/presence", {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({ status, manual })
            });
            updateSelfPresenceUI(res);
        } catch {
            // Presence sync failure is non-blocking
        }
    }

    function getMachineryIcon(category) {
        const cat = (category || "").toLowerCase();
        if (cat.includes("tractor")) return "🚜";
        if (cat.includes("harvest")) return "🌾";
        if (cat.includes("tiller") || cat.includes("rotavator")) return "🌱";
        if (cat.includes("sprayer")) return "💧";
        if (cat.includes("drone")) return "🚁";
        if (cat.includes("trailer")) return "🚚";
        return "🚜";
    }

    // -------------------------------------------------------------------------
    // 4. Role-Aware Header & Navigation Setup
    // -------------------------------------------------------------------------
    function setupTopHeader() {
        if (currentUserName) currentUserName.textContent = currentUser.name || "User";
        if (currentUserAvatar) {
            currentUserAvatar.textContent = getInitials(currentUser.name);
            currentUserAvatar.style.backgroundColor = getAvatarColor(currentUser.name);
        }
        if (currentUserRoleBadge) {
            currentUserRoleBadge.textContent = isOwner ? "Machinery Owner" : "Farmer";
        }

        // Configure links based on user role
        if (isOwner) {
            if (brandHomeLink) brandHomeLink.href = "owner-dashboard.html";
            if (navDashboardLink) navDashboardLink.href = "owner-dashboard.html";
            if (navSecondaryLink) {
                navSecondaryLink.href = "booking-requests.html";
                if (navSecondaryText) navSecondaryText.textContent = "Booking Requests";
            }
            if (roleFilterChip) {
                roleFilterChip.textContent = "Farmers";
            }
        } else {
            if (brandHomeLink) brandHomeLink.href = "farmer-dashboard.html";
            if (navDashboardLink) navDashboardLink.href = "farmer-dashboard.html";
            if (navSecondaryLink) {
                navSecondaryLink.href = "my-bookings.html";
                if (navSecondaryText) navSecondaryText.textContent = "My Bookings";
            }
            if (roleFilterChip) {
                roleFilterChip.textContent = "Owners";
            }
        }

        // Role-specific quick chips
        renderRoleQuickSuggestions();

        if (logoutBtn) {
            logoutBtn.addEventListener("click", async () => {
                await sendPresenceUpdate("offline", false);
                localStorage.removeItem("token");
                localStorage.removeItem("user");
                window.location.replace("index.html");
            });
        }

        const mobileToggleBtn = document.getElementById("messagesMobileToggle");
        const mainNavLinksEl = document.getElementById("mainNavLinks");
        if (mobileToggleBtn && mainNavLinksEl) {
            mobileToggleBtn.addEventListener("click", () => {
                const isOpen = mainNavLinksEl.classList.toggle("show");
                mobileToggleBtn.setAttribute("aria-expanded", String(isOpen));
            });
        }
    }

    function renderRoleQuickSuggestions() {
        if (!chatQuickSuggestions) return;

        let suggestions = [];
        if (isOwner) {
            suggestions = [
                { text: "Yes, ready for pickup at scheduled time.", label: "Ready for pickup" },
                { text: "Operating instructions will be provided at pickup.", label: "Instructions provided" },
                { text: "Please bring your ID and farm address proof.", label: "Bring ID & address" },
                { text: "Rental confirmed for the scheduled timing.", label: "Rental confirmed" },
                { text: "Machinery returned and verified. Thank you!", label: "Return verified" }
            ];
        } else {
            suggestions = [
                { text: "Is the machinery ready for pickup?", label: "Ready for pickup?" },
                { text: "Can we confirm the exact rental timing?", label: "Confirm timing?" },
                { text: "Could you please share pickup directions?", label: "Pickup directions" },
                { text: "Confirmed, thank you!", label: "Confirmed, thanks!" },
                { text: "📍 Here is our confirmed field delivery location.", label: "📍 Share location" }
            ];
        }

        chatQuickSuggestions.innerHTML = suggestions.map(s => `
            <button type="button" class="quick-chip" data-text="${escapeHtml(s.text)}">${escapeHtml(s.label)}</button>
        `).join("");

        // Reattach listeners
        chatQuickSuggestions.querySelectorAll(".quick-chip").forEach(chip => {
            chip.addEventListener("click", () => {
                const text = chip.getAttribute("data-text");
                if (text) sendMessage(text);
            });
        });
    }

    // -------------------------------------------------------------------------
    // 5. Conversations List & Filter Pipeline
    // -------------------------------------------------------------------------
    async function loadConversations(autoSelectId = null) {
        if (conversationsList && conversations.length === 0 && window.AgriMachNetwork?.renderSkeleton) {
            window.AgriMachNetwork.renderSkeleton(conversationsList, "conversations", 5);
        }
        try {
            let data;
            let fromCache = false;
            let cachedAt = null;
            if (typeof AgriMachApi.requestCached === "function") {
                const res = await AgriMachApi.requestCached("/chat/conversations", {
                    headers: authHeaders(),
                    cacheKey: "/chat/conversations"
                });
                data = res.data;
                fromCache = res.fromCache;
                cachedAt = res.cachedAt;
            } else {
                data = await AgriMachApi.request("/chat/conversations", {
                    headers: authHeaders()
                });
            }

            conversations = Array.isArray(data?.conversations) ? data.conversations : [];
            if (data?.self_presence) {
                updateSelfPresenceUI(data.self_presence);
            }
            window.AgriMachNetwork?.clearSkeleton?.(conversationsList);
            updateTotalUnreadBadge();
            applyFilters();
            if (fromCache && conversationsList?.parentElement) {
                window.AgriMachNetwork?.showStaleBadge?.(conversationsList.parentElement, cachedAt, () => loadConversations(activeConversationId));
            } else if (conversationsList?.parentElement) {
                window.AgriMachNetwork?.clearStaleBadge?.(conversationsList.parentElement);
            }

            // Auto-select if requested
            if (autoSelectId) {
                const target = conversations.find(c => String(c.id) === String(autoSelectId));
                if (target) {
                    selectConversation(target);
                    return;
                }
            }

            // If an active conversation is already open, keep it in sync
            if (activeConversationId) {
                const stillExists = conversations.find(c => String(c.id) === String(activeConversationId));
                if (stillExists) {
                    activeConversation = stillExists;
                    updateActiveChatPresence(stillExists.other_user);
                    highlightSelectedCard();
                }
            }
        } catch (error) {
            console.error("Failed to load conversations:", error);
            window.AgriMachNetwork?.clearSkeleton?.(conversationsList);
            if (conversationsList && conversations.length === 0) {
                conversationsList.replaceChildren(
                    window.AgriMachNetwork?.createErrorCard
                        ? window.AgriMachNetwork.createErrorCard({
                            title: "Could not load messages",
                            message: error.message || "Please check your network connection.",
                            onRetry: () => loadConversations(autoSelectId)
                        })
                        : Object.assign(document.createElement("div"), {
                            className: "conv-empty-state",
                            innerHTML: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg><h3>Could not load messages</h3><p>${escapeHtml(error.message || "Please check your network connection.")}</p>`
                        })
                );
            }
        }
    }

    function updateTotalUnreadBadge() {
        const total = conversations.reduce((acc, c) => acc + (Number(c.unread_count) || 0), 0);
        if (totalUnreadBadge) {
            if (total > 0) {
                totalUnreadBadge.textContent = total > 99 ? "99+" : total;
                totalUnreadBadge.style.display = "inline-flex";
            } else {
                totalUnreadBadge.style.display = "none";
            }
        }
    }

    function applyFilters() {
        filteredConversations = conversations.filter(conv => {
            // Text Search Filter
            if (currentSearchTerm) {
                const term = currentSearchTerm.toLowerCase();
                const userName = (conv.other_user?.name || "").toLowerCase();
                const machName = (conv.machinery?.name || "").toLowerCase();
                const lastText = (conv.last_message?.message_text || "").toLowerCase();
                const bookingRef = conv.related_booking?.id ? `bk${conv.related_booking.id}` : "";

                const matches = userName.includes(term) ||
                    machName.includes(term) ||
                    lastText.includes(term) ||
                    bookingRef.includes(term);

                if (!matches) return false;
            }

            // Tab Filter (All | Unread | Online | Role)
            if (currentFilter === "unread") {
                return Number(conv.unread_count) > 0;
            }
            if (currentFilter === "online") {
                return Boolean(conv.other_user?.is_online);
            }
            if (currentFilter === "role") {
                // If current user is farmer, filter for owners; if owner, filter for farmers
                const targetRole = isOwner ? "farmer" : "owner";
                return conv.other_user?.role === targetRole;
            }

            return true;
        });

        renderConversationsList();
    }

    function renderConversationsList() {
        if (!conversationsList) return;

        if (filteredConversations.length === 0) {
            const isSearching = currentSearchTerm || currentFilter !== "all";
            conversationsList.innerHTML = `
                <div class="conv-empty-state">
                    <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
                    <h3>${isSearching ? "No matching conversations" : "No messages yet"}</h3>
                    <p>${isSearching
                        ? "Try adjusting your search terms or filter."
                        : (isOwner
                            ? "Booking requests and questions from local farmers will appear here."
                            : "Explore available machinery and contact owners directly to arrange equipment rentals.")}</p>
                </div>
            `;
            return;
        }

        const fragment = document.createDocumentFragment();

        filteredConversations.forEach(conv => {
            const isSelected = activeConversationId && String(conv.id) === String(activeConversationId);
            const otherUser = conv.other_user || {};
            const initials = getInitials(otherUser.name);
            const avatarColor = getAvatarColor(otherUser.name);
            const hasUnread = Number(conv.unread_count) > 0;
            const machIcon = getMachineryIcon(conv.machinery?.type);

            const lastMsg = conv.last_message;
            let timeDisplay = "";
            let snippetText = "No messages yet. Start conversation!";
            let checkIconHtml = "";

            if (lastMsg) {
                timeDisplay = formatRelativeDate(lastMsg.created_at);
                snippetText = escapeHtml(lastMsg.message_text);

                // Sent message double checkmark
                if (String(lastMsg.sender_id) === String(currentUser.id)) {
                    checkIconHtml = `
                        <span class="conv-check-icon ${lastMsg.is_read ? "is-read" : ""}" title="${lastMsg.is_read ? "Read" : "Delivered"}">
                            <svg viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5"></path><path d="M20 12l-11 11-3-3" opacity="0.7"></path></svg>
                        </span>
                    `;
                }
            }

            // Booking reference badge
            let bookingBadgeHtml = "";
            if (conv.related_booking?.id) {
                const bStatus = (conv.related_booking.status || "pending").toLowerCase();
                bookingBadgeHtml = `<span class="conv-booking-chip status-${bStatus}">#BK${conv.related_booking.id}</span>`;
            }

            const item = document.createElement("div");
            item.className = `conv-item ${isSelected ? "is-selected" : ""} ${hasUnread ? "has-unread" : ""}`;
            item.setAttribute("data-conversation-id", conv.id);
            item.setAttribute("role", "button");
            item.setAttribute("tabindex", "0");
            item.setAttribute("aria-selected", isSelected ? "true" : "false");

            const presence = formatLastOnline(otherUser);
            const otherRoleClass = otherUser.role === "owner" ? "role-owner" : "role-farmer";
            const otherRoleText = otherUser.role === "owner" ? "Machinery Owner" : "Farmer";

            item.innerHTML = `
                <div class="conv-avatar-wrap">
                    <div class="conv-avatar" style="background-color: ${avatarColor}">
                        <span>${initials}</span>
                    </div>
                    <span class="online-dot ${presence.isOnline ? "is-online" : "is-offline"}" aria-hidden="true"></span>
                </div>
                <div class="conv-details">
                    <div class="conv-row-top">
                        <h3 class="conv-user-name">${escapeHtml(otherUser.name || "User")}</h3>
                        <span class="conv-time">${timeDisplay}</span>
                    </div>
                    <div class="conv-row-meta">
                        <span class="conv-role-badge ${otherRoleClass}">${otherRoleText}</span>
                        ${conv.machinery?.name ? `<span class="conv-machinery-chip">${machIcon} ${escapeHtml(conv.machinery.name)}</span>` : ""}
                        ${bookingBadgeHtml ? `<span class="conv-booking-pill status-${(conv.related_booking?.status || "pending").toLowerCase()}">#BK${conv.related_booking.id}</span>` : ""}
                    </div>
                    <div class="conv-presence-line ${presence.isOnline ? "is-online" : "is-offline"}">
                        <span class="conv-presence-dot" aria-hidden="true"></span>
                        <span>${escapeHtml(presence.shortText)}</span>
                    </div>
                    <div class="conv-row-bottom">
                        <p class="conv-message-snippet">${checkIconHtml}${snippetText}</p>
                        ${hasUnread ? `<span class="conv-unread-count">${conv.unread_count}</span>` : ""}
                    </div>
                </div>
            `;

            item.addEventListener("click", () => selectConversation(conv));
            item.addEventListener("keydown", (e) => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    selectConversation(conv);
                }
            });

            fragment.appendChild(item);
        });

        conversationsList.replaceChildren(fragment);
    }

    function highlightSelectedCard() {
        document.querySelectorAll(".conv-item").forEach(el => {
            const id = el.getAttribute("data-conversation-id");
            if (activeConversationId && id === String(activeConversationId)) {
                el.classList.add("is-selected");
                el.setAttribute("aria-selected", "true");
            } else {
                el.classList.remove("is-selected");
                el.setAttribute("aria-selected", "false");
            }
        });
    }

    function updateActiveChatPresence(otherUser) {
        const presence = formatLastOnline(otherUser);
        if (chatHeaderOnlineDot) {
            chatHeaderOnlineDot.classList.toggle("is-online", presence.isOnline);
            chatHeaderOnlineDot.classList.toggle("is-offline", !presence.isOnline);
        }
        if (chatHeaderStatus) {
            chatHeaderStatus.classList.toggle("is-online", presence.isOnline);
            chatHeaderStatus.classList.toggle("is-offline", !presence.isOnline);
        }
        if (chatHeaderStatusText) {
            chatHeaderStatusText.textContent = presence.headerText;
        }
        if (chatOptionsStatusBadge) {
            chatOptionsStatusBadge.textContent = presence.badgeText;
            chatOptionsStatusBadge.classList.toggle("is-online", presence.isOnline);
            chatOptionsStatusBadge.classList.toggle("is-offline", !presence.isOnline);
        }
        if (chatOptionsLastOnline) {
            chatOptionsLastOnline.textContent = presence.dayTimeText;
        }
    }

    function updateActiveChatHeader(conv) {
        if (!conv) return;
        const otherUser = conv.other_user || {};
        const otherName = otherUser.name || "User";
        const isOtherOwner = otherUser.role === "owner";

        if (chatHeaderName) chatHeaderName.textContent = otherName;
        if (chatHeaderInitials) chatHeaderInitials.textContent = getInitials(otherName);
        if (chatHeaderAvatar) chatHeaderAvatar.style.backgroundColor = getAvatarColor(otherName);

        if (chatHeaderRole) {
            chatHeaderRole.textContent = isOtherOwner ? (window.AgriMachI18n ? AgriMachI18n.t("roles.owner", "Machinery Owner") : "Machinery Owner") : (window.AgriMachI18n ? AgriMachI18n.t("roles.farmer", "Farmer") : "Farmer");
            chatHeaderRole.className = `chat-header-role-pill ${isOtherOwner ? "role-owner" : "role-farmer"}`;
        }

        updateActiveChatPresence(otherUser);

        // Machinery & Booking Reference Info
        if (conv.machinery) {
            if (chatMachineryTitle) chatMachineryTitle.textContent = conv.machinery.name || "Machinery";
            if (chatMachineryThumb) {
                chatMachineryThumb.src = conv.machinery.image_url || "images/favicon.svg";
            }
            if (chatBookingSubtext) {
                const price = conv.machinery.price ? `₹${Number(conv.machinery.price).toLocaleString("en-IN")}/${conv.machinery.price_unit || "day"}` : "";
                const bookingRef = conv.related_booking?.id ? `• Booking #BK${conv.related_booking.id}` : "";
                chatBookingSubtext.textContent = `${price} ${bookingRef}`.trim();
            }

            if (chatBookingStatusTag && conv.related_booking?.status) {
                const bStatus = conv.related_booking.status.toLowerCase();
                chatBookingStatusTag.textContent = window.AgriMachI18n ? AgriMachI18n.t("status." + bStatus, bStatus.charAt(0).toUpperCase() + bStatus.slice(1)) : (bStatus.charAt(0).toUpperCase() + bStatus.slice(1));
                chatBookingStatusTag.className = `booking-status-tag status-${bStatus}`;
                chatBookingStatusTag.style.display = "inline-flex";
            } else if (chatBookingStatusTag) {
                chatBookingStatusTag.style.display = "none";
            }
        }

        // Owner Phone Contact (Privacy Rule: ONLY shown if user is Farmer AND booking is accepted)
        if (chatContactPhoneBtn) {
            if (!isOwner && otherUser.phone && conv.related_booking?.status === "accepted") {
                chatContactPhoneBtn.style.display = "inline-flex";
                chatContactPhoneBtn.href = `tel:${otherUser.phone}`;
                if (chatContactPhoneText) chatContactPhoneText.textContent = `Call Owner: ${otherUser.phone}`;
            } else {
                chatContactPhoneBtn.style.display = "none";
            }
        }
    }

    // -------------------------------------------------------------------------
    // 6. Select & Open Active Conversation
    // -------------------------------------------------------------------------
    async function selectConversation(conv) {
        if (!conv) return;

        activeConversation = conv;
        activeConversationId = conv.id;
        highlightSelectedCard();

        // Update URL query string seamlessly
        try {
            const url = new URL(window.location);
            url.searchParams.set("conversation_id", conv.id);
            history.replaceState(null, "", url.toString());
        } catch {
            // non-blocking
        }

        // On mobile, trigger full-screen chat slide
        if (appContainer) {
            appContainer.classList.add("mobile-chat-open");
        }

        // Display Chat Window
        if (chatWelcomeScreen) chatWelcomeScreen.style.display = "none";
        if (chatActiveView) chatActiveView.style.display = "flex";

        updateActiveChatHeader(conv);

        // Reset Unread Count in local state
        conv.unread_count = 0;
        updateTotalUnreadBadge();
        highlightSelectedCard();

        // Loading message state
        if (window.AgriMachNetwork?.renderSkeleton) {
            window.AgriMachNetwork.renderSkeleton(chatMessagesArea, "chat-bubbles", 4);
        } else {
            chatMessagesArea.innerHTML = `
                <div class="chat-loading-indicator">
                    <span class="loading-spinner"></span>
                    <span>Connecting to chat history...</span>
                </div>
            `;
        }

        // Load Full Message History
        await loadConversationMessages(conv.id);

        // Start dedicated smart polling
        startChatPolling(conv.id);

        // Focus message input on desktop
        if (chatMessageInput && window.innerWidth > 768) {
            chatMessageInput.focus();
        }
    }

    // -------------------------------------------------------------------------
    // 7. Message History Rendering & Real-time Synchronization
    // -------------------------------------------------------------------------
    async function loadConversationMessages(convId) {
        try {
            const data = await AgriMachApi.request(`/chat/conversations/${encodeURIComponent(convId)}/messages`, {
                headers: authHeaders()
            });

            activeMessages = Array.isArray(data?.messages) ? data.messages : [];
            lastPolledMessageId = activeMessages.length > 0 ? activeMessages[activeMessages.length - 1].id : 0;

            if (data?.other_user_presence && activeConversation?.other_user) {
                activeConversation.other_user = {
                    ...activeConversation.other_user,
                    ...data.other_user_presence
                };
                updateActiveChatPresence(activeConversation.other_user);
            }

            renderMessagesTimeline();
            scrollToBottom(false);
        } catch (error) {
            console.error("Failed to load messages:", error);
            chatMessagesArea.innerHTML = `
                <div class="conv-empty-state">
                    <p style="color:#dc2626;">Could not load message history: ${escapeHtml(error.message)}</p>
                </div>
            `;
        }
    }

    function renderMessagesTimeline() {
        if (!chatMessagesArea) return;

        if (activeMessages.length === 0) {
            chatMessagesArea.innerHTML = `
                <div class="chat-date-separator">
                    <span class="chat-date-pill">Conversation Started</span>
                </div>
                <div class="chat-welcome-empty-hint">
                    <p>No messages exchanged yet. Send a greeting to start coordinating pickup and field schedules!</p>
                </div>
            `;
            return;
        }

        const fragment = document.createDocumentFragment();
        let lastDayKey = null;

        activeMessages.forEach(msg => {
            const msgDayKey = getDayKey(msg.created_at);

            // Insert Date Separator when date transitions
            if (msgDayKey !== lastDayKey) {
                lastDayKey = msgDayKey;
                const dateDiv = document.createElement("div");
                dateDiv.className = "chat-date-separator";
                dateDiv.innerHTML = `<span class="chat-date-pill">${formatDateDivider(msg.created_at)}</span>`;
                fragment.appendChild(dateDiv);
            }

            const isSentByMe = String(msg.sender_id) === String(currentUser.id);
            const timeStr = formatTime(msg.created_at);

            let checkHtml = "";
            if (isSentByMe) {
                checkHtml = `
                    <span class="chat-check-icon ${msg.is_read ? "is-read" : ""}" title="${msg.is_read ? "Read" : "Delivered"}">
                        <svg viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5"></path><path d="M20 12l-11 11-3-3" opacity="0.7"></path></svg>
                    </span>
                `;
            }

            const row = document.createElement("div");
            row.className = `chat-message-row ${isSentByMe ? "is-sent" : "is-received"}`;
            row.id = `msg-${msg.id}`;

            row.innerHTML = `
                <div class="chat-bubble">
                    ${!isSentByMe ? `<span class="chat-sender-caption">${escapeHtml(msg.sender_name || "User")}</span>` : ""}
                    <p class="chat-bubble-text">${escapeHtml(msg.message_text)}</p>
                    <div class="chat-bubble-meta">
                        <span>${timeStr}</span>
                        ${checkHtml}
                    </div>
                </div>
            `;

            fragment.appendChild(row);
        });

        chatMessagesArea.replaceChildren(fragment);
    }

    function scrollToBottom(smooth = true) {
        if (!chatMessagesArea) return;
        requestAnimationFrame(() => {
            chatMessagesArea.scrollTo({
                top: chatMessagesArea.scrollHeight,
                behavior: smooth ? "smooth" : "auto"
            });
        });
    }

    // -------------------------------------------------------------------------
    // 8. Sending Messages
    // -------------------------------------------------------------------------
    async function sendMessage(textToSend) {
        if (!activeConversationId || isSending) return;

        let text = (textToSend !== undefined ? textToSend : chatMessageInput.value).trim();

        // If file attachment exists, append reference
        if (attachedFile) {
            text = text ? `${text}\n📎 [Attachment: ${attachedFile.name}]` : `📎 [Attachment: ${attachedFile.name}]`;
            clearAttachment();
        }

        if (!text) return;

        isSending = true;
        if (chatSendBtn) chatSendBtn.disabled = true;
        if (chatErrorBanner) {
            chatErrorBanner.style.display = "none";
            chatErrorBanner.textContent = "";
        }

        // Optimistic rendering
        const tempId = `temp-${Date.now()}`;
        const optimisticMsg = {
            id: tempId,
            conversation_id: activeConversationId,
            sender_id: currentUser.id,
            sender_name: currentUser.name,
            message_text: text,
            is_read: false,
            created_at: new Date().toISOString()
        };

        activeMessages.push(optimisticMsg);
        renderMessagesTimeline();
        scrollToBottom(true);

        // Clear input and reset auto-expand
        if (chatMessageInput) {
            chatMessageInput.value = "";
            chatMessageInput.style.height = "auto";
            if (chatCharCount) chatCharCount.textContent = "0 / 2000";
        }

        try {
            const res = await AgriMachApi.request(`/chat/conversations/${encodeURIComponent(activeConversationId)}/messages`, {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({ message_text: text })
            });

            const savedMsg = res?.message;
            if (savedMsg) {
                // Replace optimistic placeholder with real record
                const idx = activeMessages.findIndex(m => m.id === tempId);
                if (idx !== -1) {
                    activeMessages[idx] = savedMsg;
                    lastPolledMessageId = Math.max(lastPolledMessageId, savedMsg.id);
                }
                renderMessagesTimeline();
            }

            // Update conversation card preview in sidebar & move to top
            if (activeConversation) {
                activeConversation.last_message = savedMsg || optimisticMsg;
                activeConversation.updated_at = new Date().toISOString();
                conversations = [
                    activeConversation,
                    ...conversations.filter(c => String(c.id) !== String(activeConversationId))
                ];
                applyFilters();
            }
        } catch (error) {
            console.error("Failed to send message:", error);
            // Roll back optimistic message and restore unsent text so user never loses their message
            activeMessages = activeMessages.filter(m => m.id !== tempId);
            renderMessagesTimeline();
            if (chatMessageInput && !chatMessageInput.value.trim()) {
                chatMessageInput.value = text;
                if (chatCharCount) chatCharCount.textContent = `${text.length} / 2000`;
            }

            if (chatErrorBanner) {
                chatErrorBanner.textContent = error.message || "Could not deliver message. Please retry.";
                chatErrorBanner.style.display = "block";
            }
        } finally {
            isSending = false;
            if (chatSendBtn) chatSendBtn.disabled = false;
            if (chatMessageInput && window.innerWidth > 768) {
                chatMessageInput.focus();
            }
        }
    }

    // -------------------------------------------------------------------------
    // 9. Real-Time Smart Polling
    // -------------------------------------------------------------------------
    function startChatPolling(convId) {
        if (chatPollTimer) clearInterval(chatPollTimer);

        chatPollTimer = window.setInterval(async () => {
            if (document.hidden || !activeConversationId || String(activeConversationId) !== String(convId)) {
                return;
            }

            try {
                const url = `/chat/conversations/${encodeURIComponent(convId)}/messages?since_id=${encodeURIComponent(lastPolledMessageId || 0)}`;
                const data = await AgriMachApi.request(url, { headers: authHeaders() });

                if (data?.other_user_presence && activeConversation?.other_user) {
                    activeConversation.other_user = {
                        ...activeConversation.other_user,
                        ...data.other_user_presence
                    };
                    updateActiveChatPresence(activeConversation.other_user);
                }

                if (Array.isArray(data?.messages) && data.messages.length > 0) {
                    const newMsgs = data.messages.filter(nm => !activeMessages.some(m => String(m.id) === String(nm.id)));
                    if (newMsgs.length > 0) {
                        activeMessages.push(...newMsgs);
                        lastPolledMessageId = Math.max(lastPolledMessageId, ...newMsgs.map(m => m.id));
                        renderMessagesTimeline();
                        scrollToBottom(true);

                        // Update conversation preview
                        if (activeConversation) {
                            activeConversation.last_message = newMsgs[newMsgs.length - 1];
                            applyFilters();
                        }
                    }
                }
            } catch {
                // Background poll failure is handled quietly
            }
        }, 3000);
    }

    function startListPolling() {
        if (listPollTimer) clearInterval(listPollTimer);

        listPollTimer = window.setInterval(async () => {
            if (document.hidden) return;

            try {
                const data = await AgriMachApi.request("/chat/conversations", { headers: authHeaders() });
                if (Array.isArray(data?.conversations)) {
                    conversations = data.conversations;
                    if (data?.self_presence) {
                        updateSelfPresenceUI(data.self_presence);
                    }
                    if (activeConversationId) {
                        const updatedActive = conversations.find(c => String(c.id) === String(activeConversationId));
                        if (updatedActive) {
                            activeConversation = updatedActive;
                            updateActiveChatPresence(updatedActive.other_user);
                        }
                    }
                    updateTotalUnreadBadge();
                    applyFilters();
                }
            } catch {
                // quiet
            }
        }, 10000);
    }

    // -------------------------------------------------------------------------
    // 10. Attachment & Emoji Helpers
    // -------------------------------------------------------------------------
    function clearAttachment() {
        attachedFile = null;
        if (chatFileInput) chatFileInput.value = "";
        if (chatAttachmentChip) chatAttachmentChip.style.display = "none";
    }

    function openBookingModal(conv) {
        if (!bookingDetailsDialog || !bookingDialogBody) return;

        const booking = conv.related_booking;
        const machine = conv.machinery || {};
        const otherUser = conv.other_user || {};

        let bookingHtml = "";
        if (booking && booking.id) {
            const bStatus = (booking.status || "pending").toLowerCase();
            const statusLabel = bStatus.charAt(0).toUpperCase() + bStatus.slice(1);
            bookingHtml = `
                <div class="dialog-section">
                    <h4>Reservation Details</h4>
                    <div class="dialog-grid">
                        <div><small>Booking Reference</small><strong>#BK${booking.id}</strong></div>
                        <div><small>Status</small><span class="booking-status-tag status-${bStatus}">${statusLabel}</span></div>
                        <div><small>Rental Date</small><strong>${booking.booking_date || "—"}</strong></div>
                        <div><small>Daily Timing</small><strong>${booking.start_time || "—"} to ${booking.end_time || "—"}</strong></div>
                        <div><small>Rental Rate</small><strong>₹${Number(booking.rental_rate || machine.price || 0).toLocaleString("en-IN")}/${booking.rental_unit || machine.price_unit || "day"}</strong></div>
                        <div><small>Estimated Total</small><strong style="color:var(--chat-emerald-primary)">₹${Number(booking.estimated_total || 0).toLocaleString("en-IN")}</strong></div>
                    </div>
                </div>
            `;
        } else {
            bookingHtml = `
                <div class="dialog-section">
                    <h4>General Machinery Enquiry</h4>
                    <p style="color:#64748b;font-size:0.9rem;">No formal booking reservation has been created for this chat yet. Discuss requirements, timing, and availability with ${escapeHtml(otherUser.name)}.</p>
                </div>
            `;
        }

        bookingDialogBody.innerHTML = `
            <div class="dialog-machinery-header">
                <img src="${machine.image_url || 'images/favicon.svg'}" alt="" class="dialog-mach-img">
                <div>
                    <h3>${escapeHtml(machine.name || "Machinery Listing")}</h3>
                    <p style="color:#64748b;font-size:0.88rem;margin:2px 0 0;">
                        ${escapeHtml(machine.brand || "")} ${escapeHtml(machine.model || "")} • ₹${Number(machine.price || 0).toLocaleString("en-IN")}/${machine.price_unit || "day"}
                    </p>
                    <p style="color:#10b981;font-size:0.84rem;margin:4px 0 0;">📍 ${escapeHtml(machine.location || "Sullia, Karnataka")}</p>
                </div>
            </div>

            ${bookingHtml}

            <div class="dialog-section">
                <h4>Contact & Communication</h4>
                <div class="dialog-grid">
                    <div><small>${otherUser.role === "owner" ? "Machinery Owner" : "Farmer"}</small><strong>${escapeHtml(otherUser.name || "User")}</strong></div>
                    <div><small>Verified Phone</small><strong>${otherUser.phone ? escapeHtml(otherUser.phone) : "Hidden until booking acceptance"}</strong></div>
                    <div><small>Availability Status</small><strong>${escapeHtml(formatLastOnline(otherUser).badgeText)}</strong></div>
                    <div><small>Last Online</small><strong>${escapeHtml(formatLastOnline(otherUser).dayTimeText)}</strong></div>
                </div>
            </div>
        `;

        if (typeof bookingDetailsDialog.showModal === "function") {
            bookingDetailsDialog.showModal();
        } else {
            bookingDetailsDialog.setAttribute("open", "");
        }
    }

    // -------------------------------------------------------------------------
    // 11. Event Listeners Setup
    // -------------------------------------------------------------------------
    function setupEventListeners() {
        // Search Filter
        if (convSearchInput) {
            convSearchInput.addEventListener("input", () => {
                currentSearchTerm = convSearchInput.value.trim();
                if (convSearchClear) {
                    convSearchClear.style.display = currentSearchTerm ? "inline-flex" : "none";
                }
                applyFilters();
            });
        }

        if (convSearchClear) {
            convSearchClear.addEventListener("click", () => {
                convSearchInput.value = "";
                currentSearchTerm = "";
                convSearchClear.style.display = "none";
                convSearchInput.focus();
                applyFilters();
            });
        }

        // Filter Chips (All, Unread, Role)
        filterChips.forEach(chip => {
            chip.addEventListener("click", () => {
                filterChips.forEach(c => c.classList.remove("is-active"));
                chip.classList.add("is-active");
                currentFilter = chip.getAttribute("data-filter") || "all";
                applyFilters();
            });
        });

        // Refresh Conversations
        if (refreshConversationsBtn) {
            refreshConversationsBtn.addEventListener("click", () => {
                loadConversations(activeConversationId);
            });
        }

        // Mobile Back Button
        if (chatBackBtn) {
            chatBackBtn.addEventListener("click", () => {
                if (appContainer) {
                    appContainer.classList.remove("mobile-chat-open");
                }
            });
        }

        // Machinery Badge Details Click
        if (chatMachineryBadge) {
            chatMachineryBadge.addEventListener("click", () => {
                if (activeConversation) {
                    openBookingModal(activeConversation);
                }
            });
        }

        // Booking Dialog Close
        if (bookingDialogCloseBtn) {
            bookingDialogCloseBtn.addEventListener("click", () => {
                bookingDetailsDialog?.close();
            });
        }

        if (bookingDetailsDialog) {
            bookingDetailsDialog.addEventListener("click", (e) => {
                if (e.target === bookingDetailsDialog) {
                    bookingDetailsDialog.close();
                }
            });
        }

        // Emoji Picker Toggle
        if (chatEmojiBtn && chatEmojiPopover) {
            chatEmojiBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                const isHidden = chatEmojiPopover.hasAttribute("hidden");
                if (isHidden) {
                    chatEmojiPopover.removeAttribute("hidden");
                } else {
                    chatEmojiPopover.setAttribute("hidden", "");
                }
            });

            // Insert emoji cell
            chatEmojiPopover.querySelectorAll(".emoji-cell").forEach(cell => {
                cell.addEventListener("click", (e) => {
                    e.stopPropagation();
                    const emoji = cell.getAttribute("data-emoji");
                    if (emoji && chatMessageInput) {
                        chatMessageInput.value += emoji;
                        chatMessageInput.focus();
                        chatMessageInput.dispatchEvent(new Event("input"));
                    }
                });
            });

            // Close popover when clicking anywhere else
            document.addEventListener("click", (e) => {
                if (!chatEmojiPopover.contains(e.target) && e.target !== chatEmojiBtn) {
                    chatEmojiPopover.setAttribute("hidden", "");
                }
            });
        }

        // File Attachment
        if (chatAttachBtn && chatFileInput) {
            chatAttachBtn.addEventListener("click", () => chatFileInput.click());

            chatFileInput.addEventListener("change", () => {
                if (chatFileInput.files && chatFileInput.files[0]) {
                    attachedFile = chatFileInput.files[0];
                    if (chatAttachmentName) chatAttachmentName.textContent = attachedFile.name;
                    if (chatAttachmentChip) chatAttachmentChip.style.display = "inline-flex";
                    if (chatMessageInput) chatMessageInput.focus();
                }
            });
        }

        if (chatRemoveAttachmentBtn) {
            chatRemoveAttachmentBtn.addEventListener("click", clearAttachment);
        }

        // Chat Form Submission
        if (chatMessageForm) {
            chatMessageForm.addEventListener("submit", (e) => {
                e.preventDefault();
                sendMessage();
            });
        }

        // Chat Textarea Auto-expand & Enter shortcut
        if (chatMessageInput) {
            chatMessageInput.addEventListener("input", () => {
                chatMessageInput.style.height = "auto";
                chatMessageInput.style.height = `${Math.min(chatMessageInput.scrollHeight, 120)}px`;
                if (chatCharCount) {
                    chatCharCount.textContent = `${chatMessageInput.value.length} / 2000`;
                }
            });

            chatMessageInput.addEventListener("keydown", (e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                }
            });
        }

        // Self Online/Offline Visibility Toggle
        if (selfPresenceToggleBtn) {
            selfPresenceToggleBtn.addEventListener("click", async () => {
                const currentlyOnline = selfPresence.chat_status !== "offline" && selfPresence.is_online !== false;
                const nextStatus = currentlyOnline ? "offline" : "online";
                await sendPresenceUpdate(nextStatus, true);
                loadConversations(activeConversationId);
            });
        }

        // Chat Options Popover Menu
        function closeChatOptionsMenu() {
            if (chatOptionsMenu) chatOptionsMenu.setAttribute("hidden", "");
            if (chatOptionsBtn) chatOptionsBtn.setAttribute("aria-expanded", "false");
        }

        if (chatOptionsBtn && chatOptionsMenu) {
            chatOptionsBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                const isHidden = chatOptionsMenu.hasAttribute("hidden");
                if (isHidden) {
                    chatOptionsMenu.removeAttribute("hidden");
                    chatOptionsBtn.setAttribute("aria-expanded", "true");
                } else {
                    closeChatOptionsMenu();
                }
            });

            document.addEventListener("click", (e) => {
                if (!chatOptionsMenu.contains(e.target) && !chatOptionsBtn.contains(e.target)) {
                    closeChatOptionsMenu();
                }
            });

            document.addEventListener("keydown", (e) => {
                if (e.key === "Escape") closeChatOptionsMenu();
            });
        }

        if (chatOptDetailsBtn) {
            chatOptDetailsBtn.addEventListener("click", () => {
                closeChatOptionsMenu();
                if (activeConversation) openBookingModal(activeConversation);
            });
        }

        if (chatOptRefreshBtn) {
            chatOptRefreshBtn.addEventListener("click", async () => {
                closeChatOptionsMenu();
                await loadConversations(activeConversationId);
                if (activeConversationId) {
                    await loadConversationMessages(activeConversationId);
                }
            });
        }

        if (chatOptScrollBtn) {
            chatOptScrollBtn.addEventListener("click", () => {
                closeChatOptionsMenu();
                scrollToBottom(true);
            });
        }

        if (chatOptTogglePresenceBtn) {
            chatOptTogglePresenceBtn.addEventListener("click", async () => {
                closeChatOptionsMenu();
                const currentlyOnline = selfPresence.chat_status !== "offline" && selfPresence.is_online !== false;
                await sendPresenceUpdate(currentlyOnline ? "offline" : "online", true);
                loadConversations(activeConversationId);
            });
        }

        // Cleanup timers & mark offline on unload/pagehide
        if (presenceTimer) clearInterval(presenceTimer);
        presenceTimer = window.setInterval(() => {
            if (!document.hidden && selfPresence.chat_status !== "offline") {
                sendPresenceUpdate("online", false);
            }
        }, 25000);

        window.addEventListener("pagehide", () => {
            sendPresenceUpdate("offline", false, { keepalive: true });
        });

        window.addEventListener("beforeunload", () => {
            if (chatPollTimer) clearInterval(chatPollTimer);
            if (listPollTimer) clearInterval(listPollTimer);
            if (presenceTimer) clearInterval(presenceTimer);
        });

        window.addEventListener("languageChanged", () => {
            renderConversationsList();
            if (activeConversation) {
                updateActiveChatHeader(activeConversation);
            }
        });
    }

    // -------------------------------------------------------------------------
    // 12. URL Parameter Routing (Direct Conversation or Machinery Linking)
    // -------------------------------------------------------------------------
    async function initializeFromUrl() {
        const params = new URLSearchParams(window.location.search);
        const conversationIdParam = params.get("conversation_id");
        const machineryIdParam = params.get("machinery_id");
        const farmerIdParam = params.get("farmer_id");

        // If conversation_id was passed, attempt direct selection first
        if (conversationIdParam) {
            await loadConversations(conversationIdParam);
            if (activeConversationId) {
                startListPolling();
                return;
            }
        }

        // If machinery_id was passed, open or create conversation first
        if (machineryIdParam) {
            try {
                const payload = { machinery_id: Number(machineryIdParam) };
                if (farmerIdParam) payload.farmer_id = Number(farmerIdParam);

                const data = await AgriMachApi.request("/chat/conversations", {
                    method: "POST",
                    headers: authHeaders(),
                    body: JSON.stringify(payload)
                });

                if (data?.conversation?.id) {
                    await loadConversations(data.conversation.id);
                    startListPolling();
                    return;
                }
            } catch (err) {
                console.error("Could not initiate conversation for machinery:", err);
            }
        }

        // Load conversation list and select target if specified
        await loadConversations(conversationIdParam);
        startListPolling();
    }

    // -------------------------------------------------------------------------
    // 13. Application Boot
    // -------------------------------------------------------------------------
    setupTopHeader();
    setupEventListeners();
    sendPresenceUpdate("online", false);
    initializeFromUrl();
    window.AgriMachNetwork?.registerRefresh?.("messages-app", async () => {
        await loadConversations(activeConversationId);
        if (activeConversationId) {
            await loadConversationMessages(activeConversationId);
        }
    });

})();
