-- 0004_instagram_oauth_states.sql
-- Durable, one-time OAuth state records for the Instagram authorization flow.
-- Idempotent: every statement is IF NOT EXISTS. Applied by scripts/whatsapp-db-migrate.mjs.
-- Nothing here is destructive; rollback means dropping the table (founder approval only).

CREATE TABLE IF NOT EXISTS instagram_oauth_states (
  state_hash             text        PRIMARY KEY, -- sha256 of the state; the raw value is never stored
  code_verifier_encrypted text       NOT NULL,    -- AES-256-GCM, key from META_ENCRYPTION_KEY
  redirect_uri           text        NOT NULL,
  created_at             timestamptz NOT NULL DEFAULT now(),
  expires_at             timestamptz NOT NULL,
  consumed_at            timestamptz
);

CREATE INDEX IF NOT EXISTS instagram_oauth_states_expires_idx
  ON instagram_oauth_states (expires_at);
