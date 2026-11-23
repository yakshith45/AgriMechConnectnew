const fs = require('fs');
const filePath = 'Agri Mech Connect/frontend/farmer.js';
let code = fs.readFileSync(filePath, 'utf8');

code = code.replace(
    ': "Cancellation period expired";',
    ': (window.AgriMachI18n ? AgriMachI18n.t("myBookings.cancellationTimeExpired", "Cancellation time expired. You can no longer cancel this booking.") : "Cancellation time expired. You can no longer cancel this booking.");'
);

code = code.replace(
    '? `${formatRemaining(remaining)} left to cancel`',
    '? `${formatRemaining(remaining)} remaining to cancel`'
);

fs.writeFileSync(filePath, code, 'utf8');
console.log('farmer.js updated successfully');

