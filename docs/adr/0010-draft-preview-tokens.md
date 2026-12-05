# 0010 — Draft preview tokens

- **Status**: accepted
- **Date**: 2026-11-29

## Context

The editor compiles MDX and shows a faithful inline preview (`renderMdxToHtml`
plus `optimizeBodyImages`), but it is not the public page: no layout, no
breadcrumb, no table of contents, no real typography and no site header. The
only way to see an article as a reader would was to publish it.

Drafts are invisible to the public site by design: `[slug].astro` reads
`status = 'published'` only. There is no session on the site to distinguish an
author from a visitor, and the admin runs on another origin (`localhost:8788`),
so a cookie cannot be shared.

## Decision

- A nullable `articles.preview_token` column holds a random 32-byte hex token.
  It is generated on demand ("Preview" in the editor, or "Regenerate link"),
  never by default, and is revocable by rotation.
- The public site exposes `/preview/<id>/?token=<token>`. The route reads the
  article **whatever its status**, compares the token in constant time, and
  renders the same component as the published page.
- The response is `noindex, nofollow` and carries a visible banner. Preview
  URLs never appear in the sitemap, the RSS feed, `llms.txt` or `llms-full.txt`.
- The token is a bearer secret: anyone holding the URL can read the draft. It
  is not logged, and rotating it invalidates the previous link immediately.
- The preview reflects the **saved** content. Autosave (A4) is what makes it
  feel live; the inline editor preview remains the unsaved view.

## Consequences

- Sharing a review link becomes possible without publishing, which is the
  point — and the risk. The admin shows the full URL only after an explicit
  action and offers "Regenerate" next to it.
- The route adds no dependency and no session: one indexed lookup on the
  primary key plus one comparison.
- A leaked token is revoked by rotation; there is no expiry by default, because
  an expired link during a long review is worse than a revocable one.
