-- 0013_series.sql — editorial series.
--
-- A series groups articles that are meant to be read in order. The order is
-- explicit (`series_order`) and set from the admin; an article without an order
-- sorts last. Deleting a series leaves its articles in place, without a series.

CREATE TABLE series (
  id          TEXT PRIMARY KEY,
  slug        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

ALTER TABLE articles ADD COLUMN series_id TEXT REFERENCES series(id);
ALTER TABLE articles ADD COLUMN series_order INTEGER;

CREATE INDEX idx_articles_series ON articles (series_id, series_order);
CREATE INDEX idx_series_slug ON series (slug);
