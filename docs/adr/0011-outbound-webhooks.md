# 0011 — Outbound webhooks and IndexNow

- **Status**: accepted
- **Date**: 2026-11-29

## Context

The CMS has no way to tell the outside world that something changed. The useful
cases are concrete: a Discord or Slack notification, a Bluesky/Mastodon
cross-post through a relay that holds the credentials, a CDN purge, a rebuild,
or telling Bing and Yandex that a URL is live. All of them need a signal; none
of them justifies hosting an integration platform.

The admin is local-only and unauthenticated, the site is deployed, and both
share D1. Nothing may add an inbound API surface to the public Worker.

## Decision

- A `webhooks` table holds name, URL, secret, subscribed events, an active flag
  and the last delivery status. `webhook_deliveries` keeps the last 20 attempts
  per hook.
- Deliveries are `POST` requests with a JSON body, a 5 s timeout, and
  `X-Pzz-Signature: sha256=<HMAC-SHA256(body, secret)>`. A receiver verifies the
  signature before parsing. `X-Pzz-Event` and `X-Pzz-Delivery` are informational.
- Events are status-shaped: `article.published`, `article.unpublished`,
  `article.deleted`, `article.renamed`. There is no `article.updated` on every
  autosave: a webhook per keystroke pause is noise.
- Dispatch happens in the admin, where the writes happen: the status route, the
  rename path and bulk delete. `runTask` uses the runtime's `waitUntil` when it
  is exposed and otherwise awaits the delivery, so a webhook is never silently
  dropped.
- At-most-once, no automatic retry: the delivery log is the retry UI. A failed
  hook stays visible with its HTTP status or network error.
- IndexNow uses a key stored in `settings` (`indexnow_key`) and generated from
  the admin. The site serves it at `/<key>.txt` from D1, which proves domain
  ownership; no environment variable, no config drift between the two apps.
- IndexNow pings on publish, unpublish and rename, best-effort and bounded at
  5 s. With no key, nothing is sent.
- The admin gets `/admin/webhooks/`: create, enable/disable, test (returns the
  HTTP status), delete, and the last three deliveries per hook.

## Consequences

- The public Worker gains one route (`/<key>.txt`) and no secret. Third-party
  credentials stay in the relay the author chooses.
- The webhook secret is visible in the local admin only; it is stored in D1 with
  the rest of the content and never enters the public bundle.
- Renaming a published article now does three things: a 301, a webhook, and an
  IndexNow ping. All three are recorded in the docs.
- Delivery failures do not fail a publish. The editor shows no error for a dead
  webhook; the webhook page does.
