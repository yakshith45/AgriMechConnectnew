const fs = require('fs');
const path = require('path');

const filePath = path.resolve('Agri Mech Connect/backend/routes/bookingRoutes.js');
let code = fs.readFileSync(filePath, 'utf8');

// 1. Replace 6 hours interval in farmer bookings query
code = code.replace(
    "(b.created_at + INTERVAL '6 hours') AS cancellation_deadline,\r\n                    (b.created_at > NOW() - INTERVAL '6 hours') AS cancellation_allowed,",
    "(b.created_at + INTERVAL '2 hours') AS cancellation_deadline,\r\n                    (b.created_at > NOW() - INTERVAL '2 hours') AS cancellation_allowed,"
);
code = code.replace(
    "(b.created_at + INTERVAL '6 hours') AS cancellation_deadline,\n                    (b.created_at > NOW() - INTERVAL '6 hours') AS cancellation_allowed,",
    "(b.created_at + INTERVAL '2 hours') AS cancellation_deadline,\n                    (b.created_at > NOW() - INTERVAL '2 hours') AS cancellation_allowed,"
);

// 2. Replace 6 hours in status update query
code = code.replace(
    "(b.created_at > NOW() - INTERVAL '6 hours') AS cancellation_allowed,",
    "(b.created_at > NOW() - INTERVAL '2 hours') AS cancellation_allowed,\r\n                    (b.created_at + INTERVAL '2 hours') AS cancellation_deadline,"
);
code = code.replace(
    "(b.created_at > NOW() - INTERVAL '6 hours') AS cancellation_allowed,",
    "(b.created_at > NOW() - INTERVAL '2 hours') AS cancellation_allowed,\n                    (b.created_at + INTERVAL '2 hours') AS cancellation_deadline,"
);

// 3. Replace error message
code = code.replace(
    "The 6-hour cancellation period has expired. This booking can no longer be cancelled by the farmer.",
    "The 2-hour cancellation period has expired. This booking can no longer be cancelled by the farmer."
);

// 4. Change router.put("/:id/status", authenticateToken, async (req, res) => {
code = code.replace(
    'router.put("/:id/status", authenticateToken, async (req, res) => {',
    'const handleBookingStatusUpdate = async (req, res) => {'
);

const statusTargetCRLF = `        res.status(500).json({ message: "Failed to update booking status." });\r\n    } finally {\r\n        client?.release();\r\n    }\r\n});`;
const statusReplacementCRLF = `        res.status(500).json({ message: "Failed to update booking status." });\r\n    } finally {\r\n        client?.release();\r\n    }\r\n};\r\n\r\nrouter.put("/:id/status", authenticateToken, handleBookingStatusUpdate);\r\nrouter.patch("/:id/status", authenticateToken, handleBookingStatusUpdate);`;

const statusTargetLF = `        res.status(500).json({ message: "Failed to update booking status." });\n    } finally {\n        client?.release();\n    }\n});`;
const statusReplacementLF = `        res.status(500).json({ message: "Failed to update booking status." });\n    } finally {\n        client?.release();\n    }\n};\n\nrouter.put("/:id/status", authenticateToken, handleBookingStatusUpdate);\nrouter.patch("/:id/status", authenticateToken, handleBookingStatusUpdate);`;

if (code.includes(statusTargetCRLF)) {
    code = code.replace(statusTargetCRLF, statusReplacementCRLF);
} else if (code.includes(statusTargetLF)) {
    code = code.replace(statusTargetLF, statusReplacementLF);
} else {
    throw new Error('statusTarget not found in bookingRoutes.js');
}

fs.writeFileSync(filePath, code, 'utf8');
console.log('bookingRoutes.js updated successfully');
