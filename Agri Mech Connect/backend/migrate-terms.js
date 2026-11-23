const pool = require("./config/db");

async function main() {
    try {
        await pool.query(`
            ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ;
            ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_version TEXT;
        `);
        console.log("Terms columns migration applied successfully.");
    } catch (error) {
        console.error("Terms migration failed:", error.message);
        process.exitCode = 1;
    } finally {
        await pool.end();
    }
}

if (require.main === module) {
    main();
}

module.exports = { main };

