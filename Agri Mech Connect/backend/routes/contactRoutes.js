const express = require("express");
const pool = require("../config/db");

const router = express.Router();

// Email validation regex (RFC 5322 standard simplified)
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// In-memory fallback log for resiliency
const inMemoryInquiries = [];

let tableInitialized = false;

async function ensureTableExists() {
    if (tableInitialized) return;
    try {
        await pool.query(`
            CREATE TABLE IF NOT EXISTS contact_inquiries (
                id SERIAL PRIMARY KEY,
                inquiry_id VARCHAR(50) UNIQUE NOT NULL,
                role VARCHAR(30) NOT NULL DEFAULT 'farmer',
                category VARCHAR(100) NOT NULL,
                name VARCHAR(100) NOT NULL,
                email VARCHAR(255) NOT NULL,
                phone VARCHAR(50),
                subject VARCHAR(200) NOT NULL,
                message TEXT NOT NULL,
                status VARCHAR(30) NOT NULL DEFAULT 'received',
                created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
            );
        `);
        tableInitialized = true;
    } catch (err) {
        // Log error but do not throw - fallback to resilient mode
        console.warn("[Contact API] Note: contact_inquiries table check deferred:", err.message);
    }
}

/**
 * POST /api/contact
 * Receives public contact inquiries, validates fields, and records the request.
 */
router.post("/", async (req, res) => {
    try {
        const {
            name,
            email,
            phone,
            role = "farmer",
            category = "General Inquiry",
            subject,
            message
        } = req.body || {};

        const errors = [];

        // 1. Validation
        if (!name || typeof name !== "string" || name.trim().length < 2) {
            errors.push("Please enter your name (minimum 2 characters).");
        } else if (name.trim().length > 100) {
            errors.push("Name must not exceed 100 characters.");
        }

        if (!email || typeof email !== "string" || !EMAIL_REGEX.test(email.trim())) {
            errors.push("Please provide a valid email address.");
        } else if (email.trim().length > 255) {
            errors.push("Email address must not exceed 255 characters.");
        }

        if (phone && typeof phone === "string" && phone.trim().length > 30) {
            errors.push("Phone number must not exceed 30 characters.");
        }

        if (!subject || typeof subject !== "string" || subject.trim().length < 3) {
            errors.push("Please enter a subject (minimum 3 characters).");
        } else if (subject.trim().length > 200) {
            errors.push("Subject must not exceed 200 characters.");
        }

        if (!message || typeof message !== "string" || message.trim().length < 5) {
            errors.push("Please write a message (minimum 5 characters).");
        } else if (message.trim().length > 5000) {
            errors.push("Message must not exceed 5000 characters.");
        }

        const validRoles = ["farmer", "owner", "general"];
        const sanitizedRole = validRoles.includes(String(role).toLowerCase()) ? String(role).toLowerCase() : "farmer";

        if (errors.length > 0) {
            return res.status(400).json({
                success: false,
                message: errors[0],
                errors
            });
        }

        // 2. Generate unique human-readable inquiry ID
        const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
        const randomPart = Math.floor(1000 + Math.random() * 9000);
        const inquiryId = `AMC-${datePart}-${randomPart}`;

        const inquiryRecord = {
            inquiry_id: inquiryId,
            role: sanitizedRole,
            category: String(category).trim().slice(0, 100),
            name: name.trim(),
            email: email.trim().toLowerCase(),
            phone: phone && typeof phone === "string" ? phone.trim() : null,
            subject: subject.trim(),
            message: message.trim(),
            status: "received",
            created_at: new Date().toISOString()
        };

        // 3. Persist to PostgreSQL with in-memory fallback
        try {
            await ensureTableExists();
            await pool.query(
                `INSERT INTO contact_inquiries (inquiry_id, role, category, name, email, phone, subject, message, status)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
                [
                    inquiryRecord.inquiry_id,
                    inquiryRecord.role,
                    inquiryRecord.category,
                    inquiryRecord.name,
                    inquiryRecord.email,
                    inquiryRecord.phone,
                    inquiryRecord.subject,
                    inquiryRecord.message,
                    inquiryRecord.status
                ]
            );
        } catch (dbErr) {
            console.warn("[Contact API] Database insert warning (persisting in-memory fallback):", dbErr.message);
            inMemoryInquiries.push(inquiryRecord);
        }

        return res.status(201).json({
            success: true,
            message: "Your message has been received! The AgriMachConnect team will assist you within 2 hours.",
            inquiryId,
            receivedAt: inquiryRecord.created_at,
            desk: "Sullia Regional Support Hub",
            expectedResponseTime: "Within 2 Hours"
        });
    } catch (err) {
        console.error("[Contact API] Unexpected error handling contact inquiry:", err);
        return res.status(500).json({
            success: false,
            message: "Unable to process inquiry at this moment. Please try again or email us directly at sulliayakshith@gmail.com."
        });
    }
});

/**
 * GET /api/contact/health
 */
router.get("/health", (req, res) => {
    res.json({
        success: true,
        service: "AgriMachConnect Contact API",
        status: "operational",
        supportEmail: "sulliayakshith@gmail.com",
        regionalHub: "Sullia Town, Dakshina Kannada, Karnataka 574239"
    });
});

module.exports = router;

