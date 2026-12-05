-- 0012_redirect_hits.sql — redirect usage counters.
--
-- The admin redirects screen shows how often an old URL is still requested, so
-- a stale redirect can be removed with evidence. `hits` counts successful
-- 301s; `last_hit_at` is the timestamp of the latest one.

ALTER TABLE redirects ADD COLUMN hits INTEGER NOT NULL DEFAULT 0;
ALTER TABLE redirects ADD COLUMN last_hit_at TEXT;
