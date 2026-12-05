# 0016 — File-driven authoring into D1

- **Status**: accepted
- **Date**: 2026-12-05

## Context

The CMS writes to D1 and the Git mirror is generated from it. That makes the
admin the only way to publish: dropping a `.mdx` file does nothing, `content:sync`
is a backup, and `content:import` is a one-shot restore that loses the article
id, the SEO overrides, the redirect on a rename, the revision trail and the
publish events.

The requested workflow is "a file is a page": write Markdown, save, the URL is
live, the sitemap and the LLM feeds see it, and a rename keeps the old URL with
a 301. A deployed Worker has no filesystem, so a file cannot be read at runtime
without a build (Astro content collections) or an import. The project keeps D1
as the runtime source because it is what makes the admin, instant publishing
and the dynamic feeds possible without a deploy.

## Decision

Files are the authoring surface; D1 remains the runtime source.

- The mirror frontmatter carries the whole article: `id`, `title`, `slug`,
  `description`, `status`, `lang`, `date`, `image`, `imageAlt`, `category`,
  `metaTitle`, `metaDescription`, `canonical`, `noindex`.
- `content:import` imports by `id` first, then by slug. On the first import it
  writes the generated `id` back into the file, so renaming the slug later is
  an update plus a 301, not a new row.
- A hand-written file without `status` is a draft; publishing is explicit.
- Reserved slugs (`auteur`, `categorie`, `media`, `rss.xml`, …), non-ASCII
  slugs, unknown categories and collisions with another article or document
  fail the file before any write.
- `updated_at` is server-managed. `published_at` is kept on edit and set on the
  first publish; unpublishing keeps the original date, like the admin.
- `content:watch` debounces filesystem events and imports the changed file.
  `content:sync` now writes the SEO fields too, so the mirror can round-trip.
- A publish, unpublish or slug rename fires the same webhooks and IndexNow ping
  as the admin. Deletions never remove a row implicitly: `--prune --yes` is
  required and is disabled in watch mode.

## Consequences

- A new `.mdx` is live at `/<slug>/`, in the sitemap, `llms.txt`,
  `llms-full.txt`, `feed.json` and the RSS, with no build. The `.md` variant,
  canonical and `noindex` follow from the same row.
- The admin exposes the same pipeline without a terminal: **Content files**
  (`/admin/files/`) previews and imports uploaded `.md`/`.mdx` files, and
  **Download mirror** returns the exact `content/` folder to commit. It matches
  by frontmatter `id` first, then by slug; an upload without an id updates the
  existing slug and creates a new page otherwise.
- Renaming the slug in the file creates a 301 and the redirects console counts
  its hits. Renaming only the file (same `id`/slug) is a normal update.
- The admin remains the visual editor. Admin saves still do not rewrite the
  file; `content:sync` is the reverse direction. A future lot can write the
  mirror on save, but the two sources must never be edited concurrently without
  a sync.
- Images stay in R2. File authoring references `/media/…` keys; local image
  upload is not part of this decision.
- Fonts are still built and subset at deploy time. A brand-new glyph needs a
  deploy; content edits that reuse existing glyphs do not.
- Google discovers the new URL through the sitemap and links; there is no
  Google ping API for ordinary pages. IndexNow covers Bing and Yandex.
