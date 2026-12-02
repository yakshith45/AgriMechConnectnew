/**
 * AgriMachConnect - Add Machinery Interactive Controller
 * Handles stepper navigation, dynamic specifications, multiple photo uploads,
 * prominent green upload button, image replacement/removal, pricing guidance,
 * single clean OpenStreetMap with custom emerald pin, Location Summary Card,
 * local draft persistence, live preview modal, and form validation.
 */

(function () {
    "use strict";

    const DRAFT_KEY = "agrimach_machinery_draft";
    const SULLIA_CENTER = [12.561, 75.387];

    const CATEGORY_FEATURES = {
        "Tractor": ["4WD Drive", "Power Steering", "Dual Clutch", "AC Cabin", "Hydraulic Lift", "Front Loader Ready"],
        "Harvester": ["Multi-Crop Cutter", "Grain Tank", "GPS Guidance", "Air Conditioned Cabin", "Straw Chopper"],
        "Tiller / Rotavator": ["Heavy Duty Blades", "Adjustable Depth Skid", "Multi-Speed Gearbox", "Side Gear Drive"],
        "Power Tiller": ["Electric Start", "Rotary Attachment", "Lugged Tyres", "Headlight Included", "Reversible Handlebar"],
        "Adike (Arecanut) Sprayer": ["High Pressure Pump", "Long Reach Nozzle", "Areca Canopy Mist Head", "Twin Hose Reel"],
        "Agricultural Drone": ["Multi-Spectral Camera", "Radar Obstacle Avoidance", "Autonomous Waypoint", "High Flow Atomizer"],
        "Trailer": ["Hydraulic Tipping", "Heavy Duty Axle", "Removable Side Gates", "Reflective Markings"],
        "Other Machinery": ["Field Ready", "Regularly Serviced", "Operator Available", "Low Fuel Consumption"]
    };

    // State for multiple images
    let uploadedImagesList = [];

    // Expose primary image data URL to owner.js for backend submission
    window.getPrimaryUploadedPhotoDataUrl = function () {
        const primary = uploadedImagesList.find(i => i.isPrimary) || uploadedImagesList[0];
        return primary ? primary.dataUrl : null;
    };

    // Expose all uploaded image data URLs
    window.getAllUploadedPhotosDataUrls = function () {
        return uploadedImagesList.map(i => i.dataUrl);
    };

    // Expose uploaded photos count
    window.getUploadedPhotosCount = function () {
        return uploadedImagesList.length;
    };

    /* ==========================================================================
       1. Stepper Navigation
       ========================================================================== */
    function initStepper() {
        const stepItems = document.querySelectorAll(".step-item");
        const sections = [
            document.getElementById("step1Section"),
            document.getElementById("step2Section"),
            document.getElementById("step3Section"),
            document.getElementById("step4Section"),
            document.getElementById("step5Section"),
            document.getElementById("step6Section")
        ].filter(Boolean);

        stepItems.forEach(item => {
            item.addEventListener("click", (e) => {
                e.preventDefault();
                const targetId = item.getAttribute("href")?.replace("#", "");
                const targetEl = document.getElementById(targetId);
                if (targetEl) {
                    targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
                }
            });
        });

        if ("IntersectionObserver" in window && sections.length) {
            const observer = new IntersectionObserver((entries) => {
                entries.forEach(entry => {
                    if (entry.isIntersecting) {
                        const id = entry.target.id;
                        stepItems.forEach(item => {
                            const isMatch = item.getAttribute("href") === `#${id}`;
                            item.classList.toggle("is-active", isMatch);
                        });
                    }
                });
            }, { rootMargin: "-20% 0px -60% 0px" });

            sections.forEach(s => observer.observe(s));
        }
    }

    /* ==========================================================================
       2. Character Counter
       ========================================================================== */
    function initCharCounter() {
        const descInput = document.getElementById("description");
        const countSpan = document.getElementById("descCharCount");
        const countWrap = document.querySelector(".char-count-wrap");
        if (!descInput || !countSpan) return;

        function update() {
            const length = descInput.value.length;
            countSpan.textContent = String(length);
            if (countWrap) {
                countWrap.classList.toggle("near-limit", length >= 1800 && length < 2000);
                countWrap.classList.toggle("at-limit", length >= 2000);
            }
        }

        descInput.addEventListener("input", update);
        update();
    }

    /* ==========================================================================
       3. Dynamic Pricing Insight
       ========================================================================== */
    function initDynamicPricingInsight() {
        const priceInput = document.getElementById("price");
        const unitSelect = document.getElementById("priceUnit");
        const insightText = document.getElementById("pricingInsightText");
        if (!priceInput || !unitSelect || !insightText) return;

        function updateInsight() {
            const price = parseFloat(priceInput.value);
            const unit = unitSelect.value || "day";
            if (!price || price <= 0) {
                insightText.textContent = "Enter your rental price to see estimated farmer bookings and standard revenue projections.";
                return;
            }

            const formatted = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(price);

            if (unit === "hour") {
                const dayEstimate = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(price * 8);
                const weekEstimate = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(price * 56);
                insightText.textContent = `At ${formatted}/hour, an 8-hour day shift yields ${dayEstimate}, and a 7-day week at 8 hrs/day yields ${weekEstimate}.`;
            } else if (unit === "week") {
                const dayEquiv = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Math.round(price / 7));
                insightText.textContent = `At ${formatted}/week (7-day period), farmers pay approx. ${dayEquiv}/day. Weekly rentals use a strict 7-day billing period.`;
            } else {
                // Day (default)
                const threeDay = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(price * 3);
                const fiveDay = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(price * 5);
                insightText.textContent = `At ${formatted}/day, a standard 3-day rental generates ${threeDay}, while a full 5-day seasonal booking brings in ${fiveDay}.`;
            }
        }

        priceInput.addEventListener("input", updateInsight);
        unitSelect.addEventListener("change", updateInsight);
        updateInsight();
    }

    /* ==========================================================================
       4. Quick-Add Feature Chips
       ========================================================================== */
    function initQuickFeatureChips() {
        const chipsContainer = document.getElementById("featureChipsContainer");
        const supportedFeaturesInput = document.getElementById("supportedFeatures");
        const categorySelect = document.getElementById("type");
        if (!chipsContainer || !supportedFeaturesInput) return;

        function renderChipsForCategory(category) {
            chipsContainer.replaceChildren();
            const list = CATEGORY_FEATURES[category] || CATEGORY_FEATURES["Other Machinery"];
            const currentFeatures = supportedFeaturesInput.value.split(",").map(s => s.trim().toLowerCase());

            list.forEach(feat => {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "feature-chip-btn";
                const isSelected = currentFeatures.includes(feat.toLowerCase());
                if (isSelected) btn.classList.add("is-active");

                btn.innerHTML = `<span class="chip-plus">${isSelected ? "✓" : "+"}</span> <span>${feat}</span>`;

                btn.addEventListener("click", () => {
                    const parts = supportedFeaturesInput.value
                        .split(",")
                        .map(s => s.trim())
                        .filter(Boolean);

                    const idx = parts.findIndex(p => p.toLowerCase() === feat.toLowerCase());
                    if (idx >= 0) {
                        parts.splice(idx, 1);
                        btn.classList.remove("is-active");
                        btn.querySelector(".chip-plus").textContent = "+";
                    } else {
                        parts.push(feat);
                        btn.classList.add("is-active");
                        btn.querySelector(".chip-plus").textContent = "✓";
                    }
                    supportedFeaturesInput.value = parts.join(", ");
                });

                chipsContainer.appendChild(btn);
            });
        }

        if (categorySelect) {
            categorySelect.addEventListener("change", () => {
                renderChipsForCategory(categorySelect.value);
            });
        }

        renderChipsForCategory(categorySelect?.value || "");
    }

    /* ==========================================================================
       5. Machinery Photos: Prominent Upload Button, Multiple Previews,
          Image Count, Filenames, Replacement, Removal, and Validation
       ========================================================================== */
    function initMultiplePhotoUpload() {
        const dropzone = document.getElementById("photoDropzone");
        const fileInput = document.getElementById("machinePhoto");
        const uploadPhotosBtn = document.getElementById("uploadPhotosBtn");
        const addMorePhotosBtn = document.getElementById("addMorePhotosBtn");
        const clearAllPhotosBtn = document.getElementById("clearAllPhotosBtn");
        const galleryHeader = document.getElementById("photoGalleryHeader");
        const photoCountText = document.getElementById("photoCountText");
        const multiGrid = document.getElementById("multiPhotoGrid");
        const progressBar = document.getElementById("uploadProgressBar");
        const progressFill = document.getElementById("uploadProgressFill");
        const errorBox = document.getElementById("photoUploadError");
        const defaultPlaceholderWrap = document.getElementById("photoDefaultPlaceholderWrap");

        if (!dropzone || !fileInput || !multiGrid) return;

        function showPhotoError(message) {
            if (!errorBox) return;
            errorBox.innerHTML = `<span class="photo-error-icon" aria-hidden="true"><svg class="mach-svg-icon" viewBox="0 0 24 24"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg></span> <span>${message}</span>`;
            errorBox.style.display = "flex";
        }

        function clearPhotoError() {
            if (!errorBox) return;
            errorBox.innerHTML = "";
            errorBox.style.display = "none";
        }

        function isValidImageFile(f) {
            if (!f) return false;
            const validMimes = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
            if (f.type && validMimes.includes(f.type.toLowerCase())) return true;
            return /\.(jpe?g|png|webp)$/i.test(f.name);
        }

        function formatFileSize(bytes) {
            if (!bytes || bytes <= 0) return "0 KB";
            if (bytes < 1024 * 1024) {
                return `${Math.round(bytes / 1024)} KB`;
            }
            return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
        }

        function updatePhotoCounter() {
            const count = uploadedImagesList.length;
            if (galleryHeader && photoCountText) {
                if (count > 0) {
                    galleryHeader.style.display = "flex";
                    const primary = uploadedImagesList.find(i => i.isPrimary) || uploadedImagesList[0];
                    const primaryName = primary ? primary.name : "Primary";
                    photoCountText.textContent = `${count} ${count === 1 ? "Photo" : "Photos"} Selected (Primary: ${primaryName})`;
                } else {
                    galleryHeader.style.display = "none";
                    photoCountText.textContent = "0 Photos Uploaded";
                }
            }
        }

        function renderThumbnails() {
            multiGrid.replaceChildren();

            if (!uploadedImagesList.length) {
                multiGrid.hidden = true;
                if (galleryHeader) galleryHeader.style.display = "none";
                if (defaultPlaceholderWrap) defaultPlaceholderWrap.hidden = false;
                updatePhotoCounter();
                return;
            }

            multiGrid.hidden = false;
            if (defaultPlaceholderWrap) defaultPlaceholderWrap.hidden = true;
            updatePhotoCounter();

            uploadedImagesList.forEach((imgObj, index) => {
                const card = document.createElement("div");
                card.className = `photo-thumb-card ${imgObj.isPrimary ? "is-primary" : ""}`;

                // Primary photo badge
                if (imgObj.isPrimary) {
                    const badge = document.createElement("span");
                    badge.className = "photo-thumb-badge";
                    badge.textContent = "PRIMARY PHOTO";
                    card.appendChild(badge);
                }

                // Image element
                const img = document.createElement("img");
                img.src = imgObj.dataUrl;
                img.alt = `${imgObj.name || "Machinery photo"} (${index + 1})`;
                card.appendChild(img);

                // Quick individual remove button (top right)
                const removeBtn = document.createElement("button");
                removeBtn.type = "button";
                removeBtn.className = "photo-thumb-remove";
                removeBtn.setAttribute("aria-label", `Remove ${imgObj.name}`);
                removeBtn.setAttribute("title", `Remove ${imgObj.name}`);
                removeBtn.textContent = "✕";
                removeBtn.addEventListener("click", (e) => {
                    e.stopPropagation();
                    uploadedImagesList.splice(index, 1);
                    if (imgObj.isPrimary && uploadedImagesList.length > 0) {
                        uploadedImagesList[0].isPrimary = true;
                    }
                    renderThumbnails();
                    syncPrimaryWithForm();
                });
                card.appendChild(removeBtn);

                // Bottom bar: Filename, size + actions
                const bottomBar = document.createElement("div");
                bottomBar.className = "photo-thumb-bottom-bar";

                const infoBox = document.createElement("div");
                infoBox.className = "photo-thumb-info";

                const filenameLabel = document.createElement("span");
                filenameLabel.className = "photo-thumb-filename";
                filenameLabel.textContent = imgObj.name || `Photo ${index + 1}`;
                filenameLabel.setAttribute("title", imgObj.name || "");
                infoBox.appendChild(filenameLabel);

                const sizeLabel = document.createElement("span");
                sizeLabel.className = "photo-thumb-size";
                sizeLabel.textContent = formatFileSize(imgObj.size);
                infoBox.appendChild(sizeLabel);

                bottomBar.appendChild(infoBox);

                const btnGroup = document.createElement("div");
                btnGroup.className = "photo-thumb-btn-group";

                // "Set Primary" button for non-primary photos
                if (!imgObj.isPrimary) {
                    const setPrimaryBtn = document.createElement("button");
                    setPrimaryBtn.type = "button";
                    setPrimaryBtn.className = "btn-thumb-action";
                    setPrimaryBtn.setAttribute("title", "Make this the main machinery photo");
                    setPrimaryBtn.innerHTML = `<svg class="mach-svg-icon mach-svg-xs" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg> Set Primary`;
                    setPrimaryBtn.addEventListener("click", (e) => {
                        e.stopPropagation();
                        uploadedImagesList.forEach(item => item.isPrimary = false);
                        imgObj.isPrimary = true;
                        renderThumbnails();
                        syncPrimaryWithForm();
                    });
                    btnGroup.appendChild(setPrimaryBtn);
                }

                // "Replace" button
                const replaceBtn = document.createElement("button");
                replaceBtn.type = "button";
                replaceBtn.className = "btn-thumb-action";
                replaceBtn.setAttribute("title", "Select a replacement image file");
                replaceBtn.innerHTML = `<svg class="mach-svg-icon mach-svg-xs" viewBox="0 0 24 24" aria-hidden="true"><polyline points="23 4 23 10 17 10"></polyline><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path></svg> Replace`;
                replaceBtn.addEventListener("click", (e) => {
                    e.stopPropagation();
                    const replaceInput = document.createElement("input");
                    replaceInput.type = "file";
                    replaceInput.accept = "image/jpeg,image/png,image/webp,image/jpg";
                    replaceInput.addEventListener("change", async () => {
                        const file = replaceInput.files?.[0];
                        if (!file) return;

                        if (!isValidImageFile(file)) {
                            showPhotoError(`"${file.name}" has an unsupported format. Please upload JPG, JPEG, PNG, or WebP.`);
                            return;
                        }
                        if (file.size > 3 * 1024 * 1024) {
                            showPhotoError(`"${file.name}" is ${formatFileSize(file.size)}. File size must be under 3 MB.`);
                            return;
                        }

                        clearPhotoError();
                        const dataUrl = await readFileAsDataUrl(file);
                        uploadedImagesList[index] = {
                            id: Date.now() + Math.random().toString(),
                            file: file,
                            dataUrl,
                            name: file.name,
                            size: file.size,
                            lastModified: file.lastModified,
                            isPrimary: imgObj.isPrimary
                        };
                        renderThumbnails();
                        syncPrimaryWithForm();
                    });
                    replaceInput.click();
                });
                btnGroup.appendChild(replaceBtn);

                bottomBar.appendChild(btnGroup);
                card.appendChild(bottomBar);

                multiGrid.appendChild(card);
            });
        }

        function syncPrimaryWithForm() {
            const primary = uploadedImagesList.find(i => i.isPrimary) || uploadedImagesList[0];
            const removeBtn = document.getElementById("removeMachinePhoto");

            if (primary) {
                if (typeof window.renderMachineryPhotoPreview === "function") {
                    window.renderMachineryPhotoPreview(document.getElementById("type")?.value || "", primary.dataUrl);
                }
                if (removeBtn) removeBtn.hidden = false;
            } else {
                if (typeof window.renderMachineryPhotoPreview === "function") {
                    window.renderMachineryPhotoPreview(document.getElementById("type")?.value || "", "");
                }
                if (removeBtn) removeBtn.hidden = true;
            }
        }

        async function processFiles(files) {
            if (!files || !files.length) return;
            clearPhotoError();

            const fileArray = Array.from(files);
            const validFiles = [];
            const invalidTypes = [];
            const oversizedFiles = [];
            const duplicateFiles = [];

            for (const f of fileArray) {
                if (!isValidImageFile(f)) {
                    invalidTypes.push(f.name);
                    continue;
                }
                if (f.size > 3 * 1024 * 1024) {
                    oversizedFiles.push(`${f.name} (${formatFileSize(f.size)})`);
                    continue;
                }
                // Check if identical file is already selected
                const isDuplicate = uploadedImagesList.some(item =>
                    item.name === f.name && item.size === f.size && item.lastModified === f.lastModified
                );
                if (isDuplicate) {
                    duplicateFiles.push(f.name);
                    continue;
                }
                validFiles.push(f);
            }

            // Surface validation errors and warnings
            const errorMessages = [];
            if (invalidTypes.length) {
                errorMessages.push(`Unsupported file type: "${invalidTypes.join('", "')}". Please upload JPG, JPEG, PNG, or WebP.`);
            }
            if (oversizedFiles.length) {
                errorMessages.push(`File size exceeds 3 MB limit: ${oversizedFiles.join(", ")}.`);
            }
            if (duplicateFiles.length) {
                errorMessages.push(`Already added: "${duplicateFiles.join('", "')}".`);
            }
            if (errorMessages.length) {
                showPhotoError(errorMessages.join("<br>"));
            }

            if (!validFiles.length) return;

            // Animate progress bar during file reading
            if (progressBar && progressFill) {
                progressBar.hidden = false;
                progressFill.style.width = "35%";
            }

            for (let i = 0; i < validFiles.length; i++) {
                const f = validFiles[i];
                const dataUrl = await readFileAsDataUrl(f);
                const isFirst = uploadedImagesList.length === 0;
                // Append new photos without losing previously selected photos
                uploadedImagesList.push({
                    id: Date.now() + Math.random().toString(),
                    file: f,
                    dataUrl,
                    name: f.name,
                    size: f.size,
                    lastModified: f.lastModified,
                    isPrimary: isFirst
                });
                if (progressFill) {
                    progressFill.style.width = `${Math.round(((i + 1) / validFiles.length) * 100)}%`;
                }
            }

            setTimeout(() => {
                if (progressBar) progressBar.hidden = true;
                if (progressFill) progressFill.style.width = "0%";
            }, 300);

            renderThumbnails();
            syncPrimaryWithForm();
        }

        function readFileAsDataUrl(file) {
            return new Promise((resolve) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result);
                reader.onerror = () => resolve("");
                reader.readAsDataURL(file);
            });
        }

        // Connect the Upload Photos button to the actual file input
        if (uploadPhotosBtn) {
            uploadPhotosBtn.addEventListener("click", (e) => {
                e.preventDefault();
                e.stopPropagation();
                fileInput.click();
            });
            uploadPhotosBtn.addEventListener("keydown", (e) => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    fileInput.click();
                }
            });
        }

        // Add More Photos button
        if (addMorePhotosBtn) {
            addMorePhotosBtn.addEventListener("click", (e) => {
                e.preventDefault();
                e.stopPropagation();
                fileInput.click();
            });
        }

        // Clear All Photos button
        if (clearAllPhotosBtn) {
            clearAllPhotosBtn.addEventListener("click", (e) => {
                e.preventDefault();
                uploadedImagesList = [];
                clearPhotoError();
                renderThumbnails();
                syncPrimaryWithForm();
            });
        }

        // Dropzone click opens device file picker
        dropzone.addEventListener("click", (e) => {
            if (!e.target.closest("button") && !e.target.closest("input") && !e.target.closest(".photo-thumb-card")) {
                fileInput.click();
            }
        });

        // Dropzone keyboard accessibility
        dropzone.addEventListener("keydown", (e) => {
            if ((e.key === "Enter" || e.key === " ") && e.target === dropzone) {
                e.preventDefault();
                fileInput.click();
            }
        });

        // Drag and drop events
        ["dragenter", "dragover"].forEach(evt => {
            dropzone.addEventListener(evt, (e) => {
                e.preventDefault();
                e.stopPropagation();
                dropzone.classList.add("is-dragover");
            });
        });

        ["dragleave", "drop"].forEach(evt => {
            dropzone.addEventListener(evt, (e) => {
                e.preventDefault();
                e.stopPropagation();
                dropzone.classList.remove("is-dragover");
            });
        });

        dropzone.addEventListener("drop", (e) => {
            const files = e.dataTransfer?.files;
            if (files && files.length) processFiles(files);
        });

        // File input change handler (always resets value so subsequent uploads fire change)
        fileInput.addEventListener("change", () => {
            if (fileInput.files && fileInput.files.length) {
                processFiles(fileInput.files);
                fileInput.value = "";
            }
        });

        // Fallback single remove button listener
        const removeSingleBtn = document.getElementById("removeMachinePhoto");
        if (removeSingleBtn) {
            removeSingleBtn.addEventListener("click", () => {
                uploadedImagesList = [];
                renderThumbnails();
            });
        }
    }

    /* ==========================================================================
       6. Interactive Map: Clean OpenStreetMap View, Custom Emerald Pin,
          and Location Summary Card (Village chips & style selector removed)
       ========================================================================== */
    function initInteractiveMapEnhancements() {
        function getEmeraldIcon() {
            if (!window.L) return null;
            return window.L.divIcon({
                className: "custom-emerald-pin-icon",
                html: `
                    <div class="emerald-pin-wrapper">
                        <div class="emerald-pin-pulse"></div>
                        <div class="emerald-pin-head">
                            <svg viewBox="0 0 24 24" width="16" height="16">
                                <circle cx="12" cy="12" r="6" fill="#ffffff"></circle>
                            </svg>
                        </div>
                    </div>`,
                iconSize: [36, 44],
                iconAnchor: [18, 44],
                popupAnchor: [0, -40]
            });
        }

        const checkMapTimer = setInterval(() => {
            if (window.pickupMap && window.L) {
                clearInterval(checkMapTimer);
                const mapLoadingOverlay = document.getElementById("mapLoadingOverlay");
                if (mapLoadingOverlay) mapLoadingOverlay.classList.add("is-hidden");

                // Override updatePickupMarker to use custom emerald pin icon
                window.updatePickupMarker = function (options) {
                    if (!window.pickupMap || !window.L) return;
                    const latInput = document.getElementById("latitude");
                    const lngInput = document.getElementById("longitude");
                    if (!latInput || !lngInput) return;

                    const lat = Number(latInput.value);
                    const lng = Number(lngInput.value);
                    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

                    const emeraldIcon = getEmeraldIcon();

                    if (!window.pickupMarker) {
                        window.pickupMarker = window.L.marker([lat, lng], {
                            draggable: true,
                            icon: emeraldIcon || undefined
                        }).addTo(window.pickupMap);

                        window.pickupMarker.on("dragend", () => {
                            const pt = window.pickupMarker.getLatLng();
                            if (typeof window.setPickupCoordinates === "function") {
                                window.setPickupCoordinates(pt.lat, pt.lng, { reverseGeocode: true });
                            }
                            updateLocationSummaryCard(pt.lat, pt.lng);
                        });
                    } else {
                        window.pickupMarker.setLatLng([lat, lng]);
                        if (emeraldIcon) window.pickupMarker.setIcon(emeraldIcon);
                    }

                    if (options?.centerMap !== false) {
                        window.pickupMap.setView([lat, lng], Math.max(window.pickupMap.getZoom(), 13));
                    }

                    updateLocationSummaryCard(lat, lng);
                };

                // Trigger marker initialization if coordinates exist
                if (document.getElementById("latitude")?.value && document.getElementById("longitude")?.value) {
                    window.updatePickupMarker({ centerMap: false });
                }
            }
        }, 300);
        setTimeout(() => clearInterval(checkMapTimer), 10000);
    }

    function calculateDistanceFromSullia(lat, lng) {
        const rad = deg => deg * Math.PI / 180;
        const [cLat, cLng] = SULLIA_CENTER;
        const dLat = rad(lat - cLat);
        const dLng = rad(lng - cLng);
        const a = Math.sin(dLat / 2) ** 2 +
            Math.cos(rad(cLat)) * Math.cos(rad(lat)) *
            Math.sin(dLng / 2) ** 2;
        return 6371 * (2 * Math.asin(Math.sqrt(a)));
    }

    function updateLocationSummaryCard(lat, lng, addressOverride) {
        const addrEl = document.getElementById("selectedAddressDisplay");
        const coordsEl = document.getElementById("selectedCoordinatesDisplay");
        const distEl = document.getElementById("selectedDistanceDisplay");
        const badgeEl = document.getElementById("radiusStatusBadge");
        const locInput = document.getElementById("location");

        if (!lat || !lng || isNaN(lat) || isNaN(lng)) return;

        const addr = addressOverride || locInput?.value || "Point selected on map";
        if (addrEl) addrEl.textContent = addr;
        if (coordsEl) coordsEl.textContent = `${lat.toFixed(5)}° N, ${lng.toFixed(5)}° E`;

        const distance = calculateDistanceFromSullia(lat, lng);
        if (distEl) distEl.textContent = `${distance.toFixed(1)} km from Sullia Center`;

        const isWithin = distance <= 25;
        if (badgeEl) {
            badgeEl.className = `radius-badge ${isWithin ? "valid" : "invalid"}`;
            badgeEl.innerHTML = isWithin
                ? `<span aria-hidden="true">✓</span> Within 25 km Service Area`
                : `<span aria-hidden="true">✕</span> Outside 25 km Service Area`;
        }
    }

    /* ==========================================================================
       7. Availability Summary Card
       ========================================================================== */
    function initAvailabilitySummary() {
        const fromDate = document.getElementById("availabilityStartDate");
        const toDate = document.getElementById("availabilityEndDate");
        const fromTime = document.getElementById("availabilityStartTime");
        const toTime = document.getElementById("availabilityEndTime");
        const availToggle = document.getElementById("availability");
        const summaryText = document.getElementById("availabilitySummaryText");
        if (!summaryText) return;

        function updateSummary() {
            const isAvail = availToggle?.checked !== false;
            if (!isAvail) {
                summaryText.innerHTML = `<strong>Status:</strong> <span style="color:#dc2626;">Marked Unavailable</span> (Hidden from search results)`;
                return;
            }

            const parts = [`<strong>Status:</strong> <span style="color:#059669;">Available for Instant Booking</span>`];
            if (fromDate?.value && toDate?.value) {
                parts.push(`· <strong>Dates:</strong> ${fromDate.value} to ${toDate.value}`);
            } else if (fromDate?.value) {
                parts.push(`· <strong>Available from:</strong> ${fromDate.value}`);
            }

            if (fromTime?.value && toTime?.value) {
                parts.push(`· <strong>Daily hours:</strong> ${fromTime.value} – ${toTime.value}`);
            } else {
                parts.push(`· <strong>Hours:</strong> Standard Daytime Operations`);
            }

            summaryText.innerHTML = parts.join(" ");
        }

        [fromDate, toDate, fromTime, toTime, availToggle].forEach(el => {
            el?.addEventListener("change", updateSummary);
        });
        updateSummary();
    }

    /* ==========================================================================
       8. Draft Persistence
       ========================================================================== */
    function initDraftSystem() {
        const saveDraftBtn = document.getElementById("saveDraftBtn");
        const draftBanner = document.getElementById("draftNoticeBanner");
        const restoreDraftBtn = document.getElementById("restoreDraftBtn");
        const discardDraftBtn = document.getElementById("discardDraftBtn");

        function saveDraft() {
            const draft = {
                name: document.getElementById("name")?.value || "",
                type: document.getElementById("type")?.value || "",
                brand: document.getElementById("brand")?.value || "",
                model: document.getElementById("model")?.value || "",
                description: document.getElementById("description")?.value || "",
                condition: document.getElementById("condition")?.value || "",
                supportedFeatures: document.getElementById("supportedFeatures")?.value || "",
                price: document.getElementById("price")?.value || "",
                priceUnit: document.getElementById("priceUnit")?.value || "day",
                operatorAvailable: document.getElementById("operatorAvailable")?.checked === true,
                operatorPrice: document.getElementById("operatorPrice")?.value || "",
                operatorPriceUnit: document.getElementById("operatorPriceUnit")?.value || "day",
                operatorExperience: document.getElementById("operatorExperience")?.value || "",
                operatorDescription: document.getElementById("operatorDescription")?.value || "",
                operatorSchedules: typeof window.getOperatorSchedulesPayload === "function" ? window.getOperatorSchedulesPayload() : [],
                deliveryAvailable: document.getElementById("deliveryAvailable")?.checked === true,
                deliveryPrice: document.getElementById("deliveryPrice")?.value || "",
                deliveryMaxDistanceKm: document.getElementById("deliveryMaxDistanceKm")?.value || "",
                deliveryServiceArea: document.getElementById("deliveryServiceArea")?.value || "",
                pickupLocation: document.getElementById("pickupLocation")?.value || "",
                deliveryInstructions: document.getElementById("deliveryInstructions")?.value || "",
                location: document.getElementById("location")?.value || "",
                latitude: document.getElementById("latitude")?.value || "",
                longitude: document.getElementById("longitude")?.value || "",
                availabilityStartDate: document.getElementById("availabilityStartDate")?.value || "",
                availabilityEndDate: document.getElementById("availabilityEndDate")?.value || "",
                availabilityStartTime: document.getElementById("availabilityStartTime")?.value || "",
                availabilityEndTime: document.getElementById("availabilityEndTime")?.value || "",
                availability: document.getElementById("availability")?.checked !== false,
                photosCount: uploadedImagesList.length,
                savedAt: new Date().toISOString()
            };

            try {
                localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
                if (typeof window.showOwnerFormToast === "function") {
                    window.showOwnerFormToast("Draft listing saved locally. You can resume anytime.");
                } else {
                    alert("Draft listing saved locally. You can resume anytime.");
                }
            } catch (err) {
                console.warn("Could not save draft:", err);
            }
        }

        function restoreDraft() {
            try {
                const raw = localStorage.getItem(DRAFT_KEY);
                if (!raw) return;
                const draft = JSON.parse(raw);

                const mapFields = {
                    name: draft.name,
                    type: draft.type,
                    brand: draft.brand,
                    model: draft.model,
                    description: draft.description,
                    condition: draft.condition,
                    supportedFeatures: draft.supportedFeatures,
                    price: draft.price,
                    priceUnit: draft.priceUnit,
                    operatorPrice: draft.operatorPrice,
                    operatorPriceUnit: draft.operatorPriceUnit || "day",
                    operatorExperience: draft.operatorExperience || "",
                    operatorDescription: draft.operatorDescription || "",
                    deliveryPrice: draft.deliveryPrice || "",
                    deliveryMaxDistanceKm: draft.deliveryMaxDistanceKm || "",
                    deliveryServiceArea: draft.deliveryServiceArea || "",
                    pickupLocation: draft.pickupLocation || "",
                    deliveryInstructions: draft.deliveryInstructions || "",
                    location: draft.location,
                    latitude: draft.latitude,
                    longitude: draft.longitude,
                    availabilityStartDate: draft.availabilityStartDate,
                    availabilityEndDate: draft.availabilityEndDate,
                    availabilityStartTime: draft.availabilityStartTime,
                    availabilityEndTime: draft.availabilityEndTime
                };

                for (const [id, val] of Object.entries(mapFields)) {
                    const el = document.getElementById(id);
                    if (el && val != null) el.value = val;
                }

                const availCheckbox = document.getElementById("availability");
                if (availCheckbox && typeof draft.availability === "boolean") {
                    availCheckbox.checked = draft.availability;
                }
                const opCheckbox = document.getElementById("operatorAvailable");
                if (opCheckbox && typeof draft.operatorAvailable === "boolean") {
                    opCheckbox.checked = draft.operatorAvailable;
                    opCheckbox.dispatchEvent(new Event("change"));
                }
                const delivCheckbox = document.getElementById("deliveryAvailable");
                if (delivCheckbox && typeof draft.deliveryAvailable === "boolean") {
                    delivCheckbox.checked = draft.deliveryAvailable;
                    delivCheckbox.dispatchEvent(new Event("change"));
                }
                if (Array.isArray(draft.operatorSchedules) && typeof window.setOperatorSchedulesState === "function") {
                    window.setOperatorSchedulesState(draft.operatorSchedules, [], {
                        hasExplicitDates: Boolean(draft.availabilityStartDate && draft.availabilityEndDate),
                        startDate: draft.availabilityStartDate || undefined,
                        endDate: draft.availabilityEndDate || undefined
                    });
                }

                const catInput = document.getElementById("type");
                if (catInput && catInput.value) {
                    catInput.dispatchEvent(new Event("change"));
                }

                if (draft.latitude && draft.longitude && typeof window.updatePickupMarker === "function") {
                    window.updatePickupMarker({ centerMap: true });
                }

                if (draftBanner) draftBanner.hidden = true;
                initCharCounter();
                initDynamicPricingInsight();
                if (draft.latitude && draft.longitude) {
                    updateLocationSummaryCard(Number(draft.latitude), Number(draft.longitude), draft.location);
                }

                if (typeof window.showOwnerFormToast === "function") {
                    window.showOwnerFormToast("Draft listing restored successfully.");
                }
            } catch (err) {
                console.error("Draft restore error:", err);
            }
        }

        function discardDraft() {
            localStorage.removeItem(DRAFT_KEY);
            if (draftBanner) draftBanner.hidden = true;
            if (typeof window.showOwnerFormToast === "function") {
                window.showOwnerFormToast("Saved draft discarded.");
            }
        }

        if (saveDraftBtn) saveDraftBtn.addEventListener("click", saveDraft);
        if (restoreDraftBtn) restoreDraftBtn.addEventListener("click", restoreDraft);
        if (discardDraftBtn) discardDraftBtn.addEventListener("click", discardDraft);

        try {
            const existing = localStorage.getItem(DRAFT_KEY);
            if (existing && draftBanner) {
                const parsed = JSON.parse(existing);
                if (parsed.name || parsed.type || parsed.price) {
                    draftBanner.hidden = false;
                    const timeEl = document.getElementById("draftSavedTime");
                    if (timeEl && parsed.savedAt) {
                        timeEl.textContent = new Date(parsed.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                    }
                }
            }
        } catch (_) {}
    }

    /* ==========================================================================
       9. Preview Modal
       ========================================================================== */
    function initPreviewModal() {
        const previewBtn = document.getElementById("previewListingBtn");
        const modal = document.getElementById("listingPreviewModal");
        const closeBtn = document.getElementById("closePreviewModalBtn");
        const publishFromPreviewBtn = document.getElementById("publishFromPreviewBtn");
        const editFurtherBtn = document.getElementById("editFurtherBtn");
        if (!previewBtn || !modal) return;

        function openModal() {
            const name = document.getElementById("name")?.value || "Untitled Machinery";
            const type = document.getElementById("type")?.value || "Agricultural Equipment";
            const brand = document.getElementById("brand")?.value || "";
            const modelVal = document.getElementById("model")?.value || "";
            const desc = document.getElementById("description")?.value || "No description provided.";
            const condition = document.getElementById("condition")?.value || "Good working condition";
            const price = document.getElementById("price")?.value || "0";
            const unit = document.getElementById("priceUnit")?.value || "day";
            const loc = document.getElementById("location")?.value || "Sullia, Dakshina Kannada";
            const features = document.getElementById("supportedFeatures")?.value || "";

            document.getElementById("previewCardTitle").textContent = name;
            document.getElementById("previewCardCategoryBadge").textContent = type;
            document.getElementById("previewCardConditionBadge").textContent = condition;
            document.getElementById("previewCardSubtitle").textContent = [brand, modelVal].filter(Boolean).join(" · ") || type;
            document.getElementById("previewCardLocation").textContent = loc;
            document.getElementById("previewCardPrice").textContent = `₹${price}`;
            document.getElementById("previewCardPriceUnit").textContent = `/${unit}`;
            document.getElementById("previewCardDesc").textContent = desc;

            const previewOpEl = document.getElementById("previewCardOperatorInfo");
            if (previewOpEl) {
                const opAvail = document.getElementById("operatorAvailable")?.checked === true;
                const opPrice = document.getElementById("operatorPrice")?.value;
                const opUnit = document.getElementById("operatorPriceUnit")?.value || "day";
                if (opAvail && Number(opPrice) > 0) {
                    previewOpEl.textContent = `Operator Available (+₹${Number(opPrice).toLocaleString("en-IN")}/${opUnit})`;
                } else if (opAvail) {
                    previewOpEl.textContent = "Operator Available";
                } else {
                    previewOpEl.textContent = "Operator Not Available";
                }
            }
            const previewDelivEl = document.getElementById("previewCardDeliveryInfo");
            if (previewDelivEl) {
                const delivAvail = document.getElementById("deliveryAvailable")?.checked === true;
                const delivPrice = document.getElementById("deliveryPrice")?.value;
                const delivDist = document.getElementById("deliveryMaxDistanceKm")?.value;
                if (delivAvail && delivPrice !== "" && Number.isFinite(Number(delivPrice))) {
                    const distTag = delivDist ? ` · Within ${delivDist} km` : "";
                    previewDelivEl.textContent = `Delivery Available (+₹${Number(delivPrice).toLocaleString("en-IN")}${distTag}) & Self-Pickup`;
                } else if (delivAvail) {
                    previewDelivEl.textContent = "Delivery Available & Self-Pickup";
                } else {
                    previewDelivEl.textContent = "Self-Pickup Only";
                }
            }

            const featWrap = document.getElementById("previewCardFeatures");
            if (featWrap) {
                featWrap.replaceChildren();
                const featList = features.split(",").map(f => f.trim()).filter(Boolean);
                if (featList.length > 0) {
                    featList.forEach(f => {
                        const pill = document.createElement("span");
                        pill.className = "hero-feature-pill";
                        pill.style.background = "#e6f4ea";
                        pill.style.color = "#047857";
                        pill.textContent = `✓ ${f}`;
                        featWrap.appendChild(pill);
                    });
                }
            }

            const previewImg = document.getElementById("previewCardImage");
            const primaryUploaded = uploadedImagesList.find(i => i.isPrimary) || uploadedImagesList[0];
            const activePhoto = primaryUploaded?.dataUrl || document.querySelector("#machineryPhotoPreview img")?.src;
            if (previewImg && activePhoto) {
                previewImg.src = activePhoto;
            } else if (previewImg) {
                previewImg.src = "images/All Machinery_ Modern Farm Lineup.png";
            }

            modal.classList.add("is-open");
        }

        function closeModal() {
            modal.classList.remove("is-open");
        }

        previewBtn.addEventListener("click", openModal);
        if (closeBtn) closeBtn.addEventListener("click", closeModal);
        if (editFurtherBtn) editFurtherBtn.addEventListener("click", closeModal);

        if (publishFromPreviewBtn) {
            publishFromPreviewBtn.addEventListener("click", () => {
                closeModal();
                const submitBtn = document.getElementById("submitListing");
                if (submitBtn) submitBtn.click();
            });
        }

        modal.addEventListener("click", (e) => {
            if (e.target === modal) closeModal();
        });

        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape" && modal.classList.contains("is-open")) {
                closeModal();
            }
        });
    }

    /* ==========================================================================
       10. Form Validation & Celebratory Success Modal
       ========================================================================== */
    function initValidationAndSuccess() {
        const form = document.getElementById("machineryForm");
        const submitBtn = document.getElementById("submitListing");
        const successModal = document.getElementById("publishSuccessModal");
        const addAnotherBtn = document.getElementById("successAddAnotherBtn");
        const viewMyMachineryBtn = document.getElementById("successViewMyMachineryBtn");

        const nameInput = document.getElementById("name");
        const typeSelect = document.getElementById("type");
        const priceInput = document.getElementById("price");
        const locInput = document.getElementById("location");
        const opAvailableInput = document.getElementById("operatorAvailable");
        const opPriceInput = document.getElementById("operatorPrice");

        nameInput?.addEventListener("input", () => {
            document.getElementById("nameError")?.classList.remove("is-visible");
        });
        typeSelect?.addEventListener("change", () => {
            document.getElementById("typeError")?.classList.remove("is-visible");
        });
        priceInput?.addEventListener("input", () => {
            document.getElementById("priceError")?.classList.remove("is-visible");
        });
        opPriceInput?.addEventListener("input", () => {
            document.getElementById("operatorPriceError")?.classList.remove("is-visible");
        });
        opAvailableInput?.addEventListener("change", () => {
            if (!opAvailableInput.checked) {
                document.getElementById("operatorPriceError")?.classList.remove("is-visible");
            }
        });
        locInput?.addEventListener("input", () => {
            document.getElementById("locationError")?.classList.remove("is-visible");
        });

        submitBtn?.addEventListener("click", (e) => {
            let hasError = false;

            if (!nameInput?.value.trim()) {
                document.getElementById("nameError")?.classList.add("is-visible");
                if (!hasError) nameInput?.focus();
                hasError = true;
            }
            if (!typeSelect?.value) {
                document.getElementById("typeError")?.classList.add("is-visible");
                if (!hasError) typeSelect?.focus();
                hasError = true;
            }
            if (!priceInput?.value || parseFloat(priceInput.value) <= 0) {
                document.getElementById("priceError")?.classList.add("is-visible");
                if (!hasError) priceInput?.focus();
                hasError = true;
            }
            if (opAvailableInput?.checked && (!opPriceInput?.value || parseFloat(opPriceInput.value) <= 0)) {
                document.getElementById("operatorPriceError")?.classList.add("is-visible");
                if (!hasError) opPriceInput?.focus();
                hasError = true;
            }
            if (!locInput?.value.trim()) {
                document.getElementById("locationError")?.classList.add("is-visible");
                if (!hasError) locInput?.focus();
                hasError = true;
            }

            if (hasError) {
                e.preventDefault();
                const firstErr = document.querySelector(".field-error-text.is-visible");
                if (firstErr) firstErr.scrollIntoView({ behavior: "smooth", block: "center" });
            }
        });

        if (addAnotherBtn) {
            addAnotherBtn.addEventListener("click", () => {
                successModal?.classList.remove("is-open");
                if (typeof window.resetListingForm === "function") {
                    window.resetListingForm();
                }
                uploadedImagesList = [];
                const multiGrid = document.getElementById("multiPhotoGrid");
                if (multiGrid) {
                    multiGrid.replaceChildren();
                    multiGrid.hidden = true;
                }
                const defaultWrap = document.getElementById("photoDefaultPlaceholderWrap");
                if (defaultWrap) defaultWrap.hidden = false;
                window.scrollTo({ top: 0, behavior: "smooth" });
            });
        }

        if (viewMyMachineryBtn) {
            viewMyMachineryBtn.addEventListener("click", () => {
                successModal?.classList.remove("is-open");
                const listingsSection = document.getElementById("ownerListingsSection");
                if (listingsSection) {
                    listingsSection.scrollIntoView({ behavior: "smooth" });
                } else {
                    window.location.href = "owner-dashboard.html#myMachinery";
                }
            });
        }

        if (form && successModal) {
            const circleEl = successModal.querySelector(".success-check-circle");
            const titleEl = document.getElementById("successModalTitle");
            const bodyParaEl = successModal.querySelector(".success-modal-content > p");
            const bulletsBox = successModal.querySelector(".success-modal-content > div[style*='f0fdf4']");

            const setBulletTexts = items => {
                if (!bulletsBox) return;
                const spans = [...bulletsBox.querySelectorAll("div > span:last-child")];
                items.forEach((txt, idx) => {
                    if (spans[idx]) spans[idx].textContent = txt;
                });
            };

            window.addEventListener("owner-verification-update", event => {
                const detail = event?.detail || {};
                const st = String(detail.verification_status || "processing").toLowerCase();
                const machineName = detail.name || nameInput?.value || "Your machinery";
                const elapsedMs = Number(detail.verification_elapsed_ms ?? detail.verification_duration_ms ?? 0);
                const secText = elapsedMs >= 1000 ? `${Math.round(elapsedMs / 1000)}s` : `${(elapsedMs / 1000).toFixed(1)}s`;
                const over60s = Boolean(detail.verification_over_60s || (st === "processing" && elapsedMs >= 60000));

                try {
                    localStorage.removeItem(DRAFT_KEY);
                } catch {
                    // ignore storage errors
                }

                if (st === "processing") {
                    if (circleEl) {
                        circleEl.textContent = "⏳";
                        circleEl.style.background = over60s ? "#fef3c7" : "#dbeafe";
                        circleEl.style.color = over60s ? "#b45309" : "#1d4ed8";
                    }
                    if (titleEl) {
                        titleEl.textContent = over60s
                            ? "Still Processing (>60s Elapsed)"
                            : "Verifying Machinery with Local AI…";
                    }
                    if (bodyParaEl) {
                        bodyParaEl.replaceChildren();
                        const strong = document.createElement("strong");
                        strong.id = "successModalMachineryName";
                        strong.textContent = machineName;
                        bodyParaEl.append(
                            strong,
                            over60s
                                ? ` is still processing (${secText} elapsed). Background verification continues automatically and will not publish until verified.`
                                : ` was submitted (${secText} / 60s target). AI vision & metadata verification is running in the background.`
                        );
                    }
                    setBulletTexts([
                        "Verification checks title, description, category, and uploaded photos automatically.",
                        "Your listing stays private until AI or Admin verification approves it.",
                        "Status updates live here and on your Owner Dashboard without refreshing."
                    ]);
                    successModal.classList.add("is-open");
                } else if (st === "approved") {
                    if (circleEl) {
                        circleEl.textContent = "✓";
                        circleEl.style.background = "";
                        circleEl.style.color = "";
                    }
                    if (titleEl) titleEl.textContent = "Machinery Verified & Published!";
                    if (bodyParaEl) {
                        bodyParaEl.replaceChildren();
                        const strong = document.createElement("strong");
                        strong.id = "successModalMachineryName";
                        strong.textContent = machineName;
                        bodyParaEl.append(
                            strong,
                            ` passed AI verification in ${secText} and is now active on AgriMachConnect across Sullia taluk.`
                        );
                    }
                    setBulletTexts([
                        "Farmers in your area can now discover and book this machinery.",
                        "You will receive in-app messages and notifications when farmers enquire.",
                        "You can update rates and availability at any time from your dashboard."
                    ]);
                    successModal.classList.add("is-open");
                } else if (st === "pending_review" || st === "manual_review") {
                    if (circleEl) {
                        circleEl.textContent = "!";
                        circleEl.style.background = "#fef3c7";
                        circleEl.style.color = "#b45309";
                    }
                    if (titleEl) titleEl.textContent = "Pending Admin Review";
                    if (bodyParaEl) {
                        bodyParaEl.replaceChildren();
                        const strong = document.createElement("strong");
                        strong.id = "successModalMachineryName";
                        strong.textContent = machineName;
                        bodyParaEl.append(
                            strong,
                            ` finished AI check (${secText}) and was routed for Admin manual verification: ${detail.verification_reason || "uncertain visual/text match"}.`
                        );
                    }
                    setBulletTexts([
                        "Your listing and uploaded images are safely preserved in PostgreSQL.",
                        "An administrator has been notified in real time to review and publish it.",
                        "You can monitor review status live from Your Published Machinery below."
                    ]);
                    successModal.classList.add("is-open");
                } else if (st === "rejected" || st === "failed") {
                    if (circleEl) {
                        circleEl.textContent = st === "rejected" ? "✕" : "⚠";
                        circleEl.style.background = "#fee2e2";
                        circleEl.style.color = "#b91c1c";
                    }
                    if (titleEl) {
                        titleEl.textContent = st === "rejected"
                            ? "Listing Rejected — Correction Needed"
                            : "AI Verification Job Failed";
                    }
                    if (bodyParaEl) {
                        bodyParaEl.replaceChildren();
                        const strong = document.createElement("strong");
                        strong.id = "successModalMachineryName";
                        strong.textContent = machineName;
                        bodyParaEl.append(
                            strong,
                            st === "rejected"
                                ? ` was not published (${secText}): ${detail.verification_reason || "Product does not appear to be valid agricultural machinery."}`
                                : ` could not complete automatic AI verification (${detail.verification_last_error || "service error"}). It is held safely for Admin review or retry.`
                        );
                    }
                    setBulletTexts([
                        "Nothing was deleted — your uploaded images and form details remain saved.",
                        "Edit the photo, category, or description below to re-run verification automatically.",
                        "Admins can also review preserved verification history in the Admin Console."
                    ]);
                    successModal.classList.add("is-open");
                }
            });
        }
    }

    function initScrollReveal() {
        const targets = document.querySelectorAll(".listing-section-card, #ownerListingsSection");
        if (!targets.length || typeof window.IntersectionObserver !== "function") return;
        const reduceMotion = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (reduceMotion) return;

        const observer = new IntersectionObserver((entries, obs) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add("is-in-view");
                    obs.unobserve(entry.target);
                }
            });
        }, { threshold: 0.08, rootMargin: "0px 0px -30px 0px" });

        targets.forEach(el => observer.observe(el));
    }

    function init() {
        initStepper();
        initCharCounter();
        initDynamicPricingInsight();
        initQuickFeatureChips();
        initMultiplePhotoUpload();
        initInteractiveMapEnhancements();
        initAvailabilitySummary();
        initDraftSystem();
        initPreviewModal();
        initValidationAndSuccess();
        initScrollReveal();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})();
