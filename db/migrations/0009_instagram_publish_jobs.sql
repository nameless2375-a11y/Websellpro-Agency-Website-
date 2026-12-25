-- 0009_instagram_publish_jobs.sql
-- Idempotency ledger for Instagram publishing. A repeated request with the
-- same Idempotency-Key returns the recorded result instead of creating and
-- publishing a second container.

CREATE TABLE IF NOT EXISTS instagram_publish_jobs (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  idempotency_key text        NOT NULL UNIQUE,
  account_id      text        NOT NULL,
  stage           text        NOT NULL,
  container_id    text,
  media_id        text,
  status          text        NOT NULL DEFAULT 'pending',
  request         jsonb,
  response        jsonb,
  error           text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS instagram_publish_jobs_account_idx
  ON instagram_publish_jobs (account_id, created_at DESC);
