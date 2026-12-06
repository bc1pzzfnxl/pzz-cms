# 0020 — Media replacement rewrites references under a new key

- **Status**: accepted
- **Date**: 2026-12-06

## Context

Images are served from `/media/<key>/` and cached by the browser and the edge.
Replacing the bytes under the same key would leave stale copies for readers who
already cached the URL. Media keys are referenced as strings in several places:
article covers (`og_image_key`), article bodies (`body_mdx` and the precompiled
`body_html`), JSON documents, article revisions, and the site identity (logo and
default cover).

## Decision

A replacement is an upload under a **new key**, followed by a rewrite:

1. the new base file and its 480/800/1200 variants are stored in R2;
2. a new `media` row is created, keeping the old alt text unless the form sets
   one;
3. every reference is rewritten: article bodies and covers, documents, article
   revisions and the site identity;
4. the old R2 objects (base + variants) and the old `media` row are deleted.

`body_html` is rewritten without its derived `width`, `height`, `srcset` and
`sizes` attributes on the affected `<img>` tags. The site re-derives them from
the new media row at render time (`optimizeBodyImages`), which is the only
correct source once the dimensions change. Revisions are rewritten too, so
restoring one cannot resurrect a key whose objects are gone. The Worker cannot
run the MDX compiler (`eval` is disallowed); the next save in the browser
recompiles the body as usual.

The operation is destructive and the admin requires an explicit confirmation
that lists what will change (articles, documents, identity, revisions).

## Consequences

- Every replacement produces a new URL; caches never serve the old bytes.
- A published article's `updated_at` and `rev` move when its body changes, and
  each rewritten article gets a revision entry, so the change is reversible.
- A failure mid-way leaves the old objects in place: rerunning the replacement
  converges, because already rewritten references no longer match the old key.
- `getMediaUsage` and `media:gc` count the site logo and default cover as
  references, so the identity images are not reported as orphans.
