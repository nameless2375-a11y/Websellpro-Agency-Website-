-- 0008_instagram_automation.sql
-- Automation rules and their execution history for Instagram webhook events.
-- Additive and idempotent. Rules are disabled and approval-required by
-- default: nothing customer-facing runs without an explicit founder action.
-- Runs are unique per (rule, event) so a retried webhook cannot execute a rule
-- twice.

CREATE TABLE IF NOT EXISTS instagram_automation_rules (
  id                 bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name               text        NOT NULL UNIQUE,
  event_type         text        NOT NULL,
  match_mode         text        NOT NULL DEFAULT 'any',
  match_value        text,
  action_type        text        NOT NULL,
  action_config      jsonb       NOT NULL DEFAULT '{}'::jsonb,
  requires_approval  boolean     NOT NULL DEFAULT true,
  enabled            boolean     NOT NULL DEFAULT false,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS instagram_automation_runs (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  rule_id           bigint      NOT NULL,
  event_dedupe_key  text        NOT NULL,
  event_type        text        NOT NULL,
  action_type       text        NOT NULL,
  status            text        NOT NULL DEFAULT 'pending_approval',
  attempts          int         NOT NULL DEFAULT 0,
  error             text,
  result            jsonb,
  approved_by       text,
  approved_at       timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (rule_id, event_dedupe_key)
);

CREATE INDEX IF NOT EXISTS instagram_automation_runs_status_idx
  ON instagram_automation_runs (status, created_at DESC);

CREATE INDEX IF NOT EXISTS instagram_automation_runs_rule_idx
  ON instagram_automation_runs (rule_id, created_at DESC);
