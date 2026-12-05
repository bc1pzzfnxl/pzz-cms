-- 0008_scheduled_publishing.sql — a third article status and a publish time.
--
-- SQLite cannot widen a CHECK constraint, so the articles table is rebuilt.
-- No other table references articles (redirects and article_revisions use
-- plain columns), so this is a straight copy, drop, rename.
--
-- `publish_at` is ISO 8601 UTC. The public read path treats a scheduled
-- article whose time has passed as published even if the status flip has not
-- run yet (ADR 0009): the flip is bookkeeping, not the source of truth.

CREATE TABLE articles_new (
  id            TEXT PRIMARY KEY,
  slug          TEXT NOT NULL UNIQUE,
  title         TEXT NOT NULL,
  description   TEXT NOT NULL DEFAULT '',
  body_mdx      TEXT NOT NULL DEFAULT '',
  body_html     TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'scheduled')),
  lang          TEXT NOT NULL DEFAULT 'fr',
  og_image_key  TEXT,
  author        TEXT,
  category_id   TEXT REFERENCES categories(id),
  published_at  TEXT,
  publish_at    TEXT,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  rev           INTEGER NOT NULL DEFAULT 1,
  preview_token TEXT
);

INSERT INTO articles_new (
  id, slug, title, description, body_mdx, body_html, status, lang,
  og_image_key, author, category_id, published_at, publish_at,
  created_at, updated_at, rev, preview_token
)
SELECT
  id, slug, title, description, body_mdx, body_html, status, lang,
  og_image_key, author, category_id, published_at, NULL,
  created_at, updated_at, rev, preview_token
FROM articles;

DROP TABLE articles;
ALTER TABLE articles_new RENAME TO articles;

CREATE INDEX idx_articles_status_published_at ON articles (status, published_at DESC);
CREATE INDEX idx_articles_category ON articles (category_id);
CREATE INDEX idx_articles_publish_at ON articles (status, publish_at);
