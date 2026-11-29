
const express = require("express");
const cors = require("cors");
const fs = require("fs");
const net = require("node:net");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });

// Import API routes
const pool = require("./config/db");
const authRoutes = require("./routes/authRoutes");
const machineryRoutes = require("./routes/machineryRoutes");
const machineryOwnerRoutes = require("./routes/machineryOwnerRoutes");
const bookingRoutes = require("./routes/bookingRoutes");
const adminRoutes = require("./routes/adminRoutes");
const chatRoutes = require("./routes/chatRoutes");
const contactRoutes = require("./routes/contactRoutes");
const {
    ensureLocalAiVerifierRunning,
    stopLocalAiVerifier
} = require("./utils/aiVerifier");
const {
    startVerificationWorker,
    stopVerificationWorker
} = require("./utils/aiVerificationQueue");

const app = express();

function isLocalDevelopmentOrigin(origin) {
    if (!origin || origin === "null") return false;
    try {
        const url = new URL(origin);
        if (!["http:", "https:"].includes(url.protocol)) return false;
        const hostname = url.hostname;
        if (["localhost", "127.0.0.1", "[::1]", "0.0.0.0"].includes(hostname)) return true;
        if (
            /^192\.168\.\d{1,3}\.\d{1,3}$/.test(hostname) ||
            /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname) ||
            /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(hostname) ||
            hostname.endsWith(".localhost") ||
            hostname.endsWith(".local")
        ) {
            return true;
        }
        return false;
    } catch {
        return false;
    }
}

const DEFAULT_DEV_ORIGINS = new Set([
    "http://127.0.0.1:5500",
    "http://localhost:5500",
    "http://127.0.0.1:5501",
    "http://localhost:5501",
    "http://127.0.0.1:5173",
    "http://localhost:5173",
    "http://127.0.0.1:4173",
    "http://localhost:4173",
    "http://127.0.0.1:3000",
    "http://localhost:3000",
    "http://127.0.0.1:5000",
    "http://localhost:5000"
]);

function parseConfiguredOrigins(rawOrigins) {
    return new Set(
        String(rawOrigins || "")
            .split(",")
            .map(origin => origin.trim().replace(/\/+$/, ""))
            .filter(origin => origin && origin !== "*")
    );
}

function createCorsOriginValidator({
    nodeEnv = process.env.NODE_ENV,
    frontendOrigins = process.env.FRONTEND_ORIGINS
} = {}) {
    const isProduction = String(nodeEnv || "").trim().toLowerCase() === "production";
    const allowedConfiguredOrigins = parseConfiguredOrigins(frontendOrigins);

    return (origin, callback) => {
        if (!origin) {
            return callback(null, true);
        }
        if (origin === "null") {
            return callback(new Error("This frontend origin is not allowed by CORS."));
        }
        const normalizedOrigin = String(origin).trim().replace(/\/+$/, "");
        if (allowedConfiguredOrigins.has(normalizedOrigin)) {
            return callback(null, true);
        }
        if (!isProduction && (DEFAULT_DEV_ORIGINS.has(normalizedOrigin) || isLocalDevelopmentOrigin(normalizedOrigin))) {
            return callback(null, true);
        }
        return callback(new Error("This frontend origin is not allowed by CORS."));
    };
}

// Middleware
const corsMiddleware = cors({
    origin: createCorsOriginValidator(),
    credentials: false,
    methods: ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "Accept", "X-Requested-With"],
    optionsSuccessStatus: 204
});
app.use(corsMiddleware);
app.options(/.*/, corsMiddleware);
app.use(express.json({ limit: "6mb" }));
app.use("/api/auth", (req, res, next) => {
    const startedAt = Date.now();
    res.once("finish", () => {
        console.info("Authentication request completed:", {
            method: req.method,
            path: req.path,
            origin: req.get("origin") || "same-origin/no-origin",
            status: res.statusCode,
            durationMs: Date.now() - startedAt
        });
    });
    next();
});

// HOME
app.get("/", (req, res) => {
    res.json({
        message: "AgriMachConnect Backend is Running!",
        version: "1.0"
    });
});

