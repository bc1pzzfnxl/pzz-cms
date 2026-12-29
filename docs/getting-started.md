# Getting started

From a fresh clone to a live blog with a working local admin. The commands and
conventions here assume the [requirements](../README.md#requirements): Bun ≥ 1.4,
Node.js (only to run the local CMS), and a Cloudflare account.

## 1. Clone and install

```bash
git clone https://github.com/<you>/pzz-cms.git my-blog && cd my-blog
bun install
bunx wrangler login
```

## 2. Create your Cloudflare resources

Every deployment owns its D1 database and R2 bucket. The interactive setup
creates or selects them, writes the gitignored configs, applies migrations and
writes the initial identity:

```bash
bun run setup:remote
```

Or do it by hand:

```bash
bunx wrangler d1 create my-site-db
bunx wrangler r2 bucket create my-site-media
bunx wrangler d1 migrations apply my-site-db --remote
```

## 3. Give the site its identity

- [`packages/core/src/lib/site.ts`](../packages/core/src/lib/site.ts) is the
  single source of branding: name, canonical URL, author, description, default
  metadata. The site's `astro.config.mjs`, `robots.txt`, `llms.txt`, sitemap,
  RSS and JSON-LD all read it.
- `apps/site/wrangler.jsonc` is a template with placeholder ids. Put your real
  D1 id and R2 bucket in a **gitignored copy** (`wrangler.local.jsonc`); the
  build reads it through the adapter's `configPath`. See
  [`ADR 0006`](./adr/0006-real-ids-out-of-public-repo.md).

## 4. Deploy the public site

```bash
bun run deploy:dry   # checks + build, nothing uploaded
bun run deploy       # guarded deploy + verify
```

`deploy` refuses placeholder ids, `example.com` canonicals and pending remote
migrations before uploading. It reads the canonical URL from `/admin/site/` and
verifies it after the deploy.

Or use Cloudflare Workers Builds with the template config kept generic:

- Build command: `bun run build:cloudflare`
- Deploy command: `bunx wrangler deploy --config apps/site/dist/server/wrangler.json`
- Build variables: `BUN_VERSION=latest`, `CLOUDFLARE_WORKER_NAME` (your Worker
  name), `CLOUDFLARE_D1_DATABASE_ID` (your real D1 id), and optionally
  `CLOUDFLARE_D1_DATABASE_NAME` / `CLOUDFLARE_R2_BUCKET`

The build generates the gitignored `apps/site/wrangler.cloudflare.jsonc` from
those variables, so no ids or Worker name go into Git. The site goes live,
empty of articles. A custom domain is attached from the dashboard (Worker →
Custom Domains). Apply pending D1 migrations before pushing a schema-dependent
change.

## 5. Run the admin

The admin (`apps/cms`) is never deployed. It runs on your machine with
`wrangler dev` and writes to the database it is configured against.

**Local, safe by default:** `bun run dev` starts the site and the admin on
local D1/R2 (`:8787` and `:8788`). No Cloudflare account is involved, and
production data is untouched. `bun run dev:cms` starts only the local admin.

Open `/admin/site/` once to set the name, canonical URL, author, logo and
default cover. The public site reads them at every request: a save is live
without a deploy. `site.ts` only provides the template defaults.

**Production content:** copy `apps/cms/wrangler.jsonc` to a gitignored
`apps/cms/wrangler.local.jsonc` with the real D1/R2 ids and the public site URL,
then:

```bash
bunx wrangler login
bun run admin:prod
```

`admin:prod` runs `wrangler dev --remote` and writes production content; that is
the only mode that should touch the live database. There is no authentication:
localhost is the security boundary.

The site palette is edited at `/admin/appearance/` (six colours per mode,
published on click; stored in the `settings` table, so apply the migrations
before deploying a layout that reads it).

## 6. Write and publish

In the admin: create categories, then articles. Article fields:

- **Slug** — normalized to ASCII kebab-case (accents and apostrophes removed,
  see [`docs/slug.md`](./slug.md) and the glossary). Changing the slug of a
  published article creates a 301 redirect from the old URL automatically.
- **Description (SEO)** — becomes `<meta name="description">`, `og:description`,
  `twitter:description` and the `BlogPosting` JSON-LD. Leave it empty and the
  public page renders an empty meta (Google then picks an arbitrary excerpt),
  so fill it in.
- **SEO & social** — the same card holds optional overrides: a **meta title**
  and **meta description** (with 60/160 counters that warn but never block),
  a **canonical URL** (a path like `/slug/` or a full URL) and **hide from
  search engines**. The card renders a Google-style result and two social
  previews from the same values the site ships. `noindex` keeps the page
  reachable but removes it from the sitemap, `llms.txt`, `llms-full.txt` and
  `feed.json`; RSS keeps it. Empty fields fall back to the title and
  description above. See ADR 0013.
- **Saving** — the editor autosaves three seconds after you stop typing, and
  every minute while the page is dirty. A local copy survives a crashed tab and
  is offered on reopen. **History** keeps the last 25 distinct versions and can
  restore one; restoring keeps the slug and writes the current text into the
  history first.
- **Preview** — creates a revocable `/preview/<id>/?token=…` link on the public
  site that renders the real page (layout, TOC, components) without publishing.
  The page is `noindex` and never appears in the sitemap, RSS or `llms.txt`.
  **New link** revokes the previous one (ADR 0010).
- **Media** — `/admin/media/` converts uploads to WebP and generates the
  480 / 800 / 1200 variants. Open a file to edit its alt text, see every
  article, document and saved revision that uses it, and replace or delete it.
  A replacement uploads under a new URL, rewrites every reference (including
  revisions and the site identity) and removes the old objects (ADR 0020). The
  grid filters `Unused` and `No alt`.
- **Snippets** — `/admin/snippets/` stores reusable MDX blocks with a live
  preview. In the article editor, the **Insert** menu lists the component
  templates and the snippets, with a search field; typing `/` in an empty block
  opens the same menu. A choice is inserted at the cursor.
- **Bulk and duplicate** — tick rows (`Shift+click` for a range), then publish,
  unpublish, move to a category or delete. **Duplicate** opens a draft copy with
  a `-copy` slug and a fresh history.
- **Series** — `/admin/series/` groups articles into an ordered reading path
  published at `/serie/<slug>/`. Pick the series and its position in the article
  editor; reorder the whole series with the `↑`/`↓` buttons. A part shows its
  position and previous/next links on the article page; a rename keeps the old
  URL as a 301. Deleting a series keeps its articles.
- **Quality** — `/admin/quality/` lints every article from the MDX AST:
  metadata lengths, the single-`h1` rule, heading order, alt text, vague link
  labels, and internal links that point nowhere. External links are checked on
  demand (5 s each, private hosts refused). See ADR 0015.
- **Redirects** — `/admin/redirects/` lists every permanent 301 with its hit
  count and last hit. A published slug change and a category slug change add a
  row automatically; add or delete the rest by hand. A source that a live
  article or document already answers is rejected. See ADR 0014.
- **Webhooks** — `/admin/webhooks/` sends a signed JSON `POST` on publish,
  unpublish, delete and rename. The body is signed with
  `X-Pzz-Signature: sha256=…` (HMAC-SHA256 with the hook secret). **Test** sends
  a sample and reports the HTTP status; the last deliveries stay visible.
  Discord/Slack accept their own URLs; Bluesky or Mastodon need a small relay
  that holds the credentials.
- **IndexNow** — generate a key on the same page. The site serves it at
  `/<key>.txt`; the admin pings Bing and Yandex on publish, rename and
  unpublish. Best effort, and silent when no key exists.

### Writing from files

From the admin, open **Content files** (`/admin/files/`): drop one or more
`.md`/`.mdx` files, check the preview (created, updated, renamed or unchanged,
plus the lint warnings), then import. A new file is live at `/<slug>/` without a
build. **Download mirror** produces the exact `content/` folder to commit; it
includes drafts, so use it only in a private repository. The page is the
no-terminal path; the watcher below is for editing in VS Code or Obsidian.

In the deployment repository (the one with the real Wrangler config), run:

```bash
bun run content:watch -- --config=apps/site/wrangler.jsonc
```

Then write `content/articles/my-slug.mdx`. On save the watcher validates the
frontmatter, compiles the MDX, writes D1, creates a 301 if the slug changed,
fires the webhooks and pings IndexNow. The page is live at `/my-slug/` on the
next request, in the sitemap, `llms.txt` and the feeds, without a build. The
first import writes the generated `id` back into the file; keep it, it is what
makes a later slug rename safe.

```yaml
---
title: "The visible title"
slug: my-slug
description: "The visible excerpt."
status: published # or draft
lang: fr
date: 2026-12-05
category: theologie
image: /media/images/cover.webp
imageAlt: "Cover description"
metaTitle: "The search-result title"
metaDescription: "The search-result description."
canonical: /my-slug/
noindex: false
---
```

`content:import` does the same once, without watching:
`bun run content:import -- --config=apps/site/wrangler.jsonc --file=content/articles/my-slug.mdx`.
`--dry-run` prints the SQL instead of writing; `--prune --yes` removes rows with
no file, and is deliberately explicit. See ADR 0016.

## 7. Back up your content

D1 and R2 are the only places your content exists. Keep a Git mirror of the
text:

```bash
bun run content:sync -- --config=apps/site/wrangler.jsonc
```

Restore and Time Travel procedures: [`docs/backup.md`](./backup.md).

## Migrating an existing blog

To import a Markdown blog instead of starting from scratch, follow the
[Migration](../README.md#migration) section of the README.

## Updating from the template

`pzz-cms` is the upstream template. Your repository is a deployment: code flows
from the template to your repository, never the reverse. A site-only deployment
syncs `apps/site` + `packages/core`; the single-repo variant keeps `apps/cms`
and `content/` and merges `upstream/main`. The exact rules and the sync
procedure are in [`docs/deployment.md`](./deployment.md).
