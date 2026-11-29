const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const pool = require("./config/db");

const migrationPath = path.join(
    __dirname,
    "..",
    "database",
    "add_admin_enterprise.sql"
);

async function main() {
    try {
        await pool.query(fs.readFileSync(migrationPath, "utf8"));
        console.log("Admin enterprise migration applied successfully.");
    } catch (error) {
        console.error("Admin enterprise migration failed:", error.message);
        process.exitCode = 1;
    } finally {
        await pool.end();
    }
}

main();
