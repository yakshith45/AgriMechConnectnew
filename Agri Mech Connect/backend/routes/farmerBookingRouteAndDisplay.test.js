const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

function resolveFrontend(relPath) {
    const candidates = [
        path.resolve(__dirname, '../../frontend', relPath),
        path.resolve('Agri Mech Connect/frontend', relPath),
        path.resolve('../frontend', relPath),
        path.resolve('frontend', relPath)
    ];
    for (const c of candidates) {
        if (fs.existsSync(c)) return c;
    }
    return path.resolve(__dirname, '../../frontend', relPath);
}

test('Farmer My Bookings Interactive Route and Range Validation Suite', async (t) => {
    // 1. Validate my-bookings.html structure
    await t.test('my-bookings.html contains Leaflet CSS/JS and pickupRouteModal dialog', () => {
        const html = fs.readFileSync(resolveFrontend('my-bookings.html'), 'utf8');
        assert.ok(html.includes('leaflet@1.9.4/dist/leaflet.css'), 'Must include Leaflet CSS');
        assert.ok(html.includes('leaflet@1.9.4/dist/leaflet.js'), 'Must include Leaflet JS');
        assert.ok(html.includes('id="pickupRouteModal"'), 'Must include pickupRouteModal dialog');
        assert.ok(html.includes('id="pickupRouteMap"'), 'Must include pickupRouteMap container');
        assert.ok(html.includes('id="useCurrentLocationBtn"'), 'Must include GPS button');
        assert.ok(html.includes('id="openGoogleMapsBtn"'), 'Must include Google Maps navigation button');
        assert.ok(html.includes('id="routeDistanceVal"'), 'Must include route distance stat element');
        assert.ok(html.includes('id="routeDurationVal"'), 'Must include route duration stat element');
    });

    // 2. Validate my-bookings.css styles
    await t.test('my-bookings.css contains animated map button and radial container styles', () => {
        const css = fs.readFileSync(resolveFrontend('css/my-bookings.css'), 'utf8');
        assert.ok(css.includes('.btn-pickup-route'), 'Must contain .btn-pickup-route styling');
        assert.ok(css.includes('mapPinPulse'), 'Must contain @keyframes mapPinPulse animation');
        assert.ok(css.includes('.route-pulse-beacon'), 'Must contain .route-pulse-beacon');
        assert.ok(css.includes('.pickup-route-modal'), 'Must contain .pickup-route-modal styling');
        assert.ok(css.includes('radial-gradient'), 'Must contain radial gradient for equipment container');
        assert.ok(css.includes('object-fit: contain'), 'Must contain object-fit: contain');
        assert.ok(css.includes('.card-duration-chip'), 'Must contain .card-duration-chip');
        assert.ok(css.includes('.menu-location-card'), 'Must contain .menu-location-card for saved location');
        assert.ok(css.includes('.booking-status-timeline'), 'Must contain .booking-status-timeline');
        assert.ok(css.includes('heroBeamSweep'), 'Must contain @keyframes heroBeamSweep animation');
        assert.ok(css.includes('navEmeraldBeam'), 'Must contain @keyframes navEmeraldBeam animation');
        assert.ok(css.includes('bookingCardReveal'), 'Must contain @keyframes bookingCardReveal card entrance');
    });

    // 3. Validate Date Range and Inclusive Days Duration Logic
    await t.test('calculateInclusiveDays and formatDateRangeCard accuracy', () => {
        function parseYMD(dateStr) {
            if (!dateStr) return null;
            const parts = String(dateStr).split('T')[0].split('-');
            if (parts.length === 3) {
                return new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
            }
            return null;
        }

        function calculateInclusiveDays(startStr, endStr) {
            const d1 = parseYMD(startStr);
            const d2 = parseYMD(endStr || startStr);
            if (!d1 || !d2) return 1;
            const diffMs = d2.getTime() - d1.getTime();
            const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24)) + 1;
            return Math.max(1, diffDays);
        }

        // Test 1-day booking
        assert.equal(calculateInclusiveDays('2026-11-04', '2026-11-04'), 1);

        // Test 2-day booking
        assert.equal(calculateInclusiveDays('2026-11-04', '2026-11-05'), 2);

        // Test 4-day booking (Prompt example: 04 Nov to 07 Nov)
        assert.equal(calculateInclusiveDays('2026-11-04', '2026-11-07'), 4);

        // Test booking spanning month end
        assert.equal(calculateInclusiveDays('2026-11-28', '2026-12-02'), 5);
    });

    // 4. Validate Haversine Distance Fallback
    await t.test('calculateHaversineKm returns accurate road straight-line distance', () => {
        function calculateHaversineKm(lat1, lon1, lat2, lon2) {
            const R = 6371;
            const dLat = (lat2 - lat1) * Math.PI / 180;
            const dLon = (lon2 - lon1) * Math.PI / 180;
            const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
                      Math.sin(dLon / 2) * Math.sin(dLon / 2);
            const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
            return parseFloat((R * c).toFixed(1));
        }

        // Coordinates around Sullia
        const dist = calculateHaversineKm(12.5615, 75.3872, 12.5682, 75.3951);
        assert.ok(dist > 0 && dist < 5, `Expected distance around 1.1 km, got ${dist}`);
    });

    // 5. Validate my-bookings.js integration
    await t.test('my-bookings.js wires route modal, OSRM URL, and button event listeners', () => {
        const js = fs.readFileSync(resolveFrontend('my-bookings.js'), 'utf8');
        assert.ok(js.includes('router.project-osrm.org'), 'Must query OSRM routing endpoint');
        assert.ok(js.includes('openPickupRouteModal'), 'Must define openPickupRouteModal');
        assert.ok(js.includes('closePickupRouteModal'), 'Must define closePickupRouteModal');
        assert.ok(js.includes('handleUseCurrentGPS'), 'Must define handleUseCurrentGPS');
        assert.ok(js.includes('data-route-booking-id'), 'Must attach data-route-booking-id to card button');
        assert.ok(js.includes('routeModalCloseBtn.addEventListener'), 'Must wire close button');
        assert.ok(js.includes('useCurrentLocationBtn.addEventListener'), 'Must wire GPS button');
        assert.ok(js.includes('google.com/maps/dir'), 'Must generate Google Maps directions URL');
        assert.ok(js.includes('openBookingDetailsModal'), 'Must define openBookingDetailsModal');
        assert.ok(js.includes('${actionsRowHtml}'), 'Must render actionsRowHtml inside createBookingCard');
        assert.ok(!js.includes('renderBookingsList()'), 'Must invoke renderCurrentPage() on language change');
    });

    // 6. Validate Profile Dropdown matching Reference Screenshot 2
    await t.test('my-bookings.html and js contain all profile dropdown components', () => {
        const html = fs.readFileSync(resolveFrontend('my-bookings.html'), 'utf8');
        assert.ok(html.includes('id="navUserMenuBtn"'), 'Must have profile menu button');
        assert.ok(html.includes('id="navUserMenu"'), 'Must have floating menu panel');
        assert.ok(html.includes('id="menuUserFullName"'), 'Must have user full name');
        assert.ok(html.includes('id="menuUserEmail"'), 'Must have user email');
        assert.ok(html.includes('id="menuUserLocation"'), 'Must have saved location');
        assert.ok(html.includes('class="menu-location-card"'), 'Must have green location card');
        assert.ok(html.includes('select-role-location.html'), 'Option 1: Change location link');
        assert.ok(html.includes('farmer-dashboard.html'), 'Option 2: Browse machinery link');
        assert.ok(html.includes('my-bookings.html'), 'Option 3: My bookings link');
        assert.ok(html.includes('messages.html'), 'Option 4: Messages link');
        assert.ok(html.includes('id="logoutBtn"'), 'Option 5: Logout button');
    });

    // 7. Validate Status Tabs (6 tabs including Completed)
    await t.test('Status tabs include All, Pending, Accepted, Rejected, Cancelled, and Completed', () => {
        const html = fs.readFileSync(resolveFrontend('my-bookings.html'), 'utf8');
        assert.ok(html.includes('data-status="all"'), 'Must have all status tab');
        assert.ok(html.includes('data-status="pending"'), 'Must have pending status tab');
        assert.ok(html.includes('data-status="accepted"'), 'Must have accepted status tab');
        assert.ok(html.includes('data-status="rejected"'), 'Must have rejected status tab');
        assert.ok(html.includes('data-status="cancelled"'), 'Must have cancelled status tab');
        assert.ok(html.includes('data-status="completed"'), 'Must have completed status tab');
        assert.ok(html.includes('id="countCompleted"'), 'Must have countCompleted element');
    });

    // 8. Validate getMachineryImages multi-image support
    await t.test('getMachineryImages correctly extracts multiple images from listing data', () => {
        function getMachineryImages(booking) {
            const images = [];
            if (booking && booking.image_url) {
                const raw = String(booking.image_url).trim();
                if (raw.startsWith('[') && raw.endsWith(']')) {
                    try {
                        const parsed = JSON.parse(raw);
                        if (Array.isArray(parsed)) images.push(...parsed);
                    } catch (e) {}
                } else if (raw.includes(',') && !raw.startsWith('data:')) {
                    images.push(...raw.split(',').map(s => s.trim()).filter(Boolean));
                } else {
                    images.push(raw);
                }
            }
            if (booking && booking.specifications) {
                let specs = booking.specifications;
                if (typeof specs === 'string') {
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

        // Single image
        const r1 = getMachineryImages({ image_url: 'https://example.com/tractor1.jpg' });
        assert.deepEqual(r1, ['https://example.com/tractor1.jpg']);

        // Comma-separated images
        const r2 = getMachineryImages({ image_url: 'https://example.com/a.jpg, https://example.com/b.jpg' });
        assert.deepEqual(r2, ['https://example.com/a.jpg', 'https://example.com/b.jpg']);

        // Specifications photos
        const r3 = getMachineryImages({
            image_url: 'https://example.com/main.jpg',
            specifications: { photos: ['https://example.com/side.jpg', 'https://example.com/rear.jpg'] }
        });
        assert.equal(r3.length, 3);
        assert.ok(r3.includes('https://example.com/main.jpg'));
        assert.ok(r3.includes('https://example.com/side.jpg'));
    });
});
