-- Migration: Simple Operator Weekly Schedule & Date Exception Types

ALTER TABLE machinery
    ADD COLUMN IF NOT EXISTS operator_weekly_schedule JSONB;

ALTER TABLE operator_schedules
    ADD COLUMN IF NOT EXISTS exception_type VARCHAR(32) NOT NULL DEFAULT 'available';

UPDATE operator_schedules
SET exception_type = CASE
    WHEN COALESCE(is_blocked, FALSE) = TRUE THEN 'blocked'
    ELSE 'available'
END
WHERE exception_type IS NULL OR exception_type = 'available';

ALTER TABLE operator_schedules
    DROP CONSTRAINT IF EXISTS operator_schedules_exception_type_check;
ALTER TABLE operator_schedules
    ADD CONSTRAINT operator_schedules_exception_type_check
    CHECK (exception_type IN ('available', 'blocked', 'holiday', 'personal_work'));
