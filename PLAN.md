# pzz-cms — Implementation Plan

A light, MDX-first CMS built on Astro and Cloudflare Workers. It is developed as a **public open-source project** in this repository. A private deployment repository (`my-blog-deploy`) holds the articles and the real Cloudflare IDs; the template itself stays generic and holds no content.
The repo is split into `apps/site` (deployed), `apps/cms` (local admin)
and `packages/core` (shared) — see ADR 0008 and `docs/spec/split-site-cms.md`.

## 1. Decisions

| Topic             | Decision                                                                                                                                                        |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Goal              | Build `pzz-cms` as a public open-source CMS, then deploy it into a private repository.                                                                          |
| Repository        | `pzz-cms`, **public**, on GitHub. Holds code only. No article, no personal data, no secret.                                                                     |
| Blog repository   | `my-blog-deploy`, **private**. Holds the articles and the real Cloudflare IDs. Receives the template's shared files on every sync (`docs/deployment.md`).       |
| License           | MIT (proposed, see section 6).                                                                                                                                  |
| Content storage   | Cloudflare D1. Code and articles are separated: code goes through Git, articles go through the admin.                                                           |
| Content format    | Pure MDX. Components from mdxcn, plus `Stat`, are available inside articles. Pre-rendered to HTML at save time (ADR 0005).                                      |
| Editor            | MDXEditor with custom components.                                                                                                                               |
| Rendering         | Astro SSR on Cloudflare Workers. Publication is immediate.                                                                                                      |
| Deployment        | Cloudflare Workers (Astro adapter + `apps/site/wrangler.jsonc`). `build:site` is the only deployable build. Cloudflare Pages is not used. HTTPS is mandatory.   |
| Admin access      | None. The admin is a separate local-only app (`apps/cms`), never deployed, no auth (ADR 0008).                                                                  |
| Slugs             | ASCII kebab-case generated from the title. Editable before publication. A change creates a 301 in the `redirects` table and updates the sitemap.                |
| Titles            | `title` in frontmatter, with accents. It feeds `<h1>`, `<title>` and JSON-LD. File names are ASCII slugs.                                                       |
| URLs              | Page URLs are canonical with a trailing slash. `trailingSlash: "ignore"` plus middleware canonicalizes to the trailing-slash form. Sitemap at the same address. |
| Language          | English admin UI. Content in the site language (French for the reference blog). Code and docs in English.                                                       |
| Media             | Cloudflare R2. WebP conversion in the browser (canvas) before upload. Dimensions stored in D1.                                                                  |
| SEO               | Modules from `skill-seo-astro` are added one by one. The blog layout is not overwritten.                                                                        |
| Linting and hooks | Biome (lint and format), TypeScript `strict`, Husky + lint-staged on pre-commit, GitHub Actions CI.                                                             |
| Commits           | Conventional Commits. Branches `feat/…`, `fix/…`, `chore/…`.                                                                                                    |
| Tests             | Vitest (unit), Playwright (E2E: `site` and `cms` projects, axe WCAG A/AA in light/dark, run in CI on workerd), parity script against the blog's sitemap.        |
| Out of scope      | openSEO, DataForSEO, Raspberry Pi hosting (later), translation plugin (v2), design overhaul (after migration).                                                  |

## 2. Data policy (public vs private)

The CMS repo is public, so the following rules apply from P0:

- No article, Markdown file, image or D1 data is committed to `pzz-cms`. Test fixtures are synthetic.
- The migration script (P6) reads the blog's Markdown **locally**, at runtime, and writes to D1. It never copies content into the repo.
- Secrets (Cloudflare API tokens, `.dev.vars`) are never committed. They are
  listed in `.gitignore`.
- `wrangler.jsonc` in the public repo is a template: the D1 and R2 IDs are placeholders, filled per deployment.
- The blog's private repo keeps the articles. When the CMS code lands there (P7), the articles are untouched.

## 3. Facts from the existing blog

- `output: "server"` with `@astrojs/cloudflare`. The blog is already SSR on Workers.
- `wrangler.jsonc` targets Workers with an `ASSETS` binding.
- `package.json` still has a `deploy` script targeting Pages. Removed in P7.
- `package.json` has an `editor` script pointing to a missing `editor/` folder. Removed in P7, as confirmed.
- `trailingSlash: "always"` and a redirect for `/ancien-slug/`.
- `checklist.md` lists open SEO items: `BreadcrumbList`, RSS, custom 404, author page, internal linking.
- Dependencies: `astro` 7.4.2, `@astrojs/cloudflare` 14.4.2, `@astrojs/react` 6.x, Tailwind 4.x, React 19, `motion`.

## 4. Tools check

Checked on this machine:

| Tool              | Status                                      | How to run                       |
| ----------------- | ------------------------------------------- | -------------------------------- |
| Bun               | Installed (1.4.4)                           | `bun install`, `bun run`, `bunx` |
| Git               | Installed (2.47.3)                          | —                                |
| GitHub CLI (`gh`) | Installed (2.103.3)                         | Repo creation, PRs, CI           |
| Node.js           | Installed (v26); required by `wrangler dev` | Driver for `bun run dev`         |
| Wrangler          | Project dev dependency                      | `bunx wrangler`                  |
| npm / pnpm / npx  | Not used (see AGENTS.md)                    | —                                |

Tools to add (all through Bun):

