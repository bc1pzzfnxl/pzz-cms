# Glossary

The shared vocabulary of pzz-cms. Keep it short and precise.

## Article

A unit of content: one MDX body plus its metadata (title, description, slug,
status, dates). Stored as a row in the `articles` table. The file name concept
from the old blog is replaced by the `slug`.

## Slug

The ASCII, kebab-case identifier of an article, used in its URL
(`/[slug]/`). Generated from the title with accents removed. Unique. Changing
it after publication creates a redirect.

## Title

The human-readable heading of an article, with full accents and French
capitalization. Feeds `<h1>`, `<title>` and JSON-LD. The accent rule lives in
the SEO skill and the project checklist: accented UI titles, ASCII slugs.

## SEO override

An optional per-article value stored on the row: `meta_title`,
`meta_description`, `canonical_url` or `noindex`. Empty values fall back to the
visible title, the excerpt and the article URL. `resolveArticleMeta()` is the
single place that applies the fallbacks, so the head, the feeds and the admin
previews agree (ADR 0013).

## noindex

A per-article flag that keeps the page reachable but out of the index: the head
carries `noindex, nofollow`, and the article leaves the sitemap, `llms.txt`,
`llms-full.txt` and `feed.json`. RSS keeps it. Distinct from a draft preview,
which is also `noindex` but never published (ADR 0010).

## Status

An article is `draft` or `published`. Only published articles are visible on the
public site and in the sitemap and RSS feed.

## Preview token

A random, revocable secret stored on an article (`preview_token`) that unlocks
`/preview/<id>/?token=…` for that draft. The preview page renders the real
public layout, is `noindex`, and never appears in the sitemap, RSS or
`llms.txt` (ADR 0010).

## Revision

A saved state of an article, kept in `article_revisions`. The editor keeps the
last 25 distinct states; a save that does not change the content is folded into
the latest one, so autosave cannot evict the real history. Restoring a revision
keeps the current slug and writes the current text into the history first.

## Webhook

A signed outbound `POST` sent by the admin when an article event happens
(published, unpublished, deleted, renamed). The receiver verifies
`X-Pzz-Signature: sha256=<HMAC-SHA256(body, secret)>` before parsing. The last 20
deliveries per hook are kept; there is no automatic retry (ADR 0011).

## IndexNow key

A random key stored in `settings.indexnow_key`, generated from
`/admin/webhooks/`. The public site serves it at `/<key>.txt` to prove domain
ownership; the admin pings Bing and Yandex on publish, rename and unpublish.
With no key, nothing is sent.

## Redirect

A 301 mapping from an old path to a new one, stored in the `redirects` table.
Created automatically when a published article's slug changes or a category's
slug changes; manual rows are added from `/admin/redirects/`. Each row counts
`hits` and the `last_hit_at`, so a stale redirect can be removed with evidence
(ADR 0014).

## Media

An uploaded image: the R2 object key, its pixel dimensions (for zero layout
shift) and its alt text. Stored in the `media` table. The original WebP is kept
untouched; smaller variants (`@480`, `@800`, `@1200`) are derived copies.

## Media variant

A resized WebP generated from a media original, stored next to it in R2 and
served through `srcset`/`sizes`. The original is the largest candidate.

## Media replacement

Uploading a new file for an existing image. The new bytes go under a new R2 key
(so caches never serve the old picture); every reference — article bodies and
covers, documents, snippets, article revisions, site identity — is rewritten,
the compiled `body_html` drops its derived dimensions so the site re-derives
them, then the old objects and row are deleted (ADR 0020).

## Snippet

A named, reusable MDX fragment stored in the `snippets` table and inserted from
the article editor's Insert menu (or by typing `/` in an empty block). The
public site never reads the table: insertion copies the source into the article.

## Cover

The image attached to an article (`og_image_key`). Its alt text is stored on the
media row, shown under the image and used as the image `alt`. When it is empty,
the article title is the fallback.

## Home

The public index at `/`: a short introduction, categories with their articles
as a bare slug plus date, and a hover preview loaded only when requested.

## Category

A named group of articles, with a slug, an optional description and an ordered
position. One category per article, nullable. The home groups articles by
category and links to its public page at `/categorie/<slug>/`; deleting a
category leaves its articles uncategorised.

## Series

An ordered reading path for articles, stored in the `series` table and linked
through `articles.series_id` and `articles.series_order` (1-based). Unlike a
category, the order is explicit and edited in the admin; an article without an
order sorts last. The public page is `/serie/<slug>/`, and an article shows its
position plus previous/next links. Deleting a series leaves its articles in
place, without a series. Renaming the slug creates a 301.

## Document

A JSON document rendered as a page at `/<slug>/`, separate from articles. Stored
in the `documents` table. The author page can be a document or a static route.

## Content module

The single module that reads and writes articles, categories, media, documents
and redirects. It hides D1 behind the `Content` interface. No other module talks
to the database directly.

## Admin (CMS app)

The `/admin` area, living in `apps/cms` (`@pzz-cms/cms`). It runs **locally
only**: `bun run dev` / `bun run dev:cms` target local D1/R2, and
`bun run admin:prod` explicitly switches to production bindings. It is never
deployed and has no authentication: localhost is the boundary. See ADR 0008.

## Template

`pzz-cms`, the public, generic upstream. It ships code, docs and example
configuration only: no article, image, real Cloudflare id or secret.

## Deployment

A site built from the template (for example `my-blog-deploy`). It owns its
`src/lib/site.ts`, its Cloudflare resources and its content. See
`docs/deployment.md`.

## Public site

Everything served to visitors and crawlers: the home page, article pages, the
sitemap, the RSS feed, `robots.txt` and `llms.txt`.

## Parity

The state where the new engine answers the same URLs as the old blog, with the
same status codes, titles, canonical tags and JSON-LD. Checked by a script
during migration.

## Site app

`apps/site` (`@pzz-cms/site`): the public site, the only deployable app. Reads
D1/R2, serves pages, feeds, the sitemap and media.

## CMS app

`apps/cms` (`@pzz-cms/cms`): the local admin. See **Admin (CMS app)**.

## Core package

`packages/core` (`@pzz-cms/core`): the shared content module, helpers and MDX
components used by both apps.
