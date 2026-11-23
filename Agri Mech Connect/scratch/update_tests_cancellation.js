const fs = require('fs');

// 1. termsAndConditions.test.js
let tc = fs.readFileSync('Agri Mech Connect/backend/routes/termsAndConditions.test.js', 'utf8');
tc = tc.replace(
    'assert.match(html, /6 hours/i, "Must mention verified 6-hour cancellation window");',
    'assert.match(html, /2 hours/i, "Must mention verified 2-hour cancellation window");'
);
fs.writeFileSync('Agri Mech Connect/backend/routes/termsAndConditions.test.js', tc, 'utf8');
console.log('termsAndConditions.test.js updated');

// 2. authRoutes.test.js
let ar = fs.readFileSync('Agri Mech Connect/backend/routes/authRoutes.test.js', 'utf8');
ar = ar.replace(
    'cancellation_deadline: new Date(Date.parse(item.created_at) + 6 * 60 * 60 * 1000).toISOString(),',
    'cancellation_deadline: new Date(Date.parse(item.created_at) + 2 * 60 * 60 * 1000).toISOString(),'
);
ar = ar.replace(
    'cancellation_allowed: Date.now() - Date.parse(item.created_at) < 6 * 60 * 60 * 1000,',
    'cancellation_allowed: Date.now() - Date.parse(item.created_at) < 2 * 60 * 60 * 1000,'
);
ar = ar.replace(
    'cancellation_allowed: Date.now() - Date.parse(booking.created_at) < 6 * 60 * 60 * 1000',
    'cancellation_allowed: Date.now() - Date.parse(booking.created_at) < 2 * 60 * 60 * 1000'
);
ar = ar.replace(
    'bookings.get(expiredBooking.id).created_at = new Date(Date.now() - 6 * 60 * 60 * 1000 - 1000).toISOString();',
    'bookings.get(expiredBooking.id).created_at = new Date(Date.now() - 2 * 60 * 60 * 1000 - 1000).toISOString();'
);
fs.writeFileSync('Agri Mech Connect/backend/routes/authRoutes.test.js', ar, 'utf8');
console.log('authRoutes.test.js updated');

// 3. machineryBookingWorkflow.test.js
let mbw = fs.readFileSync('Agri Mech Connect/backend/routes/machineryBookingWorkflow.test.js', 'utf8');
mbw = mbw.replace(
    'cancellation_deadline: new Date(Date.parse(item.created_at) + 6 * 60 * 60 * 1000).toISOString(),',
    'cancellation_deadline: new Date(Date.parse(item.created_at) + 2 * 60 * 60 * 1000).toISOString(),'
);
fs.writeFileSync('Agri Mech Connect/backend/routes/machineryBookingWorkflow.test.js', mbw, 'utf8');
console.log('machineryBookingWorkflow.test.js updated');