async function healthCheck(req, res) {
    res.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    try {
        const result = await pool.query(
            `SELECT table_name
             FROM information_schema.tables
             WHERE table_schema = 'public'
               AND table_name = ANY($1::text[])`,
            [["users", "machinery", "bookings"]]
        );
        const availableTables = new Set(result.rows.map(row => row.table_name));
        const missingTables = ["users", "machinery", "bookings"]
            .filter(table => !availableTables.has(table));
        const databaseStatus = missingTables.length ? "schema_incomplete" : "connected";
        res.status(missingTables.length ? 503 : 200).json({
            status: missingTables.length ? "degraded" : "ok",
            server: "running",
            uptimeSeconds: Math.round(process.uptime()),
            timestamp: new Date().toISOString(),
            database: {
                status: databaseStatus,
                missingTables
            }
        });
    } catch (error) {
        console.error("Health check could not reach PostgreSQL:", error.message);
        res.status(503).json({
            status: "degraded",
            server: "running",
            uptimeSeconds: Math.round(process.uptime()),
            timestamp: new Date().toISOString(),
            database: { status: "unavailable" },
            message: "PostgreSQL is unavailable. Check that it is running and that DB_* settings in backend/.env are correct."
        });
    }
}

app.get("/api/health", healthCheck);
app.get("/health", healthCheck);

// API ROUTES
app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);

// Farmer: view and search machinery
app.use("/api/machinery", machineryRoutes);

// Owner: add, view, update and deactivate own machinery
app.use("/api/machinery-owner", machineryOwnerRoutes);
app.use("/api/owner", machineryOwnerRoutes);

// Booking APIs
app.use("/api/bookings", bookingRoutes);

// Chat APIs
app.use("/api/chat", chatRoutes);

// Contact Us Inquiry API
app.use("/api/contact", contactRoutes);

// Optional static portals (preserve API routes and health endpoints)
const classicFrontendDir = path.join(__dirname, "../frontend");
const smartFarmDistDir = path.join(__dirname, "../smartfarm/dist");
if (fs.existsSync(classicFrontendDir)) {
    app.get(["/admin-login", "/admin-login/", "/admin-login.html"], (req, res) => {
        res.redirect("/classic/login.html");
    });
    app.get(["/admin-dashboard", "/admin-dashboard/", "/admin-dashboard.html"], (req, res) => {
        res.redirect("/classic/admin-dashboard.html");
    });
    app.use("/classic", express.static(classicFrontendDir));
}
if (fs.existsSync(smartFarmDistDir)) {
    app.use("/smartfarm", express.static(smartFarmDistDir));
}

// Handle unknown API routes
app.use((req, res) => {
    res.status(404).json({
        message: "API route not found",
        code: "API_ROUTE_NOT_FOUND"
    });
});

// Error handler
app.use((err, req, res, next) => {
    const isCorsRejection = err.message === "This frontend origin is not allowed by CORS.";
    const responseStatus = isCorsRejection ? 403 : err.type === "entity.parse.failed" ? 400 : 500;
    console.error("Server request failed:", {
        category: isCorsRejection
            ? "cors"
            : err.type === "entity.parse.failed"
                ? "invalid_json"
                : "application",
        method: req.method,
        path: req.path,
        origin: req.get("origin") || "same-origin/no-origin",
        status: responseStatus,
        code: typeof err.code === "string" ? err.code : "unknown"
    });
    res.status(responseStatus).json({
        message: isCorsRejection
            ? "This frontend origin is not allowed by CORS. Add its full origin to FRONTEND_ORIGINS in backend/.env."
            : err.type === "entity.parse.failed"
                ? "Request body must contain valid JSON."
                : "Internal server error",
        ...(isCorsRejection ? { code: "CORS_BLOCKED" } : {})
    });
});

// Start server
const PORT = Number(process.env.PORT) || 5000;
const HOST = process.env.HOST || "0.0.0.0";

if (!process.env.JWT_SECRET?.trim()) {
    throw new Error("JWT_SECRET must be configured in backend/.env.");
}

