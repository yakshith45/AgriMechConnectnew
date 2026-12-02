BEGIN;

-- Machinery-level Optional Operator Service details
ALTER TABLE machinery
    ADD COLUMN IF NOT EXISTS operator_available BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS operator_price NUMERIC(12, 2),
    ADD COLUMN IF NOT EXISTS operator_price_unit VARCHAR(16),
    ADD COLUMN IF NOT EXISTS operator_description TEXT;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'machinery_operator_price_check'
          AND conrelid = 'machinery'::regclass
    ) THEN
        ALTER TABLE machinery ADD CONSTRAINT machinery_operator_price_check
            CHECK (operator_price IS NULL OR operator_price >= 0);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'machinery_operator_unit_check'
          AND conrelid = 'machinery'::regclass
    ) THEN
        ALTER TABLE machinery ADD CONSTRAINT machinery_operator_unit_check
            CHECK (operator_price_unit IS NULL OR operator_price_unit IN ('hour', 'day', 'week'));
    END IF;
END;
$$;

-- Booking-level Operator Service & Pricing Snapshots
ALTER TABLE bookings
    ADD COLUMN IF NOT EXISTS operator_selected BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS operator_price_snapshot NUMERIC(12, 2),
    ADD COLUMN IF NOT EXISTS operator_price_unit_snapshot VARCHAR(16),
    ADD COLUMN IF NOT EXISTS operator_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS machinery_amount NUMERIC(12, 2),
    ADD COLUMN IF NOT EXISTS total_amount NUMERIC(12, 2);

-- Backfill new subtotal/total columns on legacy bookings from their existing estimated_total
-- without altering existing rates, dates, statuses, or estimated_total values.
UPDATE bookings
SET machinery_amount = COALESCE(machinery_amount, estimated_total),
    total_amount = COALESCE(total_amount, estimated_total)
WHERE machinery_amount IS NULL
   OR total_amount IS NULL;

-- Ensure bookings.rental_unit accepts 'week' as well as 'hour' and 'day'
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_rental_unit_check;
ALTER TABLE bookings ADD CONSTRAINT bookings_rental_unit_check
    CHECK (rental_unit IN ('hour', 'day', 'week'));

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'bookings_operator_unit_check'
          AND conrelid = 'bookings'::regclass
    ) THEN
        ALTER TABLE bookings ADD CONSTRAINT bookings_operator_unit_check
            CHECK (operator_price_unit_snapshot IS NULL OR operator_price_unit_snapshot IN ('hour', 'day', 'week'));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'bookings_operator_amounts_check'
          AND conrelid = 'bookings'::regclass
    ) THEN
        ALTER TABLE bookings ADD CONSTRAINT bookings_operator_amounts_check
            CHECK (
                (operator_price_snapshot IS NULL OR operator_price_snapshot >= 0)
                AND operator_amount >= 0
                AND (machinery_amount IS NULL OR machinery_amount >= 0)
                AND (total_amount IS NULL OR total_amount >= 0)
            );
    END IF;
END;
$$;

COMMIT;
