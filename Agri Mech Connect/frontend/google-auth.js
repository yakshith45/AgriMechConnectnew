/**
 * AgriMachConnect - Google Identity Services (GIS) OAuth 2.0 Client
 * Handles Google Sign-In, New User Role Onboarding, and Secure Account Linking.
 */
(function (window) {
    "use strict";

    let googleClientId = null;
    let isGisInitialized = false;
    let lastGoogleCredential = null;
    let lastGoogleProfile = null;
    let lastTempToken = null;

    /**
     * Retrieve configured Google Client ID from backend
     */
    async function fetchGoogleClientId() {
        if (googleClientId) return googleClientId;

        // Check meta tag fallback first
        const metaTag = document.querySelector('meta[name="google-signin-client_id"]');
        if (metaTag && metaTag.content && !metaTag.content.startsWith("your_")) {
            googleClientId = metaTag.content;
            return googleClientId;
        }

        try {
            if (window.AgriMachApi) {
                const data = await window.AgriMachApi.request("/auth/google/client-id", { timeoutMs: 4000 });
                if (data && data.clientId) {
                    googleClientId = data.clientId;
                    return googleClientId;
                }
            }
        } catch (e) {
            console.warn("Could not fetch Google Client ID from backend config:", e.message);
        }

        // Fallback default client ID
        googleClientId = "1084282498273-agrimachconnect.apps.googleusercontent.com";
        return googleClientId;
    }

    /**
     * Load Google Identity Services SDK script
     */
    function loadGoogleGisScript() {
        return new Promise((resolve) => {
            if (window.google && window.google.accounts && window.google.accounts.id) {
                return resolve();
            }
            const existingScript = document.querySelector('script[src*="accounts.google.com/gsi/client"]');
            if (existingScript) {
                existingScript.addEventListener("load", () => resolve());
                return;
            }
            const script = document.createElement("script");
            script.src = "https://accounts.google.com/gsi/client";
            script.async = true;
            script.defer = true;
            script.onload = () => resolve();
            script.onerror = () => {
                console.warn("Google Identity Services script failed to load (offline or blocked).");
                resolve();
            };
            document.head.appendChild(script);
        });
    }

    /**
     * Initialize Google Identity Services
     */
    async function initGoogleAuth() {
        await loadGoogleGisScript();
        const clientId = await fetchGoogleClientId();

        if (window.google && window.google.accounts && window.google.accounts.id && clientId) {
            try {
                window.google.accounts.id.initialize({
                    client_id: clientId,
                    callback: handleGoogleCredentialResponse,
                    auto_select: false,
                    cancel_on_tap_outside: true
                });
                isGisInitialized = true;

                // Render invisible container for fallback click targeting if needed
                const hiddenMount = document.getElementById("gsiHiddenMount");
                if (hiddenMount) {
                    window.google.accounts.id.renderButton(hiddenMount, {
                        type: "standard",
                        theme: "outline",
                        size: "large"
                    });
                }
            } catch (err) {
                console.warn("GIS initialization error:", err);
            }
        }

        // Attach event listener to visible Google button
        const googleBtn = document.getElementById("googleSignInBtn");
        if (googleBtn) {
            googleBtn.addEventListener("click", onGoogleBtnClick);
        }
    }

    /**
     * Handle click on "Continue with Google" button
     */
    async function onGoogleBtnClick(event) {
        if (event) event.preventDefault();
        const googleBtn = document.getElementById("googleSignInBtn");
        const originalText = googleBtn ? googleBtn.querySelector(".btn-google-text")?.textContent : "";

        if (googleBtn) {
            googleBtn.classList.add("btn-loading");
        }

        // Try GIS prompt
        if (window.google && window.google.accounts && window.google.accounts.id && isGisInitialized) {
            try {
                window.google.accounts.id.prompt((notification) => {
                    if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
                        // If One Tap is suppressed, click hidden rendered button if available
                        const hiddenBtn = document.querySelector("#gsiHiddenMount div[role='button']");
                        if (hiddenBtn) {
                            hiddenBtn.click();
                        } else {
                            showGoogleFallbackPrompt();
                        }
                    }
                    if (googleBtn) googleBtn.classList.remove("btn-loading");
                });
                return;
            } catch (err) {
                console.warn("google.accounts.id.prompt error:", err);
            }
        }

        // Fallback for development/testing if external Google CDN is unreachable
        if (googleBtn) googleBtn.classList.remove("btn-loading");
        showGoogleFallbackPrompt();
    }

    /**
     * Handle the credential response returned by Google Identity Services
     */
    async function handleGoogleCredentialResponse(response) {
        if (!response || !response.credential) {
            displayAuthError("Google authentication did not return a valid credential token.");
            return;
        }

        const credential = response.credential;
        lastGoogleCredential = credential;

        // Gather context from page
        let role = null;
        let phone = null;
        let termsAccepted = true;

        const roleInput = document.querySelector('input[name="role"]:checked');
        if (roleInput) {
            role = roleInput.value;
        } else {
            const activeRoleCard = document.querySelector('.login-role-card.is-active');
            if (activeRoleCard) {
                role = activeRoleCard.getAttribute('data-role');
            } else {
                role = localStorage.getItem("preferred_role") || "farmer";
            }
        }

        const phoneInput = document.getElementById("phoneNumber");
        if (phoneInput && phoneInput.value) {
            phone = phoneInput.value.trim();
        }

        const termsInput = document.getElementById("termsCheckbox");
        if (termsInput) {
            termsAccepted = termsInput.checked;
        }

        displayAuthMessage("Authenticating with Google...", "info");

        try {
            const data = await window.AgriMachApi.request("/auth/google", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    credential,
                    role,
                    phone,
                    termsAccepted
                })
            });

            // Case 1: Account linking required (existing email user)
            if (data.status === "linking_required" || data.code === "ACCOUNT_LINKING_REQUIRED") {
                openAccountLinkingModal(data.email, credential);
                return;
            }

            // Case 2: New Google user needs role selection
            if (data.status === "needs_role" || data.code === "GOOGLE_REGISTRATION_REQUIRED") {
                lastTempToken = data.tempToken;
                lastGoogleProfile = data.googleProfile;
                openGoogleRoleSetupModal(data.googleProfile, data.tempToken);
                return;
            }

            // Case 3: Successful login or registration!
            if (data.token && data.user) {
                handleAuthSuccess(data);
            }
        } catch (error) {
            console.error("Google authentication error:", error);
            displayAuthError(error.message || "Google authentication failed.");
        }
    }

    /**
     * Handle successful login or registration
     */
    function handleAuthSuccess(data) {
        const user = data.user;
        const isOwner = user.role === "owner";
        const i18n = window.AgriMachI18n;

        localStorage.setItem("token", data.token);
        localStorage.setItem("user", JSON.stringify(user));
        localStorage.setItem("preferred_role", user.role);

        // Highlight role card if present
        if (typeof window.highlightLoginRole === "function") {
            window.highlightLoginRole(user.role, true);
        }

        // Show login success dialog if on login page
        const loginSuccess = document.getElementById("loginSuccess");
        const roleBadge = document.getElementById("loginSuccessRoleBadge");
        const roleIcon = document.getElementById("loginSuccessRoleIcon");
        const roleText = document.getElementById("loginSuccessRoleText");
        const subtitle = document.getElementById("loginSuccessSubtitle");

        const roleLabel = isOwner
            ? (i18n ? i18n.t("roles.owner", "Machinery Owner") : "Machinery Owner")
            : (i18n ? i18n.t("roles.farmer", "Farmer") : "Farmer");

        if (roleBadge && roleIcon && roleText) {
            roleBadge.className = `login-success-role-badge ${isOwner ? "role-owner" : "role-farmer"}`;
            roleIcon.textContent = isOwner ? "🚜" : "🌾";
            roleText.textContent = `${roleLabel} Account`;
        }

        if (subtitle) {
            const nameDisplay = user.name ? `, ${user.name}` : "";
            subtitle.textContent = `Welcome${nameDisplay}! Redirecting to dashboard...`;
        }

        if (loginSuccess) {
            loginSuccess.hidden = false;
        }

        displayAuthMessage(`Google sign-in successful! Redirecting as ${roleLabel}...`, "success");

        const safeRedirect = window.AgriMachApi?.getSafeRedirectTarget?.() || null;
        let targetUrl = data.redirectUrl || (isOwner ? "owner-dashboard.html" : "farmer-dashboard.html");
        if (safeRedirect) {
            if (targetUrl.startsWith("select-role-location.html")) {
                const sep = targetUrl.includes("?") ? "&" : "?";
                targetUrl = `${targetUrl}${sep}redirect=${encodeURIComponent(safeRedirect)}`;
            } else if (!isOwner && targetUrl === "farmer-dashboard.html") {
                targetUrl = safeRedirect;
            }
        }
        window.setTimeout(() => {
            window.location.assign(targetUrl);
        }, 800);
    }

    /**
     * Open Account Linking Modal (Enter password to link Google to existing email account)
     */
    function openAccountLinkingModal(email, credential) {
        let modal = document.getElementById("googleLinkModal");
        if (!modal) {
            modal = createLinkModal();
            document.body.appendChild(modal);
        }

        document.getElementById("linkModalEmail").textContent = email;
        const passInput = document.getElementById("linkModalPassword");
        if (passInput) passInput.value = "";
        const feedback = document.getElementById("linkModalFeedback");
        if (feedback) feedback.textContent = "";

        modal.hidden = false;

        const form = document.getElementById("googleLinkForm");
        form.onsubmit = async (e) => {
            e.preventDefault();
            const password = passInput.value;
            const submitBtn = document.getElementById("linkModalSubmitBtn");
            submitBtn.disabled = true;
            submitBtn.textContent = "Verifying...";
            feedback.className = "form-feedback";
            feedback.textContent = "";

            try {
                const data = await window.AgriMachApi.request("/auth/google/link", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ credential, email, password })
                });

                modal.hidden = true;
                handleAuthSuccess(data);
            } catch (err) {
                feedback.className = "form-feedback error";
                feedback.textContent = err.message || "Invalid password for account linking.";
                submitBtn.disabled = false;
                submitBtn.textContent = "Link Account & Continue";
            }
        };
    }

    function createLinkModal() {
        const wrap = document.createElement("div");
        wrap.id = "googleLinkModal";
        wrap.className = "auth-modal-overlay";
        wrap.hidden = true;
        wrap.innerHTML = `
            <div class="auth-modal-dialog" role="dialog" aria-labelledby="linkModalTitle" aria-modal="true">
                <button type="button" class="auth-modal-close" onclick="document.getElementById('googleLinkModal').hidden = true" aria-label="Close">✕</button>
                <div class="auth-modal-header">
                    <div class="auth-modal-icon">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
                    </div>
                    <h2 id="linkModalTitle" class="auth-modal-title">Link Existing Account</h2>
                    <p class="auth-modal-subtitle">An account already exists for <strong id="linkModalEmail" style="color:#ffd768;"></strong>. Enter your password to securely connect Google Sign-In.</p>
                </div>
                <form id="googleLinkForm">
                    <div class="form-group">
                        <label for="linkModalPassword">Existing Account Password</label>
                        <div class="login-input-wrap">
                            <input type="password" id="linkModalPassword" placeholder="Enter your password" required autocomplete="current-password">
                        </div>
                    </div>
                    <p id="linkModalFeedback" class="form-feedback" role="alert"></p>
                    <button type="submit" id="linkModalSubmitBtn" class="btn btn-accent" style="width:100%; margin-top:14px;">Link Account &amp; Continue</button>
                </form>
            </div>
        `;
        return wrap;
    }

    /**
     * Open Google Role & Profile Setup Modal for new Google users
     */
    function openGoogleRoleSetupModal(profile, tempToken) {
        let modal = document.getElementById("googleRoleSetupModal");
        if (!modal) {
            modal = createRoleSetupModal();
            document.body.appendChild(modal);
        }

        const nameEl = document.getElementById("setupModalName");
        if (nameEl) nameEl.textContent = profile?.name || "Farmer";
        const emailEl = document.getElementById("setupModalEmail");
        if (emailEl) emailEl.textContent = profile?.email || "";

        const avatarImg = document.getElementById("setupModalAvatar");
        if (avatarImg) {
            if (profile?.picture) {
                avatarImg.src = profile.picture;
                avatarImg.hidden = false;
            } else {
                avatarImg.hidden = true;
            }
        }

        modal.hidden = false;

        const form = document.getElementById("googleRoleSetupForm");
        form.onsubmit = async (e) => {
            e.preventDefault();
            const selectedRole = form.querySelector('input[name="setupRole"]:checked')?.value || "farmer";
            const phone = document.getElementById("setupModalPhone")?.value?.trim() || "";
            const termsAccepted = document.getElementById("setupModalTerms")?.checked;
            const feedback = document.getElementById("setupModalFeedback");
            const submitBtn = document.getElementById("setupModalSubmitBtn");

            if (!termsAccepted) {
                feedback.className = "form-feedback error";
                feedback.textContent = "Please agree to the Terms & Conditions and Privacy Policy.";
                return;
            }

            submitBtn.disabled = true;
            submitBtn.textContent = "Creating Account...";
            feedback.className = "form-feedback";
            feedback.textContent = "";

            try {
                const data = await window.AgriMachApi.request("/auth/google/complete-registration", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        tempToken,
                        role: selectedRole,
                        phone,
                        termsAccepted: true
                    })
                });

                modal.hidden = true;
                handleAuthSuccess(data);
            } catch (err) {
                feedback.className = "form-feedback error";
                feedback.textContent = err.message || "Registration could not be completed.";
                submitBtn.disabled = false;
                submitBtn.textContent = "Complete Account Setup";
            }
        };
    }

    function createRoleSetupModal() {
        const wrap = document.createElement("div");
        wrap.id = "googleRoleSetupModal";
        wrap.className = "auth-modal-overlay";
        wrap.hidden = true;
        wrap.innerHTML = `
            <div class="auth-modal-dialog" role="dialog" aria-labelledby="setupModalTitle" aria-modal="true">
                <button type="button" class="auth-modal-close" onclick="document.getElementById('googleRoleSetupModal').hidden = true" aria-label="Close">✕</button>
                <div class="auth-modal-header">
                    <div style="display:flex; align-items:center; gap:12px; margin-bottom:12px;">
                        <img id="setupModalAvatar" src="" alt="Google Avatar" style="width:44px; height:44px; border-radius:50%; border:2px solid #34d399; object-fit:cover;" hidden>
                        <div>
                            <h3 id="setupModalName" style="margin:0; font-size:1.1rem; color:#ffffff;"></h3>
                            <small id="setupModalEmail" style="color:rgba(236,253,245,0.7);"></small>
                        </div>
                    </div>
                    <h2 id="setupModalTitle" class="auth-modal-title">Complete Your Google Registration</h2>
                    <p class="auth-modal-subtitle">User roles are permanent and cannot be changed after registration. Choose carefully.</p>
                </div>
                <form id="googleRoleSetupForm">
                    <div class="form-group">
                        <label style="font-weight:700; margin-bottom:8px; display:block;">Select Account Role</label>
                        <div class="setup-role-picker" style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">
                            <label class="setup-role-opt" style="cursor:pointer; padding:12px; border-radius:12px; border:1.5px solid rgba(52,211,153,0.4); background:rgba(4,42,27,0.7); display:flex; flex-direction:column; gap:4px;">
                                <div style="display:flex; align-items:center; gap:8px;">
                                    <input type="radio" name="setupRole" value="farmer" checked>
                                    <strong style="color:#d1fae5;">🌾 Farmer</strong>
                                </div>
                                <small style="color:rgba(236,253,245,0.7); font-size:0.75rem;">Rent machinery</small>
                            </label>
                            <label class="setup-role-opt" style="cursor:pointer; padding:12px; border-radius:12px; border:1.5px solid rgba(255,211,91,0.4); background:rgba(11,70,43,0.7); display:flex; flex-direction:column; gap:4px;">
                                <div style="display:flex; align-items:center; gap:8px;">
                                    <input type="radio" name="setupRole" value="owner">
                                    <strong style="color:#fef08a;">🚜 Owner</strong>
                                </div>
                                <small style="color:rgba(255,211,91,0.7); font-size:0.75rem;">Manage fleet</small>
                            </label>
                        </div>
                    </div>
                    <div class="form-group" style="margin-top:14px;">
                        <label for="setupModalPhone">Mobile Number (Optional)</label>
                        <div class="login-input-wrap">
                            <input type="tel" id="setupModalPhone" placeholder="e.g. +91 98765 43210" autocomplete="tel">
                        </div>
                    </div>
                    <div class="form-group" style="margin:14px 0;">
                        <label style="display:flex; align-items:flex-start; gap:8px; font-size:0.85rem; color:#e2e8f0; cursor:pointer;">
                            <input type="checkbox" id="setupModalTerms" checked required style="margin-top:3px;">
                            <span>I have read and agree to the <a href="terms-and-conditions.html" target="_blank" style="color:#ffd768;">Terms &amp; Conditions</a> and <a href="privacy-policy.html" target="_blank" style="color:#ffd768;">Privacy Policy</a>.</span>
                        </label>
                    </div>
                    <p id="setupModalFeedback" class="form-feedback" role="alert"></p>
                    <button type="submit" id="setupModalSubmitBtn" class="btn btn-accent" style="width:100%;">Complete Account Setup</button>
                </form>
            </div>
        `;
        return wrap;
    }

    /**
     * Fallback prompt for local development/testing without external Google connectivity
     */
    function showGoogleFallbackPrompt() {
        const email = prompt("Enter Google Account Email for Sign-In testing (e.g. farmer.google@gmail.com):");
        if (!email || !email.trim()) return;

        const role = localStorage.getItem("preferred_role") || "farmer";
        const name = email.split("@")[0].replace(/[._]/g, " ");

        // Build a client-signed test token accepted by backend when ALLOW_TEST_GOOGLE_TOKENS is active
        const testPayload = {
            is_test_token: true,
            sub: "google_sub_" + Math.abs(hashCode(email)),
            email: email.trim().toLowerCase(),
            name: name.charAt(0).toUpperCase() + name.slice(1),
            picture: "https://lh3.googleusercontent.com/a/default-user=s96-c",
            iss: "accounts.google.com",
            aud: googleClientId,
            exp: Math.floor(Date.now() / 1000) + 3600
        };

        const mockCredential = createUnsignedJwt(testPayload);
        handleGoogleCredentialResponse({ credential: mockCredential });
    }

    function hashCode(str) {
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            hash = ((hash << 5) - hash) + str.charCodeAt(i);
            hash |= 0;
        }
        return hash;
    }

    function createUnsignedJwt(payload) {
        const header = { alg: "none", typ: "JWT" };
        const b64Header = btoa(JSON.stringify(header)).replace(/=/g, "");
        const b64Payload = btoa(JSON.stringify(payload)).replace(/=/g, "");
        return `${b64Header}.${b64Payload}.mock_sig`;
    }

    function displayAuthError(msg) {
        const feedback = document.getElementById("loginMessage") || document.getElementById("registrationFeedback");
        if (feedback) {
            feedback.className = "form-feedback error";
            feedback.textContent = msg;
        } else {
            alert(msg);
        }
    }

    function displayAuthMessage(msg, type = "info") {
        const feedback = document.getElementById("loginMessage") || document.getElementById("registrationFeedback");
        if (feedback) {
            feedback.className = `form-feedback ${type}`;
            feedback.textContent = msg;
        }
    }

    // Public API
    window.AgriMachGoogleAuth = {
        init: initGoogleAuth,
        handleCredential: handleGoogleCredentialResponse,
        getGoogleClientId: fetchGoogleClientId
    };

    // Auto-init on DOMContentLoaded
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initGoogleAuth);
    } else {
        initGoogleAuth();
    }

})(window);

