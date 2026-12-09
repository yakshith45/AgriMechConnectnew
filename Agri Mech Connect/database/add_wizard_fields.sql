ALTER TABLE machinery
    ADD COLUMN IF NOT EXISTS security_deposit NUMERIC(12, 2),
    ADD COLUMN IF NOT EXISTS blocked_dates JSONB NOT NULL DEFAULT '[]'::JSONB,
    ADD COLUMN IF NOT EXISTS pickup_instructions TEXT,
    ADD COLUMN IF NOT EXISTS listing_status VARCHAR(20) NOT NULL DEFAULT 'published',
    ADD COLUMN IF NOT EXISTS draft_step INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS draft_data JSONB,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'machinery_security_deposit_check'
          AND conrelid = 'machinery'::regclass
    ) THEN
        ALTER TABLE machinery
            ADD CONSTRAINT machinery_security_deposit_check
            CHECK (security_deposit IS NULL OR security_deposit >= 0);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'machinery_listing_status_check'
          AND conrelid = 'machinery'::regclass
    ) THEN
        ALTER TABLE machinery
            ADD CONSTRAINT machinery_listing_status_check
            CHECK (listing_status IN ('draft', 'published'));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'machinery_draft_step_check'
          AND conrelid = 'machinery'::regclass
    ) THEN
        ALTER TABLE machinery
            ADD CONSTRAINT machinery_draft_step_check
            CHECK (draft_step BETWEEN 1 AND 6);
    END IF;
END;
$$;

UPDATE machinery
SET listing_status = 'published'
WHERE listing_status IS NULL;

CREATE INDEX IF NOT EXISTS machinery_owner_draft_idx
    ON machinery (owner_id, listing_status, updated_at DESC)
    WHERE listing_status = 'draft';
