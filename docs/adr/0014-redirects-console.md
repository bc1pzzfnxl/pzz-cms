# 0014 — Redirects console with hit counters

- **Status**: accepted
- **Date**: 2026-12-05

## Context

Slug changes already wrote a permanent 301 into `redirects`, but the table was
invisible: the admin could not see which old URLs existed, whether anything
still used them, or add one for a category rename or a migration. The Ghost
inventory (A6) lists a redirects screen as the missing half of the slug
lifecycle.

Two failure modes mattered:

- A redirect that nothing visits stays forever, and nobody can tell whether it
  is safe to delete.
- A category slug change silently broke `/categorie/<old>/`, because only
  article slugs wrote redirects.

## Decision

- Migration `0012_redirect_hits.sql` adds `hits` (integer, default 0) and
  `last_hit_at` to `redirects`.
- The public site records a hit when it serves a 301. The write happens before
  the response, so the count is visible as soon as the redirect resolves.
- `updateCategory` writes `/categorie/<old>/` → `/categorie/<new>/` when the
  slug changes, exactly like an article rename.
- `/admin/redirects/` lists every row (source, target, hits, last hit), accepts
  manual entries and deletes them. `GET/POST/DELETE /admin/api/redirects/`
  backs the screen.
- Manual paths are root-relative and canonical with a trailing slash (the
  content module adds it). A source that a live article or document already
  answers is rejected: the page would win over the redirect, so the row would
  never fire.

## Consequences

- Every redirect is visible and measurable; deletion becomes an evidence-based
  decision instead of a guess.
- A redirect visit now performs one indexed `UPDATE`. Redirects are rare and
  the write is bounded, so this is cheaper than the stale-URL 404 it replaces.
- A category rename no longer loses the old URL. The category page checks the
  redirect table when the slug no longer resolves.
- The redirect table keeps its `from_path` uniqueness: saving an existing
  source updates its target and re-points any row that targeted it, so chains
  stay flat.
- Hit counts live in D1 and are exported with the other rows; they are not a
  privacy-sensitive log, just an aggregate and a timestamp.
