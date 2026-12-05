# 0017 — Site identity in D1, edited from the CMS

- **Status**: accepted
- **Date**: 2026-12-06

## Context

`site.ts` was the only source of the site name, canonical URL, author, logo and
default cover. Changing any of them meant editing TypeScript, rebuilding and
redeploying. The admin could edit articles but not the site it serves.

The canonical URL was also a build-time value (`astro.config.mjs`), so the
build had to know the deployment domain before it produced a Worker.

## Decision

`packages/core/src/lib/site.ts` keeps the **template defaults**; a deployment
stores its resolved identity in the `settings` table under the key `site`.

- `getSite()` reads the row, normalizes it, merges it over the defaults and
  never throws: invalid JSON or an invalid field falls back to the default.
- `saveSite()` validates then normalizes; `resetSite()` deletes the row.
- The site middleware loads it once per request into `locals.site`. Pages,
  layouts and feeds use `locals.site`; endpoints receive it from `APIContext`.
- `astro.config.mjs` no longer sets `site`. All absolute URLs are runtime.
- The admin exposes `/admin/site/` (form + live preview) and
  `GET/PUT/DELETE /admin/api/site/`.
- Assets (logo, cover) may be absolute URLs or root-relative paths; they are
  resolved against the current canonical origin, so changing the URL keeps
  them working.
- The URL is editable. Changing it updates canonicals, sitemap, feeds and
  JSON-LD immediately. A deploy guard (lot 2) refuses `example.com` and
  placeholder IDs.

## Consequences

- A site identity change needs no deploy and no code edit.
- The build no longer depends on the deployment domain.
- Every page request performs one settings read. It is a single indexed row and
  is shared through the middleware; the existing theme read is separate.
- A saved config is a full snapshot. Future template defaults no longer
  override a field that the owner saved; that is intentional for identity.
- `site.ts` remains the initial identity and the fallback if D1 is empty.
- `SITE_PUBLIC_URL` was removed once the admin, previews, webhooks and IndexNow
  all read `settings.site` from D1.
