# 0013 — Per-article SEO overrides and machine-readable outputs

- **Status**: accepted
- **Date**: 2026-12-05

## Context

The site shipped a computed `<head>`: the article title, its excerpt and the
canonical URL were derived from the row, with no way to tune them. Three needs
drove this change:

- Search results clip long titles and descriptions. The author needs a shorter
  meta title and description without changing the visible `<h1>` or excerpt.
- A republished or duplicated article needs to point its canonical at the
  original URL, or be kept out of the index entirely (`noindex`) while it stays
  reachable.
- Agents and aggregators increasingly ask for Markdown and structured feeds,
  not only HTML and RSS. The Ghost/Echo research (`docs/research/`) shows
  `/llms-full.txt`, per-article `.md` and JSON Feed as the expected surface.

The same metadata must appear consistently in the page head, the admin preview
and every feed. Duplicating the fallback rules is how those drift.

## Decision

Store four optional columns on `articles` (migration `0011_seo_fields.sql`):

| Column             | Effect                                                     |
| ------------------ | ---------------------------------------------------------- |
| `meta_title`       | Overrides `<title>`, Open Graph and Twitter.               |
| `meta_description` | Overrides the description in all three.                    |
| `canonical_url`    | Root-relative path or absolute URL; overrides the default. |
| `noindex`          | Adds `robots: noindex, nofollow`; drops the canonical.     |

`resolveArticleMeta()` in `packages/core/src/lib/seo.ts` is the single source of
truth for these fallbacks. The public page, the admin SERP/social previews and
the create/update APIs all use it or mirror its rules.

`noindex` means "reachable, not indexed": the page answers 200, stays linked
from the site, but leaves the sitemap, `llms.txt`, `llms-full.txt` and
`feed.json`. RSS keeps every published article, including noindex ones, because
it is a subscription, not an index. Draft previews keep their own `noindex`
path (ADR 0010) and never carry a canonical.

New outputs, all derived from D1:

- `/<slug>.md` — the MDX source with a small frontmatter, linked from
  `llms.txt` and served with `text/markdown`.
- `/llms-full.txt` — every published article as Markdown, capped at 1 MB; a
  comment marks a truncated document.
- `/feed.json` — JSON Feed 1.1 beside `/rss.xml`, advertised in `<head>`.

## Consequences

- The editor gains an SEO card: meta title/description with live counters, a
  Google-style result preview, social card previews, a canonical field and the
  `noindex` switch. Counters warn, they never block a save.
- Migration 0011 is additive. Apply it **before** deploying the code that reads
  the columns, in both the template and the deployment.
- Feeds read full published rows. `listPublishedArticles()` is the seam; it is
  the only place that loads article bodies outside the page route.
- `noindex` articles stay in the RSS feed on purpose. If a deployment wants
  them out of RSS too, that is a separate decision.
- The `.md` route exposes the authored MDX, not the rendered HTML. A component
  that only exists as HTML (a chart, an embed) degrades to its JSX source in
  that file; the HTML page remains the reference.
