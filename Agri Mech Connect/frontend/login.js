const loginForm = document.getElementById("loginForm");
const loginMessage = document.getElementById("loginMessage");
const loginSuccess = document.getElementById("loginSuccess");
let loginRedirectStarted = false;
let isLoginSubmitting = false;

const passwordToggle = document.getElementById("loginPasswordToggle");
const passwordInput = document.getElementById("loginPassword");
if (passwordToggle && passwordInput) {
    passwordToggle.addEventListener("click", () => {
        const showPassword = passwordInput.type === "password";
        passwordInput.type = showPassword ? "text" : "password";
        passwordToggle.textContent = showPassword ? "Hide" : "Show";
        passwordToggle.setAttribute("aria-pressed", String(showPassword));
        passwordInput.focus();
    });
}

if (new URLSearchParams(window.location.search).get("permissionsRefresh") === "required" && loginMessage) {
    loginMessage.className = "form-feedback error";
    loginMessage.textContent = "Your backend could not refresh account permissions. Log in again to load your latest session.";
}

function normalizeLoginRole(role) {
    const rawRole = typeof role === "string" ? role.trim().toLowerCase() : "";
    if (rawRole === "owner" || rawRole === "machinery_owner") return "owner";
    if (rawRole === "farmer") return "farmer";
    return null;
}

function formatRoleLabel(role) {
    const i18n = window.AgriMachI18n;
    if (role === "owner") {
        return i18n ? i18n.t("roles.owner", "Machinery Owner") : "Machinery Owner";
    }
    return i18n ? i18n.t("roles.farmer", "Farmer") : "Farmer";
}

function normalizeUserSession(user) {
    if (!user || typeof user !== "object") {
        return null;
    }

    const rawRole = normalizeLoginRole(user.role);
    if (!rawRole) {
        return null;
    }

    return {
        ...user,
        role: rawRole,
        permitted_roles: [rawRole],
        allowed_roles: [rawRole]
    };
}

function getSelectedLoginRole() {
    const farmerCard = document.getElementById("roleCardFarmer");
    const ownerCard = document.getElementById("roleCardOwner");
    const ownerActive = ownerCard && (
        ownerCard.classList?.contains("is-active") ||
        ownerCard.getAttribute?.("aria-checked") === "true"
    );
    const farmerActive = farmerCard && (
        farmerCard.classList?.contains("is-active") ||
        farmerCard.getAttribute?.("aria-checked") === "true"
    );

    if (ownerActive && !farmerActive) return "owner";
    if (farmerActive && !ownerActive) return "farmer";

    const activeCard = document.querySelector?.(".login-role-card.is-active");
    return normalizeLoginRole(activeCard?.getAttribute?.("data-role"));
}

function setLoginFeedback(messageEl, text, isError = false) {
    if (!messageEl) return;
    messageEl.className = text ? `form-feedback ${isError ? "error" : "success"}` : "form-feedback";
    messageEl.textContent = text;
}

function setLoginButtonLoading(submitButton, isLoading, fallbackLabel = "Log in") {
    if (!submitButton) return;
    submitButton.disabled = Boolean(isLoading);
    submitButton.setAttribute?.("aria-busy", isLoading ? "true" : "false");
    submitButton.classList?.toggle?.("is-loading", Boolean(isLoading));

    if (isLoading) {
        if (typeof document.createElement === "function" && typeof submitButton.replaceChildren === "function") {
            const spinner = document.createElement("span");
            spinner.className = "amc-btn-spinner";
            spinner.setAttribute("aria-hidden", "true");
            const label = document.createElement("span");
            label.textContent = "Logging in...";
            submitButton.replaceChildren(spinner, label);
        } else {
            submitButton.textContent = "Logging in...";
        }
        return;
    }

    submitButton.textContent = fallbackLabel;
}

