-- Synthetic fixtures for local development and CI. Not real content.
-- Apply after migrations: bunx wrangler d1 execute DB --local --file=./scripts/seed.sql

DELETE FROM articles;
DELETE FROM redirects;
DELETE FROM categories;
DELETE FROM series;
DELETE FROM snippets;
DELETE FROM documents;

INSERT INTO categories (id, slug, name, description, position) VALUES
  ('seed-cat-1', 'theologie', 'Théologie', 'Études bibliques et théologiques.', 0);

INSERT INTO series (id, slug, name, description) VALUES
  ('seed-series-1', 'manuscrits', 'Les manuscrits', 'Un parcours en deux parties.');

-- Demo identity for local development only: previews and canonical links point
-- at the local site. A saved identity in the admin is never overwritten.
INSERT INTO settings (key, value) VALUES (
  'site',
  '{"name":"pzz-cms démo","url":"http://127.0.0.1:8787","description":"Site vitrine de démonstration, en local seulement.","tagline":"Développer le CMS sans toucher au blog.","locale":"fr","logo":"","defaultCover":"","contactEmail":"","author":{"name":"Démo","url":"http://127.0.0.1:8787","bio":"Compte de démonstration.","sameAs":[]}}'
) ON CONFLICT(key) DO NOTHING;

INSERT INTO articles (id, slug, title, description, body_mdx, body_html, status, lang, published_at) VALUES
  ('seed-1', 'premier-article', 'Premier article', 'Résumé du premier article.', '# Premier article

Contenu du premier article.', '<p>Contenu du premier article.</p>', 'published', 'fr', '2026-01-02T00:00:00Z'),
  ('seed-2', 'second-article', 'Second article', 'Résumé du second article.', '# Second article', '<p>Contenu du second article.</p>', 'published', 'fr', '2026-03-04T00:00:00Z'),
  ('seed-3', 'brouillon', 'Brouillon', 'Pas publié.', '# Draft', '<p>Brouillon.</p>', 'draft', 'fr', NULL),
  ('seed-demo', 'composants-demo', 'Composants (demo)', 'Fixture for the component styles.', '# Composants', '<figure data-verse class="my-8 border-l-2 border-graph-accent/50 pl-5 sm:pl-6"><blockquote class="verse-text m-0 border-0 bg-transparent p-0 text-[1.05rem] leading-relaxed text-foreground"><p>Un texte de démonstration pour le composant verset.</p></blockquote><figcaption class="mt-3 flex flex-wrap items-baseline gap-x-2 text-xs text-graph-muted"><cite class="font-medium not-italic text-foreground">Exemple 1:1</cite><span>· demo</span></figcaption></figure><table><thead><tr><th>Section</th><th>Exemple</th></tr></thead><tbody><tr><td>Exemple</td><td>3</td></tr></tbody></table>', 'published', 'fr', '2026-04-01T00:00:00Z'),
  ('seed-seo', 'article-optimise', 'Titre visible', 'Résumé visible.', '# SEO', '<p>Contenu SEO.</p>', 'published', 'fr', '2026-05-01T00:00:00Z'),
  ('seed-noindex', 'page-cachee', 'Page cachée', 'Hors index.', '# Cachée', '<p>Contenu caché.</p>', 'published', 'fr', '2026-06-01T00:00:00Z');

UPDATE articles SET category_id = 'seed-cat-1' WHERE id = 'seed-1';

-- Editorial series fixture (B14): two published parts, read in order.
UPDATE articles SET series_id = 'seed-series-1', series_order = 1 WHERE id = 'seed-1';
UPDATE articles SET series_id = 'seed-series-1', series_order = 2 WHERE id = 'seed-2';

-- Draft preview fixture (ADR 0010): a known token for the draft article.
UPDATE articles SET preview_token = 'test-preview-token' WHERE id = 'seed-3';

-- SEO fixtures (ADR 0013): overrides on one article, noindex on another.
UPDATE articles SET
  meta_title = 'Titre méta optimisé',
  meta_description = 'Description méta pour les moteurs de recherche.',
  canonical_url = '/canonique/'
WHERE id = 'seed-seo';

UPDATE articles SET noindex = 1 WHERE id = 'seed-noindex';

INSERT INTO redirects (from_path, to_path) VALUES ('/ancien-slug/', '/premier-article/');

-- Published document fixture: the sitemap and llms.txt must list JSON pages.
INSERT INTO documents (id, slug, title, description, body_json, status, published_at)
VALUES (
  'seed-doc-1',
  'programme-modele',
  'Programme modèle',
  'Une page JSON de démonstration.',
  '{"meta":{"titre":"Programme modèle"},"themes":[]}',
  'published',
  '2026-02-01T00:00:00Z'
);

-- Snippet fixture: the Insert menu lists it next to the component templates.
INSERT INTO snippets (id, name, body_mdx) VALUES (
  'seed-snippet-1',
  'Encart démo',
  '<Callout type="tip">

Un encart réutilisable inséré depuis le menu Insert.

</Callout>'
);