| Tool                                                             | Phase     | Purpose                                                             |
| ---------------------------------------------------------------- | --------- | ------------------------------------------------------------------- |
| `astro`, `@astrojs/cloudflare`, `@astrojs/react`, `@astrojs/rss` | P0, P4    | Same versions as the blog where they exist                          |
| `tailwindcss`, `@tailwindcss/vite`                               | P0        | Blog design                                                         |
| `wrangler` (dev dependency)                                      | P0        | D1, R2, local dev, deploy                                           |
| shadcn CLI (`bunx shadcn@latest init`)                           | P0        | Admin UI components (AGENTS.md requires shadcn/ui)                  |
| mdxcn (`bunx shadcn@latest add https://mdxcn.dev/r/all.json`)    | P2        | MDX components                                                      |
| `@mdxeditor/editor`                                              | P2        | MDX editor                                                          |
| `vitest`                                                         | P0 onward | Unit tests                                                          |
| `@playwright/test` (+ `bunx playwright install chromium`)        | P1 onward | E2E tests                                                           |
| `@biomejs/biome`                                                 | P0        | Lint and format (`bunx biome check --write .`)                      |
| `typescript`                                                     | P0        | `strict: true`                                                      |
| `husky`, `lint-staged`                                           | P0        | Pre-commit: Biome on staged files, typecheck, unit tests            |
| `sharp`                                                          | P6 only   | Migration script for existing images, run with Bun (not in Workers) |
| `numbers`, `kugiri` (optional)                                   | P8        | Static counters; scroll text was dropped                            |

Not needed for the MVP: `pnpm`, `npx` (replaced by `bunx`), the openSEO stack, a Raspberry Pi runtime.

### Environment note

`wrangler dev` must run under Node: Bun's `fetch()` ignores the undici
dispatcher that Miniflare's dev proxy relies on (bun #39247). `bun run dev`
therefore drives the two local Workers through `node`. Plain Bun is enough for
scripts, builds, unit tests and Playwright.

CI still boots the built Worker on GitHub Actions and runs the site runtime
smoke test there. Local development uses the same built Worker through
`wrangler dev`; no Cloudflare account is involved in local mode.

## 5. Skills check

| Skill                         | Use                                                                                                                                                                                                                   | Phase         |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| `skill-seo-astro`             | Required by AGENTS.md (`astro.config.*` present). Source of JSON-LD, RSS, 404, robots, llms.txt, image rehype plugin. Run with `bunx`. Never run `init` on the blog (it overwrites `index.astro` and `[slug].astro`). | P0, P4, P5    |
| `mdxcn`                       | MDX components for articles                                                                                                                                                                                           | P2            |
| `component-gallery`           | UI wording and components for the admin (delete confirmation, empty states)                                                                                                                                           | P2            |
| `web-design-guidelines`       | Review of admin and public UI                                                                                                                                                                                         | P2, P4        |
| `shadscan`                    | UI audit (mobile layout, responsive) before the swap                                                                                                                                                                  | P7            |
| `tdd`                         | Test-first for slugs, redirects, D1 reads and writes                                                                                                                                                                  | P1 to P3      |
| `setup-pre-commit`            | Husky, lint-staged, typecheck, tests                                                                                                                                                                                  | P0            |
| `domain-modeling`             | `GLOSSARY.md` and ADRs for hard-to-reverse decisions (D1 as source of truth, Workers, local-only admin, public repo)                                                                                                  | P0            |
| `codebase-design`             | Deep modules: a content module with a small interface (`getArticle`, `listPublished`, `saveDraft`, `publish`) hiding D1                                                                                               | P1            |
| `writing-for-agents`          | Repo-level `AGENTS.md` for pzz-cms                                                                                                                                                                                    | P0            |
| `writing-guidelines`          | Review of docs and article prose                                                                                                                                                                                      | P7            |
| `code-review`                 | Review of the `feat/cms` branch against standards and plan                                                                                                                                                            | P7            |
| `pr`                          | PR body for `feat/cms`                                                                                                                                                                                                | P7            |
| `wizard`                      | Steps only you can do: Cloudflare resources, Search Console ownership, DNS switch                                                                                                                                     | P2, P7        |
| `numbers`                     | Animated counters as MDX components (stats in articles)                                                                                                                                                               | P8 (optional) |
| `kugiri`                      | Word-by-word or typewriter text reveal, scroll text as MDX components                                                                                                                                                 | Dropped       |
| `env-style`                   | Favicon for local dev environments                                                                                                                                                                                    | P0 (optional) |
| `vercel-react-best-practices` | Optional React performance review for the admin                                                                                                                                                                       | P2 (optional) |
| `diagnosing-bugs`             | Any bug that resists a first fix                                                                                                                                                                                      | All           |

Not used:

| Skill                                                           | Reason                                                                                      |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `voidauth`                                                      | Rejected: the local-only admin has no auth.                                                 |
| `deploy-to-vercel`, `vercel-cli-with-tokens`, `vercel-optimize` | The project deploys to Cloudflare.                                                          |
| `svgl`                                                          | No brand logos needed for the MVP.                                                          |
| `shieldcn`                                                      | README badges, after the first release (the repo is public, so badges will be useful then). |
| `migrate-to-shoehorn`                                           | Only if tests use `as` casts.                                                               |

## 6. Phases

Each phase ends with checks. A phase is done only when its checks pass (AGENTS.md: typecheck, lint, tests).

Standard check command, defined in `package.json` from P0:

```bash
bun run check   # biome check + tsc --noEmit + vitest run
```

### P0 — Foundation (public repo) — DONE

