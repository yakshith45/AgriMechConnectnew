const http = require("http");
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const frontendDir = path.join(__dirname, "..", "frontend");
const artifactDir = "C:\\Users\\ajsul\\.gemini\\antigravity\\brain\\cb70a02d-3672-416b-9220-c68092cb6fdd";

// Sample mock data for realistic visual rendering of all 4 tabs and date ranges
const mockOwnerListings = [
    {
        id: 1,
        name: "Mahindra 575 DI Tractor",
        type: "Tractor",
        brand: "Mahindra",
        model: "575 DI",
        price: 1800,
        price_unit: "day",
        location: "Sullia Town, Dakshina Kannada",
        availability: true,
        admin_active: true,
        status: "active",
        availability_start_date: "2026-11-12",
        availability_end_date: "2026-11-20",
        remaining_available_ranges: [{ start: "2026-11-16", end: "2026-11-20" }],
        booked_ranges: [{ start: "2026-11-12", end: "2026-11-15" }],
        total_available_days: 5,
        accepted_bookings_count: 1,
        active_bookings: [
            { booking_date: "2026-11-12", booking_end_date: "2026-11-15", start_time: "08:00", end_time: "18:00", farmer_name: "Veethi", status: "accepted" }
        ],
        specifications: { horsepower_hp: 45, condition: "Excellent" }
    },
    {
        id: 2,
        name: "John Deere 5050 D",
        type: "Tractor",
        brand: "John Deere",
        model: "5050 D",
        price: 2200,
        price_unit: "day",
        location: "Bellare, Sullia",
        availability: true,
        admin_active: true,
        status: "fully_booked",
        availability_start_date: "2026-11-12",
        availability_end_date: "2026-11-20",
        remaining_available_ranges: [],
        booked_ranges: [{ start: "2026-11-12", end: "2026-11-20" }],
        total_available_days: 0,
        accepted_bookings_count: 2,
        active_bookings: [
            { booking_date: "2026-11-12", booking_end_date: "2026-11-15", start_time: "08:00", end_time: "18:00", farmer_name: "Kiran", status: "accepted" },
            { booking_date: "2026-11-16", booking_end_date: "2026-11-20", start_time: "08:00", end_time: "18:00", farmer_name: "Gowda", status: "accepted" }
        ],
        specifications: { horsepower_hp: 50, condition: "Great" }
    },
    {
        id: 3,
        name: "Kubota Multi-Crop Harvester",
        type: "Harvester",
        brand: "Kubota",
        model: "DC68G",
        price: 4500,
        price_unit: "day",
        location: "Panja, Sullia",
        availability: true,
        admin_active: true,
        status: "expired",
        is_expired: true,
        availability_start_date: "2026-10-01",
        availability_end_date: "2026-10-25",
        remaining_available_ranges: [],
        booked_ranges: [],
        total_available_days: 0,
        specifications: { capacity: "68 HP", condition: "Ready for renewal" }
    },
    {
        id: 4,
        name: "Adike 25L Mist Sprayer",
        type: "Adike (Arecanut) Sprayer",
        brand: "Aspee",
        model: "Bolo",
        price: 800,
        price_unit: "day",
        location: "Guthigar, Sullia",
        availability: false,
        admin_active: true,
        status: "draft",
        specifications: { tank_capacity_l: 25, condition: "Draft" }
    }
];

const mimeTypes = {
    ".html": "text/html",
    ".css": "text/css",
    ".js": "application/javascript",
    ".json": "application/json",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".svg": "image/svg+xml"
};

const server = http.createServer((req, res) => {
    let filePath = path.join(frontendDir, req.url.split("?")[0]);
    if (req.url === "/api/machinery-owner") {
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify(mockOwnerListings));
    }
    if (req.url.startsWith("/api/machinery")) {
        // Only active listings with remaining dates
        const activeListings = mockOwnerListings.filter(l => l.status === "active");
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify(activeListings));
    }
    if (req.url === "/api/chat/conversations" || req.url === "/api/chat/unread-count" || req.url === "/api/bookings/owner" || req.url === "/api/bookings/farmer") {
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify([]));
    }

    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        const ext = path.extname(filePath);
        res.writeHead(200, { "Content-Type": mimeTypes[ext] || "text/plain" });
        fs.createReadStream(filePath).pipe(res);
    } else {
        res.writeHead(404);
        res.end("Not found");
    }
});

server.listen(4892, () => {
    console.log("Static mock server running on http://127.0.0.1:4892");

    const chromePath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
    const ownerOut = path.join(artifactDir, "owner_dashboard_availability_tabs.png");
    const farmerOut = path.join(artifactDir, "farmer_dashboard_availability_booking.png");

    // Capture Owner Dashboard
    try {
        console.log("Capturing Owner Dashboard screenshot...");
        execSync(`"${chromePath}" --headless=new --screenshot="${ownerOut}" --window-size=1280,1050 "http://127.0.0.1:4892/owner-dashboard.html"`, { stdio: "inherit" });
        console.log("Captured:", ownerOut);
    } catch (e) {
        console.error("Owner screenshot error:", e.message);
    }

    // Capture Farmer Dashboard
    try {
        console.log("Capturing Farmer Dashboard screenshot...");
        execSync(`"${chromePath}" --headless=new --screenshot="${farmerOut}" --window-size=1280,1050 "http://127.0.0.1:4892/farmer-dashboard.html"`, { stdio: "inherit" });
        console.log("Captured:", farmerOut);
    } catch (e) {
        console.error("Farmer screenshot error:", e.message);
    }

    server.close();
    process.exit(0);
});
