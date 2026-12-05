-- 0009_webhooks.sql — outbound webhooks and their delivery log.
--
-- A hook subscribes to a comma-separated list of events; a delivery records
-- the HTTP status (or the network error) so the admin can show what happened.
-- The last 20 deliveries per hook are kept.

CREATE TABLE webhooks (
  id                TEXT PRIMARY KEY,
  name              TEXT NOT NULL,
  url               TEXT NOT NULL,
  secret            TEXT NOT NULL,
  events            TEXT NOT NULL DEFAULT '',
  active            INTEGER NOT NULL DEFAULT 1,
  last_status       INTEGER,
  last_error        TEXT,
  last_triggered_at TEXT,
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE webhook_deliveries (
  id         TEXT PRIMARY KEY,
  webhook_id TEXT NOT NULL,
  event      TEXT NOT NULL,
  status     INTEGER,
  error      TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_webhook_deliveries_webhook
ON webhook_deliveries (webhook_id, created_at DESC);
