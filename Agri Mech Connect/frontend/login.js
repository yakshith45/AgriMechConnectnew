const loginForm = document.getElementById("loginForm");
const loginMessage = document.getElementById("loginMessage");
const loginSuccess = document.getElementById("loginSuccess");
let loginRedirectStarted = false;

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

function normalizeUserSession(user) {
    if (!user || typeof user !== "object") {
        return null;
    }

    const rawRole = typeof user.role === "string" ? user.role.trim().toLowerCase() : "";
    if (!["farmer", "owner"].includes(rawRole)) {
        return null;
    }

    return {
        ...user,
        role: rawRole,
        permitted_roles: [rawRole],
        allowed_roles: [rawRole]
    };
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
        }
    });

    card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            const role = card.getAttribute("data-role");
            if (role) {
                highlightLoginRole(role, true);
            }
        }
    });
});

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
})();

if (loginForm) {
    loginForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        if (loginRedirectStarted) {
            return;
        }

        const message = loginMessage;
        const submitButton = document.getElementById("loginSubmitBtn");
        if (!message || !submitButton) {
            return;
        }

        const originalButtonText = submitButton.textContent;
        const email = document.getElementById("loginEmail").value.trim();
        const password = document.getElementById("loginPassword").value;

        submitButton.disabled = true;
        submitButton.textContent = "Logging in...";
        message.className = "form-feedback";
        message.textContent = "";

        try {
            const data = await AgriMachApi.request("/auth/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email, password })
            });

            const sessionUser = normalizeUserSession(data?.user);
            if (!data?.token || !sessionUser) {
                message.className = "form-feedback error";
                message.textContent = "The server returned an incomplete account session. Please try again.";
                submitButton.disabled = false;
                submitButton.textContent = originalButtonText;
                return;
            }

            localStorage.setItem("token", data.token);
            localStorage.setItem("user", JSON.stringify(sessionUser));
            localStorage.removeItem("rolePermissionsToken");

            loginRedirectStarted = true;

            // Highlight the exact authenticated role card!
            const authenticatedRole = sessionUser.role; // "owner" or "farmer"
            highlightLoginRole(authenticatedRole, true);

            const i18n = window.AgriMachI18n;
            const isOwner = authenticatedRole === "owner";
            const roleLabel = isOwner
                ? (i18n ? i18n.t("roles.owner", "Machinery Owner") : "Machinery Owner")
                : (i18n ? i18n.t("roles.farmer", "Farmer") : "Farmer");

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

            window.setTimeout(() => {
                if (sessionUser.role === "owner") {
                    window.location.assign("owner-dashboard.html");
                } else {
                    window.location.assign("farmer-dashboard.html");
                }
            }, 900);
        } catch (error) {
            console.error("Login request failed:", error);
            message.className = "form-feedback error";
            message.textContent = error instanceof Error
                ? error.message
                : "Login could not be completed.";
            submitButton.disabled = false;
            submitButton.textContent = originalButtonText;
        }
    });
}
