const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const pool = require("../config/db");
const contactRoutes = require("./contactRoutes");

test.after(async () => {
    try {
        await pool.end();
    } catch (_) {}
});

function createTestServer() {
    const app = express();
    app.use(express.json());
    app.use("/api/contact", contactRoutes);
    const server = app.listen(0);
    const port = server.address().port;
    const baseUrl = `http://127.0.0.1:${port}`;
    return { server, baseUrl };
}

test("Contact API Health: GET /api/contact/health returns operational status", async () => {
    const { server, baseUrl } = createTestServer();
    try {
        const res = await fetch(`${baseUrl}/api/contact/health`);
        assert.strictEqual(res.status, 200);
        const data = await res.json();
        assert.strictEqual(data.success, true);
        assert.strictEqual(data.status, "operational");
        assert.match(data.supportEmail, /sulliayakshith@gmail\.com/);
    } finally {
        server.close();
    }
});

test("Contact API Validation: POST /api/contact rejects empty or invalid inputs", async () => {
    const { server, baseUrl } = createTestServer();
    try {
        // 1. Missing all fields
        const res1 = await fetch(`${baseUrl}/api/contact`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({})
        });
        assert.strictEqual(res1.status, 400);
        const data1 = await res1.json();
        assert.strictEqual(data1.success, false);
        assert.ok(data1.errors.length >= 4, "Should report multiple validation errors");

        // 2. Invalid email format
        const res2 = await fetch(`${baseUrl}/api/contact`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                name: "Suresh Rao",
                email: "not-an-email",
                subject: "Equipment Inquiry",
                message: "Need power tiller for 3 days."
            })
        });
        assert.strictEqual(res2.status, 400);
        const data2 = await res2.json();
        assert.strictEqual(data2.success, false);
        assert.match(data2.message, /valid email/i);

        // 3. Subject too short
        const res3 = await fetch(`${baseUrl}/api/contact`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                name: "Suresh Rao",
                email: "suresh@example.com",
                subject: "Hi",
                message: "Need power tiller for 3 days."
            })
        });
        assert.strictEqual(res3.status, 400);
        const data3 = await res3.json();
        assert.strictEqual(data3.success, false);
        assert.match(data3.message, /subject/i);

        // 4. Message too short
        const res4 = await fetch(`${baseUrl}/api/contact`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                name: "Suresh Rao",
                email: "suresh@example.com",
                subject: "Machinery question",
                message: "No"
            })
        });
        assert.strictEqual(res4.status, 400);
        const data4 = await res4.json();
        assert.strictEqual(data4.success, false);
        assert.match(data4.message, /message/i);
    } finally {
        server.close();
    }
});

test("Contact API Success: POST /api/contact receives valid submission and issues ticket ID", async () => {
    const { server, baseUrl } = createTestServer();
    try {
        const payload = {
            role: "farmer",
            category: "Booking or Scheduling Issue",
            name: "Ganesh Hegde",
            email: "ganesh.hegde@example.com",
            phone: "+91 94801 23456",
            subject: "Tractor pickup timing question",
            message: "I have booked a Mahindra 575 DI tractor for Nov 10th and would like to confirm the pickup timing at the Sullia yard."
        };

        const res = await fetch(`${baseUrl}/api/contact`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });
        assert.strictEqual(res.status, 201);
        const data = await res.json();
        assert.strictEqual(data.success, true);
        assert.match(data.inquiryId, /^AMC-\d{8}-\d{4}$/);
        assert.match(data.expectedResponseTime, /Within 2 Hours/i);
        assert.strictEqual(data.desk, "Sullia Regional Support Hub");
    } finally {
        server.close();
    }
});
