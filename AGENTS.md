# AGENTS.md

Repository-level guidance for agents. It adds to the global `AGENTS.md`.

## Project

`pzz-cms` is a light, MDX-first CMS on Astro and Cloudflare Workers, split into
a deployable public site and a local-only admin (bun workspaces). Read
[`PLAN.md`](./PLAN.md) for the decisions and the phase order,
[`GLOSSARY.md`](./GLOSSARY.md) for the vocabulary, and
[`docs/spec/split-site-cms.md`](./docs/spec/split-site-cms.md) for the layout.

## Layout

- `apps/site/` — public site (the only deployable app)
- `apps/cms/` — local admin; local D1/R2 by default (`admin:prod` uses remote
  bindings), never deployed
- `packages/core/` — shared content module, libs, MDX components
- `migrations/` — D1 migrations (copied into both apps for tooling that reads them next to the config)
- `scripts/` — content-sync, content-import, media-gc, migrate, parity,
  optimize-images
- `tests/` — unit + e2e, split into `site/`, `cms/`, helpers

## Commands

```bash
bun install
bun run setup          # local D1/R2 + content import, no Cloudflare
bun run setup:remote   # Cloudflare resources, local configs, migrations, identity
bun run db:migrate:remote # remote migrations (--check, --yes)
bun run dev            # site + admin, local D1/R2, no Cloudflare
bun run dev:site       # site only, Astro HMR
bun run dev:cms        # local admin only
bun run admin:prod     # admin against production content (explicit)
bun run fonts          # regenerate the font subsets from current content
bun run build:site     # the only deployable build
bun run deploy:dry     # deploy checks + build, no upload
bun run deploy         # guarded site deploy + verify
bun run build:cms      # admin build, verification only
bun run e2e:cms        # clean local CMS e2e (resets D1/R2, then clears)
bun run check          # Biome + typecheck (both apps) + Vitest
bunx wrangler <cmd>    # one-shot wrangler commands (d1, r2, migrations, deploy)
```

Never use npm, pnpm or npx. Use `bunx wrangler` for one-shot commands (d1
execute, r2 object, migrations, deploy). The **dev server** (`bun run dev:cms`)
must run under Node: Bun's `fetch()` ignores the undici dispatcher that
Miniflare's dev proxy relies on (bun #39247). Install Node and make `node`
available on your `PATH`; `scripts/dev-cms.ts` drives wrangler with it.

## Rules

- Code, comments and docs in English. Admin UI copy in English; article content
  stays in the site language (French for the reference blog).
- The repository is public. Never commit an article, image, database dump or
  secret. Test fixtures are synthetic.
- Site branding and the canonical URL default to
  `packages/core/src/lib/site.ts`; a deployment edits them in `/admin/site/`
  (settings key `site`). Pages, feeds and JSON-LD read the resolved config at
  runtime, never inline in components.
- `pzz-cms` is the upstream template; the blog is a deployment. Never copy a
  deployment's `site.ts`, Wrangler config, secrets, content or generated assets
  into the template. A site-only deployment syncs `apps/site` + `packages/core`
  only; the single-repo variant keeps `apps/cms` and `content/` and merges
  `upstream/main`. In both cases, only `apps/site` is deployed. See
  `docs/deployment.md`.
- There is no auth: do not reintroduce one without an ADR. The CMS is
  localhost-only.
- Keep the blog design in `apps/site/src/layouts/MainLayout.astro`. Do not run
  `skill-seo-astro init` on this repo: it overwrites `index.astro` and
  `[slug].astro`.
- Before using `ui-sdk`, follow the `ui-sdk` skill and read
  `node_modules/@ui-sdk/react/docs/llms.txt`. To build a new component, search
  `node_modules/@ui-sdk/react/docs/core.md` by heading and read `rendering.md`
  next to it. The admin primitives live in `apps/cms/src/components/ui` and the
  adapted Spectrum source in `apps/cms/src/components/spectrumui`.
- A change is done only when `bun run check` passes. For a CMS UI change, also
  run `bun run e2e:cms`; the axe and 320 px tests live in `tests/cms`. Admin
  conventions are recorded in `docs/admin-ui.md`.
- Never run the CMS Playwright suite against `admin:prod`: it writes to the bound
  database. The suite only runs through `bun run e2e:cms`, which injects the
  `PZZ_E2E` marker and owns a local stack; `tests/cms/global-setup.ts` refuses
  any other target.

## Architecture

- `packages/core/src/lib/` holds pure helpers (slug, SEO, media). Small
  interfaces, easy to test.
- `packages/core/src/content/` holds the content module: the only place that
  talks to D1.
- `apps/site/src/pages/` holds public routes; `apps/cms/src/pages/admin/` the
  admin. The `media/[...key]` route exists in both apps (site serves images,
  the CMS serves editor previews).
- `migrations/` holds D1 migrations. Number them in order.

## Astro gotchas

- Page URLs are canonical with a trailing slash. `trailingSlash` is `"ignore"`,
  and the site middleware 301s page URLs that lack the slash. Call admin
  endpoints with the trailing slash (`/admin/api/articles/`); the media route
  strips it.
- Astro's CSRF guard rejects cross-origin form POSTs: callers must send a
  same-origin `Origin` header.
- Do not run `skill-seo-astro init` here: it overwrites `index.astro` and
  `[slug].astro`.
- `.astro` files are excluded from Biome (false positives); `astro check` covers
  them. Vendored mdxcn files are excluded too (see `biome.json` overrides).
