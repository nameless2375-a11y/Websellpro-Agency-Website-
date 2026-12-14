-- 0007_instagram_analytics.sql
-- Historical Instagram analytics snapshots and sync runs.
-- Additive and idempotent; applied by scripts/whatsapp-db-migrate.mjs.
-- Uniqueness keeps one row per account/media per UTC day: a re-sync updates
-- that day instead of duplicating it, and history is never overwritten across
-- days. Metrics that Meta did not return are NULL, never a fabricated 0.

CREATE TABLE IF NOT EXISTS instagram_account_snapshots (
  id                 bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  account_id         text        NOT NULL,
  snapshot_date      date        NOT NULL,
  captured_at        timestamptz NOT NULL DEFAULT now(),
  followers_count    bigint,
  follows_count      bigint,
  media_count        bigint,
  reach              bigint,
  views              bigint,
  likes              bigint,
  comments           bigint,
  shares             bigint,
  saves              bigint,
  total_interactions bigint,
  accounts_engaged   bigint,
  profile_links_taps bigint,
  replies            bigint,
  reposts            bigint,
  raw                jsonb,
  UNIQUE (account_id, snapshot_date)
);

CREATE INDEX IF NOT EXISTS instagram_account_snapshots_account_date_idx
  ON instagram_account_snapshots (account_id, snapshot_date DESC);

CREATE TABLE IF NOT EXISTS instagram_media_snapshots (
  id                            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  account_id                    text        NOT NULL,
  media_id                      text        NOT NULL,
  snapshot_date                 date        NOT NULL,
  captured_at                   timestamptz NOT NULL DEFAULT now(),
  media_type                    text,
  media_product_type            text,
  permalink                     text,
  caption                       text,
  like_count                    bigint,
  comments_count                bigint,
  reach                         bigint,
  views                         bigint,
  saved                         bigint,
  shares                        bigint,
  total_interactions            bigint,
  reposts                       bigint,
  ig_reels_avg_watch_time        numeric,
  ig_reels_video_view_total_time numeric,
  reels_skip_rate               numeric,
  raw                           jsonb,
  UNIQUE (media_id, snapshot_date)
);

CREATE INDEX IF NOT EXISTS instagram_media_snapshots_account_date_idx
  ON instagram_media_snapshots (account_id, snapshot_date DESC);

CREATE TABLE IF NOT EXISTS instagram_sync_runs (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  account_id      text        NOT NULL,
  started_at      timestamptz NOT NULL DEFAULT now(),
  finished_at     timestamptz,
  status          text        NOT NULL DEFAULT 'running',
  account_metrics boolean     NOT NULL DEFAULT false,
  media_metrics   boolean     NOT NULL DEFAULT false,
  media_processed int         NOT NULL DEFAULT 0,
  error           text
);

CREATE INDEX IF NOT EXISTS instagram_sync_runs_account_started_idx
  ON instagram_sync_runs (account_id, started_at DESC);

-- OAuth state rows are single-use and short-lived; expired rows can be pruned.
CREATE INDEX IF NOT EXISTS instagram_oauth_states_consumed_idx
  ON instagram_oauth_states (consumed_at);