function probeLocalPortOccupied(port, timeoutMs = 600) {
    return new Promise((resolve) => {
        const socket = net.createConnection({ host: "127.0.0.1", port });
        let settled = false;
        const finish = (occupied) => {
            if (settled) return;
            settled = true;
            socket.destroy();
            resolve(occupied);
        };
        socket.setTimeout(timeoutMs);
        socket.once("connect", () => finish(true));
        socket.once("timeout", () => finish(false));
        socket.once("error", () => finish(false));
    });
}

async function startServer() {
    // Check if an instance of AgriMachConnect backend or another service is already running on this port
    try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 800);
        const res = await fetch(`http://127.0.0.1:${PORT}/api/health`, { signal: controller.signal });
        clearTimeout(timeout);
        const rawBody = await res.text();
        let data = null;
        try {
            data = rawBody ? JSON.parse(rawBody) : null;
        } catch {
            data = null;
        }
        if (res.ok && data?.server === "running" && data?.database) {
            console.log("\n========================================================");
            console.log(`[INFO] AgriMachConnect backend is ALREADY RUNNING at http://127.0.0.1:${PORT}`);
            console.log(`API Health: http://127.0.0.1:${PORT}/api/health`);
            console.log("No duplicate server process was started.");
            console.log("========================================================\n");
            return;
        }
        console.error(`\n[ERROR] Another application is already responding on http://127.0.0.1:${PORT} (HTTP ${res.status}).`);
        console.error(`Stop the process using port ${PORT} or configure a different PORT before starting AgriMachConnect.\n`);
        process.exitCode = 1;
        return;
    } catch {
        // Check raw TCP on 127.0.0.1:PORT so Windows 0.0.0.0 binding cannot silently shadow another app
        if (await probeLocalPortOccupied(PORT)) {
            console.error(`\n[ERROR] Another process is already listening on 127.0.0.1:${PORT}.`);
            console.error(`Stop the conflicting process or configure a different PORT before starting AgriMachConnect.\n`);
            process.exitCode = 1;
            return;
        }
    }

    const server = app.listen(PORT, HOST, () => {
        console.log("\n========================================================");
        console.log(`AgriMachConnect server running at http://localhost:${PORT}`);
        console.log(`Bound to: ${HOST}:${PORT} (accessible via http://127.0.0.1:${PORT} and http://localhost:${PORT})`);
        console.log(`API Health: http://127.0.0.1:${PORT}/api/health`);
        console.log("========================================================\n");
        pool.query("SELECT 1")
            .then(() => {
                console.log("PostgreSQL connected successfully");
                startVerificationWorker(pool);
                ensureLocalAiVerifierRunning().catch(() => {});
            })
            .catch(error => {
                console.error(
                    "PostgreSQL is unavailable. Start the database and verify DB_* settings in backend/.env:",
                    error.message
                );
            });
    });

    server.on("error", error => {
        if (error.code === "EADDRINUSE") {
            console.error(`\n[ERROR] Port ${PORT} is already in use by another process.`);
            console.error(`Stop the conflicting process or set another PORT in backend/.env.\n`);
        } else {
            console.error("Backend could not start:", error.message);
        }
        process.exitCode = 1;
    });

    function closeServer(signal) {
        console.log(`${signal} received; closing HTTP server and PostgreSQL pool.`);
        stopVerificationWorker();
        stopLocalAiVerifier();
        server.close(async closeError => {
            if (closeError) {
                console.error("Backend shutdown failed:", closeError.message);
                process.exitCode = 1;
            }
            try {
                await pool.end();
            } catch (error) {
                console.error("PostgreSQL pool shutdown failed:", error.message);
                process.exitCode = 1;
            }
        });
    }

    process.once("SIGINT", () => closeServer("SIGINT"));
    process.once("SIGTERM", () => closeServer("SIGTERM"));
}

process.on("unhandledRejection", (reason, promise) => {
    console.error("Unhandled Rejection detected:", reason);
});

process.on("uncaughtException", (error) => {
    console.error("Uncaught Exception detected:", error);
});

if (require.main === module) {
    startServer();
}

module.exports = {
    app,
    startServer,
    createCorsOriginValidator,
    parseConfiguredOrigins,
    isLocalDevelopmentOrigin,
    DEFAULT_DEV_ORIGINS,
    probeLocalPortOccupied
};
