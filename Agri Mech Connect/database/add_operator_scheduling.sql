-- Migration: Advanced Operator Availability, Scheduling & Conflict-Free Booking

ALTER TABLE machinery
    ADD COLUMN IF NOT EXISTS operator_experience TEXT;

CREATE TABLE IF NOT EXISTS operator_schedules (
    id SERIAL PRIMARY KEY,
    machinery_id INTEGER NOT NULL REFERENCES machinery(id) ON DELETE CASCADE,
    owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    available_date DATE NOT NULL,
    start_time TIME NOT NULL DEFAULT '08:00:00',
    end_time TIME NOT NULL DEFAULT '18:00:00',
    breaks JSONB NOT NULL DEFAULT '[]'::JSONB,
    blocked_slots JSONB NOT NULL DEFAULT '[]'::JSONB,
    is_blocked BOOLEAN NOT NULL DEFAULT FALSE,
    block_reason TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT operator_schedules_machinery_date_unique UNIQUE (machinery_id, available_date),
    CONSTRAINT operator_schedules_time_order_check CHECK (end_time > start_time)
);

CREATE INDEX IF NOT EXISTS idx_operator_schedules_machinery_date
    ON operator_schedules (machinery_id, available_date);

CREATE INDEX IF NOT EXISTS idx_operator_schedules_owner_date
    ON operator_schedules (owner_id, available_date);

ALTER TABLE bookings
    ADD COLUMN IF NOT EXISTS operator_schedule_snapshot JSONB;

CREATE INDEX IF NOT EXISTS idx_bookings_operator_active
    ON bookings (machinery_id, booking_date, booking_end_date)
    WHERE operator_selected = TRUE AND status IN ('pending', 'accepted');
