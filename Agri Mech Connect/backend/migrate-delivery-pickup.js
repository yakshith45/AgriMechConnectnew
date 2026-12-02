const fs = require("fs");
const path = require("path");
const pool = require("./config/db");

const migrationPath = path.join(
    __dirname,
    "..",
    "database",
    "add_delivery_pickup.sql"
);

async function main() {
    try {
        await pool.query(fs.readFileSync(migrationPath, "utf8"));
        console.log("Delivery and pickup migration applied successfully.");
    } catch (error) {
        console.error("Delivery and pickup migration failed:", error.message);
        process.exitCode = 1;
    } finally {
        await pool.end();
    }
}

main();
