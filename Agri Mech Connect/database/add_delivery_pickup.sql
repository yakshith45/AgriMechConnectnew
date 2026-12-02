-- Migration: Optional Machinery Delivery & Self-Pickup Feature

ALTER TABLE machinery
    ADD COLUMN IF NOT EXISTS delivery_available BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS delivery_price NUMERIC(12, 2),
    ADD COLUMN IF NOT EXISTS delivery_service_area TEXT,
    ADD COLUMN IF NOT EXISTS delivery_max_distance_km NUMERIC(6, 2),
    ADD COLUMN IF NOT EXISTS pickup_location TEXT,
    ADD COLUMN IF NOT EXISTS delivery_instructions TEXT;

UPDATE machinery
SET pickup_location = COALESCE(pickup_location, location)
WHERE pickup_location IS NULL;

ALTER TABLE machinery
    DROP CONSTRAINT IF EXISTS machinery_delivery_price_check;
ALTER TABLE machinery
    ADD CONSTRAINT machinery_delivery_price_check
    CHECK (delivery_price IS NULL OR delivery_price >= 0);

ALTER TABLE machinery
    DROP CONSTRAINT IF EXISTS machinery_delivery_distance_check;
ALTER TABLE machinery
    ADD CONSTRAINT machinery_delivery_distance_check
    CHECK (delivery_max_distance_km IS NULL OR (delivery_max_distance_km > 0 AND delivery_max_distance_km <= 25));

ALTER TABLE bookings
    ADD COLUMN IF NOT EXISTS delivery_method VARCHAR(20) NOT NULL DEFAULT 'self_pickup',
    ADD COLUMN IF NOT EXISTS delivery_address TEXT,
    ADD COLUMN IF NOT EXISTS delivery_latitude DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS delivery_longitude DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS delivery_charge_snapshot NUMERIC(12, 2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS delivery_status VARCHAR(32) NOT NULL DEFAULT 'self_pickup';

ALTER TABLE bookings
    DROP CONSTRAINT IF EXISTS bookings_delivery_method_check;
ALTER TABLE bookings
    ADD CONSTRAINT bookings_delivery_method_check
    CHECK (delivery_method IN ('delivery', 'self_pickup'));

ALTER TABLE bookings
    DROP CONSTRAINT IF EXISTS bookings_delivery_status_check;
ALTER TABLE bookings
    ADD CONSTRAINT bookings_delivery_status_check
    CHECK (delivery_status IN ('self_pickup', 'pending', 'scheduled', 'in_transit', 'delivered', 'cancelled'));

CREATE INDEX IF NOT EXISTS idx_bookings_delivery_method
    ON bookings (machinery_id, delivery_method);
