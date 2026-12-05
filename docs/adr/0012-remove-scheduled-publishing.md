# 0012 — Remove scheduled publishing

- **Status**: accepted
- **Date**: 2026-12-01

## Context

ADR 0009 added a third article status, `scheduled`, with `publish_at` and a
lazy publication path. It shipped in Lot 2a on 2026-11-29. In use it paid for
itself poorly:

- The normal workflow is "write, re-read, publish" with the author at the
  keyboard. Delayed publication was never needed.
- The deployment repository has no admin, so a scheduled row would
  never flip to `published` in D1. The public read path served it, but the Git
  mirror, webhooks and IndexNow never saw it, so the state and the backups
  disagreed.
- The Astro Cloudflare adapter exposes no `scheduled` entrypoint, so there was
  no cron; the feature relied on an opportunistic sweep when the admin opened.
- It added a third state to every read query, the dashboard, the list, the
  status API, the webhook contract, the tests and the ADR — plus a font-subset
  caveat, since a scheduled article goes live without a build.

## Decision

Remove the feature completely:

- Migration `0010_remove_scheduled_publishing.sql` converts any `scheduled` row
  to `draft`, drops `publish_at`, restores the two-value
  `CHECK (status IN ('draft', 'published'))` and removes the scheduling index.
- The content module, the status API, the editor, the list, the dashboard, the
  webhook events (`article.scheduled`), the seed, the tests and the docs lose
  every trace.
- ADR 0009 is superseded. ADR 0010 (preview tokens) stays: preview works on
  drafts, and the route is unchanged.

## Consequences

- One less state to reason about, in code and in the database.
- Publishing is explicit: the author is at the keyboard when it happens.
- The font-subset widening is no longer required; the existing per-build
  regeneration is enough again.
- Migration 0010 is a second table rebuild. It is additive in effect (the
  content is preserved) but one-way: apply it **before** deploying the code
  that no longer knows `publish_at`, and keep a Time Travel bookmark.
- No scheduled side effects: webhooks and IndexNow fire on an explicit publish,
  rename or unpublish, where they can be observed.
