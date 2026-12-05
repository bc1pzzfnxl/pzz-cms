-- 0007_editor_safety.sql — preview tokens and article history.
--
-- `preview_token` unlocks /preview/<id>/?token=… on the public site for a draft
-- or scheduled article. It is nullable: a token is generated on demand and can
-- be revoked by rotation (ADR 0010).
--
-- `article_revisions` keeps the last 25 saved states of an article. A row is
-- written after a successful body update, and only when the content actually
-- changed, so autosave does not evict the real history.

ALTER TABLE articles ADD COLUMN preview_token TEXT;

CREATE TABLE article_revisions (
  id          TEXT PRIMARY KEY,
  article_id  TEXT NOT NULL,
  rev         INTEGER NOT NULL,
  title       TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  body_mdx    TEXT NOT NULL DEFAULT '',
  body_html   TEXT NOT NULL DEFAULT '',
  og_image_key TEXT,
  category_id TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_article_revisions_article
ON article_revisions (article_id, created_at DESC);
