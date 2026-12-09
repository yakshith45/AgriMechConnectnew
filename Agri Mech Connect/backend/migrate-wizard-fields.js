const fs = require("fs");
const path = require("path");
require("dotenv").config();
const pool = require("./config/db");

const migrationPath = path.join(
    __dirname,
    "..",
    "database",
    "add_wizard_fields.sql"
);

async function main() {
    try {
        await pool.query(fs.readFileSync(migrationPath, "utf8"));
        console.log("Wizard fields migration applied successfully.");
    } catch (error) {
        console.error("Wizard fields migration failed:", error.message);
        process.exitCode = 1;
    } finally {
        await pool.end();
    }
}

main();
