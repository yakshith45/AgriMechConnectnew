/**
 * AgriMachConnect - Elite 3D WebGL & Interactive Motion Engine
 * Powers 3D terrain landscape, particle canopy, mouse parallax, card 3D tilt,
 * live metric counters, and interactive fleet showcase.
 */

(function () {
    "use strict";

    // 1. Interactive 3D WebGL Scene with Three.js (with canvas particle fallback)
    function init3DHeroCanvas() {
        const canvas = document.getElementById("home3dCanvas");
        if (!canvas) return;

        // Check if Three.js is loaded
        if (typeof window.THREE !== "undefined") {
            try {
                initThreeJsExperience(canvas);
                return;
            } catch (err) {
                console.warn("[AgriMach 3D] Three.js init warning, falling back to 2D particle dynamics:", err);
            }
        }

        // Fallback: 2D Canvas golden chaff & pollen particles
        init2DParticleFallback(canvas);
    }

    function initThreeJsExperience(canvas) {
        const container = canvas.parentElement;
        const width = container.clientWidth || window.innerWidth;
        const height = container.clientHeight || window.innerHeight;

        const scene = new THREE.Scene();
        scene.fog = new THREE.FogExp2(0x063B2E, 0.018);

        const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 1000);
        camera.position.set(0, 14, 38);
        camera.lookAt(0, 4, 0);

        const renderer = new THREE.WebGLRenderer({
            canvas: canvas,
            alpha: true,
            antialias: true,
            powerPreference: "high-performance"
        });
        renderer.setSize(width, height);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

        // Lights
        const ambientLight = new THREE.AmbientLight(0x0D5537, 1.4);
        scene.add(ambientLight);

        const sunLight = new THREE.DirectionalLight(0xFFD768, 2.2);
        sunLight.position.set(30, 45, 25);
        scene.add(sunLight);

        const emeraldPoint = new THREE.PointLight(0x34D399, 2.5, 75);
        emeraldPoint.position.set(-20, 12, 10);
        scene.add(emeraldPoint);

        const goldPoint = new THREE.PointLight(0xEAB308, 2.0, 60);
        goldPoint.position.set(20, 10, -5);
        scene.add(goldPoint);

        // 3D Topographical Terrain (Simulating rolling agricultural ridges & furrows)
        const planeGeo = new THREE.PlaneGeometry(100, 100, 64, 64);
        planeGeo.rotateX(-Math.PI / 2.3);

        const pos = planeGeo.attributes.position;
        const initialY = new Float32Array(pos.count);
        for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i);
            const z = pos.getZ(i);
            // Agricultural furrow wave pattern
            const wave = Math.sin(x * 0.16) * Math.cos(z * 0.14) * 3.2 + Math.sin(x * 0.35) * 1.0;
            pos.setY(i, wave);
            initialY[i] = wave;
        }
        planeGeo.computeVertexNormals();

        const terrainMat = new THREE.MeshStandardMaterial({
            color: 0x064E3B,
            roughness: 0.72,
            metalness: 0.18,
            flatShading: true
        });

        const terrain = new THREE.Mesh(planeGeo, terrainMat);
        terrain.position.set(0, -6, -8);
        scene.add(terrain);

        // Wireframe Contour Grid
        const wireMat = new THREE.MeshBasicMaterial({
            color: 0x159447,
            wireframe: true,
            transparent: true,
            opacity: 0.18
        });
        const wireframe = new THREE.Mesh(planeGeo, wireMat);
        wireframe.position.copy(terrain.position);
        wireframe.position.y += 0.05;
        scene.add(wireframe);

        // Floating 3D Sunlight & Pollen Particle Universe
        const particleCount = 1200;
        const particleGeo = new THREE.BufferGeometry();
        const particlePositions = new Float32Array(particleCount * 3);
        const particleVelocities = new Float32Array(particleCount * 3);

        for (let i = 0; i < particleCount; i++) {
            particlePositions[i * 3] = (Math.random() - 0.5) * 80;
            particlePositions[i * 3 + 1] = Math.random() * 32 - 4;
            particlePositions[i * 3 + 2] = (Math.random() - 0.5) * 70;

            particleVelocities[i * 3] = (Math.random() - 0.5) * 0.015;
            particleVelocities[i * 3 + 1] = Math.random() * 0.025 + 0.008;
            particleVelocities[i * 3 + 2] = (Math.random() - 0.5) * 0.015;
        }

        particleGeo.setAttribute("position", new THREE.BufferAttribute(particlePositions, 3));

        // Particle Canvas Texture
        const pCanvas = document.createElement("canvas");
        pCanvas.width = 32;
        pCanvas.height = 32;
        const pCtx = pCanvas.getContext("2d");
        const grad = pCtx.createRadialGradient(16, 16, 0, 16, 16, 16);
        grad.addColorStop(0, "rgba(255, 230, 130, 1)");
        grad.addColorStop(0.3, "rgba(234, 179, 8, 0.7)");
        grad.addColorStop(1, "rgba(234, 179, 8, 0)");
        pCtx.fillStyle = grad;
        pCtx.fillRect(0, 0, 32, 32);

        const pTexture = new THREE.CanvasTexture(pCanvas);

        const particleMat = new THREE.PointsMaterial({
            color: 0xFFE082,
            size: 1.1,
            map: pTexture,
            transparent: true,
            opacity: 0.75,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });

        const particles = new THREE.Points(particleGeo, particleMat);
        scene.add(particles);

        // Mouse Parallax Physics
        let targetMouseX = 0;
        let targetMouseY = 0;
        let mouseX = 0;
        let mouseY = 0;

        window.addEventListener("mousemove", (e) => {
            targetMouseX = (e.clientX / window.innerWidth - 0.5) * 2;
            targetMouseY = (e.clientY / window.innerHeight - 0.5) * 2;
        }, { passive: true });

        // Resize Listener
        function onWindowResize() {
            const w = container.clientWidth || window.innerWidth;
            const h = container.clientHeight || window.innerHeight;
            camera.aspect = w / h;
            camera.updateProjectionMatrix();
            renderer.setSize(w, h);
        }
        window.addEventListener("resize", onWindowResize);

        // Visibility observer to pause rendering when out of viewport
        let isVisible = true;
        const observer = new IntersectionObserver(([entry]) => {
            isVisible = entry.isIntersecting;
        }, { threshold: 0.05 });
        observer.observe(container);

        // Animation Loop
        let clock = new THREE.Clock();

        function animate() {
            requestAnimationFrame(animate);
            if (!isVisible) return;

            const elapsedTime = clock.getElapsedTime();

            // Spring inertia for camera
            mouseX += (targetMouseX - mouseX) * 0.04;
            mouseY += (targetMouseY - mouseY) * 0.04;

            camera.position.x = mouseX * 6;
            camera.position.y = 14 + mouseY * -3.5;
            camera.lookAt(mouseX * 2, 4 + mouseY * -1, 0);

            // Undulate terrain gently over time
            const posAttr = terrain.geometry.attributes.position;
            for (let i = 0; i < posAttr.count; i++) {
                const x = posAttr.getX(i);
                const z = posAttr.getZ(i);
                const wave = initialY[i] + Math.sin(x * 0.2 + elapsedTime * 0.8) * Math.cos(z * 0.2 + elapsedTime * 0.6) * 0.35;
                posAttr.setY(i, wave);
            }
            posAttr.needsUpdate = true;
            wireframe.geometry.attributes.position.needsUpdate = true;

            // Animate floating particles
            const pPos = particles.geometry.attributes.position.array;
            for (let i = 0; i < particleCount; i++) {
                pPos[i * 3] += particleVelocities[i * 3];
                pPos[i * 3 + 1] += particleVelocities[i * 3 + 1];
                pPos[i * 3 + 2] += particleVelocities[i * 3 + 2];

                // Wrap around boundaries
                if (pPos[i * 3 + 1] > 28) {
                    pPos[i * 3 + 1] = -4;
                    pPos[i * 3] = (Math.random() - 0.5) * 80;
                }
            }
            particles.geometry.attributes.position.needsUpdate = true;

            renderer.render(scene, camera);
        }

        animate();
    }

    // 2D Canvas Fallback
    function init2DParticleFallback(canvas) {
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        let w = (canvas.width = canvas.parentElement.clientWidth || window.innerWidth);
        let h = (canvas.height = canvas.parentElement.clientHeight || window.innerHeight);

        const dots = [];
        const count = 75;
        for (let i = 0; i < count; i++) {
            dots.push({
                x: Math.random() * w,
                y: Math.random() * h,
                r: Math.random() * 2.5 + 1,
                vx: (Math.random() - 0.5) * 0.4,
                vy: -Math.random() * 0.6 - 0.2,
                alpha: Math.random() * 0.6 + 0.2
            });
        }

        window.addEventListener("resize", () => {
            w = canvas.width = canvas.parentElement.clientWidth || window.innerWidth;
            h = canvas.height = canvas.parentElement.clientHeight || window.innerHeight;
        });

        function render() {
            ctx.clearRect(0, 0, w, h);
            ctx.fillStyle = "rgba(255, 200, 87, 0.6)";

            dots.forEach(d => {
                d.x += d.vx;
                d.y += d.vy;
                if (d.y < 0) { d.y = h; d.x = Math.random() * w; }
                if (d.x < 0) d.x = w;
                if (d.x > w) d.x = 0;

                ctx.beginPath();
                ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
                ctx.fill();
            });

            requestAnimationFrame(render);
        }
        render();
    }

    // 2. Interactive 3D Card Tilt with Specular Reflection
    function init3DTiltCards() {
        const cards = document.querySelectorAll("[data-3d-tilt]");
        if (!cards.length) return;

        cards.forEach(card => {
            let rect = card.getBoundingClientRect();
            let isHovered = false;

            function updateRect() {
                rect = card.getBoundingClientRect();
            }
            window.addEventListener("scroll", updateRect, { passive: true });
            window.addEventListener("resize", updateRect);

            card.addEventListener("mouseenter", () => {
                isHovered = true;
                updateRect();
                card.style.transition = "transform 140ms ease-out, box-shadow 140ms ease-out";
            });

            card.addEventListener("mousemove", (e) => {
                if (!isHovered) return;
                const x = e.clientX - rect.left;
                const y = e.clientY - rect.top;
                const centerX = rect.width / 2;
                const centerY = rect.height / 2;

                const rotateX = ((y - centerY) / centerY) * -12; // Max 12deg tilt
                const rotateY = ((x - centerX) / centerX) * 12;

                card.style.transform = `perspective(1000px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) scale3d(1.025, 1.025, 1.025)`;

                // Update specular shine position if available
                const shine = card.querySelector(".tilt-shine");
                if (shine) {
                    const shineX = (x / rect.width) * 100;
                    const shineY = (y / rect.height) * 100;
                    shine.style.background = `radial-gradient(circle at ${shineX}% ${shineY}%, rgba(255,255,255,0.3) 0%, rgba(255,255,255,0) 65%)`;
                }
            });

            card.addEventListener("mouseleave", () => {
                isHovered = false;
                card.style.transition = "transform 400ms cubic-bezier(0.16, 1, 0.3, 1), box-shadow 400ms ease";
                card.style.transform = "perspective(1000px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)";
            });
        });
    }

    // 3. Hero Interactive Machinery Showcase Switcher
    function initMachinerySwitcher() {
        const buttons = document.querySelectorAll(".hero-mach-btn");
        const showcaseCard = document.getElementById("heroShowcaseCard");
        const showcaseImg = document.getElementById("heroShowcaseImg");
        const showcaseTitle = document.getElementById("heroShowcaseTitle");
        const showcaseCategory = document.getElementById("heroShowcaseCategory");
        const showcaseRate = document.getElementById("heroShowcaseRate");
        const showcaseDistance = document.getElementById("heroShowcaseDistance");
        const showcasePower = document.getElementById("heroShowcasePower");

        if (!buttons.length || !showcaseCard) return;

        const machineryData = {
            tractor: {
                title: "Mahindra 575 DI Heavy-Duty Tractor",
                category: "High-Power Utility Tractor",
                rate: "₹1,200",
                distance: "3.8 km from Sullia Center",
                power: "45 HP Diesel",
                image: "images/Mahindra Tractor in Sunny Fields.png"
            },
            tiller: {
                title: "Vanguard Rotary Power Tiller",
                category: "Walk-Behind Power Tiller",
                rate: "₹650",
                distance: "5.2 km from Sullia Center",
                power: "12 HP Rotary",
                image: "images/Walk-Behind-Power-Tiller.jpg"
            },
            sprayer: {
                title: "Areca Palm High-Pressure Sprayer",
                category: "Adike Orchard Mist Sprayer",
                rate: "₹850",
                distance: "2.4 km from Sullia Center",
                power: "250 PSI Mist",
                image: "images/Areca Palm Orchard Sprayer in Mist.png"
            },
            drone: {
                title: "AeroCrop 16L Spraying Drone",
                category: "Precision GPS Agricultural Drone",
                rate: "₹2,200",
                distance: "6.5 km from Sullia Center",
                power: "16 Litre Tank",
                image: "images/Agricultural Drone Spraying Green Crops.png"
            }
        };

        buttons.forEach(btn => {
            btn.addEventListener("click", () => {
                const machKey = btn.dataset.mach;
                const data = machineryData[machKey];
                if (!data) return;

                buttons.forEach(b => {
                    b.classList.remove("active");
                    b.setAttribute("aria-selected", "false");
                });
                btn.classList.add("active");
                btn.setAttribute("aria-selected", "true");

                // 3D Flip animation
                showcaseCard.classList.add("is-switching");
                setTimeout(() => {
                    if (showcaseImg) showcaseImg.src = data.image;
                    if (showcaseTitle) showcaseTitle.textContent = data.title;
                    if (showcaseCategory) showcaseCategory.textContent = data.category;
                    if (showcaseRate) showcaseRate.textContent = data.rate;
                    if (showcaseDistance) showcaseDistance.textContent = data.distance;
                    if (showcasePower) showcasePower.textContent = data.power;

                    showcaseCard.classList.remove("is-switching");
                }, 180);
            });
        });
    }

    // 4. Dual-Path Interactive Workflow Tabs (Farmer vs Owner)
    function initHowItWorksTabs() {
        const tabFarmers = document.getElementById("tabHowFarmers");
        const tabOwners = document.getElementById("tabHowOwners");
        const viewFarmers = document.getElementById("howViewFarmers");
        const viewOwners = document.getElementById("howViewOwners");

        if (!tabFarmers || !tabOwners || !viewFarmers || !viewOwners) return;

        tabFarmers.addEventListener("click", () => {
            tabFarmers.classList.add("active");
            tabFarmers.setAttribute("aria-selected", "true");
            tabOwners.classList.remove("active");
            tabOwners.setAttribute("aria-selected", "false");

            viewFarmers.style.display = "grid";
            viewOwners.style.display = "none";
        });

        tabOwners.addEventListener("click", () => {
            tabOwners.classList.add("active");
            tabOwners.setAttribute("aria-selected", "true");
            tabFarmers.classList.remove("active");
            tabFarmers.setAttribute("aria-selected", "false");

            viewOwners.style.display = "grid";
            viewFarmers.style.display = "none";
        });
    }

    // 5. Scroll-Triggered Metric Counters & Fade-Up Reveal
    function initScrollCounters() {
        const metricsSection = document.querySelector(".home-metrics-bar");
        const metricCards = Array.from(document.querySelectorAll(".home-metric-card"));
        const prefersReducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        if (metricsSection && metricCards.length) {
            metricCards.forEach((card, index) => {
                card.style.setProperty("--metric-delay", `${index * 90}ms`);
            });
            if (!prefersReducedMotion && typeof IntersectionObserver === "function") {
                metricsSection.classList.add("metrics-reveal-ready");
                const revealObserver = new IntersectionObserver((entries, obs) => {
                    entries.forEach(entry => {
                        if (!entry.isIntersecting) return;
                        metricsSection.classList.add("is-visible");
                        obs.unobserve(entry.target);
                    });
                }, { threshold: 0.15 });
                revealObserver.observe(metricsSection);
            } else {
                metricsSection.classList.add("is-visible");
            }
        }

        const counters = document.querySelectorAll(".counter-val");
        if (!counters.length) return;

        const observer = new IntersectionObserver((entries, obs) => {
            entries.forEach(entry => {
                if (!entry.isIntersecting) return;
                const el = entry.target;
                const target = parseInt(el.dataset.count, 10);
                if (isNaN(target)) return;

                let start = 0;
                const duration = 1400;
                const startTime = performance.now();

                function step(currentTime) {
                    const elapsed = currentTime - startTime;
                    const progress = Math.min(elapsed / duration, 1);
                    // Ease-out cubic
                    const easeProgress = 1 - Math.pow(1 - progress, 3);
                    const current = Math.floor(easeProgress * target);
                    el.textContent = current;

                    if (progress < 1) {
                        requestAnimationFrame(step);
                    } else {
                        el.textContent = target;
                    }
                }

                requestAnimationFrame(step);
                obs.unobserve(el);
            });
        }, { threshold: 0.25 });

        counters.forEach(c => observer.observe(c));
    }

    // 6. Responsive Mobile Navigation Menu
    function initHomeMobileMenu() {
        const toggle = document.getElementById("homeMobileToggle");
        const nav = document.getElementById("homeNavLinks");
        if (!toggle || !nav) return;

        toggle.addEventListener("click", (e) => {
            e.stopPropagation();
            const isOpen = nav.classList.toggle("mobile-open");
            toggle.setAttribute("aria-expanded", String(isOpen));
            toggle.classList.toggle("is-active", isOpen);
        });

        document.addEventListener("click", (e) => {
            if (!nav.contains(e.target) && !toggle.contains(e.target)) {
                nav.classList.remove("mobile-open");
                toggle.setAttribute("aria-expanded", "false");
                toggle.classList.remove("is-active");
            }
        });

        nav.querySelectorAll("a").forEach(link => {
            link.addEventListener("click", () => {
                nav.classList.remove("mobile-open");
                toggle.setAttribute("aria-expanded", "false");
                toggle.classList.remove("is-active");
            });
        });
    }

    // Initialize when DOM is ready
    document.addEventListener("DOMContentLoaded", () => {
        init3DHeroCanvas();
        init3DTiltCards();
        initMachinerySwitcher();
        initHowItWorksTabs();
        initScrollCounters();
        initHomeMobileMenu();
    });
})();

