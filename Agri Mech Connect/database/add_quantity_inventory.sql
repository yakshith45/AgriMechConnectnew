-- Migration: Unlimited Machinery Listings & Quantity-Based Inventory Booking System

ALTER TABLE machinery
    ADD COLUMN IF NOT EXISTS total_quantity INT NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS available_quantity INT NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS booked_quantity INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS is_paused BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE bookings
    ADD COLUMN IF NOT EXISTS quantity INT NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS unit_price_snapshot NUMERIC(12, 2),
    ADD COLUMN IF NOT EXISTS brand_snapshot VARCHAR(120),
    ADD COLUMN IF NOT EXISTS model_snapshot VARCHAR(120),
    ADD COLUMN IF NOT EXISTS inventory_reserved BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS inventory_restored BOOLEAN NOT NULL DEFAULT FALSE;

-- Backfill booking quantity and immutable brand/model/unit-rate snapshots non-destructively
UPDATE bookings b
SET
    quantity = GREATEST(COALESCE(b.quantity, 1), 1),
    unit_price_snapshot = COALESCE(b.unit_price_snapshot, b.rental_rate),
    brand_snapshot = COALESCE(b.brand_snapshot, m.brand),
    model_snapshot = COALESCE(b.model_snapshot, m.model),
    inventory_reserved = CASE
        WHEN b.status = 'accepted'
         AND COALESCE(b.booking_end_date, b.booking_date) >= (NOW() AT TIME ZONE 'Asia/Kolkata')::DATE
        THEN TRUE
        ELSE COALESCE(b.inventory_reserved, FALSE)
    END,
    inventory_restored = CASE
        WHEN b.status IN ('cancelled', 'completed', 'rejected') THEN COALESCE(b.inventory_restored, FALSE)
        ELSE FALSE
    END
FROM machinery m
WHERE b.machinery_id = m.id;

-- Backfill machinery inventory totals safely without deleting or altering unrelated existing rows
WITH active_reserved AS (
    SELECT
        machinery_id,
        COALESCE(SUM(GREATEST(COALESCE(quantity, 1), 1)), 0)::INT AS reserved_units
    FROM bookings
    WHERE status = 'accepted'
      AND COALESCE(inventory_reserved, FALSE) = TRUE
      AND COALESCE(inventory_restored, FALSE) = FALSE
    GROUP BY machinery_id
)
UPDATE machinery m
SET
    total_quantity = GREATEST(COALESCE(m.total_quantity, 1), COALESCE(ar.reserved_units, 0), 1),
    booked_quantity = COALESCE(ar.reserved_units, 0),
    available_quantity = GREATEST(
        0,
        GREATEST(COALESCE(m.total_quantity, 1), COALESCE(ar.reserved_units, 0), 1) - COALESCE(ar.reserved_units, 0)
    ),
    is_paused = COALESCE(m.is_paused, FALSE)
FROM active_reserved ar
WHERE m.id = ar.machinery_id;

UPDATE machinery
SET
    total_quantity = GREATEST(COALESCE(total_quantity, 1), 1),
    booked_quantity = LEAST(GREATEST(COALESCE(booked_quantity, 0), 0), GREATEST(COALESCE(total_quantity, 1), 1)),
    available_quantity = GREATEST(
        0,
        GREATEST(COALESCE(total_quantity, 1), 1) - LEAST(GREATEST(COALESCE(booked_quantity, 0), 0), GREATEST(COALESCE(total_quantity, 1), 1))
    ),
    is_paused = COALESCE(is_paused, FALSE);

ALTER TABLE machinery
    DROP CONSTRAINT IF EXISTS machinery_total_quantity_check;
ALTER TABLE machinery
    ADD CONSTRAINT machinery_total_quantity_check
    CHECK (total_quantity >= 1);

ALTER TABLE machinery
    DROP CONSTRAINT IF EXISTS machinery_booked_quantity_check;
ALTER TABLE machinery
    ADD CONSTRAINT machinery_booked_quantity_check
    CHECK (booked_quantity >= 0);

ALTER TABLE machinery
    DROP CONSTRAINT IF EXISTS machinery_available_quantity_check;
ALTER TABLE machinery
    ADD CONSTRAINT machinery_available_quantity_check
    CHECK (available_quantity >= 0 AND available_quantity + booked_quantity <= total_quantity);

ALTER TABLE bookings
    DROP CONSTRAINT IF EXISTS bookings_quantity_check;
ALTER TABLE bookings
    ADD CONSTRAINT bookings_quantity_check
    CHECK (quantity >= 1);

CREATE INDEX IF NOT EXISTS idx_machinery_inventory_active
    ON machinery (type, availability, admin_active, is_paused, available_quantity);

CREATE INDEX IF NOT EXISTS idx_machinery_brand_model
    ON machinery (LOWER(COALESCE(brand, '')), LOWER(COALESCE(model, '')));

CREATE INDEX IF NOT EXISTS idx_bookings_inventory_active
    ON bookings (machinery_id, status, booking_date, booking_end_date);