- `git init`, then `gh repo create <you>/pzz-cms --public` (confirm before running).
- LICENSE (MIT), README, CONTRIBUTING.md, SECURITY.md, `.gitignore` (`node_modules`, `dist`, `.wrangler`, `.dev.vars`, local D1 state).
- Astro SSR with the Cloudflare adapter, Bun, TypeScript `strict`, Tailwind, blog design copied in `MainLayout`.
- Biome configured. Husky + lint-staged: Biome on staged files, typecheck, unit tests.
- GitHub Actions CI: install, `bun run check`, build.
- `GLOSSARY.md`, first ADRs in `docs/adr/`, repo `AGENTS.md`.
- **Exit:** `bun run build`, `bunx wrangler dev`, `bun run check` and CI all pass. Biome verified on a deliberately bad file, then reverted.

Notes from the build:

- Biome does not understand `.astro` component usage (false "unused import").
  `.astro` files are excluded from Biome and covered by `astro check` instead.
- `astro check` needs TypeScript 6.x. TypeScript 7 (the native compiler) does not
  expose the API `astro check` uses, so the project pins `typescript@^6`.
- `wrangler` cannot run in this sandbox (see the environment note above). Build
  and checks are the verifiable gates here.

### P1 — Read path — DONE

- D1 schema: `articles`, `redirects`, `media`. Migrations with `bunx wrangler d1 migrations`.
- Content module (deep module, TDD). Routes `/[slug]/` and index, same URLs as the blog.
- Synthetic seed data only.
- **Exit:** routes render from seed data. Every URL of the sitemap from the seed responds with the same status.

Notes from the build:

- The content module depends on a small `Database` interface, so it is unit
  tested on `bun:sqlite` in memory (no `workerd`).
- MDX is pre-rendered to HTML at save time and stored in `body_html` (ADR 0005).
  The public route renders that HTML.
- Unknown slugs fall back to a 301 (redirect table) or a 404.
- CI seeds local D1 and asserts the real routes on `workerd`: `/` 200,
  `/premier-article/` 200, `/brouillon/` 404, `/ancien-slug/` 301,
  `/sitemap-index.xml` 200.
- Vitest runs under Bun (`bunx --bun vitest`) so `bun:sqlite` resolves; Node
  cannot load that builtin.

### P2 — Admin — DONE

> **Historical note (superseded by ADR 0008):** the admin was later split into
> `apps/cms`, made local-only and stripped of all auth. The Cloudflare
> Access/password paragraphs in P2 and P2b below describe the earlier
> deployed-admin design, not the current app.

- Historical: `/admin` was protected by Cloudflare Access at P2, then by in-app
  password auth in P2b. The admin later left the deployment entirely (ADR 0008).
- The staging Worker was open on purpose so CI could run Playwright against it.
- MDXEditor with mdxcn components. Draft and published states.
- **Exit:** create, edit and publish an article end to end (Playwright).

Notes from the build:

- `/admin` lists drafts and published articles; `/admin/[id]` and `/admin/new`
  edit with MDXEditor. MDX is compiled to HTML in the browser before saving.
- Endpoints: `POST /admin/api/articles`, `PUT /admin/api/articles/:id`,
  `POST /admin/api/articles/:id/status`.
- shadcn theme lives in `src/styles/admin.css`; the public design is untouched.
- mdxcn is a curated subset (Callout, Quote, Steps, Faq, Terminal, GraphStat,
  GraphTable, GraphTimeline), not the full library. The full registry ships a
  broken barrel and 60+ files.
- The vendored mdxcn files are excluded from Biome (see `biome.json` overrides)
  and one broken import in `graph-frame.tsx` was fixed to `@/lib/graph-markdown`.
- mdxcn graph tokens and utilities live in `src/styles/mdxcn.css`, imported by
  both the public site and the admin, because mdxcn components render in
  article HTML on the public site.
- Vitest needs `@vitejs/plugin-react`: the project tsconfig uses
  `jsx: preserve` for Astro, so `.tsx` components need a real JSX transform in
  tests.
- E2E: create, publish and read back an article; a draft stays 404.

### P2b — Authentication — REMOVED (ADR 0008)

> Historical: the auth stack described here was removed with the site/CMS split.
> `apps/cms` has no auth and runs on localhost only.

- Password auth (Better Auth) behind a small auth seam (`AuthProvider`).
- **Exit:** the admin is protected in-app; the owner signs in with a password;
  tested in CI.

Notes from the build:

- `AUTH_PROVIDER` selects `password` (default), `access`, or `none`.
- No signup; `/admin/setup` (guarded by `SETUP_TOKEN`) lets the owner choose a
  password; a hook refuses a second account. The password changes at
  `/admin/password` (current + new, keeps the session).
- Sessions live in D1, 7 days with a 1-day rolling refresh. Recovery: `bun run auth:reset`.
- Passkeys were evaluated and removed: many machines have no usable
  authenticator, which would lock the owner out.
- Two Astro traps, both load-bearing:
  - Astro emits the `trailingSlash` redirect **before** middleware, so the auth
    API must be served from middleware; `trailingSlash` is now `"ignore"` with a
    canonical redirect for pages.
  - `trailingSlash: "always"` would otherwise 301 the Better Auth routes.

### P3 — Slugs and redirects — DONE

- Slug generation (ASCII kebab-case, accents removed), uniqueness check, edit before publication.
- Slug change after publication creates a 301 in `redirects` and updates the sitemap.
- **Exit:** unit tests for slug rules, E2E test for the redirect.

Notes from the build:

- `slugify` and `uniqueSlug` (P1) cover generation and de-duplication; the slug
  stays editable from the admin.
