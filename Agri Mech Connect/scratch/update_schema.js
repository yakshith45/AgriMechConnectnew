const fs = require('fs');
const filePath = 'Agri Mech Connect/backend/schema.sql';
let content = fs.readFileSync(filePath, 'utf8');

const target = `ALTER TABLE bookings\r
    ADD COLUMN IF NOT EXISTS rental_rate NUMERIC(12, 2),\r
    ADD COLUMN IF NOT EXISTS rental_unit TEXT,\r
    ADD COLUMN IF NOT EXISTS estimated_total NUMERIC(12, 2);`;

const replacement = `ALTER TABLE bookings\r
    ADD COLUMN IF NOT EXISTS booking_end_date DATE,\r
    ADD COLUMN IF NOT EXISTS rental_rate NUMERIC(12, 2),\r
    ADD COLUMN IF NOT EXISTS rental_unit TEXT,\r
    ADD COLUMN IF NOT EXISTS estimated_total NUMERIC(12, 2);\r
\r
UPDATE bookings\r
SET booking_end_date = booking_date\r
WHERE booking_end_date IS NULL;`;

if (content.includes(target)) {
    content = content.replace(target, replacement);
    fs.writeFileSync(filePath, content, 'utf8');
    console.log('Updated schema.sql successfully');
} else {
    console.error('Target not found in schema.sql');
}
