-- 0010_rate_limit_buckets.sql
-- Shared fixed-window counters so serverless instances enforce one distributed rate limit.
-- Additive and idempotent. Applied by scripts/whatsapp-db-migrate.mjs.

CREATE TABLE IF NOT EXISTS rate_limit_buckets (
  bucket_key text        PRIMARY KEY,
  count      integer     NOT NULL,
  window_end timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS rate_limit_buckets_window_end_idx
  ON rate_limit_buckets (window_end);
