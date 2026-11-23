const pool = require("./config/db");

async function main() {
    try {
        await pool.query(`
            ALTER TABLE users ADD COLUMN IF NOT EXISTS google_id TEXT UNIQUE;
            ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;
            ALTER TABLE users ADD COLUMN IF NOT EXISTS google_linked_at TIMESTAMPTZ;
            ALTER TABLE users ALTER COLUMN password DROP NOT NULL;
        `);
        console.log("Google Auth columns and password nullability migration applied successfully.");
    } catch (error) {
        console.error("Google Auth migration failed:", error.message);
        process.exitCode = 1;
    } finally {
        await pool.end();
    }
}

if (require.main === module) {
    main();
}

module.exports = { main };

