-- 0005_instagram_tokens_unified_login.sql
-- Add Unified Login metadata columns to instagram_tokens table.
-- Idempotent: every statement uses IF NOT EXISTS or checks column existence.
-- Applied by scripts/whatsapp-db-migrate.mjs (or equivalent migration runner).
-- Nothing here is destructive; rollback means dropping the columns (founder approval only).

-- Add config_id column (Unified Login configuration ID)
ALTER TABLE instagram_tokens
  ADD COLUMN IF NOT EXISTS config_id text;

-- Add client_business_id column (from /me?fields=client_business_id)
ALTER TABLE instagram_tokens
  ADD COLUMN IF NOT EXISTS client_business_id text;

-- Add account_ids column (comma-separated list of assigned Instagram account IDs)
ALTER TABLE instagram_tokens
  ADD COLUMN IF NOT EXISTS account_ids text;

-- Update token_type default to 'system_user' for new Unified Login tokens
-- (existing 'bearer' tokens from legacy Instagram Login remain valid)
ALTER TABLE instagram_tokens
  ALTER COLUMN token_type SET DEFAULT 'system_user';

-- Index for config_id lookups
CREATE INDEX IF NOT EXISTS instagram_tokens_config_id_idx
  ON instagram_tokens (config_id);