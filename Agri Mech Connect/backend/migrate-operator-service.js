const fs = require("fs");
const path = require("path");
const pool = require("./config/db");

const migrationPath = path.join(
    __dirname,
    "..",
    "database",
    "add_operator_service.sql"
);

async function main() {
    try {
        await pool.query(fs.readFileSync(migrationPath, "utf8"));
        console.log("Operator service migration applied successfully.");
    } catch (error) {
        console.error("Operator service migration failed:", error.message);
        process.exitCode = 1;
    } finally {
        await pool.end();
    }
}

main();
