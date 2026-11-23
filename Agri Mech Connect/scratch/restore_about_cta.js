const fs = require('fs');
const filePath = 'Agri Mech Connect/frontend/aboutus.html';
let content = fs.readFileSync(filePath, 'utf8');

const oldCtaRegex = /<!-- Dual Gateway CTA -->[\s\S]*?<\/section>/;

const newCta = `<!-- Dual Gateway CTA -->
        <section class="ab-section ab-cta-section" aria-labelledby="ctaHeading">
            <div class="ab-container">
                <div class="ab-section-header" style="margin-bottom: 36px;">
                    <h2 class="ab-section-title display-font" id="ctaHeading" data-i18n="about.ctaHeading">Ready to transform how you farm?</h2>
                    <p class="ab-section-sub" data-i18n="about.ctaSubtitle">Join farmers and machinery owners across Karnataka today.</p>
                </div>
                <div class="ab-cta-grid">
                    <!-- Farmer Card -->
                    <div class="ab-cta-card ab-cta-farmer">
                        <div>
                            <span class="ab-cta-badge" data-i18n="about.ctaFarmerBadge">For Farmers</span>
                            <h3 class="ab-cta-title display-font" style="margin-top:16px;" data-i18n="about.ctaFarmerTitle">Looking to rent machinery for your farm?</h3>
                            <p class="ab-cta-desc" data-i18n="about.ctaFarmerDesc">Discover tractors, harvesters, tillers, and sprayers within 25 km of your land. Compare transparent rental rates and book in seconds.</p>
                        </div>
                        <div class="ab-cta-btn-wrap">
                            <a href="register.html?role=farmer" class="ab-cta-btn-accent" data-i18n="about.ctaFarmerBtn">Register as Farmer</a>
                            <a href="farmer-dashboard.html" class="ab-cta-btn-outline" data-i18n="nav.availableMachinery">Browse Machinery</a>
                        </div>
                    </div>

                    <!-- Owner Card -->
                    <div class="ab-cta-card ab-cta-owner">
                        <div>
                            <span class="ab-cta-badge" data-i18n="about.ctaOwnerBadge">For Machinery Owners</span>
                            <h3 class="ab-cta-title display-font" style="margin-top:16px;" data-i18n="about.ctaOwnerTitle">Own tractors or agricultural equipment?</h3>
                            <p class="ab-cta-desc" data-i18n="about.ctaOwnerDesc">Turn idle equipment into steady rental income during downtime. Review booking requests, choose accepted farmers, and coordinate with ease.</p>
                        </div>
                        <div class="ab-cta-btn-wrap">
                            <a href="register.html?role=owner" class="ab-cta-btn-accent" data-i18n="about.ctaOwnerBtn">List Your Machinery</a>
                            <a href="login.html" class="ab-cta-btn-outline" data-i18n="nav.login">Owner Login</a>
                        </div>
                    </div>
                </div>
            </div>
        </section>`;

content = content.replace(oldCtaRegex, newCta);
fs.writeFileSync(filePath, content, 'utf8');
console.log('aboutus.html CTA section restored');