- `updateArticle` records a 301 when a published article's slug changes, and
  re-points existing redirects instead of chaining them.
- The sitemap is not dynamic yet; once it is (P4) it will reflect the new slug
  automatically, since it reads published articles.
- E2E: rename a published slug, assert the old URL answers 301 and the new one
  200.

### P4 — SEO — DONE

- JSON-LD (`BlogPosting`, `WebSite`, `BreadcrumbList`), Open Graph, Twitter cards.
- Sitemap, RSS (`@astrojs/rss`), custom 404, `robots.txt`, `llms.txt`, author page, internal linking.
- **Exit:** every item of the blog's `checklist.md` section 2 is ticked and tested.

Notes from the build:

- `src/lib/seo.ts` holds the schemas (unit tested). Article pages emit
  `BlogPosting` + `BreadcrumbList` and full OG article metadata.
- The sitemap is dynamic: `/sitemap.xml` reads published articles from D1 and
  `/sitemap-index.xml` is kept because the blog declares it in Search Console.
- `/rss.xml` via `@astrojs/rss`. `/auteur/` renders a `Person` schema.
- `public/robots.txt` and `public/llms.txt` are served as static assets.
- `@astrojs/sitemap` was dropped: under SSR it produced an empty static sitemap
  that shadowed the dynamic route.
- CI asserts the sitemap and RSS contain a published article and never a draft.
- Internal linking stays editorial (manual links between articles); not
  automated.

### P5 — Media — DONE

- WebP conversion in the browser (canvas) before upload to R2. Dimensions stored in `media`.
- **Exit:** an uploaded image renders with `width` and `height`, no layout shift.

Notes from the build:

- `src/lib/image.ts` converts to WebP on a canvas in the browser (Workers cannot
  run image tooling).
- `POST /admin/api/media/` stores the object in R2 and records key, width,
  height and alt in D1. `GET /media/<key>/` streams it with immutable caching.
- Media responses are cached at the edge (`caches.default`), so R2 reads stay
  well inside the free tier; uploads are capped at 1 MB. A dashboard spending
  limit is the hard stop (README, "R2 cost control").
- Two Astro gotchas, both load-bearing:
  - Page URLs are canonical with a trailing slash; `trailingSlash` is
    `"ignore"` so API routes are not redirected, and middleware 301s page URLs.
    The media route accepts `/media/<key>/` and strips the trailing slash.
  - Astro's CSRF guard rejects cross-origin form POSTs; callers must send a
    same-origin `Origin` header (the browser does).
- The article cover and `og:image` use the media key, with intrinsic dimensions
  from D1 (zero CLS).
- Unit tests cover the media helpers and the content media methods; E2E uploads
  a PNG, asserts WebP conversion and public serving.

### P6 — Migration and parity — DONE

- Local script (Bun, `sharp` for images) reads the blog's `.mdx` files and imports them into D1. Old URLs and redirects are kept. Nothing is committed to the public repo.
- Parity script: crawls every URL of the blog's sitemap on staging and compares status codes, titles, canonical tags and JSON-LD.
- **Exit:** parity report has no difference. chrome-devtools is used for visual checks.

Result: **parity OK** against production (`https://example-blog.test` vs the
staging Worker) for all 5 URLs. Titles, canonicals, `<h1>` and status match;
`BreadcrumbList` is an allowed addition.

Notes from the build:

- `src/lib/migration.ts` (unit tested): frontmatter parsing, slug, description,
  image-key extraction, `/images/*` → `/media/images/*/` rewriting, SQL export.
  It keeps the frontmatter `imageAlt` as the cover media row's `alt`, so the
  published cover caption is the real description, not the article title.
- `scripts/migrate.ts` reads a content directory, compiles each body to HTML and
  writes `migration-output/articles.sql` + `r2-upload.sh`. Output is gitignored;
  the articles stay private.
- Verified locally on the 4 reference articles: 4 rows, 12 images, and the SQL
  applies cleanly to `migrations/0001_init.sql` in SQLite.
- `src/lib/parity.ts` (unit tested) + `scripts/parity.ts`: fetch both sites,
  compare status, title, canonical, h1 and JSON-LD types; exits non-zero on any
  difference.
- React 19 `renderToStaticMarkup` emits a `<link rel="preload">` per image; the
  compiler strips them so body images are never preloaded (only the cover is).
- **Pending:** the parity run needs a staging deploy and the production sitemap.
- **Known gap — resolved:** body image `width`/`height`/`srcset` are injected
  at render time by `optimizeBodyImages` (`[slug].astro`, verified in
  production). The editor preview now fetches the same dimensions from
  `GET /admin/api/media/`, so what the author sees matches what is published.
  Note: the `documents` table does not exist in production D1 — the feature is
  unused on the blog, so no body-image work is needed for JSON documents.

### P7 — Switch — DONE

- Copy the shared files from `pzz-cms` into `my-blog-deploy` following `docs/deployment.md`, review with `code-review`, describe with `pr`.
- Remove the Pages `deploy` script and the `editor` script.
- Final `shadscan` audit. DNS switch and Search Console check (`wizard`).
- **Exit:** the domain serves the new engine, and the parity check passes against production.

Done:

- The deployment repository received the migrated content on `main`.
- The blog's `src/content/*.md` were removed (content lives in D1; kept in git history).
- The Pages `deploy` script and the `editor` script are gone; `bun run deploy`
  uses the adapter entrypoint (`@astrojs/cloudflare/entrypoints/server`), so a
  plain `wrangler deploy` works.