function formatLoginErrorMessage(error) {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
        return "You are currently offline. Check your internet connection and try again.";
    }
    if (error?.isOffline) {
        return error.message || "You are currently offline. Check your internet connection and try again.";
    }
    if (error?.isTimeout) {
        return "Login request timed out. Make sure the backend server and database are running, then try again.";
    }
    if (error?.isNetworkError) {
        return error.message || "Unable to connect to the AgriMachConnect server. Ensure the backend server is running and try again.";
    }
    if (typeof error?.data?.message === "string" && error.data.message.trim()) {
        return error.data.message.trim();
    }
    if (typeof error?.status === "number" && error.status >= 500) {
        return "Server error while logging in. Please verify the backend and database connection and try again.";
    }
    if (error instanceof Error && error.message) {
        return error.message;
    }
    return "Login could not be completed. Please try again.";
}

function resolvePostLoginRedirect(role) {
    if (role === "owner") {
        const ownerTarget = (pendingRedirect && (
            pendingRedirect.startsWith("add-machinery.html") ||
            pendingRedirect.startsWith("owner-dashboard.html") ||
            pendingRedirect.startsWith("owner-booking-requests.html") ||
            pendingRedirect.startsWith("messages.html")
        ))
            ? pendingRedirect
            : "owner-dashboard.html";
        return ownerTarget;
    }

    if (pendingRedirect && (
        pendingRedirect.startsWith("owner-dashboard.html") ||
        pendingRedirect.startsWith("add-machinery.html") ||
        pendingRedirect.startsWith("owner-booking-requests.html")
    )) {
        return "farmer-dashboard.html";
    }
    return pendingRedirect || "farmer-dashboard.html";
}

/**
 * Highlights Machinery Owner or Farmer role card and updates state
 */
function highlightLoginRole(role, triggerPulse = false) {
    const isOwner = role === "owner" || role === "machinery_owner";
    const farmerCard = document.getElementById("roleCardFarmer");
    const ownerCard = document.getElementById("roleCardOwner");

    if (farmerCard && ownerCard) {
        farmerCard.classList.toggle("is-active", !isOwner);
        farmerCard.setAttribute("aria-checked", String(!isOwner));
        ownerCard.classList.toggle("is-active", isOwner);
        ownerCard.setAttribute("aria-checked", String(isOwner));

        farmerCard.classList.remove("role-pulse");
        ownerCard.classList.remove("role-pulse");

        if (triggerPulse) {
            const activeCard = isOwner ? ownerCard : farmerCard;
            void activeCard.offsetWidth; // trigger reflow for animation restart
            activeCard.classList.add("role-pulse");
        }
    }

    try {
        localStorage.setItem("preferred_role", isOwner ? "owner" : "farmer");
    } catch {
        // Safe in private browsing
    }
}

// Wire interactive role cards click and keyboard navigation
document.querySelectorAll(".login-role-card").forEach(card => {
    card.addEventListener("click", () => {
        const role = card.getAttribute("data-role");
        if (role) {
            highlightLoginRole(role, true);
            if (loginMessage?.classList?.contains("error")) {
                setLoginFeedback(loginMessage, "");
            }
        }
    });

    card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            const role = card.getAttribute("data-role");
            if (role) {
                highlightLoginRole(role, true);
                if (loginMessage?.classList?.contains("error")) {
                    setLoginFeedback(loginMessage, "");
                }
            }
        }
    });
});

const pendingRedirect = window.AgriMachApi?.getSafeRedirectTarget?.() || null;

// Auto-detect role on initial page load from URL or saved session
(function initRoleSelection() {
    const urlRole = new URLSearchParams(window.location.search).get("role");
    if (urlRole === "owner" || urlRole === "machinery_owner") {
        highlightLoginRole("owner");
    } else if (urlRole === "farmer") {
        highlightLoginRole("farmer");
    } else {
        const savedRole = localStorage.getItem("preferred_role");
        if (savedRole === "owner") {
            highlightLoginRole("owner");
        } else {
            highlightLoginRole("farmer");
        }
    }

    const registerSwitchLink = document.querySelector('.auth-switch a[href^="register.html"]');
    if (registerSwitchLink && pendingRedirect) {
        registerSwitchLink.href = `register.html?role=farmer&redirect=${encodeURIComponent(pendingRedirect)}`;
    }
})();

