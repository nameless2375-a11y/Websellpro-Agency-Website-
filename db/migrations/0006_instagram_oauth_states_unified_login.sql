-- 0006_instagram_oauth_states_unified_login.sql
-- Update instagram_oauth_states table for Unified Login (remove PKCE code_verifier).
-- Idempotent: checks column existence before dropping.
-- Applied by migration runner.
-- Rollback: re-add the column (founder approval only).

-- Drop code_verifier_encrypted column (no longer needed for Unified Login)
-- This column stored the PKCE code verifier for Instagram Login flow.
-- Unified Login does not use PKCE.
ALTER TABLE instagram_oauth_states
  DROP COLUMN IF EXISTS code_verifier_encrypted;

-- The table now only stores: state_hash (PK), redirect_uri, created_at, expires_at, consumed_at
-- Index on expires_at already exists from migration 0004.