-- 0011_seo_fields.sql — per-article SEO overrides.
--
-- `meta_title` and `meta_description` override the visible title and the
-- excerpt in the <head>; `canonical_url` overrides the computed canonical;
-- `noindex` keeps the article out of the sitemap and llms.txt (and adds a
-- robots meta tag) while it stays reachable and listed on the site.

ALTER TABLE articles ADD COLUMN meta_title TEXT;
ALTER TABLE articles ADD COLUMN meta_description TEXT;
ALTER TABLE articles ADD COLUMN canonical_url TEXT;
ALTER TABLE articles ADD COLUMN noindex INTEGER NOT NULL DEFAULT 0;
