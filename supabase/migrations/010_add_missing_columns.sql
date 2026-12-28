-- Миграция 010: Add missing columns to initiatives table
-- Fixes PGRST204: Could not find the 'author_name' column in the schema cache

DO $$
BEGIN
  -- Add author_name if not exists
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'initiatives' AND column_name = 'author_name'
  ) THEN
    ALTER TABLE initiatives ADD COLUMN author_name text;
  END IF;

  -- Add user_id if not exists
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'initiatives' AND column_name = 'user_id'
  ) THEN
    ALTER TABLE initiatives ADD COLUMN user_id text;
  END IF;

  -- Add platform if not exists
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'initiatives' AND column_name = 'platform'
  ) THEN
    ALTER TABLE initiatives ADD COLUMN platform text DEFAULT 'web';
  END IF;

  -- Add external_uid if not exists
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'initiatives' AND column_name = 'external_uid'
  ) THEN
    ALTER TABLE initiatives ADD COLUMN external_uid text DEFAULT gen_random_uuid();
  END IF;
END
$$;
