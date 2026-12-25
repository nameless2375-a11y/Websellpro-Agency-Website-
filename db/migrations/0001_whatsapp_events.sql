-- 0001_whatsapp_events.sql
-- Durable inbox for validated WhatsApp webhook events.
-- Database: Neon Postgres `websellpro-whatsapp-events` (Vercel Marketplace, Preview + Development only).
--
-- Idempotent: every statement is IF NOT EXISTS, so re-running is safe. This migration only
-- creates objects; it never drops, truncates or renames anything.
-- Applied by scripts/whatsapp-db-migrate.mjs, which runs each file once and records the
-- filename in whatsapp_schema_migrations.

CREATE TABLE IF NOT EXISTS whatsapp_events (
  id                 bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- sha256 identity from whatsapp-webhook.ts: the UNIQUE constraint is the dedupe mechanism.
  dedupe_key         text        NOT NULL UNIQUE,
  event_type         text        NOT NULL CHECK (event_type IN ('message', 'status', 'other')),
  field              text        NOT NULL,
  waba_id            text,
  phone_number_id    text,
  object_id          text,                 -- WhatsApp message id (wamid), when Meta supplies one
  status             text,                 -- sent / delivered / read / failed, for status events
  provider_timestamp timestamptz,          -- Meta's epoch-seconds timestamp, when supplied
  payload            jsonb       NOT NULL, -- the single event object exactly as Meta sent it (customer data)
  received_at        timestamptz NOT NULL DEFAULT now()
);

-- The UNIQUE constraint above already indexes dedupe_key.
CREATE INDEX IF NOT EXISTS whatsapp_events_type_received_idx
  ON whatsapp_events (event_type, received_at);
CREATE INDEX IF NOT EXISTS whatsapp_events_object_idx
  ON whatsapp_events (object_id);
