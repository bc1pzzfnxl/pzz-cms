# 0009 — Scheduled publishing

- **Status**: superseded by ADR 0012 (2026-12-01)
- **Date**: 2026-11-29

> **Superseded.** Scheduled publishing was implemented in PR #13 and removed on
> 2026-12-01 (ADR 0012). This document is kept as the record of the original
> decision, not as a description of the current system.

## Context

Publishing is immediate: `POST /admin/api/articles/<id>/status` flips a row from
`draft` to `published`, and the public site reads `status = 'published'`. An
author who writes on Sunday cannot have the article appear on Tuesday morning
without being at the keyboard — the one workflow gap compared with Ghost.

The admin (`apps/cms`) is local-only and never deployed, so it cannot be the
process that wakes up at the right time. The public Worker is deployed and
already owns the content read path (and will own the future publish side
effects such as webhooks and IndexNow).

A SQLite detail constrains the schema: `articles.status` carries
`CHECK (status IN ('draft', 'published'))`, and SQLite cannot alter a `CHECK`.
Adding a third value means rebuilding the table (create new, copy, drop,
rename, recreate indexes).

## Decision

- A third status, `scheduled`, with `publish_at TEXT` (ISO 8601 UTC). The
  column stays `NULL` for drafts and published articles.
- The admin stores `publish_at` in UTC and displays it in the browser's local
  time. No per-article timezone: one author, one clock, and the timestamp is
  shown next to the field.
- The transition `scheduled → published` is **consacrated** by an opportunistic
  sweep, `publishDue()`: it sets `status = 'published'`, `published_at =
  publish_at`, `publish_at = NULL`, and returns the rows for the publish side
  effects. The sweep runs when the admin loads the dashboard or the article
  list; the public read path does not wait for it.
- The public read path is **defensive**: an article is visible when
  `status = 'published'`, or when `status = 'scheduled' AND publish_at <= now`.
  A missed cron therefore delays the side effects at most, never the article.
- A scheduled article can be published immediately, edited, or unscheduled
  (back to `draft`, `publish_at` cleared).
- The `CHECK` is widened by a table rebuild in the migration; the migration is
  applied to production **before** deploying code that writes `scheduled`.

## Consequences

- The publication itself never depends on a background process: the read path
  already treats a due article as published. A missed sweep delays the
  bookkeeping and the side effects, never the article.
- The sweep runs on admin reads (dashboard, article list). A `bun run` command
  can do the same on demand; when a webhook or IndexNow integration lands, it
  fires from that sweep. A real cron would require a Worker entrypoint that the
  Astro Cloudflare adapter (14.4.2) does not expose today; switching to one
  later changes no data.
- Font subsets are generated from the current content at build time
  (`bun run fonts`). An article published by the date can therefore render
  before the next deploy, with glyphs missing from the subset. The subset is
  widened to Latin-1 plus French typography so that scheduling is safe for
  French prose; a nightly deploy is not required.
- The dashboard, the article list and the filters learn a third status. The
  "Needs attention" panel reports the next scheduled article and its date.
- Nothing changes for the deployment repository beyond the shared files: the
  sweep lives in `apps/cms`, the free `publish_at` column in D1, and the
  deployment's `wrangler.jsonc` needs no trigger.
- Tests inject "now" rather than sleep: the boundary (`before`, equal, after)
  and the defensive read are unit-tested on `bun:sqlite`.
