<div align="center">

# pzz-cms

**A light, MDX-first CMS on Astro and Cloudflare Workers.**
The public site is deployed on Workers; the admin runs on your machine; content lives in D1 and media in R2.

[![License](https://shieldcn.dev/github/bc1pzzfnxl/pzz-cms/license.svg)](./LICENSE)
[![CI](https://shieldcn.dev/github/bc1pzzfnxl/pzz-cms/ci.svg)](https://github.com/bc1pzzfnxl/pzz-cms/actions)
[![Stars](https://shieldcn.dev/github/bc1pzzfnxl/pzz-cms/stars.svg)](https://github.com/bc1pzzfnxl/pzz-cms/stargazers)
[![PRs welcome](https://shieldcn.dev/badge/PRs-welcome-brightgreen.svg)](./CONTRIBUTING.md)

[![Astro](https://shieldcn.dev/badge/Astro-7-BC52EE.svg?logo=astro&logoColor=white)](https://astro.build)
[![Cloudflare Workers](https://shieldcn.dev/badge/Cloudflare_Workers-deployed-F38020.svg?logo=cloudflare&logoColor=white)](https://workers.cloudflare.com)
[![TypeScript](https://shieldcn.dev/badge/TypeScript-strict-3178C6.svg?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Bun](https://shieldcn.dev/badge/Bun-1.4-000000.svg?logo=bun&logoColor=white)](https://bun.sh)
[![Tailwind CSS](https://shieldcn.dev/badge/Tailwind_CSS-v4-06B6D4.svg?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![MDX](https://shieldcn.dev/badge/MDX-content-1B1F24.svg?logo=mdx&logoColor=white)](https://mdxjs.com)
[![Biome](https://shieldcn.dev/badge/Biome-lint_%2B_format-60A5FA.svg?logo=biome&logoColor=white)](https://biomejs.dev)
[![Vitest](https://shieldcn.dev/badge/Vitest-tested-6E9F18.svg?logo=vitest&logoColor=white)](https://vitest.dev)
[![Playwright](https://shieldcn.dev/badge/Playwright-e2e-2EAD33.svg)](https://playwright.dev)

[Getting started](./docs/getting-started.md) ·
[Deployment](./docs/deployment.md) ·
[Architecture](./docs/spec/split-site-cms.md) ·
[Admin UI](./docs/admin-ui.md) ·
[Contributing](./CONTRIBUTING.md)

</div>

---

## Why pzz-cms

- **The admin is never deployed.** The public Worker serves the site only: no admin routes, no login form, no session store, no secrets in production. The CMS runs on `localhost` against local D1/R2 by default, or against production D1/R2 with the explicit `admin:prod` command; localhost is the security boundary.
- **One content seam.** `packages/core/src/content` is the only module that talks to D1: pages, RSS, sitemap, admin and scripts all go through it.
- **Compiled at save time.** MDX is rendered to HTML when you save, so the Worker serves static HTML and the article body carries no MDX compiler.
- **Batteries included.** Sitemap, RSS, JSON Feed, `llms.txt`, `llms-full.txt`, per-article Markdown, canonical URLs, Open Graph, JSON-LD (`BlogPosting`, `BreadcrumbList`, `Person`, `CollectionPage`), 301 redirects on slug changes, table of contents, reading typography.
- **A real media pipeline.** Images are converted to WebP in the browser, uploaded with 480/800/1200 px variants, served from R2 behind the edge cache, and garbage-collected after a grace period.
- **Editable appearance.** Colours are six tokens per mode, edited in the admin with a live preview and stored in D1; callouts keep their semantic palettes.
- **Checked like production.** Biome, strict TypeScript, Vitest, Playwright end-to-end, and a CI pipeline on every push.

Saving an article writes finished HTML, so the Worker never sees MDX:

```
┌───────────────────┐     ┌─────────────┐     ┌────────┐     ┌────────────┐
│ edit in the admin │ ──► │ compile MDX │ ──► │ D1 row │ ──► │ Worker SSR │
└───────────────────┘     └─────────────┘     └────────┘     └────────────┘
```

## Architecture

Two planes share one schema: the admin writes, the Worker reads. The admin's
default target is a local D1/R2 under `.wrangler/state`; `admin:prod` points it
at the deployment's resources instead.

```
YOUR MACHINE                         CLOUDFLARE
┌──────────────────────┐             ┌──────────────────────┐
│ apps/cms · :8788     │             │ apps/site · Worker   │
│ admin + MDX editor   │             │ SSR, RSS, sitemap    │
└──────────┬───────────┘             └──────────┬───────────┘
           │ writes                             │ reads
           ▼                                    ▼
    ┌──────────────────────────────────────────────────┐
    │ D1 · articles, categories, settings              │
    │ R2 · media, width variants                       │
    └──────────────────────────────────────────────────┘
```

| Package                           | Role                                                                                                                  |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `apps/site` (`@pzz-cms/site`)     | The public site. The **only deployable app**.                                                                         |
| `apps/cms` (`@pzz-cms/cms`)       | The admin. **Never deployed**: it runs locally against local D1/R2 by default, or production D1/R2 with `admin:prod`. |
| `packages/core` (`@pzz-cms/core`) | The content module, helpers, pure styles and MDX components.                                                          |

Read [`docs/spec/split-site-cms.md`](./docs/spec/split-site-cms.md) for the layout and [`docs/adr/0008-split-site-cms.md`](./docs/adr/0008-split-site-cms.md) for the decision.

## Features

| Area            | What you get                                                                                                                                                                                                                                                                                                                                                               |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Editor**      | MDXEditor with live preview (same compiler as publication), autosave, 25-version history, draft preview links, image upload, raw JSX support, cover with alt                                                                                                                                                                                                               |
| **Content**     | Site identity (name, URL, author, logo, cover) in the CMS; categories, editorial series with explicit reading order, reusable MDX snippets, draft/published status, bulk publish/unpublish/delete, duplicate as draft, slug history with automatic 301s, redirects console with hit counts, Markdown upload and mirror download in the admin, JSON documents at `/<slug>/` |
| **Media**       | WebP conversion in the browser, three width variants, dimensions and alt stored in D1, R2 edge cache, usage and alt audit, replace-with-rewrite, delete when unused                                                                                                                                                                                                        |
| **Appearance**  | Background, text, headings, muted, borders and links — per light/dark mode, with a lorem-ipsum preview                                                                                                                                                                                                                                                                     |
| **SEO**         | Per-article meta title/description, canonical and `noindex`; sitemap, RSS, JSON Feed, `llms.txt`, `llms-full.txt`, `<slug>.md`, Open Graph, Twitter cards, JSON-LD, breadcrumbs, TOC                                                                                                                                                                                       |
| **Performance** | Server-side rendering, subsetted self-hosted fonts, no client-side framework on public pages                                                                                                                                                                                                                                                                               |
| **Operations**  | D1 migrations, `content:sync` / `content:import` / `content:watch` (file-driven authoring), `export`, `media:gc`, `migrate` importer, parity checker, signed webhooks, IndexNow                                                                                                                                                                                            |
| **Quality**     | Biome, strict TypeScript, Vitest, Playwright, CI, dependency audit, AST content lint and link checker                                                                                                                                                                                                                                                                      |

## Quick start

Requirements: [Bun](https://bun.sh) ≥ 1.4, [Node.js](https://nodejs.org) for the local workers (`wrangler dev` cannot run under Bun), and a Cloudflare account for the first deployment.

```bash
bun install
bun run setup          # local D1/R2 + content/, no Cloudflare needed
bun run doctor
bun run dev            # site :8787 + admin :8788, both local
```

`bun run dev` imports `content/` when present, otherwise the synthetic seed. It never reads or writes production. `bun run dev:site` still gives the Astro dev server with HMR; `bun run dev:cms` starts only the local admin.

When you are ready to publish:

```bash
bun run setup:remote   # login, D1/R2, local configs, migrations, identity
bun run doctor -- --remote
bun run deploy         # guarded site deploy + verify
bun run admin:prod     # admin against production content, explicit
```

`setup:remote --dry-run` shows the plan without creating or writing anything.
`admin:prod` writes production content; `deploy` only ever targets `apps/site`.

Step-by-step, from an empty Cloudflare account to a live blog: [`docs/getting-started.md`](./docs/getting-started.md).

## Scripts

| Command                              | What it does                                                             |
| ------------------------------------ | ------------------------------------------------------------------------ |
| `bun run dev`                        | Site + admin locally, shared local D1/R2, no Cloudflare                  |
| `bun run dev:site`                   | Site only, Astro dev server with HMR                                     |
| `bun run dev:cms`                    | Admin only, local bindings                                               |
| `bun run admin:prod`                 | Admin on `wrangler dev --remote`, production content                     |
| `bun run setup`                      | Migrate the local D1 and import `content/`                               |
| `bun run setup:remote`               | Create/select Cloudflare resources, configs, migrations, identity        |
| `bun run db:migrate:remote`          | Apply remote migrations (`--check` lists them, `--yes` skips the prompt) |
| `bun run doctor`                     | Preflight; `-- --remote` checks login, D1, R2, migrations and identity   |
| `bun run upgrade`                    | Diff this deployment against the upstream template                       |
| `bun run build:site`                 | The only deployable build                                                |
| `bun run build:cloudflare`           | Site build for Workers Builds, config generated from build variables     |
| `bun run build:cms`                  | Admin build, verification only                                           |
| `bun run check`                      | Biome + typecheck (both apps) + Vitest                                   |
| `bun run e2e`                        | Playwright end-to-end (workers booted)                                   |
| `bun run e2e:cms`                    | CMS e2e from a clean local D1/R2, then reset                             |
| `bun run fonts`                      | Regenerate the committed font subsets from current content               |
| `bun run deploy`                     | Guarded site deploy: checks, fonts, build, deploy, verify                |
| `bun run migrate ../your-blog/files` | Import an existing Markdown blog into D1                                 |
| `bun run parity <old> <new>`         | Compare two sitemaps, URL by URL                                         |
| `bun run content:sync`               | Mirror D1 text content into `content/`                                   |
| `bun run content:import`             | Restore that mirror into D1                                              |
| `bun run export`                     | Download a zip export from the running CMS                               |
| `bun run media:gc`                   | Delete media rows and R2 objects no article references                   |

## Deployment

```bash
bun run deploy         # guarded: checks, fonts, build, deploy, verify
bun run deploy:dry     # same checks and build, no upload
```

Put the real D1 id and R2 bucket in a gitignored `apps/site/wrangler.local.jsonc`
(and the same for the CMS). `deploy` refuses placeholder ids, the template
Worker name, `example.com` canonicals, and pending remote migrations before
uploading anything. It reads the canonical URL from `/admin/site/` and verifies
that URL after the deploy. See [`docs/adr/0018-guarded-deploy.md`](./docs/adr/0018-guarded-deploy.md).

### Cloudflare Workers Builds

For Cloudflare's Git integration, keep the committed Wrangler config generic and
pass deployment values as build variables:

- Build command: `bun run build:cloudflare`
- Deploy command: `bunx wrangler deploy --config apps/site/dist/server/wrangler.json`
- Build variables:
  - `BUN_VERSION=latest`
  - `CLOUDFLARE_WORKER_NAME` (required; the Worker name)
  - `CLOUDFLARE_D1_DATABASE_ID` (required; the real D1 database id)
  - `CLOUDFLARE_D1_DATABASE_NAME` (optional; defaults to `pzz-cms`)
  - `CLOUDFLARE_R2_BUCKET` (optional; defaults to `pzz-cms-media`)

`build:cloudflare` writes the gitignored `apps/site/wrangler.cloudflare.jsonc`
from those variables, then runs `build:site`. No real ids or Worker name are
committed. Apply pending D1 migrations before pushing a schema-dependent change.

## Cost control

R2's free tier is 10 GB, 1M Class A and 10M Class B operations per month. Media responses go through the Cache API, so R2 is read at most once per colo per object; uploads are capped at 1 MB with WebP conversion in the browser. Set a hard spending limit in the Cloudflare dashboard (notifications alone do not cap usage).

## Documentation

| Document                                                       | Contents                                           |
| -------------------------------------------------------------- | -------------------------------------------------- |
| [`docs/getting-started.md`](./docs/getting-started.md)         | From a fresh clone to a live blog in six steps     |
| [`docs/deployment.md`](./docs/deployment.md)                   | Template vs deployment, what is shared, sync rules |
| [`docs/spec/split-site-cms.md`](./docs/spec/split-site-cms.md) | App boundaries and file layout                     |
| [`docs/admin-ui.md`](./docs/admin-ui.md)                       | Admin screens, conventions, test runner            |
| [`docs/backup.md`](./docs/backup.md)                           | Mirror format, restore drill, Time Travel runbook  |
| [`docs/slug.md`](./docs/slug.md)                               | Slug pipeline and the MDX render rules             |
| [`docs/figures/`](./docs/figures)                              | Figure specs and how to redraw them                |
| [`docs/adr/`](./docs/adr)                                      | Architecture decision records                      |
| [`PLAN.md`](./PLAN.md)                                         | Project plan, phases and open points               |
| [`GLOSSARY.md`](./GLOSSARY.md)                                 | Shared vocabulary                                  |

## Contributing

Changes go through a branch and a pull request; `bun run check` must pass. Read [`CONTRIBUTING.md`](./CONTRIBUTING.md) for setup, commit conventions and the review checklist. The data policy is strict: this repository holds code only — never articles, images, database dumps or secrets.

## License

[MIT](./LICENSE).
