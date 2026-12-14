-- 0002_instagram_events.sql
-- Durable inbox for validated Instagram webhook events.
-- Idempotent: every statement is IF NOT EXISTS. Applied by scripts/whatsapp-db-migrate.mjs.

CREATE TABLE IF NOT EXISTS instagram_events (
  id                 bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  dedupe_key         text        NOT NULL UNIQUE,
  event_type         text        NOT NULL,
  field              text        NOT NULL,
  platform           text        NOT NULL DEFAULT 'instagram',
  account_id         text,
  object_id          text,
  status             text,
  provider_timestamp timestamptz,
  payload            jsonb       NOT NULL,
  received_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS instagram_events_type_received_idx
  ON instagram_events (event_type, received_at);
CREATE INDEX IF NOT EXISTS instagram_events_object_idx
  ON instagram_events (object_id);