- Deployed manually to the existing blog Worker. **No DNS change**: the domain
  already pointed there, so nothing was lost.
- Verified on production: the 5 original URLs return 200 with JSON-LD;
  `/admin/` disappeared from production after the split (the local admin is
  `apps/cms`, ADR 0008); `/sitemap.xml` and `/rss.xml` return 200; parity
  between staging and production is OK.
- **Follow-up resolved:** the Cloudflare "Workers Builds" integration on the blog
  repo now succeeds. It needed the `BUN_VERSION` build variable (`1.4.3`): the
  build image ships Bun 1.2, which cannot read the `bun.lock` lockfile
  (lockfileVersion 2). The blog's deploy command is `npx wrangler versions
  upload` (a preview upload, not a live deploy), so production still deploys
  manually.
- **Decision (2026-11-15):** production deploys stay **manual** (`bun run
  deploy` in `my-blog-deploy`). The Workers Builds integration keeps doing
  preview uploads only; each push is reviewed before it goes live.
- **Deploy smoke check (2026-11-16):** `bun run deploy` now ends with
  `scripts/verify-deploy.ts`, which fetches the home page, `rss.xml` and a
  sitemap page and fails loudly on a broken worker (error 1101 class). A
  bad deploy is caught in seconds, right after `wrangler deploy`.
- **Reading & navigation batch (2026-11-16):** static (zero-JS) UX additions
  implemented in the template: article table of contents (ids injected on
  h2/h3 at render time by `lib/toc.ts`, Sommaire shown from
  `TOC_MIN_HEADINGS` headings, h3 entries indented), visible breadcrumb
  (Accueil › catégorie › titre, aligned with `breadcrumbSchema` which gained
  an optional middle level), a site-wide footer (© + site name, `/rss.xml`
  and an optional mailto driven by the new `SiteConfig.contactEmail`, empty
  in the template) and reading typography (`text-wrap: balance/pretty`,
  `hyphens: auto` on articles). The last three may reflow text, so the font
  pixel-diff harness needs a re-baseline.
- **Admin dashboard (2026-11-17):** `apps/cms` now uses a shadcn-style
  dashboard shell: sidebar navigation with live counts, a header with a
  command palette (`Ctrl+K`), and an appearance panel
  (light/dark/system, six accent colours, corner radius, density) persisted
  in `localStorage`. New pages: `/admin/` is the overview (counts, a
  server-rendered SVG chart of publications per month in the Amicro
  mono-charts style, category distribution, recent articles),
  `/admin/articles/` the article list, `/admin/media/` the media library
  (grid, copy URL, WebP upload). Articles, categories and documents pages
  were restyled; `content.getStats()` in `packages/core` computes the
  aggregates in D1 (no client-side chart library, no new runtime
  dependency).
- **Site appearance (2026-11-18):** the site palette is editable from
  `/admin/appearance/`. Six colour tokens per mode (background, text,
  headings, muted, borders, links) are stored as JSON in the new `settings`
  table (`migrations/0005_settings.sql`), read by `content.getTheme()` and
  injected by `MainLayout` as `--site-*` custom properties (`:root` and
  `html.dark-mode`). Every hardcoded colour in the layout now uses those
  tokens; tables, code blocks and blockquotes derive their tints with
  `color-mix`, while MDX callouts keep their semantic palettes. Article
  reading styles moved to `packages/core/styles/site-reading.css`, shared
  by the site and the admin preview so the two render identically. The
  admin appearance panel was removed (it themed the admin, not the site).

### Fonts — DONE

- The site serves 4 subset woff2 files (Geist Sans/Mono, core + ext) instead of
  the full variable fonts; roughly 20 % smaller per page load.
- `scripts/optimize-fonts.ts` regenerates them from the live content charset;
  `scripts/fonts.ts` dumps D1 and runs it, `scripts/fonts-watch.ts` re-runs on
  content change while developing, and `deploy` regenerates before every build.
- **Decision (2026-11-15):** do **not** clamp the `wght` axis to 400–700. The
  saving is only ~7.8 KB on a 168 KB core subset, and clamping reflowed a
  heading rendered at weight 600. Keeping the full axis guarantees the render
  stays pixel-identical.

### Dependency audits — current

- `bun audit` (2026-11-15): astro upgraded to 7.4.12 (XSS GHSA-mh32-jxcr-mh9f,
  path traversal GHSA-r3h5-4585-7x3w). Upgrading exposed two bun issues, both
  fixed in-repo: `gray-matter` (CJS `require("fs")`) crashed workerd when
  bundled into the server worker — fixed by moving the script-only
  migration/content-mirror helpers behind `@pzz-cms/core/migration` and
  `@pzz-cms/core/mirror` subpaths; bun hoisted `@emnapi/runtime`
  2.0.0-beta.2 over the 1.11.3 that `@astrojs/astro2tsx` expects — fixed with
  explicit `overrides`.
- Remaining, waiting on upstream: `fast-xml-parser` low
  (GHSA-474x-hrwr-fgx4, via `@astrojs/rss`). Re-check periodically.
- Every dependency change is smoke-tested against a seeded local D1 with the
  built worker before it is deployed.

### P8 — Optional enhancements — DONE (template scope)

- `numbers` as an MDX component for article content. Scroll and typewriter text
  (`kugiri`) were dropped: public pages ship no animation script.
- Design improvements to the blog (after the switch): **deployment concern**,
  tracked in `my-blog-deploy`, not a template deliverable.
- **Exit:** each component has a unit test and renders in MDXEditor and on the public page.

Done:

- `Stat` (numbers): renders the final formatted value. Uses Intl formatting
  (`src/lib/format-number.ts`); there is no counter animation.
- `Reveal` (kugiri): kept as a legacy plain span so existing articles keep
  compiling. It renders static text; the scroll reveal and the kugiri enhancer
  were removed.
- Both are wired into the MDX component map. Public pages load no animation
  script and no React island; unit tests cover formatting and the static output.

Not done:

- `@sfinterface/numbers` was not adopted: it animates on value change
  (interactive dashboards), not on view, and would need React hydration on the
  public page. `Stat` is self-contained and SEO-safe.
- Design improvements to the blog: still open — deployment concern
  (`my-blog-deploy`), out of the template's scope.

The editor preview now renders the same compiled HTML as the published page
(`renderMdxToHtml` + `optimizeBodyImages`), and the blog repository is synced.

## 7. Open points

1. **License.** MIT is in place.
2. **Repo creation.** Done: `pzz-cms` is public.
3. **Authentication.** Removed by ADR 0008: the admin is local-only, no auth.
   Cloudflare Access and the password stack are historical (ADRs 0003/0007
   superseded).
4. **Hosting on Raspberry Pi.** Not part of this plan. Revisit after P7.
5. **Blog transition (P7).** Done.
6. **App-level auth — REMOVED (ADR 0008).** The admin is local-only and has no
   auth. Password/Access code is no longer in the tree.

## 8. Repository layout (target)

```
pzz-cms/
├── PLAN.md
├── README.md
├── LICENSE
├── AGENTS.md              # repo-level, adds to the global one
├── CONTRIBUTING.md
├── SECURITY.md
├── GLOSSARY.md
├── docs/adr/              # hard-to-reverse decisions
├── migrations/            # D1 migrations
├── scripts/               # migration and parity scripts (no content)
├── .github/workflows/     # CI
├── apps/
│   ├── site/              # @pzz-cms/site — public site, deployed
│   └── cms/               # @pzz-cms/cms — local admin, never deployed
├── packages/
│   └── core/              # @pzz-cms/core — content module + libs + MDX components
├── tests/                 # unit (Vitest) and E2E (Playwright), synthetic data only
├── biome.json
└── package.json           # workspaces + orchestration scripts
```

### P9 — Site/CMS split — DONE (ADR 0008)

See `docs/spec/split-site-cms.md` and `docs/adr/0008-split-site-cms.md`.

### P10 — Product feature batches — IN PROGRESS

Source: a comparative inventory of Ghost and Ech0, with a decision matrix, in
`docs/research/2026-11-ghost-ech0.md`. The scope stays a single author, a
localhost-only admin and an MDX-first Worker CMS: memberships, newsletters,
comments, ActivityPub, apps and multi-author roles are rejected there, with the
reason for each family.

| Lot | Content                                                                                                                                                                  | Status  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- |
| 0   | Research note, ADR 0009 (later removed) and 0010 (preview tokens), plan update                                                                                           | DONE    |
| 1   | A4 autosave + recovery + leave guard + multi-tab, A3 revisions, A2 preview tokens, A11 export, A7 attention filters, B10 focus mode                                      | DONE    |
| 2   | A8 bulk actions + duplicate, A10 IndexNow + webhooks; A1 scheduled publishing was removed on 2026-12-01 (ADR 0012)                                                       | DONE    |
| 3   | A5a SEO overrides, A9 `.md`/`llms-full.txt`/JSON Feed, A6 redirects console, B6 content linter, B15 link checker: done; Umami: rejected in favour of an in-house tracker | DONE    |
| 4   | B14 series, A12 media usage/replace, B2 snippets, B3 slash insertion                                                                                                     | DONE    |
| 5   | B1 command palette — done in PR #8; B4 announcement bar, B5 heatmap, B9 archive/home, B11 onboarding, B16 site polish, B7 OG images if the spike passes                  | PLANNED |

Every lot ends with `bun run check`, the Playwright suite, one squash-merged PR
on `pzz-cms`, and a deployment sync once validated.

Notes from the build:

- **Lot 0:** the two complete inventories are reproduced verbatim as appendices
  of the research note. Ghost is MIT (ideas only here); Ech0 is AGPL-3.0, so its
  code is never copied — only behaviour. ADR 0009 recorded the `scheduled`
  status (superseded by ADR 0012, 2026-12-01); ADR 0010 records the
  per-article preview token and its revocation model.
- **Lot 1 (editor safety):** migration `0007_editor_safety.sql` adds
  `articles.preview_token` and `article_revisions` (last 25 distinct states,
  deduplicated so autosave does not evict history). Restoring a version keeps
  the slug and writes the current text into the history first.
  - Autosave: 3 s debounce, forced save every 60 s while dirty, single-flight
    guard, conflict stops it; local copy written every 30 s and on `pagehide`,
    offered on reopen only when newer than the server row.
  - Guards: `beforeunload`, in-admin link interception, `BroadcastChannel` for a
    second tab on the same article. `Cmd/Ctrl+S` saves.
  - Preview: `POST /admin/api/articles/<id>/preview/` returns
    `<settings.site.url>/preview/<id>/?token=…`; the page reuses `ArticleView`,
    is `noindex` and never enters the sitemap/RSS/`llms.txt`.
  - Export: `/admin/api/export/` (JSON) and `?format=zip` (Markdown + rows,
    media manifest without binaries), an **Export** button on the overview and
    `bun run export`.
  - "Needs attention" now lands on `?filter=no-description|no-cover|missing-alt`
    with row badges; the media page shows usage, an **Unused** badge and
    "Copy Markdown".
  - `ArticleView.astro` is shared by `[slug].astro` and the preview, so the two
    renders cannot drift. 152 unit tests, 13 Playwright tests.
- **Lot 2a (scheduled publishing) — removed:** migration `0008` added
  `scheduled` and `publish_at`; the feature was not useful (no admin on the
  blog, no cron entrypoint, a third state everywhere) and was removed in full
  on 2026-12-01 by migration `0010`, which converts any scheduled row to a
  draft, drops `publish_at` and restores the two-value `CHECK`. ADR 0009 is
  superseded by ADR 0012; the editor, list, dashboard, status API, webhook
  events, seed and tests carry no trace of it.
- **Lot 2b (bulk and duplicate):** the article list grows row checkboxes, a
  visible "select all", Shift+click ranges and a bulk bar (publish, unpublish,
  move to a category, delete with a count). `POST /admin/api/articles/bulk/`
  handles up to 100 ids one by one and reports per-id failures.
  `POST /admin/api/articles/<id>/duplicate/` creates a draft copy with a
  `-copy` slug, no dates and a fresh history. `deleteArticle` /
  `deleteArticles` remove the revisions with the row.
- **Lot 2c (webhooks and IndexNow):** migration `0009_webhooks.sql` adds
  `webhooks` and `webhook_deliveries` (last 20 per hook). Events are
  status-shaped — published, unpublished, deleted, renamed — and never fire on
  autosave. Deliveries are signed with HMAC-SHA256
  (`X-Pzz-Signature`) and bounded at 5 s; failures are logged, not retried
  (ADR 0011). The admin gains `/admin/webhooks/` (create, toggle, test, delete,
  last deliveries) and an IndexNow card that stores a key in
  `settings.indexnow_key`; the site serves `/<key>.txt` from D1, and the admin
  pings Bing/Yandex on publish, rename and unpublish, best effort. Dispatch uses
  the runtime `waitUntil` when present and awaits otherwise.
  - Unit tests: signing vector, setting round-trip, webhook CRUD, delivery
    pruning. E2E: generate the key and fetch it from the site, disable it,
    create a hook, test it against a 404 target, render the page, delete it.
- **Visual regression guard (2026-12-01):** `tests/site/components.spec.ts`
  loads a synthetic `composants-demo` article (Verse + table fixtures), asserts
  the public stylesheet contains the component utilities, and checks the
  computed layout (figure margin 32 px, 2 px left border, 24 px padding, quote
  margin/border reset, flex/baseline caption). `verify-deploy` runs the same
  utility check against the deployed CSS. This is the guard for the Tailwind
  source-scanning incident fixed by PR #16.
- **Lot 3a (SEO overrides and machine-readable outputs):** migration
  `0011_seo_fields.sql` adds `meta_title`, `meta_description`, `canonical_url`
  and `noindex`; `resolveArticleMeta()` drives the head, the feeds and the admin
  previews (ADR 0013). The editor gains an SEO card (counters, SERP and social
  previews, canonical, `noindex`); create and update accept the fields.
  `noindex` removes an article from the sitemap, `llms.txt`, `llms-full.txt`
  and `feed.json` while the page stays reachable; RSS keeps it. New routes:
  `/<slug>.md`, `/llms-full.txt` (1 MB cap) and `/feed.json` (JSON Feed 1.1),
  with the Markdown variant linked from `llms.txt`. Tests: unit coverage for
  `resolveArticleMeta` and the feeds, site e2e for the three routes and the
  `noindex` exclusions, admin e2e for the SEO card and the create path.
  Analytics is deferred; Umami self-hosting was rejected, an in-house
  Workers + D1 tracker is the direction.
- **Lot 3b (redirects console):** migration `0012_redirect_hits.sql` adds
  `hits` and `last_hit_at`; the public site counts a served 301 before it
  responds. Category slug changes now write `/categorie/<old>/` →
  `/categorie/<new>/`, next to the article rename redirect. `/admin/redirects/`
  lists, adds and deletes rows, and `/admin/api/redirects/` backs it; a source
  that a live article or document answers is rejected. The editor shows the
  resolved URL and warns that a published slug change creates a 301 (ADR 0014).
- **Lot 3c (content linter and link checker):** `packages/core/src/lib/lint.ts`
  parses each body once with `remark-parse` + `remark-gfm` + `remark-mdx` and
  walks the AST: title/description budgets, ASCII slug, one h1, heading order,
  alt text, remote images, empty or vague links, invalid MDX. It also collects
  internal and external links; `/admin/quality/` resolves internal paths against
  article/document slugs, categories and static routes, and lists the misses.
  External links are probed on demand (5 s, HEAD then GET, private hosts
  refused). `GET /admin/api/quality/` and `POST /admin/api/quality/links/` back
  the page (ADR 0015).
- **Lot 6 (file-driven authoring):** the mirror frontmatter now carries the SEO
  overrides, a stable `id` and the cover; `content:import` imports by `id` then
  slug, writes the id back into a new file, creates a 301 on a rename, preserves
  `published_at`, bumps `rev`, fires webhooks and IndexNow, and supports
  `--file`, `--dry-run`, `--prune --yes`. `content:watch` imports changed files
  on save (ADR 0016). The admin **Content files** page adds the no-terminal path:
  drag/drop, preview, import, and a zip download of the exact `content/` mirror.
  A published document now appears in the sitemap and `llms.txt`; the sitemap
  `lastmod` follows `updatedAt` and categories.

## 9. Admin UI refonte — DONE (2026-12-06, PR #8)

The CMS admin was rebuilt screen by screen on the `feat/cms-ui-foundation`
branch and squash-merged in PR #8. This is a UI refonte, separate from the
product feature lots in P10 above.

- Scope: shell, overview, articles, categories, documents, content files, site
  identity, site appearance, media, quality, redirects, webhooks, and the
  article editor.
- Behaviour: `ui-sdk` fields, command palette, dialogs and toasts; one
  `ConfirmHost` owns every confirmation; monochrome `StatusBadge`; Spectrum
  source adapted in `apps/cms/src/components/spectrumui`.
- Layout: responsive at 320/390/768/1440 px, mobile tables and drawers, dark
  mode through the shadcn tokens in `apps/cms/src/styles/admin.css`.
- Quality: `tests/cms/a11y.spec.ts` runs axe WCAG A/AA on every screen in light
  and dark mode; `tests/cms/responsive.spec.ts` covers 320/390 px and the editor.
- Tooling: `bun run e2e:cms` resets local D1/R2, starts the stack, runs the CMS
  suite, then clears test data. `docs/admin-ui.md` records the screen map and
  conventions.
- Verification: `bun run check` (198 unit tests), `bun run e2e:cms` (63 tests),
  `bun run build:cms`, and both GitHub Actions jobs.

## 10. Lot 4 — series, media, snippets — DONE (PR #10, #11, #12)

Lot 4 shipped in three pull requests, in this order: series, media library, then
snippets + insertion (the insertion menu is the delivery surface for snippets).

### 4a — B14 editorial series — DONE

- Schema: `series` table; `articles.series_id` and `articles.series_order`
  (explicit 1-based order, null sorts last). Migration `0013_series.sql`.
- Content module: series CRUD, `listPublishedBySeries`, `getSeriesNavigation`
  (position, previous, next), `reorderSeries`; creating or moving an article
  without an explicit position appends it; deleting a series keeps the articles.
- Admin: `/admin/series/` with inline rename, description, ordered article list
  and accessible `↑`/`↓` reorder; a Series card in the article editor (select +
  position); API `/admin/api/series/`, `PUT`/`DELETE` and `/order/`.
- Public: `/serie/<slug>/` with numbered entries and JSON-LD; the article page
  shows its position and previous/next links; the sitemap lists non-empty
  series; a slug rename adds a `/serie/…/` 301.
- Mirror and export: `series.json`, and `series` / `seriesOrder` in the
  frontmatter; `content:import` resolves a series by slug and refuses an unknown
  one.
- Tests: unit (`tests/unit/series.test.ts`), CMS e2e (`tests/cms/series.spec.ts`),
  site e2e (`tests/site/series.spec.ts`), axe and 320 px coverage.

### 4b — A12 media library — DONE

- Admin: `/admin/media/<key>` shows the preview, dimensions and R2/URL/Markdown
  values, edits the alt text, lists every usage (articles with cover/body,
  documents, site identity, revisions), replaces the file and deletes an unused
  one. The grid links to it and still filters `Unused` / `No alt`.
- API: `PATCH`/`DELETE /admin/api/media/<key>` and
  `POST /admin/api/media/replace/`.
- Replacement uploads under a new key, rewrites articles (body + cover), the
  compiled `body_html` (dropping derived dimensions so the site re-derives them),
  documents, revisions and the site identity, then deletes the old R2 objects
  (ADR 0020). A confirmation lists the impact; deletion is refused while content
  still uses the file.
- Usage counting now includes the site logo and default cover, so `media:gc`
  keeps them and the `Unused` filter stays honest.
- Tests: unit (`replaceMediaKeyInText`, references), CMS e2e (`media.spec.ts`,
  axe on the detail page, alt, replace, delete), plus the updated grid links.

### 4c — B2 snippets and B3 insertion — DONE

- Schema: `snippets` (unique name, MDX body), migration `0014_snippets.sql`.
- Admin: `/admin/snippets/` creates, edits (name + MDX with a live compile of
  the same compiler as the site) and deletes snippets; API
  `GET/POST /admin/api/snippets/`, `PUT`/`DELETE /admin/api/snippets/<id>`.
- Editor: an **Insert** menu in the toolbar lists the 13 component templates
  (`apps/cms/src/lib/insert-templates.ts`) and the saved snippets, with a search
  field; the same menu opens when `/` is typed in an empty block. A choice is
  inserted at the cursor with `insertMarkdown`, so the selection survives.
- Media: snippet bodies count as media references; a replacement rewrites them.
- Export: `snippets.json` and `snippets/<name>.mdx` in the zip.
- Tests: unit (`snippets.test.ts`, media references), CMS e2e
  (`snippets.spec.ts`: CRUD, Insert menu, `/` trigger, published page), axe and
  320 px coverage.

## 11. Incident — CMS e2e against production (2026-12-05)

The CMS Playwright suite ran twice against the production D1 through
`admin:prod`, creating 26 test articles, 2 test documents, redirects and
webhooks, and renaming a category; the public site listed them on 2026-12-06.
The site was cleaned immediately and the database restored from the D1 Time
Travel bookmark of `2026-12-05T22:57:00Z`, before the run. No real article,
document or media was modified.

Guard: `/admin/api/environment/` reports whether the admin runs remote and
whether it carries the `PZZ_E2E` marker; `tests/cms/global-setup.ts` only accepts
a stack started by `bun run e2e:cms`, which owns the local D1/R2, and the admin
shows a production banner.
