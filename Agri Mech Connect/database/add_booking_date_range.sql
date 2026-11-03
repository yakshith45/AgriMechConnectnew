BEGIN;

ALTER TABLE bookings
    ADD COLUMN IF NOT EXISTS booking_end_date DATE;

UPDATE bookings
SET booking_end_date = booking_date
WHERE booking_end_date IS NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'bookings_date_range_order_check'
          AND conrelid = 'bookings'::regclass
    ) THEN
        ALTER TABLE bookings ADD CONSTRAINT bookings_date_range_order_check
            CHECK (booking_end_date IS NULL OR booking_end_date >= booking_date);
    END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS bookings_machinery_date_range_idx
    ON bookings (machinery_id, booking_date, booking_end_date)
    WHERE status IN ('pending', 'accepted');

COMMIT;
