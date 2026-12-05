# 0015 — AST content linter and link checker

- **Status**: accepted
- **Date**: 2026-12-05

## Context

The editor renders MDX but says nothing about the article as a search result:
titles that will be truncated, missing descriptions, a second `<h1>`, skipped
heading levels, images without alt text, `click here` labels, or a link to a
slug that no longer exists. The checklist in `docs/slug.md` and the
`skill-seo-astro` rules were prose only, so they drifted from what the code
accepted.

A regex pass over Markdown breaks on code fences, JSX props and links inside
components. The body is MDX; it should be read as MDX.

## Decision

`packages/core/src/lib/lint.ts` parses the body once with `remark-parse`,
`remark-gfm` and `remark-mdx`, then walks the tree:

- title and description lengths against the ~60/~160 search-result budgets;
- ASCII kebab-case slugs;
- one `<h1>` per page (the layout already renders the title);
- heading order without skipped levels;
- alt text on Markdown and JSX images, remote-image warnings;
- empty link targets and vague labels (`here`, `cliquez ici`, …);
- invalid MDX reported as an issue instead of throwing.

The same module collects internal and external links. The admin resolves
internal links against the live routes: article and document slugs, category
pages and the static routes (`/`, `/auteur/`, feeds, sitemap, `robots.txt`,
`llms.txt`). `findBrokenInternalLinks()` returns the misses. Relative links are
resolved against the article URL; `/media/` is served from R2 and skipped.

`/admin/quality/` renders the report for every article, with error, warning and
info counts. `GET /admin/api/quality/` exposes the same data. External links
are listed but checked only on demand: `POST /admin/api/quality/links/` probes
up to 50 URLs with a 5 s timeout, falls back from HEAD to GET on 405/501, and
refuses private hosts and non-http(s) schemes.

## Consequences

- The checklist is executable. Rules live in one pure module and are unit
  tested; the admin only renders what it returns.
- Parsing the whole corpus costs one AST per article per report. The library is
  bounded (a personal blog) and runs in the local admin, never in the public
  Worker.
- The linter advises; it does not block a save. A draft can be incomplete, and
  the author decides when a warning matters.
- External checking is deliberately manual: the admin is local, but the check
  still refuses LAN and loopback targets. It is not a crawler and does not
  follow links found on the target page.
- The seeded and existing articles that start with `#` now show the
  `heading-h1` warning. That is the intended signal: the layout already prints
  the title as the page heading.
