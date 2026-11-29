/**
 * AgriMachConnect - Elite Contact Page Controller
 * Handles interactive role selection, resilient clipboard copying, field-level validation,
 * API submission with offline fallback, and direct Gmail / Mailto action suite.
 */

document.addEventListener("DOMContentLoaded", () => {
    const contactForm = document.getElementById("contactForm");
    const contactFeedback = document.getElementById("contactFormFeedback");
    const submitBtn = document.getElementById("contactSubmitBtn");
    const roleTabs = document.querySelectorAll(".ct-role-tab");
    const roleInput = document.getElementById("contactRole");
    const copyEmailBtn = document.getElementById("copyEmailBtn");
    const copyPhoneBtn = document.getElementById("copyPhoneBtn");
    const copyToast = document.getElementById("copyToast");
    const copyToastText = document.getElementById("copyToastText");
    const categorySelect = document.getElementById("contactCategory");
    const formCard = document.querySelector(".ct-form-card");

    const successCard = document.getElementById("contactSuccessCard");
    const successTicketId = document.getElementById("successTicketId");
    const summaryName = document.getElementById("summaryName");
    const summaryTopic = document.getElementById("summaryTopic");
    const successGmailBtn = document.getElementById("successGmailBtn");
    const successMailtoBtn = document.getElementById("successMailtoBtn");
    const successCopyBtn = document.getElementById("successCopyBtn");
    const contactResetBtn = document.getElementById("contactResetBtn");

    const SUPPORT_EMAIL = "sulliayakshith@gmail.com";
    const SUPPORT_PHONE = "+91 94800 00000";

    // 1. Resilient Clipboard Helper
    async function copyToClipboard(text) {
        if (!text) return false;
        try {
            if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
                await navigator.clipboard.writeText(text);
                return true;
            }
        } catch (_) {}

        try {
            const temp = document.createElement("textarea");
            temp.value = text;
            temp.style.position = "fixed";
            temp.style.left = "-9999px";
            temp.style.top = "-9999px";
            temp.setAttribute("readonly", "");
            document.body.appendChild(temp);
            temp.select();
            temp.setSelectionRange(0, 99999);
            const successful = document.execCommand("copy");
            document.body.removeChild(temp);
            if (successful) return true;
        } catch (_) {}

        return false;
    }

    function showToast(message) {
        if (!copyToast) return;
        if (copyToastText && message) {
            copyToastText.textContent = message;
        }
        copyToast.classList.add("show");
        clearTimeout(window.__amcToastTimer);
        window.__amcToastTimer = setTimeout(() => {
            copyToast.classList.remove("show");
        }, 3200);
    }

    // 2. One-Click Copy Email Button
    if (copyEmailBtn) {
        const originalContent = copyEmailBtn.innerHTML;
        copyEmailBtn.addEventListener("click", async () => {
            await copyToClipboard(SUPPORT_EMAIL);
            const copiedText = window.AgriMachI18n ? AgriMachI18n.t("contact.copiedToast", "Email copied to clipboard!") : "Email copied to clipboard!";
            showToast(copiedText);

            copyEmailBtn.style.background = "#E9F8EF";
            copyEmailBtn.style.borderColor = "#059669";
            copyEmailBtn.style.color = "#065f46";
            copyEmailBtn.innerHTML = `
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>
                <span>${window.AgriMachI18n ? AgriMachI18n.t("contact.copiedBtn", "Copied!") : "Copied!"}</span>
            `;

            setTimeout(() => {
                copyEmailBtn.innerHTML = originalContent;
                copyEmailBtn.removeAttribute("style");
            }, 2500);
        });
    }

    // 3. One-Click Copy Phone Button
    if (copyPhoneBtn) {
        const originalPhoneContent = copyPhoneBtn.innerHTML;
        copyPhoneBtn.addEventListener("click", async () => {
            await copyToClipboard(SUPPORT_PHONE);
            const copiedText = window.AgriMachI18n ? AgriMachI18n.t("contact.phoneCopiedToast", "Phone number copied to clipboard!") : "Phone number copied to clipboard!";
            showToast(copiedText);

            copyPhoneBtn.style.background = "#E9F8EF";
            copyPhoneBtn.style.borderColor = "#059669";
            copyPhoneBtn.style.color = "#065f46";
            copyPhoneBtn.innerHTML = `
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>
                <span>${window.AgriMachI18n ? AgriMachI18n.t("contact.copiedBtn", "Copied!") : "Copied!"}</span>
            `;

            setTimeout(() => {
                copyPhoneBtn.innerHTML = originalPhoneContent;
                copyPhoneBtn.removeAttribute("style");
            }, 2500);
        });
    }

    // 4. Role Selection Tabs
    roleTabs.forEach(tab => {
        tab.addEventListener("click", () => {
            roleTabs.forEach(t => {
                t.classList.remove("active");
                t.setAttribute("aria-selected", "false");
            });
            tab.classList.add("active");
            tab.setAttribute("aria-selected", "true");

            const selectedRole = tab.dataset.role || "farmer";
            if (roleInput) roleInput.value = selectedRole;

            if (categorySelect) {
                if (selectedRole === "owner") {
                    categorySelect.value = "Machinery Listing or Rate Setup";
                } else if (selectedRole === "farmer") {
                    categorySelect.value = "Booking or Scheduling Issue";
                }
            }
        });
    });

    // 5. Input Real-Time Error Clearing
    if (contactForm) {
        contactForm.querySelectorAll("input, textarea, select").forEach(el => {
            const clearError = () => {
                el.classList.remove("is-invalid");
                el.removeAttribute("aria-invalid");
                const errSpan = document.getElementById(`error-${el.id}`);
                if (errSpan) {
                    errSpan.classList.remove("show");
                    errSpan.textContent = "";
                }
                if (formCard) formCard.classList.remove("has-error");
                if (contactFeedback && contactFeedback.classList.contains("error")) {
                    contactFeedback.className = "ct-feedback";
                    contactFeedback.textContent = "";
                }
            };
            el.addEventListener("input", clearError);
            el.addEventListener("change", clearError);
        });
    }

    // 6. Form Submission & Direct Action Suite
    let lastFormattedInquiry = "";

    if (contactForm) {
        contactForm.addEventListener("submit", async (event) => {
            event.preventDefault();

            const nameInput = document.getElementById("contactName");
            const emailInput = document.getElementById("contactEmail");
            const phoneInput = document.getElementById("contactPhone");
            const subjectInput = document.getElementById("contactSubject");
            const messageInput = document.getElementById("contactMessage");

            const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            let firstInvalid = null;

            function markInvalid(input, message) {
                if (!input) return;
                input.classList.add("is-invalid");
                input.setAttribute("aria-invalid", "true");
                const errSpan = document.getElementById(`error-${input.id}`);
                if (errSpan) {
                    errSpan.textContent = message;
                    errSpan.classList.add("show");
                }
                if (!firstInvalid) firstInvalid = input;
            }

            // Individual field validations
            const nameVal = nameInput ? nameInput.value.trim() : "";
            if (!nameVal || nameVal.length < 2) {
                markInvalid(nameInput, window.AgriMachI18n ? AgriMachI18n.t("contact.errName", "Please enter your full name (minimum 2 characters).") : "Please enter your full name (minimum 2 characters).");
            }

            const emailVal = emailInput ? emailInput.value.trim() : "";
            if (!emailVal || !EMAIL_REGEX.test(emailVal)) {
                markInvalid(emailInput, window.AgriMachI18n ? AgriMachI18n.t("contact.errEmail", "Please provide a valid email address.") : "Please provide a valid email address.");
            }

            const subjectVal = subjectInput ? subjectInput.value.trim() : "";
            if (!subjectVal || subjectVal.length < 3) {
                markInvalid(subjectInput, window.AgriMachI18n ? AgriMachI18n.t("contact.errSubject", "Please enter a subject (minimum 3 characters).") : "Please enter a subject (minimum 3 characters).");
            }

            const messageVal = messageInput ? messageInput.value.trim() : "";
            if (!messageVal || messageVal.length < 5) {
                markInvalid(messageInput, window.AgriMachI18n ? AgriMachI18n.t("contact.errMessage", "Please write your message (minimum 5 characters).") : "Please write your message (minimum 5 characters).");
            }

            if (firstInvalid) {
                if (formCard) {
                    formCard.classList.remove("has-error");
                    void formCard.offsetWidth; // Trigger reflow
                    formCard.classList.add("has-error");
                }
                if (contactFeedback) {
                    contactFeedback.className = "ct-feedback error";
                    contactFeedback.textContent = window.AgriMachI18n
                        ? AgriMachI18n.t("contact.feedbackError", "Please complete all required fields with valid details.")
                        : "Please complete all required fields with valid details.";
                }
                firstInvalid.scrollIntoView({ behavior: "smooth", block: "center" });
                firstInvalid.focus();
                return;
            }

            // Valid form -> Check offline state first so we never falsely claim inquiry was sent
            if (typeof navigator !== "undefined" && navigator.onLine === false) {
                window.AgriMachNetwork?.markOffline?.();
                if (contactFeedback) {
                    contactFeedback.style.display = "block";
                    contactFeedback.className = "ct-feedback error";
                    contactFeedback.textContent = "You're currently offline. Please check your internet connection and try again. Your form details have been preserved.";
                }
                return;
            }

            // Trigger loading state cleanly
            const originalBtnHtml = submitBtn ? submitBtn.innerHTML : "";
            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.classList.add("is-loading");
                submitBtn.innerHTML = `
                    <span class="ct-spinner"></span>
                    <span>${window.AgriMachI18n ? AgriMachI18n.t("contact.submitting", "Submitting Inquiry...") : "Submitting Inquiry..."}</span>
                `;
            }

            const role = roleInput ? roleInput.value : "farmer";
            const roleLabel = role === "owner" ? "Machinery Owner" : (role === "farmer" ? "Farmer / Renter" : "General Inquiry");
            const category = categorySelect ? categorySelect.value : "General Inquiry";
            const phoneVal = phoneInput ? phoneInput.value.trim() : "";

            const payload = {
                role,
                category,
                name: nameVal,
                email: emailVal,
                phone: phoneVal,
                subject: subjectVal,
                message: messageVal
            };

            let inquiryId = `AMC-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Math.floor(1000 + Math.random() * 9000)}`;
            let deliveryFailedError = null;
            const slowTimer = window.setTimeout(() => {
                window._ctStopSlow = window.AgriMachNetwork?.trackSlowStart?.() || null;
            }, 2500);

            // Call centralized backend API /contact with explicit timeout & honest failure handling
            try {
                const apiClient = window.AgriMachApi || (typeof AgriMachApi !== "undefined" ? AgriMachApi : null);
                if (!apiClient || typeof apiClient.request !== "function") {
                    throw new Error("API client failed to load. Please refresh the page and try again.");
                }

                const resData = await apiClient.request("/contact", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(payload),
                    timeoutMs: 10000
                });

                if (resData && resData.inquiryId) {
                    inquiryId = resData.inquiryId;
                }
            } catch (err) {
                console.warn("[Contact] Backend submission error:", err.message);
                if (err.name === "AbortError" || err.isTimeout) {
                    deliveryFailedError = "The request timed out. Please check your connection and try again — your message has been kept intact.";
                } else if (err.status >= 400 && err.message) {
                    deliveryFailedError = err.message;
                } else {
                    deliveryFailedError = err.message || "Unable to reach AgriMachConnect servers right now. Your details are preserved so you can retry.";
                }
            } finally {
                window.clearTimeout(slowTimer);
                if (typeof window._ctStopSlow === "function") {
                    window._ctStopSlow();
                    window._ctStopSlow = null;
                }
            }

            if (deliveryFailedError) {
                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.classList.remove("is-loading");
                    submitBtn.innerHTML = originalBtnHtml;
                }
                if (contactFeedback) {
                    contactFeedback.style.display = "block";
                    contactFeedback.className = "ct-feedback error";
                    contactFeedback.textContent = deliveryFailedError;
                }
                return;
            }

            // Construct formatted email body
            const bodyLines = [
                "================================================",
                `AGRIMACHCONNECT SUPPORT INQUIRY [${inquiryId}]`,
                "================================================",
                `Ticket ID: ${inquiryId}`,
                `Sender Role: ${roleLabel}`,
                `Inquiry Topic: ${category}`,
                `Full Name: ${nameVal}`,
                `Email Address: ${emailVal}`,
                `Phone Number: ${phoneVal || "Not provided"}`,
                "",
                "Message Content:",
                "------------------------------------------------",
                messageVal,
                "",
                "------------------------------------------------",
                "Regional Center: Sullia Town, Dakshina Kannada, Karnataka 574239",
                "Submitted via AgriMachConnect Web Portal"
            ];
            lastFormattedInquiry = bodyLines.join("\n");

            // Construct URLs
            const su = `[AgriMachConnect #${inquiryId}] ${subjectVal}`;
            const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(SUPPORT_EMAIL)}&su=${encodeURIComponent(su)}&body=${encodeURIComponent(lastFormattedInquiry)}`;
            const mailtoUrl = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(su)}&body=${encodeURIComponent(lastFormattedInquiry)}`;

            // Attempt window.open as background bonus
            try {
                const pop = window.open(gmailUrl, "_blank");
                if (pop) pop.opener = null;
            } catch (_) {}

            // Reveal Success State Card
            if (contactForm) contactForm.style.display = "none";
            if (contactFeedback) contactFeedback.style.display = "none";

            if (successCard) {
                successCard.style.display = "block";
                if (successTicketId) successTicketId.textContent = inquiryId;
                if (summaryName) summaryName.textContent = `${nameVal} (${roleLabel})`;
                if (summaryTopic) summaryTopic.textContent = category;

                if (successGmailBtn) {
                    successGmailBtn.href = gmailUrl;
                }
                if (successMailtoBtn) {
                    successMailtoBtn.href = mailtoUrl;
                }

                successCard.scrollIntoView({ behavior: "smooth", block: "nearest" });
            }

            showToast(`✓ Inquiry registered! Ticket #${inquiryId}`);

            // Restore submit button in case form is shown again
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.classList.remove("is-loading");
                submitBtn.innerHTML = originalBtnHtml;
            }
        });
    }

    // 7. Success Card Action: Copy Inquiry Details
    if (successCopyBtn) {
        const originalCopyHtml = successCopyBtn.innerHTML;
        successCopyBtn.addEventListener("click", async () => {
            await copyToClipboard(lastFormattedInquiry);
            showToast(window.AgriMachI18n ? AgriMachI18n.t("contact.copiedToast", "Inquiry details copied to clipboard!") : "Inquiry details copied to clipboard!");

            successCopyBtn.innerHTML = `
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>
                <span>${window.AgriMachI18n ? AgriMachI18n.t("contact.copiedBtn", "Copied!") : "Copied!"}</span>
            `;
            setTimeout(() => {
                successCopyBtn.innerHTML = originalCopyHtml;
            }, 2500);
        });
    }

    // 8. Success Card Action: Reset and Send Another Message
    if (contactResetBtn) {
        contactResetBtn.addEventListener("click", () => {
            if (successCard) successCard.style.display = "none";
            if (contactForm) {
                contactForm.reset();
                contactForm.style.display = "block";
                // Reset role tabs to farmer
                roleTabs.forEach(t => {
                    const isFarmer = t.dataset.role === "farmer";
                    t.classList.toggle("active", isFarmer);
                    t.setAttribute("aria-selected", isFarmer ? "true" : "false");
                });
                if (roleInput) roleInput.value = "farmer";
                const nameInput = document.getElementById("contactName");
                if (nameInput) nameInput.focus();
            }
        });
    }
});
