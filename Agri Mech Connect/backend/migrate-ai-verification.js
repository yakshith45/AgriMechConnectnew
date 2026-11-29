const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const pool = require("./config/db");

const baseMigrationPath = path.join(
    __dirname,
    "..",
    "database",
    "add_ai_image_verification.sql"
);

const asyncQueueMigrationPath = path.join(
    __dirname,
    "..",
    "database",
    "add_async_ai_verification_queue.sql"
);

async function main() {
    try {
        await pool.query(fs.readFileSync(baseMigrationPath, "utf8"));
        await pool.query(fs.readFileSync(asyncQueueMigrationPath, "utf8"));
        console.log("AI image verification & async queue migrations applied successfully.");
    } catch (error) {
        console.error("AI image verification migration failed:", error.message);
        process.exitCode = 1;
    } finally {
        await pool.end();
    }
}

main();