if (loginForm) {
    loginForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        const message = loginMessage;
        const submitButton = document.getElementById("loginSubmitBtn");
        if (!message || !submitButton) {
            return;
        }
        if (loginRedirectStarted || isLoginSubmitting || submitButton.disabled) {
            return;
        }

        const originalButtonText = (submitButton.textContent || "").trim() || "Log in";
        const selectedRole = getSelectedLoginRole();
        if (!selectedRole) {
            setLoginFeedback(message, "Please select your role: Farmer or Machinery Owner.", true);
            return;
        }

        const email = document.getElementById("loginEmail")?.value?.trim() || "";
        const password = document.getElementById("loginPassword")?.value || "";
        if (!email || !password) {
            setLoginFeedback(message, "Please enter your email address and password.", true);
            return;
        }

        const apiClient = window.AgriMachApi || (typeof AgriMachApi !== "undefined" ? AgriMachApi : null);
        if (!apiClient || typeof apiClient.request !== "function") {
            setLoginFeedback(message, "Authentication client failed to load. Please refresh the page and try again.", true);
            return;
        }

        isLoginSubmitting = true;
        setLoginFeedback(message, "");
        setLoginButtonLoading(submitButton, true, originalButtonText);

        try {
            const data = await apiClient.request("/auth/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email, password, role: selectedRole }),
                noRetry: true
            });

            const sessionUser = normalizeUserSession(data?.user);
            if (!data?.token || !sessionUser) {
                setLoginFeedback(message, "The server returned an incomplete account session. Please try again.", true);
                setLoginButtonLoading(submitButton, false, originalButtonText);
                return;
            }

            if (sessionUser.role !== selectedRole) {
                const actualLabel = formatRoleLabel(sessionUser.role);
                const selectedLabel = formatRoleLabel(selectedRole);
                setLoginFeedback(
                    message,
                    `This account is registered as a ${actualLabel}, not ${selectedLabel}. Please select ${actualLabel} to log in.`,
                    true
                );
                setLoginButtonLoading(submitButton, false, originalButtonText);
                return;
            }

            apiClient.clearUserCache?.();
            localStorage.setItem("token", data.token);
            localStorage.setItem("user", JSON.stringify(sessionUser));
            localStorage.setItem("preferred_role", selectedRole);
            localStorage.removeItem("rolePermissionsToken");

            loginRedirectStarted = true;

            // Highlight the exact authenticated role card!
            const authenticatedRole = sessionUser.role; // "owner" or "farmer"
            highlightLoginRole(authenticatedRole, true);

            const i18n = window.AgriMachI18n;
            const isOwner = authenticatedRole === "owner";
            const roleLabel = formatRoleLabel(authenticatedRole);

            submitButton.textContent = `Logged in as ${roleLabel}! Redirecting...`;

            // Update Login Success Dialog with highlighted role
            const roleBadge = document.getElementById("loginSuccessRoleBadge");
            const roleIcon = document.getElementById("loginSuccessRoleIcon");
            const roleText = document.getElementById("loginSuccessRoleText");
            const subtitle = document.getElementById("loginSuccessSubtitle");

            if (roleBadge && roleIcon && roleText) {
                roleBadge.className = `login-success-role-badge ${isOwner ? "role-owner" : "role-farmer"}`;
                roleIcon.textContent = isOwner ? "🚜" : "🌾";
                roleText.textContent = `${roleLabel} Account`;
            }

            if (subtitle) {
                const nameDisplay = sessionUser.name ? `, ${sessionUser.name}` : "";
                const targetDashboard = isOwner
                    ? (i18n ? i18n.t("nav.ownerDashboard", "Machinery Owner Dashboard") : "Machinery Owner Dashboard")
                    : (i18n ? i18n.t("nav.marketplace", "Farmer Marketplace") : "Farmer Marketplace");
                subtitle.textContent = `Welcome back${nameDisplay}! Redirecting to ${targetDashboard}...`;
            }

            if (loginSuccess) {
                loginSuccess.hidden = false;
            }

            const destination = resolvePostLoginRedirect(authenticatedRole);
            window.setTimeout(() => {
                window.location.assign(destination);
            }, 650);
        } catch (error) {
            console.error("Login request failed:", error);
            setLoginFeedback(message, formatLoginErrorMessage(error), true);
            setLoginButtonLoading(submitButton, false, originalButtonText);
        } finally {
            isLoginSubmitting = false;
        }
    });
}
