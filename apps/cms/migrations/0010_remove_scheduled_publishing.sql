-- 0010_remove_scheduled_publishing.sql — revert ADR 0009.
--
-- Scheduled publishing was removed on 2026-12-01 (ADR 0012). Any row still
-- scheduled becomes a draft, then `articles` is rebuilt without `publish_at`
-- and with the original two-value CHECK. SQLite cannot drop a CHECK or a
-- column in place, hence the copy/drop/rename.

UPDATE articles SET status = 'draft', publish_at = NULL WHERE status = 'scheduled';

CREATE TABLE articles_new (
  id            TEXT PRIMARY KEY,
  slug          TEXT NOT NULL UNIQUE,
  title         TEXT NOT NULL,
  description   TEXT NOT NULL DEFAULT '',
  body_mdx      TEXT NOT NULL DEFAULT '',
  body_html     TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  lang          TEXT NOT NULL DEFAULT 'fr',
  og_image_key  TEXT,
  author        TEXT,
  category_id   TEXT REFERENCES categories(id),
  published_at  TEXT,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  rev           INTEGER NOT NULL DEFAULT 1,
  preview_token TEXT
);

INSERT INTO articles_new (
  id, slug, title, description, body_mdx, body_html, status, lang,
  og_image_key, author, category_id, published_at,
  created_at, updated_at, rev, preview_token
)
SELECT
  id, slug, title, description, body_mdx, body_html, status, lang,
  og_image_key, author, category_id, published_at,
  created_at, updated_at, rev, preview_token
FROM articles;

DROP TABLE articles;
ALTER TABLE articles_new RENAME TO articles;

CREATE INDEX idx_articles_status_published_at ON articles (status, published_at DESC);
CREATE INDEX idx_articles_category ON articles (category_id);
