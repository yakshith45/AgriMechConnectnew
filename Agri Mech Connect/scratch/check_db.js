const pool = require("../backend/config/db");
async function check() {
    try {
        const r = await pool.query(`SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'bookings' AND column_name IN ('booking_date', 'booking_end_date') ORDER BY column_name`);
        console.log("COLUMNS:", r.rows);
    } finally {
        await pool.end();
    }
}
check();
