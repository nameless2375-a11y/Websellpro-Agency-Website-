-- 0003_instagram_tokens.sql
-- Encrypted Instagram OAuth access tokens.
-- Idempotent: every statement is IF NOT EXISTS. Applied by scripts/whatsapp-db-migrate.mjs.

CREATE TABLE IF NOT EXISTS instagram_tokens (
  id                 bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  instagram_account_id text     NOT NULL UNIQUE,
  username           text       NOT NULL,
  access_token_encrypted text   NOT NULL,
  token_type         text       NOT NULL DEFAULT 'bearer',
  expires_at         timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);
