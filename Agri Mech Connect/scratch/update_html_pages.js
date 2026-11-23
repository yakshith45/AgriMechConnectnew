const fs = require('fs');

// 1. aboutus.html
let about = fs.readFileSync('Agri Mech Connect/frontend/aboutus.html', 'utf8');
about = about.replace(
    '<div class="ab-stat-num" data-i18n="about.stat3Num">6 Hours</div>',
    '<div class="ab-stat-num" data-i18n="about.stat3Num">2 Hours</div>'
);
about = about.replace(
    '<div class="ab-faq-answer" data-i18n="about.faq3A">Yes! Farmers can cancel any pending booking request free of charge within 6 hours of creation. After 6 hours or upon owner acceptance, cancellations require owner agreement.</div>',
    '<div class="ab-faq-answer" data-i18n="about.faq3A">Yes! Farmers can cancel their booking request (whether Pending or Accepted) free of charge within 2 hours of submission. After 2 hours, the cancellation window automatically expires.</div>'
);
fs.writeFileSync('Agri Mech Connect/frontend/aboutus.html', about, 'utf8');
console.log('aboutus.html updated');

// 2. my-bookings.html
let mb = fs.readFileSync('Agri Mech Connect/frontend/my-bookings.html', 'utf8');
mb = mb.replace(
    'You may cancel within 6 hours of submitting a request.',
    'You may cancel within 2 hours of submitting a request.'
);
mb = mb.replace(
    'Free cancellation within 6 hours of submission',
    'Free cancellation within 2 hours of submission'
);
fs.writeFileSync('Agri Mech Connect/frontend/my-bookings.html', mb, 'utf8');
console.log('my-bookings.html updated');

// 3. terms-and-conditions.html
let tc = fs.readFileSync('Agri Mech Connect/frontend/terms-and-conditions.html', 'utf8');
tc = tc.replace('6-hour cancellation window', '2-hour cancellation window');
tc = tc.replace(
    'Cancellation Policy: Farmers may cancel a pending booking request free of charge within 6 hours of submitting the request. Once a booking is accepted by the owner, or after the 6-hour cancellation window has elapsed, cancellations require direct mutual agreement with the machinery owner. Because all payments are handled directly between parties, any refunds for prepaid bookings or security deposits must be requested from and processed directly by the machinery owner according to their agreed terms.',
    'Cancellation Policy: Farmers may cancel a booking request (whether Pending or Accepted) within exactly 2 hours of the booking request submission time, based on the creation timestamp recorded in the database. After 2 hours, the cancellation option is automatically disabled by the system and server. Owner acceptance does not restart or truncate the 2-hour window. Subsequent cancellations after the 2-hour window has elapsed require direct mutual agreement with the machinery owner. Because all payments are handled directly between parties, any refunds for prepaid bookings or security deposits must be requested from and processed directly by the machinery owner according to their agreed terms.'
);
tc = tc.replace(
    'Free self-cancellation is permitted within 6 hours of booking creation. Subsequent cancellations require owner consent.',
    'Free self-cancellation is permitted within exactly 2 hours of booking request submission time (whether Pending or Accepted). After 2 hours, cancellation is disabled by the server.'
);
fs.writeFileSync('Agri Mech Connect/frontend/terms-and-conditions.html', tc, 'utf8');
console.log('terms-and-conditions.html updated');

// 4. farmer-dashboard.html
let fd = fs.readFileSync('Agri Mech Connect/frontend/farmer-dashboard.html', 'utf8');
fd = fd.replace('within 6\r\n                    hours of submitting', 'within 2\r\n                    hours of submitting');
fd = fd.replace('within 6\n                    hours of submitting', 'within 2\n                    hours of submitting');
fd = fd.replace('within 6 hours of submitting', 'within 2 hours of submitting');
fs.writeFileSync('Agri Mech Connect/frontend/farmer-dashboard.html', fd, 'utf8');
console.log('farmer-dashboard.html updated');

