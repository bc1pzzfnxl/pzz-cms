-- 0014_snippets.sql — reusable MDX fragments.
--
-- A snippet is a named block of MDX that the editor inserts at the cursor. It
-- is stored as source only: the admin previews and inserts it, the public site
-- never reads the table.

CREATE TABLE snippets (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL UNIQUE,
  body_mdx   TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_snippets_name ON snippets (name COLLATE NOCASE);
