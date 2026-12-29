# Split site / CMS — spec

Decision taken 2026-10-29 by grilling. Implements the "public site on Workers,
CMS local-only" model.

## Goal

- The public site is the only deployable artifact: an Astro app reading D1/R2.
- The CMS (admin) runs **locally** against local D1/R2 by default. `admin:prod`
  is the explicit opt-in that points it at production D1/R2. It is never
  deployed.
- Auth disappears entirely ("as if it never existed"): better-auth, jose,
  Access JWT, login/setup/password, `AUTH_*`/`BETTER_AUTH_*` all removed.
- Build time and security surface of the public Worker shrink accordingly
  (React, Tailwind, editor and auth leave the site bundle).

## Non-goals

- Turborepo: researched and deferred (`docs/research/turborepo.md`). Bun
  workspaces + `bun --filter` only. Revisit when the monorepo grows.
- Stats/SEO/tracking dashboards: later. Collection will live on the public
  Worker (GA or a JSON beacon); the local CMS will only display.
- Remote editing: dropped. Editing happens on the author's machine.

## Target structure

```
pzz-cms/
├── apps/
│   ├── site/              # @pzz-cms/site — public site, deployed
│   └── cms/               # @pzz-cms/cms — admin, local only
├── packages/
│   └── core/              # @pzz-cms/core — content module + shared lib + mdx components
├── migrations/            # D1 migrations (root, unchanged)
├── scripts/               # content-sync, content-import, media-gc, migrate, parity,
│                          # optimize-images, e2e-cms, seed.sql (auth-reset.ts and wizard-access.sh removed)
├── tests/                 # root unit tests + Playwright site/cms projects
└── docs/                  # ADRs, runbooks, spec, research
```

## App contents

- **apps/site/src**: public pages (`index`, `[slug]`, `[slug].md`,
  `categorie/[slug]`, `auteur`, sitemap*, `rss.xml`, `feed.json`,
  `llms-full.txt`, `robots.txt`, `llms.txt`, `404`), `MainLayout.astro`,
  `middleware.ts` (security headers + trailing-slash canonicalization only),
  `styles/global.css`. No admin, no auth, no React.
- **apps/cms/src**: `admin/**` pages + API (minus `login`, `password`, `setup`
  and `api/setup`), `AdminLayout.astro`, `components/admin/**`,
  `styles/admin.css`, the `media/[...key]` route (serves R2 images for the
  editor preview). No auth.
- **packages/core/src**: `content/**`, `lib/**`, mdx components
  (`components/**`), `types`. Deps: `@mdx-js/mdx`, `remark-gfm` (+ Cloudflare
  workers types).

## Commands (the "flags")

| Command                        | Effect                                                             |
| ------------------------------ | ------------------------------------------------------------------ |
| `bun run build:site`           | Builds the site app only — the only deployable build               |
| `bun run build:cloudflare`     | Site build for Workers Builds, config generated from build vars    |
| `bun run build:cms`            | Builds the CMS app (verification only, never deployed)             |
| `bun run dev`                  | Starts the site and the local admin on one local D1/R2             |
| `bun run dev:cms`              | Starts the local admin only, against local D1/R2                   |
| `bun run admin:prod`           | Starts the admin against production D1/R2 (explicit, never in CI)  |
| `bun run e2e:cms`              | Resets local D1/R2, starts the stack, runs CMS e2e, then clears it |
| `bun run check`                | lint + typecheck + unit tests across all packages                  |
| `bun run test` / `bun run e2e` | Unit / e2e, per project (`--project site` or `--project cms`)      |

## Data & security

- Content stays in Cloudflare. The local CMS reads/writes local D1/R2 by
  default; `admin:prod` is the only mode that touches production.
- D1 Time Travel remains the safety net (7 days).
- Worker bindings: `DB` + `MEDIA` only. No secrets, no vars on the site Worker.
- The CMS app has no auth: localhost is the boundary. CI never uses
  `admin:prod`; the CMS e2e runs against a fresh local D1.

## Deployment repo (my-blog-deploy)

Syncs `apps/site` + `packages/core` + `migrations/` + `scripts/` + root
`package.json`/lockfile + docs. Never `apps/cms` in the site-only variant; the
single-repo variant keeps `apps/cms` and `content/` and merges `upstream/main`.
`deployment.md` describes both.

## CI

- **site job**: lint + typecheck + unit (root, covers both apps) +
  `build:site` + workerd smoke + e2e site.
- **cms job**: `build:cms` + `build:site` + e2e admin against a **local** D1
  (`wrangler dev` local mode, never `--remote` in CI).

## Cutover order

1. Monorepo lands in the template, `bun run check` green.
2. Blog repo adapted (sync `apps/site` + `packages/core`).
3. Deploy the new site Worker (admin routes disappear from production).
4. Drop better-auth tables (`user`, `session`, `account`, `verification`) from
   production D1 and remove the `AUTH_*`/`BETTER_AUTH_*` secrets from the
   Worker (documented in `docs/backup.md`).
5. If the deployment needs the admin, clone the template and point
   `apps/cms/wrangler.local.jsonc` at the deployment's D1/R2; `admin:prod` is
   the explicit remote mode. It is never part of the deployment repository.

## Documentation

ADR 0008 (this decision), `PLAN.md`, `README.md`, `deployment.md`,
`backup.md` (+ auth-drop runbook), `admin-ui.md`, `GLOSSARY.md`, `AGENTS.md`,
`CONTRIBUTING.md`. ADRs 0003 (Access) and 0007 (passkey auth) are marked
superseded.
