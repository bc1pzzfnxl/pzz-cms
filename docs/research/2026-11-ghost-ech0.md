# Ghost and Ech0 — comparative feature research

Research note, primary sources only. Two CMS were cloned, read and inventoried on
2026-11-29 to decide which product features `pzz-cms` should adopt, adapt or
reject.

| Project | Source                              | Version                                    | Licence  |
| ------- | ----------------------------------- | ------------------------------------------ | -------- |
| Ghost   | `https://github.com/TryGhost/Ghost` | commit `a6a9ba9` (Nov 2026, "Ghost 6" era) | MIT      |
| Ech0    | `https://github.com/lin-snow/Ech0`  | `6.0.0`                                    | AGPL-3.0 |

Method: shallow clones, read-only. Two exhaustive passes, one per project:
routes, admin screens, data model, editor, publishing pipeline, public site,
background jobs, and the small UX details that are easy to miss. Where the docs
and the code disagreed, the code won; those drifts are listed in each report.

**Licence rule.** Ghost is MIT: its code could be reused with attribution, and
we still only borrow ideas. Ech0 is AGPL-3.0: **no code is copied from it**,
ever — only behaviour and UX patterns. This note is the trace of that boundary.

## Context: what pzz-cms is

MDX-first CMS on Astro + Cloudflare Workers, split into a deployable public site
(`apps/site`) and a local-only admin (`apps/cms`), sharing `packages/core`. D1
for content, R2 for media, no authentication on the admin (localhost is the
boundary), one author, French content, English admin and code. See
`docs/adr/0008-split-site-cms.md` and `docs/spec/split-site-cms.md`.

That shape rules out a large part of both products: anything that assumes
accounts, payments, a permanent server or a multi-tenant SaaS is out of scope.

## What each project is good at

- **Ghost** is the reference for the _writing and publishing_ loop: editor
  cards, autosave, revisions, preview with audience, scheduling, SEO metadata
  with live previews, bulk actions, saved views, webhooks, `.md`/`llms.txt`
  output. It is weak exactly where we already are strong: it has no media
  library, no dashboard (removed in favour of Analytics) and no first-party
  analytics without Tinybird.
- **Ech0** is the reference for _small, opinionated polish_: local draft
  recovery, publish-as-public/private as two explicit choices, cursor-based
  feeds, server-rendered SEO for an SPA, snapshot/export, a cron editor with a
  human sentence, a light content-linting mindset, and a culture of "does this
  make the product heavier?" as a veto. It has **no server-side drafts, no
  scheduling and no versioning**, so it cannot be the reference there.

## Decision matrix

Status: **A** = retained, **B** = retained but later or gated, **C** = rejected.
Effort: S ≤ half a day, M ≈ one day, L > two days.

### A — retained

| #   | Feature                                                                            | Source             | Effort |
| --- | ---------------------------------------------------------------------------------- | ------------------ | ------ |
| A1  | Scheduled publishing (`publish_at`, `scheduled` status, cron, defensive read path) | Ghost              | M      |
| A2  | Draft preview tokens (`/preview/<id>/?token=…`, `noindex`)                         | Ghost              | S      |
| A3  | Article revisions (snapshots on save, list, preview, restore)                      | Ghost              | M      |
| A4  | Autosave, local recovery, leave guard, multi-tab warning                           | Ghost + Ech0       | M      |
| A5  | SEO panel (counters, SERP/X/Facebook previews, canonical, `noindex`) + Umami       | Ghost              | M      |
| A6  | Slug lifecycle (`slug_locked`), automatic 301, redirects screen                    | Ghost              | S/M    |
| A7  | Actionable "Needs attention" filters and row badges                                | Ghost (spirit)     | S      |
| A8  | Bulk actions, duplicate-as-draft, unpublish/unschedule                             | Ghost              | S/M    |
| A9  | `/slug.md`, `llms-full.txt`, JSON Feed                                             | Ghost              | S      |
| A10 | IndexNow ping + signed publish webhook                                             | Ghost + Ech0       | S/M    |
| A11 | Full export (JSON, zip with media) + D1 Time Travel doc                            | Ghost + Ech0       | S/M    |
| A12 | Media usage index, alt audit, replace-with-rewrite, copy MDX                       | Ghost (gap) + Ech0 | M      |
| B1  | Command palette (Cmd+K) via `cmdk`                                                 | Ghost              | M      |
| B2  | MDX snippets library                                                               | Ghost              | M      |
| B3  | Slash-component insertion menu                                                     | Ghost              | M      |
| B4  | Announcement bar driven by settings                                                | Ghost              | S      |
| B5  | Publishing heatmap and streak                                                      | Ech0               | S      |
| B6  | Light content linter (AST, not regex)                                              | (idea)             | M      |
| B9  | Archive, random, prev/next, and a structured home                                  | Ech0 + Ghost       | S/M    |
| B10 | Focus mode, fullscreen, word count, reading time                                   | Ghost + Ech0       | S      |
| B11 | Onboarding checklist derived from live state                                       | Ech0               | S      |
| B14 | Editorial series                                                                   | Ghost (schema)     | M      |
| B15 | Internal (and optional external) link checker                                      | (idea)             | S/M    |
| B16 | Site polish (progress bar, lightbox, PWA, print)                                   | Ech0               | S each |

> **A1 update (2026-12-01).** Scheduled publishing was implemented (PR #13) and
> then removed in full (ADR 0012): the normal workflow is explicit publishing,
> and a deployment without an admin would never flip the row. The row above is
> kept as the original decision; the current feature set has no `scheduled`
> status.

### B — gated

| #   | Feature                                     | Gate                                                                                        |
| --- | ------------------------------------------- | ------------------------------------------------------------------------------------------- |
| B7  | Generated OG images (satori/resvg)          | 2 h spike: bundle size must fit the Worker limit, otherwise build-time or a separate Worker |
| B8  | Public search (D1 FTS5)                     | Only when the catalogue is large enough to justify it                                       |
| B12 | Local MCP server (stdio)                    | Separate ADR; the admin is local, so the shape is plausible                                 |
| B13 | `featured` flag                             | Needed by B9's proposed home page; small                                                    |
| A5c | Search Console (positions, clicks, queries) | Umami measures audience, not search; separate ~1 day                                        |

### C — rejected

| Family                                                                            | Why                                                                                           |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Memberships, tiers, offers, gifts, tips, Stripe, Portal, gating, machine payments | Requires accounts, payments and a permanently available backend. The blog is public and free. |
| Newsletters, Mailgun, welcome flows, e-mail automations, e-mail analytics         | No sending infrastructure; not the product's promise.                                         |
| Built-in comments, reactions, moderation, captcha                                 | Requires auth, anti-spam and moderation. If needed: Giscus/Waline as an embed on the site.    |
| ActivityPub / Network / social distribution                                       | Huge cost, low value for a single-author blog; the A10 webhook covers most of the need.       |
| Apps, plugins, public Admin API                                                   | The admin is localhost-only and unauthenticated: a public API would be a hole.                |
| Multi-author, roles, permissions, impersonation                                   | Single author by design.                                                                      |
| Theme marketplace, theme code editor, `routes.yaml`, visual builder               | The design lives in `MainLayout.astro`; two sources of truth would be worse.                  |
| First-party analytics (Tinybird), attribution, MRR, Explore                       | Cloudflare Web Analytics or Umami is enough; document the link.                               |
| Member CSV import, segments, custom fields                                        | No members.                                                                                   |
| Content translations, admin i18n                                                  | French content, English admin: already the rule.                                              |
| Per-article code injection, custom CSS/JS, raw HTML                               | MDX covers the need; injection is risk and debt.                                              |
| A/B testing, RSS for pages, AMP, multi-site, MFA, SSO, rate limits                | Off-topic or already handled by Cloudflare.                                                   |

## Sequencing agreed

| Lot | Content                                             | Goal                                                   |
| --- | --------------------------------------------------- | ------------------------------------------------------ |
| 0   | This note, ADRs 0009/0010, plan update              | A written trail before code                            |
| 1   | A4, A3, A2, A11, A7, B10                            | Never lose work; see the real render; honest dashboard |
| 2   | A8, A10 (A1 was implemented, then removed)          | Control where things publish                           |
| 3   | A5, A9, A6, B6, B15                                 | Be found, and stay clean                               |
| 4   | B14, A12, B2, B3                                    | Write long series without friction                     |
| 5   | B1, B4, B5, B9, B11, B16 (+ B7 if the spike passes) | Polish                                                 |

Each lot ends with `bun run check`, the Playwright suite, one squash-merged PR
and, once validated, a deployment sync.

## Inconsistencies worth remembering

- Ghost removed its dashboard; ours stays because we have no analytics — but it
  must remain actionable, or it becomes the widget Ghost threw away.
- Ghost has no media library and Ech0 has no drafts, scheduling or versioning.
  We are already ahead on both: do not regress them.
- Ech0's README claims ActivityPub and Windows binaries; the code has neither.
  Documentation drift is a feature of every project; the clone is the source of
  truth.

---

The two inventories below were produced from the clones and are reproduced
verbatim, including file paths relative to each repository root.

## Appendix 1 — Ghost, complete inventory

**Source:** shallow clone of `TryGhost/Ghost`, commit `a6a9ba9` (Nov 2026).  
**Note on layout:** this revision has the React admin at `clients/admin/` (not the old Ember `ghost/admin/`), the editor at `koenig/`, and Core under `ghost/core/`. Paths below are relative to the repo root.

---

## 1. Content model

### Entities and meaningful fields

| Entity                      | Fields / behaviours                                                                                                                                                                                                                                                                                                                                                                                                                               | Evidence                                                                                                                                                            |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Post / Page**             | One table, `type: post \| page`. `status: draft \| published \| scheduled \| sent`. `visibility: public \| members \| paid \| tiers` (legacy NQL visibility values are normalised to these). `featured`, `feature_image`, `published_at`, `published_by`, `custom_excerpt`, `auto_excerpt`, `reading_time`, `show_title_and_feature_image`. `locale` exists but is explicitly unused/reserved.                                                    | `ghost/core/server/data/schema/schema.ts:134-207`; `ghost/core/server/models/post.js:232-247`                                                                       |
| **Post meta**               | `og_*`, `twitter_*`, `meta_title` (300), `meta_description` (500), `email_subject` (300), `feature_image_alt` (191), `feature_image_caption`, `email_only`.                                                                                                                                                                                                                                                                                       | `ghost/core/server/data/schema/schema.ts:209-245`                                                                                                                   |
| **Post body formats**       | `mobiledoc`, `lexical`, `html`, `plaintext`; API `?formats=` chooses them. URL fields stored transform-ready (`__GHOST_URL__`).                                                                                                                                                                                                                                                                                                                   | `ghost/core/server/models/post.js:150-204`, `1165-1187`                                                                                                             |
| **Tag**                     | `name`, `slug`, `description` (500), `feature_image`, `parent_id` (hierarchy), `visibility: public \| internal`, `og_*`, `twitter_*`, meta fields, `codeinjection_head/foot`, `canonical_url`, `accent_color`. A leading `#` creates an internal tag in the editor.                                                                                                                                                                               | `ghost/core/server/data/schema/schema.ts:446-493`; `clients/admin/src/editor/settings/README.md` (Tags)                                                             |
| **Author / staff user**     | Profile image, cover, bio (250), website, location (150), socials: Facebook, X/Twitter, Threads, Bluesky, Mastodon, TikTok, YouTube, Instagram, LinkedIn, accessibility note. `status: active \| inactive \| locked \| warn-1..4`. Per-user notification switches.                                                                                                                                                                                | `ghost/core/server/data/schema/schema.ts:282-368`                                                                                                                   |
| **Role**                    | `Owner`, `Administrator`, `Super Editor`, `Editor`, `Author`, `Contributor`; Owner only by ownership transfer.                                                                                                                                                                                                                                                                                                                                    | `ghost/core/server/models/role-utils.ts`; `ghost/core/server/auth/permissions/permissions-data.ts`                                                                  |
| **Tier (`products`)**       | Name, slug, `active`, `visibility: public \| none`, `type: paid \| free`, `currency`, `monthly_price`, `yearly_price`, `trial_days`, `description`, `welcome_page_url`; ordered `benefits`.                                                                                                                                                                                                                                                       | `ghost/core/server/data/schema/schema.ts:983-1015`; `clients/admin/src/settings/membership/tiers/tier-detail-modal.tsx`                                             |
| **Benefit**                 | Name/slug, ordered many-to-many with tiers.                                                                                                                                                                                                                                                                                                                                                                                                       | `ghost/core/server/data/schema/schema.ts:1058-1083`                                                                                                                 |
| **Tier requirement**        | Named requirement (`shipping` is modelled), scope `all_paid \| selected_paid`, optional country list; maps collected checkout answers to custom fields.                                                                                                                                                                                                                                                                                           | `ghost/core/server/data/schema/schema.ts:1084-1122`; `clients/admin/src/settings/membership/checkout/shipping-settings.tsx`                                         |
| **Offer**                   | Name, unique `code`, tier, `interval: month \| year`, `discount_type: percent \| amount \| trial`, `duration: trial \| once \| repeating \| forever`, `duration_in_months`, Portal title/description, `redemption_type: signup \| retention`, `active`.                                                                                                                                                                                           | `ghost/core/server/data/schema/schema.ts:1017-1056`                                                                                                                 |
| **Offer redemption**        | Link between offer and member subscription.                                                                                                                                                                                                                                                                                                                                                                                                       | `ghost/core/server/data/schema/schema.ts:1768-1792`                                                                                                                 |
| **Member**                  | Email, name, `status: free \| paid \| comped \| gift`, `expertise` (50), `note`, `geolocation`, `email_count`, `email_opened_count`, `email_open_rate`, `email_disabled`, `last_seen_at`, `last_commented_at`, `commenting`, `enable_comment_notifications`, `enable_updates_and_announcements`.                                                                                                                                                  | `ghost/core/server/data/schema/schema.ts:934-981`                                                                                                                   |
| **Member labels**           | Many-to-many labels with filter operators `is any / is all / is not any`.                                                                                                                                                                                                                                                                                                                                                                         | `ghost/core/server/data/schema/schema.ts:1373-1398`; `clients/admin/src/members/member-fields.ts`                                                                   |
| **Member custom fields**    | `short_text`, `long_text`, `list`, `address` (6 parts), `phone`; per-field access (`member`/staff), archive status, ordering, per-tier checkout binding.                                                                                                                                                                                                                                                                                          | `contracts/metafield-types/src/structure.ts:82-116`; `clients/admin/src/settings/membership/custom-fields.tsx`; `ghost/core/server/data/schema/schema.ts:1422-1572` |
| **Member segments**         | Named NQL filters over members; usable as `segment:<slug>`; saved views in Admin; no segment in post visibility or email recipients yet.                                                                                                                                                                                                                                                                                                          | `ghost/core/server/services/segments/CONTEXT.md`; `ghost/core/server/data/schema/schema.ts:1399-1421`                                                               |
| **Newsletter**              | Multi-newsletter: name, description, sender name/email/reply-to (`newsletter`/`support` or explicit), `status: active \| archived`, `visibility`, `subscribe_on_signup`, order, header image, header icon/title toggles, excerpt toggle, fonts, alignment, feature-image toggle, footer content, badge, comment CTA, subscription details, latest posts, share button, colours, button/link styles, image corners, section title/divider colours. | `ghost/core/server/data/schema/schema.ts:19-133`                                                                                                                    |
| **Email / newsletter send** | One email per post, `status: pending \| submitting \| submitted \| failed`; recipient filter, error/error_data, counts (`email_count`, `delivered_count`, `opened_count`, `failed_count`), subject/from/reply-to, rendered html/plaintext, `track_opens`, `track_clicks`, `feedback_enabled`, `email_segment`, newsletter. Batches/recipients/failures tracked separately.                                                                        | `ghost/core/server/data/schema/schema.ts:1951-2060`                                                                                                                 |
| **Automated email**         | Free/paid welcome flows with Lexical body, subject, sender overrides, status; recipients and runs tracked.                                                                                                                                                                                                                                                                                                                                        | `ghost/core/server/data/schema/schema.ts:2748-2889`; `clients/admin/src/settings/membership/member-emails/default-welcome-email-values.ts`                          |
| **Automation**              | `status: active \| inactive \| archived`; trigger rules: free signup, paid subscription started, paid subscription changed (from/to tier or ended), label added; actions: wait hours, send email; action revisions; runs/steps.                                                                                                                                                                                                                   | `ghost/core/server/data/schema/schema.ts:2509-2750`                                                                                                                 |
| **Comment**                 | Post/member, parent/reply-to, `status: published \| hidden \| deleted`, html, `edited_at`, `pinned_at`. Likes/dislikes with score, reports.                                                                                                                                                                                                                                                                                                       | `ghost/core/server/data/schema/schema.ts:2124-2221`                                                                                                                 |
| **Snippet**                 | Named reusable Lexical/Mobiledoc fragment.                                                                                                                                                                                                                                                                                                                                                                                                        | `ghost/core/server/models/snippet.js`; `ghost/core/server/api/endpoints/snippets.js`                                                                                |
| **Gift subscription**       | Buyer email/name/member, recipient name/email, personal message (500), tier, cadence month/year, duration, currency/amount, Stripe session/payment ids, `status: payment_pending \| purchased \| redeemed \| consumed \| expired \| refunded`, purchase/redeem/consume/expire/refund timestamps, reminder flag. Delivery rows track pending/sending/sent/failed/cancelled and provider outcome.                                                   | `ghost/core/server/data/schema/schema.ts:2890-3008`                                                                                                                 |
| **Gift link**               | Revocable token granting access to one gated post/page; one live link per post; replaced tokens retained as history. URL is the post URL plus `?gift=<token>`.                                                                                                                                                                                                                                                                                    | `ghost/core/server/data/schema/schema.ts:248-280`; `clients/admin/src/posts/analytics/utils/gift-link.ts`                                                           |
| **Recommendation**          | URL, title, excerpt, description, featured image, favicon, `one_click_subscribe`; click and subscribe events. Incoming recommendations and “recommend back”.                                                                                                                                                                                                                                                                                      | `ghost/core/server/data/schema/schema.ts:2354-2405`; `clients/admin/src/settings/growth/recommendations.tsx`                                                        |
| **Collection**              | Title, slug, description, `type`, NQL `filter`, feature image; ordered posts. Data model only; no Admin screen or public endpoint in this revision.                                                                                                                                                                                                                                                                                               | `ghost/core/server/data/schema/schema.ts:2325-2353`; `ghost/core/server/models/collection.js`                                                                       |
| **Mention**                 | Incoming webmention record: source/target, title/excerpt/author/image/favicon, resource type/id, verified/deleted, payload.                                                                                                                                                                                                                                                                                                                       | `ghost/core/server/data/schema/schema.ts:2299-2316`                                                                                                                 |
| **Milestone**               | Type, value, currency, `email_sent_at`; drives staff milestone emails.                                                                                                                                                                                                                                                                                                                                                                            | `ghost/core/server/data/schema/schema.ts:2317-2324`; `ghost/core/server/services/staff/milestone-email-config.js`                                                   |
| **App installation**        | One site’s approval of one app: approved/pending manifest, scopes, identity key, revision, active/suspended/uninstalled.                                                                                                                                                                                                                                                                                                                          | `ghost/core/server/services/app-installations/CONTEXT.md`; `ghost/core/server/data/schema/schema.ts:3022-3094`                                                      |
| **Redirect**                | Dynamic link redirects used by email click tracking (`/r/{hash}`).                                                                                                                                                                                                                                                                                                                                                                                | `ghost/core/server/data/schema/schema.ts:2617-2640`; `ghost/core/server/services/link-redirection/README.md`                                                        |
| **Jobs / outbox**           | Background job rows with queued/started/finished/failed, retries/messages; outbox for durable event delivery.                                                                                                                                                                                                                                                                                                                                     | `ghost/core/server/data/schema/schema.ts:2222-2238`, `2406-2423`, `3095+`; `docs/codebase/jobs.md`                                                                  |

### Notable model behaviours

- **Post status/email coupling.** Email-only posts move `published` → `sent`; non-email-only posts cannot be manually `sent`. Scheduling an email-only post requires a newsletter. Draft status resets the recipient filter/newsletter unless an email already exists. `ghost/core/server/models/post.js:892-931`.
- **Published → scheduled is refused** (“Your post is already published…”). `ghost/core/server/models/post.js:25`, `593-602`.
- **`published_by`** is stamped on publish/send and preserved on later edits. `ghost/core/server/models/post.js:838-859`.
- **Revisions** are rate-limited: max 25 kept, at most one every 10 minutes, plus forced revisions on explicit saves/publish. `ghost/core/server/models/post.js:40-42`; `clients/admin/src/editor/engine/README.md`.
- **Tier visibility requires tiers**; sending to a segment is explicitly rejected (“Emails cannot be sent to a segment yet”). `ghost/core/server/models/post.js:26-27`, `607-617`.
- **Comment ownership.** Only the comment’s author can edit it; replies cannot be pinned; deleted comments cannot be pinned. `ghost/core/server/services/comments/comments-service.js:15-18`, `974-992`.
- **Gift lifecycle.** Gifts are prepaid, non-renewing; access starts at redemption; unredeemed gifts expire 365 days after the expiry anchor; reminders are sent up to 7 days before consumption; gifted time can continue into a paid subscription. `ghost/core/server/services/gifts/CONTEXT.md`; `ghost/core/server/services/gifts/README.md`.
- **Gift duration catalogue** is 1, 3, 6, 12 months. `clients/portal/src/utils/gift-subscriptions.ts:5-8`.
- **Newsletter audience** can be all members, paid only, visibility-derived, or specific tiers/labels; “usually nobody” is a distinct default. `clients/admin/src/settings/email/default-recipients.tsx:20-45`.

---

## 2. Editor

The editor is Lexical/Koenig inside the React admin. Public surface: `clients/admin/src/editor/api.ts`; detailed behaviour: `clients/admin/src/editor/README.md`.

### Canvas and text editing

- **Title** limited to 255 characters (trimmed, emoji + presentation selector counted as one); **inline excerpt** limited to 300 code points. `clients/admin/src/editor/README.md` (Title and excerpt limits); `ghost/core/server/data/schema/schema.ts:143-148`, `188-193`.
- **Feature image** with file picker, drag/drop, Unsplash picker, preview, Remove, and **Pintura edit** when configured. Alt text and caption are editable; caption is sanitised HTML. `clients/admin/src/editor/README.md` (Images); `clients/admin/src/editor/feature-image.tsx`; `clients/admin/src/editor/feature-image-caption.tsx`.
- **Inline excerpt** is optionally shown under the title (Labs `editorExcerpt`); otherwise the sidebar owns it. `clients/admin/src/editor/settings/README.md` (Excerpt); `clients/admin/src/settings/advanced/labs/beta-features.tsx`.
- **Writing focus**: chrome fades while typing and returns after 10 px of pointer travel or scroll. `clients/admin/src/editor/writing-focus.ts`.
- **Editor font**: Georgia / Inter / system mono, saved per user in `editor.bodyFont`. `clients/admin/src/editor/README.md` (Editor font).
- **Word count** in the header; on small screens it moves to the bottom bar. `clients/admin/src/editor/README.md` (Save feedback / mobile layout); `clients/admin/src/editor/editor-header-actions.tsx`.

### Cards

Card menu is built from each node’s `kgMenu`; snippets are appended as their own section. `koenig/koenig-lexical/src/utils/buildCardMenu.ts`; `koenig/koenig-lexical/src/plugins/SlashCardMenuPlugin.tsx`.

| Card                                                                      | Slash command                                                                                    | Notes                                                                        |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| Image                                                                     | `/image`                                                                                         | Upload or URL; size/width controls, caption, alt, link                       |
| Unsplash                                                                  | `/unsplash`                                                                                      | Search/URL; hidden when Unsplash is off                                      |
| GIF                                                                       | `/gif`                                                                                           | Hidden without a GIF provider key                                            |
| Gallery                                                                   | `/gallery`                                                                                       | Multi-image layout                                                           |
| Divider                                                                   | `/hr` or `---`                                                                                   |                                                                              |
| Bookmark                                                                  | `/bookmark [url]`                                                                                | Rich link preview from metadata/OEmbed                                       |
| Embed / YouTube / X / Vimeo / CodePen / Spotify / SoundCloud / Transistor | `/embed`, `/youtube`, `/twitter`, `/vimeo`, `/codepen`, `/spotify`, `/soundcloud`, `/transistor` | OEmbed/metadata extraction                                                   |
| Button                                                                    | `/button`                                                                                        | Text, URL, alignment                                                         |
| Callout                                                                   | `/callout`                                                                                       | Emoji + colour palette (white/grey/blue/green/yellow/red/pink/purple/accent) |
| Toggle                                                                    | `/toggle`                                                                                        | Collapsible content                                                          |
| Header                                                                    | `/header`                                                                                        | H2/H3 section header                                                         |
| Video                                                                     | `/video`                                                                                         | Upload/play; thumbnail, loop controls                                        |
| Audio                                                                     | `/audio`                                                                                         | Upload/play                                                                  |
| File                                                                      | `/file`                                                                                          | Downloadable attachment                                                      |
| Product                                                                   | `/product`                                                                                       | Product recommendation card                                                  |
| Signup                                                                    | `/signup`                                                                                        | Member conversion card                                                       |
| Email content                                                             | `/email`                                                                                         | Only visible in email                                                        |
| Email CTA                                                                 | `/email-cta`                                                                                     | Target free/paid segments; button/dividers                                   |
| Public preview                                                            | `/paywall`                                                                                       | Marks the public preview cutoff                                              |
| Call to action                                                            | `/cta`                                                                                           | Post CTA card                                                                |
| HTML                                                                      | `/html`                                                                                          | Raw HTML                                                                     |
| Markdown                                                                  | `/md`                                                                                            | Markdown editor                                                              |

Evidence: `koenig/koenig-lexical/src/nodes/*.tsx` (`kgMenu` entries); `koenig/koenig-lexical/src/components/ui/CardMenu.stories.tsx`; `koenig/kg-default-cards/src/cards/*`.

- **Card settings panel** provides per-card controls; `Cmd/Ctrl+Enter` toggles card edit mode. `koenig/koenig-lexical/src/components/CardSettingsPanel.tsx`; `clients/admin/src/editor/settings/keyboard-shortcuts.ts`.
- **Snippets**: insert from the card menu; Owners/Admins/Editors/Super Editors can save a selection as a snippet, overwrite by name, or delete with confirmation; Authors/Contributors can only insert. `clients/admin/src/editor/README.md` (Snippets); `clients/admin/src/editor/use-post-snippets.tsx`.
- **Link toolbar** searches posts/pages/tags/authors and web links; content indexes are shared with global search. `clients/admin/src/editor/README.md` (Link suggestions); `clients/admin/src/editor/link-suggestions.ts`.
- **Emoji autocomplete** `:emoji_name:`; code block via triple backticks. `clients/admin/src/editor/settings/keyboard-shortcuts.ts`.

### Keyboard shortcuts

Formatting: bold, italic, underline, strike, highlight, link, inline code, list, ordered list, quote, H2/H3. Editing: card edit mode, paste without formatting, indent/unindent, line break, undo/redo. Application: save, preview, publish, toggle settings. Inserting: code block, emoji, all slash commands. `clients/admin/src/editor/settings/keyboard-shortcuts.ts`; `clients/admin/src/editor/use-editor-shortcuts.ts`.

### Settings sidebar

Sections in order: URL, publish date, tags, access, excerpt, authors, template, show title/feature image, featured, post history, code injection, meta data, editor font, keyboard shortcuts, editor help, delete. `clients/admin/src/editor/settings/sections.ts`.

- **URL/slug**: derived from title until manually edited; server-side sanitising/dedup; custom slug sticks for the session; duplicate posts treat slug as derived. `clients/admin/src/editor/engine/README.md` (Slug machine).
- **Tags**: ordered chips; first public tag is primary; drag to reorder; `#` makes internal; tags can share names with different slugs. `clients/admin/src/editor/settings/README.md` (Tags).
- **Access**: visibility + tier chips; empty tier selection is staged but never saved; changing to specific tiers submits both fields. `clients/admin/src/editor/settings/README.md` (Access).
- **Authors**: ordered chips, search by name/slug/email, drag reorder; at least one required. `clients/admin/src/editor/settings/README.md` (Authors).
- **Template**: active theme’s slugless custom templates; a theme may bind a template to one post URL, disabling the select. `clients/admin/src/editor/settings/README.md` (Template).
- **Show title and feature image**: pages only; canvas fades title/image and shows eye-off icon; warns if theme lacks the page-builder helper. `clients/admin/src/editor/settings/README.md`.
- **Featured**: single switch, post/page wording. `clients/admin/src/editor/settings/README.md`.
- **Post history**: versions newest first, author/date, `Latest`/`Published`/`Unpublished` labels, preview, restore (except newest; confirmation; session sign-in on expiry). Publishing a restore updates the site. `clients/admin/src/editor/settings/README.md` (Post history); `clients/admin/src/editor/settings/post-history-modal.tsx`.
- **Code injection**: per-post header/footer HTML editors, labelled by theme helper; empty stored as no value. `clients/admin/src/editor/settings/README.md` (Code injection).
- **Meta data**: meta title/description (recommended 60/145 counters, turn colour past), canonical URL validation (must start `/` or scheme, no whitespace, max 2000), Google-style preview, X and Facebook card tabs with image/title/description and fallback chains. `clients/admin/src/editor/settings/README.md` (Meta data, X and Facebook cards).
- **Delete**: permanent, role-checked by API, closes the session before leaving, refetches the list. `clients/admin/src/editor/settings/README.md` (Delete).

### Saving, conflicts, collaboration

- Autosave debounce **3 s** after body changes; a **60 s** timed autosave during continuous editing; explicit saves/revisions forced by Cmd-S/Update/leave. `clients/admin/src/editor/engine/README.md` (Intents).
- Single-flight queue with one coalescing pending slot; priority publish/schedule/revert > explicit > leave > settings > field > timed > autosave; payload rebuilt at execution. `clients/admin/src/editor/engine/README.md` (Queue semantics).
- Optimistic concurrency via `updated_at` (`UPDATE_COLLISION`); conflict banner offers Reload / Copy content. `clients/admin/src/editor/engine/README.md` (Errors and states); `clients/admin/src/editor/README.md` (Save problems).
- Session expiry during a save opens an in-place sign-in dialog, then resumes; content is never discarded. `clients/admin/src/editor/README.md`; `clients/admin/src/editor/session/README.md`.
- **Local browser revisions**: one copy per post at most every 60 s, 5 kept per post; `/restore` turns a local copy into a new draft. `clients/admin/src/editor/local-revisions.ts`; `clients/admin/src/editor/restore/`.
- **Presence / lease** (Labs `editorPresence`, `editorLease`): avatars of who has the post open, read-only locked tabs at 75% opacity, Take over/Edit here with confirmation, advisory only (server still uses collision checks). `clients/admin/src/editor/README.md` (The lease); `clients/admin/src/shared/presence/README.md`.
- **Leave guard**: dirty draft saves on leave; otherwise confirms; a status command interrupted by re-auth returns `needs-retry` and re-confirms. `clients/admin/src/editor/engine/README.md` (Leave); `clients/admin/src/editor/editor-leave-guard.acceptance.test.tsx`.

### Preview

- Web preview rendered by the site and Email preview rendered as the newsletter; desktop/mobile frames.
- Audience selector: anonymous/free/paid/specific tier; drives both web query and email params.
- Share menu copies the audience-specific preview link and opens it in a new tab; disabled until the post saves.
- Email preview: newsletter picker, sender address, editable subject (falls back to title, 300 chars), test send to one address, email-size warning at 100 kB.
- `clients/admin/src/editor/preview/README.md`; `clients/admin/src/editor/preview/post-preview-modal.tsx`.

### Email size warning

The editor estimates the newsletter HTML size, counts tracked-URL rewrites, and warns at **100 kB** (where inboxes clip behind “View entire message”). It appears beside the word count, in publish options, and above the email preview. `clients/admin/src/editor/README.md` (Email size); `clients/admin/src/editor/email-size.ts`.

---

## 3. Publishing workflow

### Statuses

`draft → scheduled → published` or email-only `draft → scheduled → sent`; `published/sent → draft` via unpublish/revert. `ghost/core/server/models/post.js:43`, `892-931`; `clients/admin/src/editor/engine/README.md` (Commands).

### Publish flow

Three publish types: **Publish and email**, **Publish only**, **Email only**. `clients/admin/src/editor/publish/README.md` (Publish types).

- Default is **Publish and email**, narrowing to **Publish only** when email is unavailable/disabled or the site default is “usually nobody”, and to **Email only** for an already-sent post. `clients/admin/src/editor/publish/README.md`.
- Email availability reasons: page, already emailed, disabled in settings; disabled reasons: no Mailgun/provider, zero members, no newsletter, sending limit, email-verification hold. `clients/admin/src/editor/publish/README.md` (Email availability).
- Recipient filter maps public/members to everyone, paid to paid, tiers to tier segments; “Specific people” offers tiers and labels. `clients/admin/src/editor/publish/README.md` (Recipients).
- Missing recipients is a valid choice: “Email only” cannot continue, “Publish and email” publishes without email. `clients/admin/src/editor/publish/README.md`.
- Newsletter picker appears only with more than one active newsletter; draft newsletter choice is remembered in `localStorage` (cap 100 entries). `clients/admin/src/editor/publish/README.md` (Remembering a draft’s newsletter).
- **Scheduling**: editor floor 5 seconds ahead; toggling scheduling snaps to 10 minutes ahead if earlier; past times reset. `clients/admin/src/editor/publish/README.md` (Scheduling). Server-side configurable minimum (`cannotScheduleAPostBeforeInMinutes`, default `-2`) is enforced in `ghost/core/server/models/post.js:639-655`.
- **TK gate**: unresolved `TK` markers show a “TK reminders” interstitial before publish. `clients/admin/src/editor/publish/publish-flow-modal.tsx:98-110`.
- **Public preview warning** behind `paywallImprovements` when the public preview has no effect. `clients/admin/src/editor/publish/README.md` (Gates); `clients/admin/src/editor/publish/public-preview-warning.ts`.
- Limits: member limit blocks publishing (Admins only), email limit blocks sending, verification hold disables sending. `clients/admin/src/editor/publish/README.md` (Limits); `ghost/core/server/models/post.js:1592-1595`.

### Email sending and failures

- Email submission is asynchronous and batched; the flow does not wait. The hand-off to analytics lasts at least **1.5 s**. `clients/admin/src/editor/publish/README.md` (Sending).
- Status line reads “Published and sending” / “Published and sent” / “Sent”; hovering/focusing reveals audience (“to N members of Newsletter”). `clients/admin/src/editor/README.md`.
- Failed sends are retried from the status line / publish flow: “Retry sending email” or “Send remaining emails” when partially sent. `clients/admin/src/editor/publish/README.md` (Retrying a failed email).
- Sending progress (“Sending emails — 250 of 1,000”) is shown on post analytics. `clients/admin/src/posts/email-sending-status/email-sending-status-line.tsx`.
- Email records expose debug tabs for overview, failures, batches, analytics sync. `clients/admin/src/posts/debug/post-debug.tsx`.

### Update / unpublish

- Update flow describes the post’s state and offers **Unpublish / Unschedule / Revert to draft**; email-only posts offer no revert. `clients/admin/src/editor/publish/README.md` (Update flow); `clients/admin/src/editor/publish/update-flow-modal.tsx`.
- Unpublishing a scheduled post clears the publish time; unpublishing a published post keeps it as history. `clients/admin/src/editor/engine/README.md` (Commands).
- Bulk **Unpublish** / **Unschedule** revert selected posts to private drafts. `clients/admin/src/posts/list/post-bulk-modal-copy.ts`.
- **Duplicate** always creates a draft, regardless of source status. `clients/admin/src/posts/list/hooks/use-post-actions.ts:110-127`.

### Publish side-effects

- Webhooks fire for post/page/tag/member events. `ghost/core/server/services/webhooks/listen.js`.
- IndexNow pings search engines on publish/update of SEO-relevant fields. `ghost/core/server/services/indexnow-ping/indexnow-ping-service.ts`.
- Outgoing webmentions are sent for new/changed links on publish/update; unpublish triggers a mention so receivers can remove it. `ghost/core/server/services/mentions/mention-sending-service.js`.
- After publishing, a share modal offers copy link and X/Threads/Facebook/LinkedIn/Bluesky, plus “Share as gift” for gated posts. `clients/admin/src/shared/analytics/post-share-modal.tsx`; `clients/admin/src/posts/analytics/post-analytics.tsx`.

---

## 4. Admin app surface

### Top-level routes

From `clients/admin/src/routes.tsx`:

| Route                                                                                | Screen                                                                                                                       |
| ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `/`                                                                                  | Role-based landing: Admins → `/analytics`; Contributors → `/posts`; others → `/site`; hosted `?firstStart=true` → onboarding |
| `/analytics`                                                                         | Analytics overview, `/web`, `/growth`, `/newsletters`                                                                        |
| `/posts`                                                                             | Posts list                                                                                                                   |
| `/pages`                                                                             | Pages list                                                                                                                   |
| `/tags`, `/tags/:slug`                                                               | Tag list/detail (create uses sentinel `new`)                                                                                 |
| `/members`                                                                           | Members list + detail routes                                                                                                 |
| `/members-activity`                                                                  | Cross-member activity feed                                                                                                   |
| `/comments`                                                                          | Comment moderation + optional analytics rail                                                                                 |
| `/automations`, `/automations/:id`                                                   | Automation list/editor (full-screen canvas)                                                                                  |
| `/apps`, `/apps/install`, `/apps/details/:id`, `/apps/:id/*`                         | Apps list/install/review/sandboxed app page                                                                                  |
| `/editor/post/*`, `/editor/page/*`                                                   | Post/page editor (full-screen, sidebar hidden)                                                                               |
| `/site`                                                                              | View site in a frame, with Customize panel                                                                                   |
| `/restore`                                                                           | Restore a local draft copy                                                                                                   |
| `/migrate/*`                                                                         | Embedded self-serve migration app                                                                                            |
| `/pro/*`                                                                             | Billing app                                                                                                                  |
| `/settings/*`                                                                        | Settings shell + routed dialogs                                                                                              |
| `/signin`, `/signin/verify`, `/reset/:token`, `/signup/:token`, `/setup`, `/signout` | Auth screens                                                                                                                 |
| `/setup/onboarding`                                                                  | First-run checklist                                                                                                          |
| `/dashboard`                                                                         | Redirects to `/analytics` (dashboard retired)                                                                                |
| `/network`                                                                           | Redirects to `/activitypub`                                                                                                  |
| `activitypub/*`                                                                      | Reader, Notes, Notifications, Explore, Profile, Preferences                                                                  |

### Admin shell

- Sidebar: Analytics; Network (with unread badge when enabled); View site (+ open in new tab); Posts (collapsible saved views + “new post” shortcut); Pages; Tags; Members (collapsible saved views, member count in legacy sidebar); Comments; Automations; Apps. `clients/admin/src/layout/app-sidebar/nav-main.tsx`; `nav-content.tsx`.
- Global search `Cmd/Ctrl+K`: content (posts/pages/tags/staff), settings sections, apps, billing pages, and in-place actions such as switching light/dark. FlexSearch for English, substring fallback for other locales. `clients/admin/src/global-search/*`.
- Global shortcuts: `Cmd/Ctrl+,` opens Settings; `Cmd/Ctrl+S` is intercepted so the browser save dialog never opens. `clients/admin/src/global-shortcuts/global-shortcuts.ts`.
- Alerts: server notices, failed API/upgrade/maintenance messages; dismissable and persist until closed. `clients/admin/src/alerts/README.md`.
- What’s New changelog banner/dialog. `clients/admin/src/whats-new/`.
- In-app Help link marked `data-ghost-help` so a host can open it in a side panel. `clients/admin/src/layout/in-app-support.acceptance.test.tsx`.
- Skip link, screen transitions, responsive/mobile top bar, Admin 7 design/mobile Labs. `clients/admin/src/layout/`.
- Active visitors widget (“N online”, updates every 60 s) in the top bar. `clients/admin/src/analytics/views/stats/layout/stats-header.tsx`.

### Posts / Pages list

- Buckets and filters: Draft/Published/Email only/Scheduled; visibility Public/Members-only/Paid; order Newest/Oldest/Recently updated; author/tag/date filters; saved views with names and colours; search. `clients/admin/src/posts/list/post-filter-fields.ts`; `post-views.ts`; `use-posts-filter-state.ts`.
- Metric columns: Visitors, Opens, Clicks, Sent (fallback), Members; each links to the matching analytics tab. Hover tooltip shows raw counts (not rates) and free/paid member split. `clients/admin/src/posts/list/post-metrics.ts`; `post-metric-tooltips.ts`.
- Row meta: byline, primary tag, date; drafts/scheduled show `updated_at`, published show `published_at`. `clients/admin/src/posts/list/post-row-copy.ts`.
- Right-click menu: copy link, copy preview link, share as gift, unpublish, unschedule, feature/unfeature, add tag, change access (members on), duplicate, delete (Admins). The menu describes the whole selection, and Feature is offered at ≤ half featured. `clients/admin/src/posts/list/post-context-menu-items.ts`.
- Bulk selection: click/shift-click, `Cmd/Ctrl+A` selects the whole filtered set, inverted selection supported; bulk delete sends the NQL filter, not a list of IDs. `clients/admin/src/posts/list/hooks/use-post-selection.ts`; `posts-list-bulk-actions.acceptance.test.tsx`.
- Bulk actions: delete, unpublish, unschedule, feature/unfeature, add tag, change access. `clients/admin/src/posts/list/hooks/use-post-bulk-actions.ts`; `post-bulk-modal-copy.ts`.
- Sticky filters, mobile filter sheet (`F` opens it), scroll restoration. `clients/admin/src/posts/list/mobile-filters.acceptance.test.tsx`; `posts-sticky-filters.ts`.

### Post analytics

- Overview tabs: Overview, Web, Growth, Newsletter.
- Web: Visitors, Pageviews, Bounce rate, Time on page; top sources; top locations (unknown locations combined). `clients/admin/src/posts/analytics/web/components/kpi-metrics.ts`; `web.tsx`.
- Growth: Free members, Paid members, MRR; top sources; links into filtered member lists. `clients/admin/src/posts/analytics/growth/growth.tsx`.
- Newsletter: Sent/Opened/Clicked counts and rates vs average, top links, reader feedback (positive/negative). `clients/admin/src/posts/analytics/newsletter/newsletter.tsx`; `components/feedback.tsx`.
- Gift-link card/modal with visitor count and reset. `clients/admin/src/posts/analytics/modals/gift-link-modal.tsx`.
- Debug screen for email failures/batches/analytics sync. `clients/admin/src/posts/debug/`.
- Site-wide Analytics: Overview, Web, Growth, Newsletters; date ranges; newsletter selector; top posts; active visitors. `clients/admin/src/analytics/routes.tsx`; `views/stats/*`.

### Members

- List: search, filters, saved views (segments), bulk selection, infinite scroll, mobile filter sheet, scroll restoration.
- Filters include name/email/label (any/all/not any), newsletter subscription state, last seen, created, signup post/page, membership tier, member status, billing interval, Stripe status, paid start/next billing, conversion post/page, emails sent/opened, open rate, sent/opened/clicked email, feedback response, offer redemption, multiple active subscriptions, custom fields. `clients/admin/src/members/member-fields.ts`.
- Bulk actions: add label, remove label, unsubscribe (all or selected newsletters), delete, import CSV. `clients/admin/src/members/components/bulk-action-modals/*`.
- CSV import: upload → auto-detect and map columns → process → completion/error CSV; supports labels, tiers (Labs `importMemberTier`), Stripe customer ID, custom-field columns and creating fields from columns. `clients/admin/src/members/components/bulk-action-modals/import-members/import-members-modal.tsx`; `mapping-step.tsx`; `field-picker.tsx`.
- Member detail: profile fields, labels, newsletters, tiers, custom fields, location map, subscriptions (paid/comp/gift), activity feed, creation source. `clients/admin/src/members/detail/*`.
- Member actions: Impersonate (24-hour sign-in URL), Sign out of all devices, Disable/Enable commenting, Delete. `clients/admin/src/members/detail/member-actions-menu.tsx`; `member-impersonate-modal.tsx`.
- Add complimentary subscription: tier + duration (forever/1 week/1 month/6 months/1 year/custom), cancels cancelable Stripe subs first. `clients/admin/src/members/detail/member-add-comp-modal.tsx`.
- Subscription actions: Cancel at period end / Continue, deep links to Stripe customer and subscription; remove comp tier. `member-subscription-actions.tsx`; `member-subscription-comp-actions.tsx`.
- Activity: signup, login, paid subscription, payment, newsletter subscribe/unsubscribe, email sent/delivered/opened/bounced/spam, email change, welcome email, custom field change, feedback, comments, clicks, gifts, donations. Filters by event and staff/member. `clients/admin/src/members/activity/activity-filters.ts`; `activity-event.ts`.

### Comments moderation

- List with filters (post, author, status, date), single-comment deep link (`?id=is:<id>`), thread sidebar showing the post and full thread. `clients/admin/src/comments/comments.tsx`; `comment-thread-sidebar.tsx`.
- Hide/show, pin/unpin (top-level only), view on post, view member, disable/enable commenting for that member. `clients/admin/src/comments/components/comment-menu.tsx`; `comment-thread-list.tsx`.
- Likes/dislikes modal and reports modal with reporter list. `comment-likes-modal.tsx`; `comment-reports-modal.tsx`.
- Optional analytics rail (Labs `commentsAnalytics`): KPIs, top posts, top commenters, date range. `clients/admin/src/comments/analytics/*`.

### Settings screens

Groups from `clients/admin/src/settings/layout/settings-groups.ts`:

| Group               | Sections                                                                                                                                                                               |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **General**         | Title & description; timezone; publication language; staff; meta data; social accounts; analytics                                                                                      |
| **Site**            | Design & branding; theme; navigation; announcement bar                                                                                                                                 |
| **Membership**      | Access (site visibility, signup access, default content visibility, comments); spam filters; tiers; signup portal; gift subscriptions; welcome emails; tips & donations; custom fields |
| **Payments**        | Tiers; Stripe Connect; offers; tips/donations; gift subscriptions                                                                                                                      |
| **Email**           | Enable newsletters; default recipients; newsletters; emails/transactional; welcome emails; Mailgun                                                                                     |
| **Search & social** | Meta data; social accounts; Network; Ghost Explore; recommendations                                                                                                                    |
| **Advanced**        | Integrations; code injection; migration tools; Labs; history; danger zone                                                                                                              |

Notable settings behaviours:

- **Access**: site Public/Private with access code + regenerate; member signup Public/Paid-only/Invite-only/Nobody; default post visibility Public/Members/Paid/Specific tiers; comments All members/Paid only/Nobody. `clients/admin/src/settings/membership/access.tsx`.
- **Design & branding**: description, accent colour, icon, logo, cover image, heading/body font (theme default or custom fonts); live homepage/latest-post preview, desktop/mobile. `clients/admin/src/settings/site/design-and-branding/global-settings.tsx`; `design-modal.tsx`.
- **Theme**: install/upload ZIP, activate, delete, download, preview, validation errors/warnings; official theme marketplace with variant previews; in-admin **code editor** with file tree, create/rename/delete file or folder, save, unsaved guard, “Save as new theme” for default themes, binary-file protection. `clients/admin/src/settings/site/theme/*`; `ghost/core/server/services/themes/validate.js`.
- **Navigation**: primary/secondary menus, drag reorder, URL validation, icons and member visibility (Labs `navigationIcons`), icon upload. `clients/admin/src/settings/site/navigation-modal.tsx`.
- **Announcement bar**: HTML content, background colour, visibility Visitors/Free/Paid, desktop/mobile preview of homepage/latest post. `clients/admin/src/settings/site/announcement-bar-modal.tsx`.
- **Newsletters**: create (name, description, opt-in existing subscribers), reorder, archive; per-newsletter sender identity, audience visibility, subscribe-on-signup, design, footer, badge, comment CTA, subscription details, latest posts, share button; preview; test send. `clients/admin/src/settings/email/newsletters/*`.
- **Default recipients**: whoever has post access / all members / paid only / specific people (tiers+labels) / usually nobody. `clients/admin/src/settings/email/default-recipients.tsx`.
- **Welcome emails**: free and paid flows, Lexical body, sender, subject, test send, design customisation. `clients/admin/src/settings/membership/member-emails/*`.
- **Tiers**: free tier plus paid/archived tabs, name/description/currency/monthly/yearly/trial/welcome URL, sortable benefits. `clients/admin/src/settings/membership/tiers/*`.
- **Offers**: signup and retention offers; name, display title/description, tier/cadence, percent/fixed/trial, duration, redemption count, archived filter, success screen with copy + social share. `clients/admin/src/settings/growth/offers/*`.
- **Recommendations**: “Your recommendations” and “Recommending you”; add by URL with metadata scrape, one-click subscribe for Ghost sites, clicks/subscribers stats, edit/delete, copy recommendations page URL, recommend back. `clients/admin/src/settings/growth/recommendations/*`.
- **Ghost Explore**: toggle, share growth data to rank higher, preview card, member count. Disabled for private sites, subdirectories, localhost/IP, or host limit. `clients/admin/src/settings/growth/explore.tsx`; `network.tsx`.
- **Signup forms**: embeddable form layout (all-in-one/minimal), background colour, labels, generated embed script with copy, live preview. `clients/admin/src/settings/growth/embed-signup/*`.
- **Tips & donations**: currency, suggested amount (max 10,000), donate page link, preview. `clients/admin/src/settings/growth/tips-and-donations.tsx`.
- **Integrations**: Zapier, Slack, Unsplash, FirstPromoter, Pintura, Transistor.fm, Content API, plus custom integrations with API keys and webhooks. `clients/admin/src/settings/advanced/integrations.tsx`.
- **Custom integration**: name, icon, description, Content API key, Admin API key with regenerate, webhook table (name, event, target URL, secret, last triggered). `custom-integration-modal.tsx`; `webhook-modal.tsx`; `webhooks-table.tsx`.
- **Code injection**: site-wide header/footer HTML. `clients/admin/src/settings/advanced/code-injection.tsx`.
- **Labs**: Beta features and Private features tabs; toggles listed in §7. `clients/admin/src/settings/advanced/labs/*`.
- **History**: audit log with filters by event (added/edited/deleted), resource, staff member; avatars, context links, infinite scroll. `clients/admin/src/settings/advanced/history-modal.tsx`.
- **Danger zone**: delete all content, reset all authentication (rotates API keys and locks users), reset all gift links. `clients/admin/src/settings/advanced/danger-zone.tsx`.
- **Spam filters**: blocked email domains for member signups. `clients/admin/src/settings/advanced/spam-filters.tsx`.
- **Staff**: invite by email + role; owner card; staff list; profile, social links, email notification tabs; change password; suspend/unsuspend; delete (posts reassigned to Owner); transfer ownership; email 2FA requirement (Admins). `clients/admin/src/settings/general/users.tsx`; `user-detail-modal.tsx`; `users/change-password-form.tsx`; `staff-security.acceptance.test.tsx`.

### Apps

- Apps list with installed apps, pins, uninstall; install link `#/apps/install?manifest=<url>`; review screen with scopes and manifest changes; app details with approved/pending changes; app page in a sandboxed iframe with a bridge. `clients/admin/src/apps/*`; `contracts/app-contracts/CONTEXT.md`.
- Apps are Beta/private (`apps` Labs flag), can be suspended when a manifest changes without approval. `clients/admin/src/settings/advanced/labs/private-features.tsx`; `ghost/core/server/services/app-installations/CONTEXT.md`.

### Network / ActivityPub

- Reader (inbox), Notes feed, Notifications, Explore by topic, Profile with likes/following/followers, Preferences: moderation, Bluesky sharing, handle/domain, account migration, onboarding. `clients/activitypub/src/routes.tsx`.
- Network distributes posts to Bluesky, Threads, Mastodon, Flipboard, WordPress and more; toggle in Settings. `clients/admin/src/settings/growth/network.tsx`.

### Billing / dunning

- `/pro/*` embedded billing app; force-upgrade guard sends most routes to billing; Settings and sign-out remain reachable. `clients/admin/src/billing/force-upgrade-guard.tsx`; `billing-frame.tsx`.
- Dunning banner and full-viewport lock overlay with “days left” and Pay now; dismissible for the session; owner contact. `clients/admin/src/dunning/dunning-banner.tsx`; `dunning-overlay.tsx`.

### Onboarding

- Checklist: Customize design, Explore editor, Build audience, Share publication; completion/dismiss; share dialog with site title/description/cover. `clients/admin/src/onboarding/constants.ts`; `onboarding-route.tsx`.

---

## 5. Public site features

### Themes and routing

- Handlebars themes, default Casper and Source. `ghost/content/themes/`; `docs/codebase/theme-compatibility.md`.
- Theme template hierarchy: collections `[:collection, index]` with optional front-page `home`; tags/authors `tag-<slug>`/`author-<slug>`; entries `post-<slug>`, `page-<slug>`, `custom_template`, then `post`/`page`; errors `error-<code>`, `error-4xx/5xx`, `error`. `ghost/core/frontend/services/rendering/templates.js`.
- `routes.yaml`: collections with permalinks (`/{slug}/`, `/{primary_tag}/{slug}/`), channels, static routes with templates/content type, taxonomies tag/author, custom data blocks (`read`/`browse`). `ghost/core/server/services/route-settings/default-routes.yaml`; `route-settings-parser.ts`; `ghost/core/frontend/services/routing/collection-router.js`; `static-routes-router.js`.
- Admin routes/redirects YAML editor: edit, upload, download. `clients/admin/src/settings/advanced/labs/beta-features.tsx`; `yaml-file-editor-modal.tsx`.
- Custom redirects support 301/302 lists; email click redirects at `/r/{hash}`. `ghost/core/server/services/custom-redirects/redirect-config-parser.ts`; `ghost/core/server/services/link-redirection/README.md`.
- Theme custom settings defined by the theme; Design panel renders them. `ghost/core/server/services/custom-theme-settings/README.md`; `clients/admin/src/settings/site/design-and-branding/theme-settings.tsx`.
- Theme translation (Labs `themeTranslation`) and Ghost UI translation. `clients/admin/src/settings/advanced/labs/private-features.tsx`; `docs/practices/internationalization.md`.

### Helpers

Available Handlebars helpers include `get`, `content`, `excerpt`, `img_url`, `asset`, `date`, `reading_time`, `tags`, `authors`, `tiers`, `price`, `total_members`, `total_paid_members`, `comments`, `comment_count`, `navigation`, `pagination`, `prev_post`, `recommendations`, `collection`, `search`, `ghost_head`, `ghost_foot`, `match`, `has`, `is`, `t`. `ghost/core/frontend/helpers/`.

- `{{#get}}` supports posts/pages/tags/authors with filter/limit/order/include; timeout-protected. `ghost/core/frontend/helpers/collection.js`.
- `{{content}}` shows a paywall CTA when `access` is false, and supports word/character truncation. `ghost/core/frontend/helpers/content.js`; `tpl/content-cta.hbs`.
- `{{img_url}}` supports `size`, `format`, `absolute`, Unsplash crop params. `ghost/core/frontend/helpers/img_url.js`.
- `{{recommendations}}` renders the recommendations partial, overridable by `partials/recommendations.hbs`. `ghost/core/frontend/helpers/recommendations.js`; `tpl/recommendations.hbs`.
- `{{search}}` outputs the Sodo search trigger button. `ghost/core/frontend/helpers/search.js`.
- `{{comments}}` / `{{comment_count}}` embed/comment counts. `ghost/core/frontend/helpers/comments.js`; `comment_count.js`.
- `{{tiers}}`, `{{price}}`, `{{total_members}}`, `{{total_paid_members}}` for membership pages. `ghost/core/frontend/helpers/*`.

### Metadata and discovery

- `{{ghost_head}}` outputs: meta description, favicon, canonical, `.md` alternate link, robots (`noindex,nofollow` in preview, `max-image-preview:large` otherwise), prev/next, Open Graph/Twitter tags, JSON-LD schema, generator, RSS link, accent colour CSS, code injection, Portal, comments, search, announcement bar, admin toolbar, Tinybird tracker, webmention discovery. `ghost/core/frontend/helpers/ghost_head.js`.
- Structured data: OG/Twitter + Schema.org `Article`/`WebSite`/`Person`/`Organization` with sameAs social links. `ghost/core/frontend/meta/structured-data.js`; `schema.js`.
- Sitemap: `/sitemap.xml` index and `/sitemap-posts.xml`, `-pages`, `-tags`, `-authors`, 50,000 URLs per page, XSL stylesheet. `ghost/core/frontend/services/sitemap/*`; `ghost/core/frontend/public/sitemap.xsl`.
- RSS: full content, media namespace, categories, author, feature image, card cleanup for readers. `ghost/core/frontend/services/rss/generate-feed.js`.
- `robots.txt` disallows `/ghost/`, `/email/`, `/r/`, comment counts, webmentions, analytics API. `ghost/core/frontend/public/robots.txt`.
- LLM discovery: `/llms.txt`, `/llms-full.txt`, `.well-known/llms.txt`, and `.md` variant of every post/page (gated posts get a free preview). `ghost/core/frontend/services/llms/handler.js`; `service.js`; `collection-router.js:96-101`; `static-pages-router.js:51-54`.
- IndexNow: generated key served at `/{key}.txt`, pings search engines on publish/SEO edits. `ghost/core/server/services/indexnow-ping/*`; `ghost/core/frontend/web/middleware/serve-indexnow-key.js`.
- Webmentions: discovery link, outgoing mentions on publish/update, receive endpoint at `/webmentions/receive/`. `ghost/core/frontend/helpers/ghost_head.js`; `ghost/core/server/services/mentions/*`.
- OEmbed/metadata extraction for bookmarks/embeds, including Twitter/X and NFT providers. `ghost/core/server/services/oembed/*`.

### Membership UI

- **Portal**: signup, signin, magic link, account home/plan/profile/email, newsletter selection, offer page, feedback, email suppressed + FAQ, email receiving FAQ, support page/success/error, recommendations, gift purchase/redemption/success, share modal. `clients/portal/src/pages.js`.
- Portal supports default trigger button, custom `data-portal="..."` triggers, `data-portal="share"`, `#/portal/...`, auto preview metadata from canonical/OG tags. `clients/portal/README.md`.
- Checkout supports trials, offers, gift promotions, Stripe additional payment methods (Labs), and per-tier collection of name/phone/shipping address/custom fields. `clients/admin/src/settings/membership/checkout/*`.
- Gift purchase: 1/3/6/12-month durations, tier, buyer/recipient details, personal message, immediate or scheduled delivery (up to one year ahead), redemption link. `clients/portal/src/components/pages/gift-page.tsx`; `gift-redemption-page.jsx`.
- Gift links: `?gift=<token>` on a gated post; single-post action for Admins/Editors. `clients/admin/src/shared/gift-link.ts`; `clients/admin/src/posts/analytics/utils/gift-link.ts`.
- Content gating CTA for paid/members/tiers, with Portal signup/upgrade links. `ghost/core/frontend/helpers/tpl/content-cta.hbs`.
- Private site access code, with `input_password` helper. `ghost/core/frontend/apps/private-blogging/*`.
- Signup form embed: all-in-one or minimal layout, background colour, labels, copyable script. `clients/signup-form/`; `clients/admin/src/settings/growth/embed-signup/`.
- Announcement bar: HTML, background colour, visibility segments, dismiss per session, re-shows when content changes. `clients/announcement-bar/src/components/announcement-bar.tsx`.
- Admin toolbar on the public site: contextual Edit/Analytics/Comments for posts, Edit for tags, homepage shortcuts for Analytics/Network/Posts/Members/Settings; hidden with `?admin_toolbar=0` or `?admin=0`. `clients/admin-toolbar/src/actions.ts`; `clients/admin-toolbar/src/index.ts`.
- Gift toast on the public site. `ghost/core/frontend/helpers/tpl/gift-toast.hbs`.

### Search and comments

- **Sodo Search**: injected into themes; `Cmd/Ctrl+K` (Ctrl+K excluded on macOS), `[data-ghost-search]` triggers, `#/search`; lazy index load on hover/focus; groups Posts/Tags/Authors; 10 results then “load more”; CJK code-point tokenisation and RTL reverse tokenisation. `clients/sodo-search/src/app.tsx`; `search-index.ts`; `components/popup-modal.tsx`.
- Admin search index endpoints load up to 10,000 posts/authors/tags. `ghost/core/server/api/endpoints/search-index-public.js`; `search-index.js`.
- **Comments UI**: embedded on posts; member-only CTAs; paid-only gate; threaded replies, edit own comment, delete, like/dislike, report, pin (moderators), sort Best/Newest/Oldest, “Load more (N)”, edited marker, comment permalinks `#ghost-comments-<id>`. `clients/comments-ui/src/`; `clients/comments-ui/src/components/content/*`.
- Comment sign-in returns the reader to the comment after magic-link sign-in. `clients/comments-ui/src/components/content/cta-box.tsx`.
- Site-wide comment setting All members / Paid only / Nobody. `clients/admin/src/settings/membership/access.tsx`.

---

## 6. Platform / business features

### Memberships and payments

- Free, paid, complimentary and gift member statuses; Stripe Connect; monthly/yearly prices; trials; comps with expiry; cancel-at-period-end and resume; Stripe deep links; impersonation; sign-out-all-devices. `ghost/core/server/data/schema/schema.ts:934-981`; `clients/admin/src/members/detail/*`.
- Checkout collects per-tier fields: name, phone, shipping address, custom fields; requirements can apply to all paid tiers or selected tiers. `clients/admin/src/settings/membership/checkout/*`; `ghost/core/server/data/schema/schema.ts:1084-1122`.
- Additional payment methods (CashApp, iDEAL, Bancontact, etc.) behind Labs. `clients/admin/src/settings/advanced/labs/beta-features.tsx`.
- Stripe Automatic Tax behind private Labs flag. `clients/admin/src/settings/advanced/labs/private-features.tsx`.
- Offers: signup discounts and retention offers (cancel-flow discounts/free months). `clients/admin/src/settings/growth/offers/edit-retention-offer-modal.tsx`; `ghost/core/server/data/schema/schema.ts:1017-1056`.
- Tips/donations: one-time payments via Portal support page. `clients/admin/src/settings/growth/tips-and-donations.tsx`; `clients/portal/src/components/pages/support-page.jsx`.
- Gift subscriptions: prepaid fixed duration, scheduled delivery, reminders, redemption, continuation into paid. `ghost/core/server/services/gifts/CONTEXT.md`.
- Gift links: shareable access to one protected post/page without membership. `ghost/core/server/services/gift-links/CONTEXT.md`.
- Machine payments (Labs): AI agents can pay per request for paid `.md` content via Stripe MPP/x402; requires `llms_enabled`, `machine_payments_enabled`, Stripe. `ghost/core/server/services/machine-payments/README.md`; `ghost/core/shared/machine-payments.ts`.

### Email newsletters

- Multiple newsletters, each with own identity/audience/design; archive old newsletters. `ghost/core/server/data/schema/schema.ts:19-133`; `clients/admin/src/settings/email/newsletters/*`.
- Sending pipeline: recipient preparation, frozen audience after `prepared_at`, batches, concurrency, domain warming, retry/requeue, failure statuses, boot recovery. `ghost/core/server/services/email-service/README.md`; `batch-sending-service.js`; `ghost/core/server/services/email-service/CONTEXT.md`.
- Email analytics: Mailgun events for delivered/opened/failed/complaint; local click events via redirects; per-email and per-post stats. `docs/codebase/post-analytics.md`; `ghost/core/server/services/email-analytics/*`.
- Click tracking rewrites links to `/r/{hash}?m={memberUuid}` and records `members_click_events`; can be disabled. `docs/codebase/post-analytics.md`; `ghost/core/server/services/link-tracking/*`.
- Open tracking and click tracking can be toggled independently. `clients/admin/src/settings/membership/analytics.tsx`.
- Feedback: positive/negative buttons in newsletters, shown in post analytics and member activity. `ghost/core/server/data/schema/schema.ts:2239-2258`; `clients/admin/src/posts/analytics/newsletter/components/feedback.tsx`.
- Suppression list for spam complaints/bounces; spam-complaint events. `ghost/core/server/data/schema/schema.ts:2259-2298`.
- Unsubscribe flow and email-suppressed pages in Portal. `clients/portal/src/pages.js`; `ghost/core/frontend/services/routing/unsubscribe-router.js`.
- Welcome emails: separate free/paid automated flows. `clients/admin/src/settings/membership/member-emails/*`.
- Transactional email design settings (background, header, footer, buttons, links, fonts, image corners, badge, sender). `ghost/core/server/data/schema/schema.ts:2424-2508`; `clients/admin/src/settings/email-design/*`.
- Mailgun setup screen when no provider configured. `clients/admin/src/settings/email/mailgun.tsx`.

### Analytics and growth

- Web analytics is first-party, cookie-free, powered by Tinybird; requires configuration and is plan-limited. `clients/admin/src/settings/membership/analytics.tsx`; `docs/codebase/post-analytics.md`.
- KPIs: visitors, pageviews, bounce rate, time on page, visit duration; active visitors in last 5 minutes; top sources; top locations. `clients/admin/src/analytics/views/stats/*`; `clients/admin/src/posts/analytics/web/components/*`.
- Growth: free/paid members, MRR, top sources, top content by free/paid/MRR. `clients/admin/src/analytics/views/stats/growth.tsx`.
- Newsletter analytics: sent, opened, clicked, average open/click rates, total subscribers, top newsletters, top links. `clients/admin/src/analytics/views/stats/newsletters/*`.
- Member attribution: page/referrer/UTM source, last-post algorithm, integration attribution, manual creation, newsletter `?ref=` tagging. `ghost/core/server/services/member-attribution/README.md`.
- Outbound link tagging (`?ref=`) can be toggled. `clients/admin/src/settings/membership/analytics.tsx`.
- Ghost Explore directory opt-in and growth-data ranking. `clients/admin/src/settings/growth/explore.tsx`.
- Recommendations network: outgoing/incoming, one-click subscribe, clicks/subscribers. `clients/admin/src/settings/growth/recommendations/*`.

### Integrations and APIs

- **Content API**: read-only published content with key; content API URL shown in Admin. `clients/admin/src/settings/advanced/integrations/content-api-modal.tsx`; `ghost/core/server/api/endpoints/posts-public.js`.
- **Admin API**: full read/write resources, staff/integration keys, filters/includes/formats/pagination. `ghost/core/server/api/endpoints/*`; `docs/practices/api-design.md`.
- **Zapier**: prebuilt integration, Admin API key, regenerate/reconnect flow, template list. `clients/admin/src/settings/advanced/integrations/zapier-modal.tsx`.
- **Slack**: webhook URL + username, test message. `clients/admin/src/settings/advanced/integrations/slack-modal.tsx`; `ghost/core/server/services/slack-ping/*`.
- **Unsplash**: image search inside editor/design. `clients/admin/src/settings/advanced/integrations/unsplash-modal.tsx`.
- **FirstPromoter**: member referral program. `clients/admin/src/settings/advanced/integrations/first-promoter-modal.tsx`.
- **Pintura**: advanced image editing. `clients/admin/src/settings/advanced/integrations/pintura-modal.tsx`.
- **Transistor.fm**: private podcast section on the Portal account page, with heading/description/button/URL template using `{memberUuid}`. `clients/admin/src/settings/membership/portal/transistor-settings.tsx`.
- **Custom integrations + webhooks**: per-integration Content/Admin keys, regenerate, webhooks with event, target URL, secret; last-triggered status. `clients/admin/src/settings/advanced/integrations/custom-integration-modal.tsx`; `webhook-modal.tsx`.
- Webhook events: `site.changed`; post/page added/deleted/edited/published/published.edited/unpublished/scheduled/unscheduled/rescheduled; tag added/edited/deleted; member added/edited/deleted; post/page tag attached/detached. `ghost/core/server/services/webhooks/listen.js`; `clients/admin/src/settings/advanced/integrations/webhook-event-options.tsx`.
- Webhook delivery: JSON POST, 2-second timeout, HMAC-SHA256 `X-Ghost-Signature` when a secret is set, 410 response deletes the webhook, last status/error recorded. `ghost/core/server/services/webhooks/webhook-trigger.js`.
- **Automations** (Beta): canvas editor, triggers, waits, email actions, stop conditions, run history, per-email sent/opened/clicked analytics, performance date filter, active/inactive/archived. `clients/admin/src/automations/*`; `ghost/core/server/data/schema/schema.ts:2509-2750`.
- **Apps** (Beta): install via signed manifest URL, scope review, approval of manifest changes, suspension, uninstall, sandboxed app page/bridge. `clients/admin/src/apps/*`; `contracts/app-contracts/CONTEXT.md`.
- **Network/ActivityPub**: distribute to social web, reader/notes/notifications/explore/profile. `clients/activitypub/src/routes.tsx`.

---

## 7. Operational features

### Import

- **Universal import**: JSON, ZIP, and CSV (Labs `csvContentImporter`) with CSV column mapping. `clients/admin/src/settings/advanced/migration-tools/universal-import-modal.tsx`; `content-import/mapping-step.tsx`.
- **Platform migrations**: Substack, beehiiv, WordPress, Squarespace, Medium, Mailchimp via embedded `migrate.ghost.org` app, which receives API URL/key, Stripe state, Ghost version, owner email. `clients/admin/src/settings/advanced/migration-tools/migration-tools-import.tsx`; `clients/admin/src/migrate/migrate.tsx`.
- **Revue** JSON importer exists server-side. `ghost/core/server/data/importer/importers/importer-revue.js`.
- **Member CSV import**: mapping, labels, tiers, Stripe customer ID, custom fields, error CSV. `clients/admin/src/members/components/bulk-action-modals/import-members/*`.
- Import runs as a background job and emails completion (CSV imports currently don’t promise email). `clients/admin/src/settings/advanced/migration-tools/universal-import-modal.tsx`; `docs/codebase/jobs.md`.

### Export

- **Export all** with selectable components: Content & settings (JSON), Members (CSV), Post analytics (CSV), Themes, Redirects & routes, Media (async, emailed download link). `clients/admin/src/settings/advanced/migration-tools/export-all-modal.tsx`.
- **Post analytics CSV** (`posts.analytics.csv`, limit 1000). `migration-tools-export.tsx`.
- Full-site archive builder includes media/themes/routes and partial-failure handling. `ghost/core/server/data/exporter/README.md`; `site-exporter.ts`; `ghost/core/server/services/export-requests/*`.

### Audit / history

- `actions` table records CRUD actions per resource with actor/context; History modal filters by event/resource/staff and links to resources. `ghost/core/server/data/schema/schema.ts:1937-1950`; `clients/admin/src/settings/advanced/history-modal.tsx`.
- Post history separately keeps up to 25 revisions with author/date and restore. `ghost/core/server/models/post.js:40-42`; `clients/admin/src/editor/settings/post-history-modal.tsx`.

### Jobs and background work

- In-process jobs service with queues/concurrency; examples: newsletter sends (`email` queue, concurrency 2), content imports, email analytics per pipeline, gift reminders, webmentions (`webmentions` queue), media inliner. `docs/codebase/jobs.md`; `ghost/core/server/services/jobs-service/*`.
- Job rows expose queued/started/finished/failed and metadata; outbox supports durable delivery/retries. `ghost/core/server/data/schema/schema.ts:2222-2238`, `2406-2423`.

### Labs / feature flags

- Public beta toggles: Automations, Enhanced Editor role (`superEditors`), inline post excerpt, additional payment methods, navigation icons & visibility. `clients/admin/src/settings/advanced/labs/beta-features.tsx`.
- Private toggles include: Automations lead magnets (`label_added`), Stripe Automatic Tax, import member tier, CSV content importer, Admin 7 Design/Mobile/Customize, email unique ID, theme translation, picture element, get-helper deduplication, paywall improvements, machine payments, Apps, editor presence polling/indicators, editor lease, comments analytics, OAuth bridge, member segments, grouped settings navigation. `clients/admin/src/settings/advanced/labs/private-features.tsx`.
- Flags are stored in the `labs` setting; private/public beta lists gate acceptance. `docs/practices/feature-flags.md`; `ghost/core/shared/labs.js`.

### Updates, billing and dunning

- Host-managed one-click updates with version availability, manual-update instructions, backup requirement, job polling, retry-after handling, diagnostics. `clients/admin/src/settings/general/ghost-updates/ghost-updates.tsx`; `ghost/core/server/services/upgrades/README.md`.
- Hosted billing app and dunning overlay/banner; force-upgrade guard. `clients/admin/src/billing/*`; `clients/admin/src/dunning/*`.

### Destructive operations

- Delete all content; reset all authentication (rotates API keys, locks staff); reset all gift links. `clients/admin/src/settings/advanced/danger-zone.tsx`.
- Theme validation via GScan; fatal errors block activation, warnings shown in development. `ghost/core/server/services/themes/validate.js`; `docs/codebase/theme-compatibility.md`.
- Theme upload limits: 1 GiB compressed, 512 MiB per entry, 4 GiB total uncompressed; specific error messages for compressed/entry/total limits. `ghost/core/shared/config/defaults.json:321-326`; `clients/admin/src/settings/site/theme/theme-code-editor-modal.tsx:195-275`.

---

## 8. Small details worth stealing

1. **Title/excerpt limits are enforced before sending**, with the message beside the field; the editor will not save or publish over the limit. `clients/admin/src/editor/README.md` (Title and excerpt limits); `clients/admin/src/editor/settings/README.md`.
2. **Meta counters are recommendations, not limits**: 60/145 characters, and they change colour when exceeded. `clients/admin/src/editor/settings/README.md` (Meta data).
3. **Email size warning at 100 kB**, exactly where inboxes clip, shown in three places. `clients/admin/src/editor/README.md` (Email size).
4. **Publish hand-off waits at least 1.5 seconds** before routing to analytics, so the destination doesn’t flash. `clients/admin/src/editor/publish/README.md` (Sending).
5. **Scheduled audience is revealed on hover/focus** of the status line and posts list, and always read by screen readers. `clients/admin/src/editor/README.md`.
6. **Recipient counts never show 0 on failure**; failed counts fall back to descriptive copy. `clients/admin/src/editor/publish/README.md` (Counting the audience).
7. **Draft newsletter choice is remembered in `localStorage`**, capped at 100 entries, and forgotten on send. `clients/admin/src/editor/publish/README.md` (Remembering a draft’s newsletter).
8. **Settings panel open state is remembered per browser**, but not below `lg` where it would cover the post. `clients/admin/src/editor/settings/README.md` (Open and closed).
9. **Escape closes one layer at a time** in settings: select → uploader → Unsplash → pane; the code editor frees Tab first. `clients/admin/src/editor/settings/README.md` (Escape).
10. **Date/time fields accept multiple input formats** (`20:00`, `2000`, `20`) and refuse invalid values in place without saving. `clients/admin/src/editor/README.md` (Dates and times).
11. **Calendar opens with focus on the chosen day**, arrow keys move, Enter picks, focus returns to the button. `clients/admin/src/editor/README.md` (Dates and times).
12. **Duplicate posts always become drafts**, and their slug is treated as derived so the first rename regenerates it. `clients/admin/src/posts/list/hooks/use-post-actions.ts:110-127`; `clients/admin/src/editor/engine/README.md` (Custom detection at load).
13. **Bulk delete sends the NQL filter, not IDs**, so Cmd+A on thousands of posts is one request. `clients/admin/src/posts/list/posts-list-bulk-actions.acceptance.test.tsx:46-67`.
14. **Context menu describes the whole selection**, and Feature is offered at exactly half featured. `clients/admin/src/posts/list/post-context-menu-items.ts`.
15. **Metric hover shows raw counts while the column shows rates** (“78%” above “Opens 572”). `clients/admin/src/posts/list/post-metric-tooltips.ts`.
16. **Drafts/scheduled posts show “last updated”, published posts show publish date**. `clients/admin/src/posts/list/post-row-copy.ts`.
17. **Search index loads on hover/focus before the click**, not on page load. `clients/sodo-search/src/app.tsx`.
18. **Search handles CJK by code point and RTL by reverse tokenisation**. `clients/sodo-search/src/search-index.ts`.
19. **Comments “Best” sort uses net score**, not just likes. `clients/comments-ui/src/components/content/forms/sorting-form.tsx`.
20. **Comment sign-in returns you to the comment** after magic-link auth. `clients/comments-ui/src/components/content/cta-box.tsx`.
21. **Pinned comment badge is itself the unpin button** on hover, with a static badge where unpin isn’t allowed. `clients/admin/src/comments/components/comment-header.tsx`.
22. **Comment menu can disable commenting for that member**, with an option to hide their existing comments. `clients/admin/src/comments/components/comment-menu.tsx`; `disable-commenting-dialog.tsx`.
23. **Member impersonation links expire after 24 hours** and the cache is cleared on every modal open. `clients/admin/src/members/detail/member-impersonate-modal.tsx`.
24. **Gift link modal creates the link on open** and shows how many visitors used it. `clients/admin/src/posts/analytics/modals/gift-link-modal.tsx`.
25. **Announcement bar re-appears when its content changes**, even if dismissed, because dismissal is session-scoped. `clients/announcement-bar/src/components/announcement-bar.tsx`.
26. **Admin toolbar lives in a shadow DOM** and disappears with `?admin_toolbar=0`. `clients/admin-toolbar/src/index.ts`.
27. **Global search falls back to substring matching for non-English locales** because FlexSearch’s tokenizer is English-oriented. `clients/admin/src/global-search/search-providers.ts`.
28. **A failed copy-to-clipboard is surfaced as a toast**, because browsers silently reject when the document isn’t focused. `clients/admin/src/posts/list/hooks/use-post-actions.ts:93-97`.
29. **Local draft copies are written at most once a minute and only five are kept per post**. `clients/admin/src/editor/local-revisions.ts`.
30. **The editor’s chrome hides while typing and returns after 10 px of pointer travel**, so a scroll under a still pointer doesn’t reveal it. `clients/admin/src/editor/writing-focus.ts`.
31. **Resend-code cooldown is 15 seconds**, and a six-digit code submits automatically when pasted. `clients/admin/src/auth/README.md`.
32. **Ghost Explore disables itself on private sites, subdirectories, localhost and IP hosts**, with different explanations. `clients/admin/src/settings/growth/network.tsx`.
33. **Webhook 410 auto-deletes the webhook**; other failures record last status/error. `ghost/core/server/services/webhooks/webhook-trigger.js`.
34. **Gift email failure sends the buyer a best-effort notification with the redemption link** so they can share it manually. `ghost/core/server/services/gifts/README.md`.

---

## 9. Explicitly not a feature

| Not present                                 | Evidence / boundary                                                                                                                                                                                                                                      |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **AMP**                                     | Removed in Ghost 6; `/amp` URLs are redirected. `ghost/core/server/web/shared/middleware/pretty-urls.js:6-13`; `redirect-amp-urls.js`.                                                                                                                   |
| **Media library**                           | No Admin route or screen for browsing uploaded media; uploads happen inline in cards/fields. `clients/admin/src/routes.tsx`; media endpoints are upload-only (`ghost/core/server/api/endpoints/media.js`).                                               |
| **Drag-and-drop visual theme/page builder** | Themes are Handlebars files edited in a code editor; there is no block canvas for the public site. `clients/admin/src/settings/site/theme/theme-code-editor-modal.tsx`; `ghost/core/frontend/services/rendering/templates.js`.                           |
| **Multi-site / multi-tenant**               | One Ghost instance serves one site; `site.ts`/config hold one canonical URL. `ghost/core/server/data/schema/schema.ts` has no site/tenant table; `ghost/core/server/api/endpoints/site.js`.                                                              |
| **Per-post content translations**           | `posts.locale` is explicitly “unused at the moment and reserved for future features”. `ghost/core/server/data/schema/schema.ts:171-172`; `users.locale` is likewise unused (`333-334`).                                                                  |
| **Emailing to a member segment**            | Explicitly rejected: “Emails cannot be sent to a segment yet.” `ghost/core/server/models/post.js:26-27`.                                                                                                                                                 |
| **Post visibility by segment**              | Explicitly rejected: “Visibility cannot name a segment.” `ghost/core/server/models/post.js:26`, `607-613`.                                                                                                                                               |
| **Recurring gift subscriptions**            | Gifts are prepaid, fixed-duration, non-renewing. `ghost/core/server/services/gifts/CONTEXT.md`; `ghost/core/server/data/schema/schema.ts:2923-2934`.                                                                                                     |
| **Native A/B testing**                      | No split-test fields/UI for posts or newsletters; send flow has one audience and one email. `clients/admin/src/editor/publish/README.md`; `ghost/core/server/data/schema/schema.ts:1951-1998`.                                                           |
| **Built-in social scheduling**              | Network/ActivityPub distributes automatically; there is no per-network scheduled post composer. `clients/admin/src/settings/growth/network.tsx`; `clients/activitypub/src/routes.tsx`.                                                                   |
| **Server-side plugin API**                  | “Apps” are sandboxed remote pages with signed manifests and scoped Admin API access; they are not server-side plugins. `contracts/app-contracts/CONTEXT.md`; `ghost/core/server/services/app-installations/CONTEXT.md`.                                  |
| **Built-in SEO keyword research**           | SEO tools are metadata previews, structured data, sitemaps and IndexNow; no keyword planner. `clients/admin/src/editor/settings/README.md`; `ghost/core/frontend/meta/*`; `ghost/core/server/services/indexnow-ping/*`.                                  |
| **Self-contained web analytics**            | Web analytics requires Tinybird configuration and is plan-limited; without it the setting is disabled. `clients/admin/src/settings/membership/analytics.tsx`.                                                                                            |
| **Revisions diff view**                     | Post history previews and restores versions; it does not show a line-by-line diff. `clients/admin/src/editor/settings/README.md` (Post history); `post-history-modal.tsx`.                                                                               |
| **Email template drag-and-drop builder**    | Email design is a set of global/newsletter style fields, not a block builder. `ghost/core/server/data/schema/schema.ts:2424-2508`; `clients/admin/src/settings/email-design/design-fields/*`.                                                            |
| **RSS for pages**                           | RSS feeds carry posts only; pages are explicitly excluded. `ghost/core/frontend/services/rss/generate-feed.js:22-27`.                                                                                                                                    |
| **A “dashboard” screen**                    | `/dashboard` redirects to `/analytics`; the old dashboard is retired. `clients/admin/src/routes.tsx` (`dashboard` redirect).                                                                                                                             |
| **Member-to-member DMs / forum**            | Comments are post-scoped, threaded replies; no private messaging model. `ghost/core/server/data/schema/schema.ts:2124-2178`.                                                                                                                             |
| **Native member login-as-member**           | “Impersonate” mints a 24-hour sign-in URL to copy; it does not switch the Admin session into the member account. `clients/admin/src/members/detail/member-impersonate-modal.tsx`.                                                                        |
| **Custom-field types beyond five**          | Released types are `short_text`, `long_text`, `list`, `address`, `phone`; new types start behind a flag. `contracts/metafield-types/src/structure.ts:82-116`; `contracts/metafield-types/docs/explanation/why-a-new-field-type-starts-behind-a-flag.md`. |
| **Collections UI/API**                      | Collections exist in the schema/model but have no Admin screen or public endpoint in this revision. `ghost/core/server/data/schema/schema.ts:2325-2353`; `clients/admin/src/routes.tsx`; `ghost/core/server/api/endpoints/index.js`.                     |

---

## Appendix 2 — Ech0, complete inventory

Scope: shallow clone at `…\veille\ech0`, version `6.0.0` (`internal/version/version.go`). Code is treated as authoritative; where the docs disagree, I say so. Everything below is read-only observation.

---

## 1. Content model

### 1.1 Entities

| Entity                 | Table / key                           | File                                                                                       | Fields that matter                                                                                                                                                                                                   | Lifecycle                                                                                                                             |
| ---------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| **Echo** (post)        | `echos`                               | `internal/model/echo/echo.go`                                                              | `id` (UUIDv7), `content` (Markdown, unbounded), `username` (author name snapshot), `user_id`, `private`, `layout`, `created_at` (Unix s, settable on create), files, one extension, tags, request-scoped `reactions` | Hard delete; no `deleted_at`, no draft/status column                                                                                  |
| **EchoExtension**      | `echo_extensions`, 1:1                | `internal/model/echo/echo.go`, `internal/service/echo/echo.go` (`normalizeEchoExtension`)  | `type` + JSON `payload`                                                                                                                                                                                              | Cascades with echo; orphans swept on startup                                                                                          |
| **Tag**                | `tags`                                | `internal/model/echo/echo.go`                                                              | `name` (unique, ≤50), `usage_count`, `created_at`                                                                                                                                                                    | Flat vocabulary; `usage_count` only increments; delete is admin-only and unlinks from every echo (`internal/repository/echo/echo.go`) |
| **EchoTag**            | `echo_tags`                           | `internal/model/echo/echo.go`                                                              | `echo_id`, `tag_id`                                                                                                                                                                                                  | Join, deleted with tag                                                                                                                |
| **Reaction**           | `echo_reactions`                      | `internal/model/echo/reaction.go`                                                          | `echo_id`, `emoji` (key), `actor`, `created_at`; unique `(echo,emoji,actor)`                                                                                                                                         | Idempotent `INSERT … ON CONFLICT DO NOTHING`; unconditional delete; no cache invalidation                                             |
| **Comment**            | `comments`                            | `internal/model/comment/comment.go`                                                        | `echo_id`, `parent_id`, `user_id`, `nickname`, `email`, `website`, `content` (≤200 runes), `status`, `hot`, `source`, `ip_hash`, `user_agent`, timestamps                                                            | Hard delete; no edit; no soft-delete                                                                                                  |
| **User**               | `users`                               | `internal/model/user/user.go`                                                              | `username` (unique), `email`, `is_admin`, `status` (`ACTIVE`/`DISABLED`), `avatar`, `locale`                                                                                                                         | Disable or permanent purge only; no soft-delete                                                                                       |
| **Local credential**   | `user_local_auth`                     | `internal/model/user/auth_identity.go`                                                     | bcrypt hash + algorithm tag (`md5` legacy accepted)                                                                                                                                                                  | Rehash on login                                                                                                                       |
| **External identity**  | `user_external_identities`            | same file                                                                                  | `provider`, `subject`, `issuer`, `protocol` (`oauth2`/`oidc`)                                                                                                                                                        | Bound from profile; login only for bound identities                                                                                   |
| **Passkey**            | `webauthn_credentials`                | same file + `internal/model/auth/auth.go` (`Passkey`)                                      | credential JSON, public key, sign count, `last_used_at`, `device_name`, `AAGUID`                                                                                                                                     | User-managed list/rename/delete                                                                                                       |
| **File**               | `files`                               | `internal/model/file/file.go`                                                              | `key`, `storage_type` (`local`/`object`/`external`), `provider`, `bucket`, URL snapshot, `name`, `content_type`, `size`, `width`, `height`, `category`, `user_id`                                                    | Hard delete; URL resolved on read for local/object                                                                                    |
| **EchoFile**           | `echo_files`                          | `internal/model/file/file.go`                                                              | `file_id`, `sort_order`                                                                                                                                                                                              | Attachments ordered per echo; cascade delete                                                                                          |
| **TempFile**           | `temp_files`                          | `internal/model/file/file.go`                                                              | `file_id`, `uploader_id`, `expire_at` (24 h)                                                                                                                                                                         | Confirmed on publish; GC later                                                                                                        |
| **Access token**       | `access_token_settings`               | `internal/model/setting/setting.go`                                                        | `name`, `token` (JWT), `token_type`, `scopes` CSV, `audience`, `jti`, `expiry`, `last_used_at`                                                                                                                       | Admin-only CRUD; revocation writes a JTI blacklist                                                                                    |
| **Connect**            | `connecteds`                          | `internal/model/connect/connect.go`                                                        | `connect_url`                                                                                                                                                                                                        | Admin-only add/delete; no symmetric handshake                                                                                         |
| **Webhook**            | `webhooks`                            | `internal/model/webhook/webhook.go`                                                        | `name`, `url`, `secret` (never serialized), `is_active`, `last_status`, `last_trigger`                                                                                                                               | Admin CRUD + test                                                                                                                     |
| **OAuth client** (MCP) | `oauth_clients`                       | `internal/model/oauthserver/client.go`                                                     | `client_id`, `client_name`, `redirect_uris`, grant/response types, auth method                                                                                                                                       | Dynamic registration, capped at 200; CIMD clients not persisted                                                                       |
| **Job**                | `jobs`                                | `internal/model/job/job.go`                                                                | `type` (`reindex`/`migration`/`export`), `status`, `phase`, `error`, `payload`, timings                                                                                                                              | Persisted, cancellable where supported                                                                                                |
| **Visitor daily stat** | `visitor_daily_stats`                 | `internal/model/visitor/visitor.go`                                                        | `date`, `pv`, `uv`                                                                                                                                                                                                   | In-memory today, flushed hourly, 7-day retention                                                                                      |
| **Embedding**          | `echo_embeddings` + sqlite-vec `vec0` | `internal/model/embedding/embedding.go`                                                    | `echo_id`, `content_hash`, `model`, `dim`, content snapshot                                                                                                                                                          | Rebuilt by job                                                                                                                        |
| **Settings**           | key-value table                       | `internal/model/common/common.go` (`SystemSettingsKey`, …), `internal/setting/registry.go` | system, comment, S3, OAuth2, passkey, agent, embedding, snapshot schedule, JWT secret                                                                                                                                | Seeded once, panel-managed after                                                                                                      |

### 1.2 Enums

| Axis                                 | Values                                                            | Proof                                                                   |
| ------------------------------------ | ----------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Echo visibility                      | `private: bool` only (public/private, no followers/friends tiers) | `internal/model/echo/echo.go`                                           |
| Image layout                         | `waterfall`, `grid`, `horizontal`, `carousel`, `stack`, `none`    | `internal/model/echo/echo.go`; UI `web/src/enums/enums.ts`              |
| Extension type                       | `MUSIC`, `VIDEO`, `GITHUBPROJ`, `WEBSITE`, `LOCATION`, `TWEET`    | same                                                                    |
| File category (backend)              | `image`, `video`, `audio`, `pdf`, `markdown`, `file`              | `internal/storage/storage.go`                                           |
| File category (web)                  | `image`, `audio`, `video`, `document`, `file`                     | `web/src/constants/file.ts`                                             |
| Storage type                         | `local`, `object` (S3), `external` (URL only)                     | `internal/storage/storage.go`                                           |
| Comment status                       | `pending`, `approved`, `rejected`                                 | `internal/model/comment/comment.go`                                     |
| Comment source                       | `guest`, `system`, `integration`                                  | same                                                                    |
| User status                          | `ACTIVE`, `DISABLED`                                              | `internal/model/user/user.go`                                           |
| Reaction keys                        | `like, heart, haha, wow, sad, cry, party`                         | `internal/model/echo/reaction.go`                                       |
| Access-token expiry                  | `8_hours`, `1_month`, `never`                                     | `internal/model/setting/setting.go`, `internal/access/service.go`       |
| Audiences                            | `public-client`, `cli`, `integration`, `mcp-remote`               | `internal/authz/scope.go`                                               |
| S3 provider                          | `aws`, `aliyun`, `tencent`, `r2`, `minio`, `other`                | `internal/model/common/common.go`; UI subset in `TheStorageSetting.vue` |
| OAuth2 provider                      | `github`, `google`, `qq`, `custom` (+ OIDC toggle)                | `internal/model/common/common.go`, `web/src/enums/enums.ts`             |
| Agent protocol                       | `openai`, `openai-responses`, `anthropic`                         | `internal/model/common/common.go`                                       |
| Locale                               | `zh-CN`, `en-US`, `de-DE`, `ja-JP`                                | `internal/i18n/i18n.go`, `web/src/locales/index.ts`                     |
| Image layouts applied to audio/video | `none` only                                                       | `TheMediaEditor.vue`; changelog note                                    |

### 1.3 Behaviours per entity

**Echo**
- Author is stored twice (`UserID` + username snapshot); edits never transfer authorship (`internal/service/echo/echo.go` `UpdateEcho`).
- No edited-at marker, no version history, no drafts, no scheduled publish; `created_at` is settable at create time (`EchoUpsertDto.CreatedAt`), i.e. backdating is possible via API but there is no scheduler.
- Ordering is `created_at` + `id` tiebreaker so keyset pages never shuffle (`internal/repository/echo/echo.go`).
- Cursor pagination (opaque cursor, `nextCursor`) plus legacy page mode; page size 1–100 (`internal/model/common/common_dto.go`, `internal/service/echo/echo.go`).
- `sortBy` supports `created_at` and `reactions`; cursor mode requires `created_at` (`internal/router/echo.go`, repository).
- Filters: substring search, any-of tag IDs, date range, private/public, mine (`EchoQueryDto`).
- Private = audience marker, **not per-user isolation**: any signed-in session sees all private echoes; anonymous never; access tokens need `echo:private` (`privateScope`, `internal/service/echo/echo.go`).
- A post must not be empty (content, files or extension) (`isEchoEmpty`).
- Attachments: a single media category per echo, max 1 audio and 1 video, images unlimited server-side (UI caps at 9) (`validateSingleFileCategory`, `TheMediaEditor.vue`).
- Deleting an echo deletes its extension, its `echo_files` and every non-external file record/blob (`DeleteEchoById`).
- “Hot” ranking = among the latest 10 public echoes, `reactions + 2 × approved comments`, top 5 (max 20) (`internal/repository/echo/echo.go` `GetHotEchos`).
- Specials: today, random, “on this day”, by tag, by id (`internal/router/echo.go`). Only “today” is used by the web dashboard; the rest are API/MCP/CLI-only.

**Tag**
- Same-name tags are reused; usage count increments, never decrements; listing ordered by `usage_count DESC, created_at DESC` (`ProcessEchoTags`, `GetAllTags`).
- Tag name sanitation: no `< > " ' &` (`isSafeTagName`), max 50 in DB/UI; UI restricts a post to 3 tags (`TheEditorButtons.vue`), the server does not.

**Reaction**
- Actor identity: `u:<userID>`, else client-generated `v:<uuid>` from `X-Ech0-Visitor`, else `ip:<sha256>` (`internal/util/actor/actor.go`, `internal/middleware/visitor.go`).
- One actor can use each emoji once per echo; aggregate returned on every write; per-request hydration, never cached (`internal/service/echo/reaction.go`).

**Comment**
- Threading via `parent_id`; display groups every descendant under its root, with “reply to #floor” links; floor numbers computed client-side by `(created_at, id)` (`TheComment.vue`).
- Statuses: guest comments default `pending` unless approval is off; signed-in users’ comments are auto-`approved`, `source=system`, verified badge, username as nickname, no email (`internal/service/comment/comment.go`).
- Guests must supply nickname + email; website must be `http(s)`; 200-rune cap; duplicate identical comment within 90 s rejected; per-IP/email rate limit.
- `hot` is a badge/filter, not a pinned ordering (`UpdateCommentHot`, public list still `created_at asc`).
- No editing, no likes on comments, no member deletion of own comments (deletion is a moderation action).
- Comments on private echoes follow the echo’s audience rule (`assertEchoCommentable`).
- Email notifications: admin gets mail on guest/integration comments and status/hot changes; a guest gets a reply notification; the owner is not mailed for their own panel comments (`comment.go`, `mail_template.go`).

**User**
- First account = admin (owner); later sign-ups are members; registration can be disabled; count capped at `MAX_USER_COUNT = 5` (the guard is `len(users) > 5`) (`internal/service/user/user.go`).
- Two roles only; no permission matrix (`docs/dev/roles-and-permissions.md`).
- Admin cannot delete/demote the last admin or themselves (`LastAdminRequired`, `UpdateUserAdmin`, `DeleteUser`).
- Permanent deletion purges echos, files/temp files, reactions, authored comments, identities/passkeys/tokens, then the user row (`internal/repository/user/purge.go`).
- No email verification, no password reset/forgot-password flow, no min password length (only non-empty and ≤72 bytes for bcrypt) (`ensurePasswordLength`, `internal/util/crypto/crypto.go`).

**File**
- Temp file row on upload, TTL 24 h; publishing the echo confirms it; a 72-hour cron reaps unconfirmed ones (`tempFileTTL`, `CleanupOrphanFiles`, `internal/task/scheduled/cleanup.go`).
- Local files are probed for width/height (JPEG/PNG/GIF decoders only); object uploads get dimensions from the browser (`internal/util/img/img.go`, `useUpload.ts`).
- Deleting an echo deletes its file records even if another echo referenced them (attachments are owned by the post).

**Connect / Webhook / Jobs / stats**
- Connect rows are just URLs; the public card exposes server name, logo, total/today echos, primary admin username and version (`GetConnect`).
- Webhooks store last delivery status/time; delivery is inline-retry then best-effort (no dead-letter queue).
- Jobs are single-row-per-type progress records for migration/export/reindex (`jobs` table, `job.Manager`).
- Visitor PV/UV tracked in memory, PV throttled per IP to one per 5 min, UV per day, 7-day history (`internal/visitor/visitor.go`).

### 1.4 Who can see/do what

| Capability                         | Anonymous                   | Member           | Admin                                        | Access token                                                |
| ---------------------------------- | --------------------------- | ---------------- | -------------------------------------------- | ----------------------------------------------------------- |
| Read public echoes                 | ✅                          | ✅               | ✅                                           | `echo:read`                                                 |
| Read private echoes                | ❌                          | ✅ (all)         | ✅                                           | `echo:read` + `echo:private`                                |
| Create echo                        | ❌                          | ✅               | ✅                                           | `echo:write`                                                |
| Edit/delete own echo               | —                           | ✅               | ✅                                           | `echo:write` / `echo:delete`                                |
| Edit/delete others’ echoes         | ❌                          | ❌               | ✅                                           | admin session required for `admin:*`; echo scopes otherwise |
| Create tag                         | ❌                          | ✅               | ✅                                           | `echo:write`                                                |
| Delete tag                         | ❌                          | ❌               | ✅                                           | `echo:delete`                                               |
| Upload / register external file    | ❌                          | ✅               | ✅                                           | `file:write`                                                |
| File list / tree / stream any file | ❌                          | ❌               | ✅ (list)                                    | `file:read`                                                 |
| Comment as guest                   | ✅ (pending/approval rules) | —                | —                                            | —                                                           |
| Comment as signed-in               | —                           | ✅ auto-approved | ✅                                           | `comment:write` (integration audience or CLI)               |
| Moderate comments                  | ❌                          | ❌               | ✅                                           | `comment:review`/`comment:delete`/`comment:settings`        |
| React                              | ✅ (visitor id)             | ✅               | ✅                                           | public + rate limit                                         |
| Instance settings                  | ❌                          | ❌               | ✅                                           | `admin:*` + admin session                                   |
| Access tokens                      | ❌                          | ❌               | ✅                                           | session only                                                |
| Device approval / OAuth consent    | ❌                          | ❌               | ✅                                           | session only                                                |
| Copilot chat                       | ❌                          | ❌               | ✅                                           | `admin:agent`                                               |
| MCP tools                          | ❌                          | —                | ✅ in practice (token minting is admin-only) | scoped token / OAuth                                        |

Proof: `internal/router/*.go`, `internal/authz/scope.go`, `internal/middleware/scope.go`, `docs/dev/roles-and-permissions.md`.

---

## 2. Writing experience

| Feature                  | Detail                                                                                                                                                                                                              | Path                                                                                                            |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Editor modes             | Main Markdown, Panel (extension picker), Extensions, Media, Tag manager; toggled by a single “more/back” button                                                                                                     | `web/src/views/home/modules/TheEditor.vue`, `TheEditor/TheEditorButtons.vue`, `web/src/enums/enums.ts` (`Mode`) |
| Markdown engine          | `markdown-it` with `html:false`, `linkify`, task lists, lazy highlight.js, 120-entry LRU render cache                                                                                                               | `web/src/editor/core/markdown.ts`                                                                               |
| Code blocks              | Language label, copy button, collapse when ≥18 lines (shows 10), safe language-token class                                                                                                                          | same                                                                                                            |
| Links                    | External `http(s)` links get `target=_blank rel="noopener noreferrer"`                                                                                                                                              | same                                                                                                            |
| Toolbar                  | Bold, italic, H2, quote, unordered list, code block (ordered list + link actions exist in the action module; toolbar exposes a subset)                                                                              | `MarkdownEditor.vue`, `useMarkdownEditorActions.ts`                                                             |
| Fullscreen editor        | Full-screen shell with backdrop, preview toggle, Esc to exit, page-scroll lock                                                                                                                                      | `web/src/editor/components/MarkdownEditor.vue`                                                                  |
| Live preview             | A framed preview area with Text / Files / Extension tabs; auto-switches to the newly added kind; extension card debounced 350 ms; can remove extension from preview with confirm                                    | `TheEditorPreview.vue`                                                                                          |
| Autosaved draft          | LocalStorage, 600 ms debounce, 24 h TTL, flushed on `pagehide`/`beforeunload`, restore-or-discard dialog on reopen; not used in update mode                                                                         | `web/src/stores/editor/useDraftModule.ts`                                                                       |
| Media attach             | Type segmented control Image/Audio/Video; source External URL / Local upload / Object storage (S3 only if enabled); remembered source                                                                               | `TheMediaEditor.vue`                                                                                            |
| Image layout picker      | 5 image layouts; audio/video use `none`                                                                                                                                                                             | same                                                                                                            |
| Client image compression | “Smart compression” switch; only ≥5 MB JPEG/PNG/WebP; quality 0.6; WebP output, JPEG on Safari; badge shows `−N%` savings                                                                                           | `web/src/lib/file/compress.ts`, `TheUploader.vue`                                                               |
| Uploader                 | Drag-drop, file picker, clipboard-paste screenshots, per-file progress, retry, cancel all, remove with confirm for already-stored files, drag-to-reorder attachments, concurrency 3                                 | `web/src/components/advanced/TheUploader.vue`, `web/src/lib/file/useUpload.ts`                                  |
| Limits in UI             | 9 images, 1 audio, 1 video; 20 MB image/audio, 64 MB video; `video/mp4` only                                                                                                                                        | `TheMediaEditor.vue`, `internal/config/config.go`                                                               |
| Extension editor         | Music URL (+ Meting required notice, Apple embed exception), Video URL → BV/YouTube id, GitHub repo URL, Website title/URL + “fetch title”, Location map/geolocation/reverse geocode, Tweet URL parse               | `TheExtensionEditor.vue`                                                                                        |
| Location picker          | Leaflet + OpenStreetMap tiles, click/drag marker, “use current location”, clear, Nominatim reverse geocoding with 1 s debounce and cache                                                                            | `LocationPicker.vue`, `useReverseGeocoding.ts`                                                                  |
| Tags                     | Chip picker in the toolbar with 3-tag cap and a link to the tag manager; tag manager creates tags, filters by tag, deletes (admin)                                                                                  | `TheEditorButtons.vue`, `TheTagsManager.vue`                                                                    |
| Publish                  | Explicit “Publish as public” / “Publish as private” choices in a popover (no privacy toggle)                                                                                                                        | `TheEditorButtons.vue`                                                                                          |
| Info tooltip             | Lists what has been added (text/files/extension kind)                                                                                                                                                               | same                                                                                                            |
| Update mode              | Entered from an echo’s action menu; fetches the stored echo by id; “exit update mode”; switching to edit another echo asks to discard; existing attachments hydrate into the uploader and reorder syncs immediately | `EchoActionMenu.vue`, `stores/editor/index.ts`, `TheUploader.vue`                                               |
| Submission guard         | Empty post rejected server-side; publish button disabled while submitting                                                                                                                                           | `internal/service/echo/echo.go`, `TheEditorButtons.vue`                                                         |
| Keyboard                 | Ctrl/Cmd+S saves in panel forms; Ctrl/Cmd+K palette; Ctrl/Cmd+J chat                                                                                                                                                | `useSaveShortcut.ts`, `HomePage.vue`                                                                            |

---

## 3. Public timeline

| Area             | Feature                                                                                                                                                                                                                                                                      | Path                                                                                    |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Shell            | Responsive single column + right rail; mobile collapses rail into a nav row; desktop scrolls an inner column                                                                                                                                                                 | `web/src/views/home/modules/HomePage.vue`                                               |
| Home tabs        | Home feed, Publish (`?tab=publish`), Status widgets, Tags manager, Plaza/Hub; `/publish` redirects to `?tab=publish`                                                                                                                                                         | `HomePage.vue`, `web/src/router/index.ts`                                               |
| Feed             | Cursor keyset pagination, infinite scroll sentinel, 100 echoes per page, page size derived from viewport + 600 px prefetch band; “Earlier/Later” pager; “all loaded” end note                                                                                                | `TheEchos.vue`, `web/src/utils/timeline.ts`                                             |
| Restore          | Page + cursor chain stored in `sessionStorage` under the filter signature; reload reopens the page in one request; max depth 10                                                                                                                                              | `TheEchos.vue`, `utils/timeline.ts`                                                     |
| Resilience       | Load-more failure auto-retries, then offers a retry button; scroll anchoring opted out for the feed tail; screen-reader live region                                                                                                                                          | `TheEchos.vue`, `useInfiniteScroll.ts`                                                  |
| Filters          | Search input (on Enter/blur), tag chips, date range, visibility (all/public/private), “mine”, active-filter chips with strikethrough-on-hover removal                                                                                                                        | `TheFilter.vue`                                                                         |
| Command palette  | Ctrl/Cmd+K: keyword, date presets (today/7d/30d/year) + custom dates, visibility, author, multi-tag (12 visible + “more”), active filter count badge, reset/apply, Enter/Esc                                                                                                 | `TheCommandPalette.vue`                                                                 |
| Empty/loading    | Wordmark loader, “nothing here” copy distinguishes filtered vs empty feed, retry states                                                                                                                                                                                      | `TheEchos.vue`, `TheLoadingIndicator.vue`                                               |
| First-run nudges | Owner-only 3-step checklist (publish, site title, real server URL) derived from live state; dismissible; one-time “first echo” card only when total=1 and the first echo is public                                                                                           | `TheOnboardingChecklist.vue`, `useSiteOnboarding.ts`, `TheFirstEchoCard.vue`            |
| Post card        | Timeline axis + dot, date link, open button, private lock for guests, action menu for signed-in, media-before/after-text by content shape, extension card                                                                                                                    | `TheEchoCard.vue`                                                                       |
| Actions          | Edit/Delete (own or admin; disabled with reason otherwise), teleported menu, arrow-key navigation, closes on scroll/resize/route change, only one open globally                                                                                                              | `echo/EchoActionMenu.vue`                                                               |
| Single post      | `/echo/:id`, logo/name/verified + author, back button, media, markdown, extension, meta row (tags, datetime, word count, private, reactions, share)                                                                                                                          | `views/echo/modules/EchoPage.vue`, `TheEchoDetail.vue`, `TheEchoMeta.vue`               |
| Word count       | CJK characters + Latin words                                                                                                                                                                                                                                                 | `web/src/utils/echo.ts` `countWords`                                                    |
| Back to top      | Appears after 300 px, follows window or inner scroller, parks in the gutter                                                                                                                                                                                                  | `TheEchos.vue`, `TheBackTop.vue`                                                        |
| Status tab       | 30-day heatmap, AI “Recent” card, Connect card, random hot comment card                                                                                                                                                                                                      | `HomePage.vue`, `components/advanced/widget/*`                                          |
| Tag browsing     | Tags tab lists tags with usage, create/delete/filter; filtering happens in-place (no `/tag/:slug` route)                                                                                                                                                                     | `TheTagsManager.vue`                                                                    |
| Hub              | `/hub` and embedded tab: merged public timelines from Connect peers, virtual scroller, source badge, click-through to origin                                                                                                                                                 | `views/hub/modules/HubPage.vue`, `stores/hub.ts`                                        |
| Zen              | `/zen`: immersive masonry, logo pill, B/W toggle, infinite scroll                                                                                                                                                                                                            | `views/zen/ZenView.vue`                                                                 |
| Widget page      | `/widget`: heatmap, AI recent, Connect, comment teaser for embedding                                                                                                                                                                                                         | `views/widget/modules/WidgetPage.vue`                                                   |
| Heatmap          | 30 cells (10×3), 5 intensity levels, hover tooltip with date/count; timezone from `X-Timezone`                                                                                                                                                                               | `TheHeatMap.vue`, `internal/service/common/common.go`                                   |
| RSS              | `GET /rss` returns Atom; browsers (`Accept: text/html`) get a server-rendered landing page; `Vary: Accept`; cached by host+title                                                                                                                                             | `internal/handler/common/common.go`, `internal/service/common/common.go`, `rss_page.go` |
| JSON feed        | **None** (no jsonfeed/feed.json anywhere)                                                                                                                                                                                                                                    | —                                                                                       |
| Sitemap          | `/sitemap.xml`: home, hub, about, rss + every public echo with `<lastmod>`, capped at 50 000 URLs                                                                                                                                                                            | `internal/handler/common/common.go`                                                     |
| robots.txt       | Allows `/`, disallows `/api/`, `/auth`, `/panel`, `/init`, `/device`, `/oauth/`, `/widget`, `/chat`, `/zen`, `/healthz`, adds Sitemap                                                                                                                                        | same                                                                                    |
| OpenGraph/SEO    | Server rewrites the SPA shell per route: title, description, canonical, OG/Twitter, JSON-LD (`WebSite` / `BlogPosting`), `article:published_time`, first echo image else `og-cover.jpg`, `<noscript>` article; unknown/private echo ids → 404 indistinguishable from missing | `internal/handler/web/seo.go`                                                           |
| i18n             | 4 UI locales, lazy-loaded JSON; resolution: stored choice → navigator → site default → en-US; `lang` attribute updated                                                                                                                                                       | `web/src/locales/index.ts`, `internal/i18n/i18n.go`                                     |
| Themes           | `light`, `sunny`, `dark`; explicit 3-state toggle (not OS-follow); View Transitions API with reduced-motion fallback; “sunny” plays a falling-leaves video                                                                                                                   | `stores/theme.ts`, `App.vue`                                                            |
| Theme chrome     | Theme resolved before first paint from localStorage; `theme-color` and `color-scheme` kept in sync                                                                                                                                                                           | `web/index.html`, `stores/theme.ts`                                                     |
| PWA              | Manifest with icons, maskable icon, screenshots, standalone display; **no service worker** in the main app (no offline cache)                                                                                                                                                | `web/public/app.webmanifest`, `web/index.html`; no `serviceWorker` match in `web/`      |
| Custom CSS/JS    | Injected as `<style id=ech0-custom-style>` / `<script id=ech0-custom-script>` from settings; logo also replaces favicons                                                                                                                                                     | `App.vue`                                                                               |
| Privacy page     | `/privacy` renders Markdown policy; empty policy → 404; footer link only if policy exists and toggle on                                                                                                                                                                      | `views/privacy/PrivacyPage.vue`, `internal/handler/web/seo.go`                          |
| About page       | Version, commit link, license, repo, copyright, “Powered by Ech0”, draggable logo sticker                                                                                                                                                                                    | `views/about/modules/AboutPage.vue`                                                     |
| 404              | Dedicated not-found view, noindex, server 404                                                                                                                                                                                                                                | `views/404/*`, `internal/handler/web/seo.go`                                            |
| Footer           | Footer content/link, ICP fallback, privacy link                                                                                                                                                                                                                              | `TheEchos.vue`                                                                          |

---

## 4. Social layer

| Feature                | Detail                                                                                                                                                                                                                                         | Path                                                               |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Comment form           | Collapsible form, Markdown hint, live Markdown preview with avatar, 200-char counter, profile-ready dot, submit disabled until valid                                                                                                           | `web/src/components/advanced/TheComment.vue`                       |
| Guest identity         | Nickname + email required, optional website; saved in localStorage and pre-filled                                                                                                                                                              | same                                                               |
| Anti-spam              | Honeypot field; HMAC form token bound to IP, valid 2 s–24 h; Cap proof-of-work widget when enabled; duplicate suppression 90 s; per-IP/email rate limits                                                                                       | `internal/service/comment/comment.go`, `internal/captcha/*`        |
| Captcha                | Self-hosted Cap (`@cap.js/widget`) mounted at `/api/cap/*`; enabled/disabled in admin; i18n wired                                                                                                                                              | `internal/router/comment.go`, `TheComment.vue`, `web/package.json` |
| Threading              | Root comments + flattened replies, floor numbers, “reply to #N” jump with flash highlight, reply banner, cancel reply                                                                                                                          | `TheComment.vue`                                                   |
| Moderation             | Status pending/approved/rejected, hot flag, delete, batch approve/reject/delete, keyword/status/hot filters, pagination, detail modal                                                                                                          | `views/panel/modules/TheCommentManager.vue`                        |
| Comment settings       | Enable comments, require approval, captcha; SMTP host/port/user/password/sender with password retention; test email                                                                                                                            | same, `internal/service/comment/mailer.go`                         |
| Email notifications    | HTML + text templates in the paper theme; admin notified on new guest/integration comment and status/hot changes; guest notified on reply                                                                                                      | `mail_template.go`, `comment.go`                                   |
| Integration endpoint   | `POST /api/comments/integration` bypasses captcha/form token, requires `comment:write` + audience `integration`/`mcp-remote`/`cli`, tags `source=integration`, rate-limited 5/min and 30/h per IP (5/min per user), `metadata` logged as audit | `internal/router/comment.go`, `comment.go`                         |
| Public comment listing | Latest approved comments (max 100) for widgets; disabled feature returns empty, not error                                                                                                                                                      | `comment.go`                                                       |
| Reactions              | 7 fixed emoji; pill trigger shows top 3 + total; drag-from-trigger onto emoji picks; arrow-key navigation; optimistic updates; burst of 5 emoji particles on add (disabled under reduced motion); remote-instance mode for Hub                 | `TheEchoReactions.vue`, `internal/service/echo/reaction.go`        |
| Reaction catalog       | `GET /api/reactions` returns keys+glyphs, used by web and hub                                                                                                                                                                                  | `internal/router/echo.go`                                          |
| Sharing                | System `navigator.share`, copy short link, copy content as Markdown blockquote; share icon pulse                                                                                                                                               | `TheShareEchoPanel.vue`                                            |
| Comment teaser widget  | Random approved + hot-preferred comment, truncates to 120 chars, jump-to-echo                                                                                                                                                                  | `TheCommentWidget.vue`                                             |
| Visibility             | Guests see only public posts and approved comments; signed-in users see all private posts; comment UI hides on private posts from guests (server denies)                                                                                       | `privateScope`, `viewerSeesPrivate`                                |
| Share metadata         | Per-post OG/Twitter card and `BlogPosting` JSON-LD                                                                                                                                                                                             | `internal/handler/web/seo.go`                                      |

---

## 5. Accounts & auth

| Feature               | Detail                                                                                                                                                                                                                                                                                             | Path                                                                                                        |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| First-run setup       | `/init` claims the instance: email, username, password, optional site title; creates owner admin, bootstraps title/locale; rate-limited 5/min                                                                                                                                                      | `views/init/*`, `internal/service/init/init.go`, `internal/router/init.go`                                  |
| Registration          | `/auth` register form; only when initialized and `allow_register`; new users are members; max ~5 accounts                                                                                                                                                                                          | `AuthPage.vue`, `internal/service/user/user.go`                                                             |
| Login                 | Username/password; unified “wrong username or password” error; failures charged to both IP and account budgets; success refunds the account slot                                                                                                                                                   | `internal/service/auth/auth.go`, `internal/ratelimit/ratelimit.go`                                          |
| Password storage      | bcrypt; legacy MD5 verified then lazily rehashed; 72-byte cap                                                                                                                                                                                                                                      | `internal/util/crypto/crypto.go`                                                                            |
| Session model         | HS256 JWT `typ=session`, 15 min, in JS memory; refresh JWT `typ=refresh`, 7 days, HttpOnly cookie scoped to `/api/auth`, SameSite=Lax, adaptive Secure                                                                                                                                             | `internal/util/jwt/jwt.go`, `internal/util/cookie/cookie.go`                                                |
| Refresh               | Sliding renewal, same JTI, single-flight on the client, 401 → refresh → replay                                                                                                                                                                                                                     | `docs/dev/auth-design.md`, `web/src/service/request/index.ts`                                               |
| Revocation            | In-memory Ristretto JTI blacklist; logout revokes access+refresh; admin token deletion blacklists first; restart clears blacklist                                                                                                                                                                  | `internal/repository/auth/auth.go`, `internal/service/auth/*`                                               |
| JWT secret            | Generated once, stored in settings KV `jwt_secret`; `JWT_SECRET`/`ECH0_JWT_SECRET` ignored with warning; rotation = delete key + restart                                                                                                                                                           | `internal/config/config.go` `EnsureJWTSecret`                                                               |
| OAuth2 / OIDC         | One provider configured at a time: GitHub, Google, QQ, or custom OAuth2; OIDC toggle with issuer/JWKS; explicit redirect allowlist and CORS origins; implicit same-origin `/auth` and `/panel` return paths; health check + autofill; login uses a one-time code exchange, never tokens in the URL | `TheOAuth2Setting.vue`, `internal/service/auth/*`, `docs/dev/auth-design.md`                                |
| OAuth account binding | Signed-in user can bind/unbind? (bind endpoint + info endpoint; no unbind route); OAuth login only works for already-bound identities — no auto-registration                                                                                                                                       | `internal/router/auth.go`, `internal/service/auth/auth.go`                                                  |
| Passkeys              | WebAuthn register/login; RP ID + allowed origins config; device list with AAGUID/last-used; rename/delete; health check + autofill; unsupported browser notice                                                                                                                                     | `ThePasskeySetting.vue`, `AuthPage.vue`, `internal/service/auth/*`                                          |
| Access tokens         | Admin-only; name, expiry 8 h/1 month/never, audience, whitelisted scopes grouped by domain; masked list + copy; detail modal; delete revokes JTI; “never” uses a 100-year exp so revocation works                                                                                                  | `TheAccessTokenSetting.vue`, `internal/access/service.go`                                                   |
| Scope model           | 23 scopes across content/file/connect/profile/admin/MCP; `write` excludes `delete`; `echo:private` additive; `admin:*` also requires an admin **session**; session-only operations (passkeys, OAuth binding, token CRUD) ignore scopes                                                             | `internal/authz/scope.go`, `internal/middleware/scope.go`, `internal/router/huma.go`                        |
| Token transport       | Bearer only for admin scopes; query token only for low-risk read streams (logs SSE), rejected otherwise                                                                                                                                                                                            | `docs/dev/access-token-scope-design.md`, `internal/middleware/auth.go`                                      |
| Device flow (CLI)     | RFC 8628-style: `/auth/device/code` → user code (8 chars) → `/device?code=…` approval → `/auth/device/token`; 8-cell OTP with auto-lookup, countdown, scope accordion, admin-only approve, switch account preserving code                                                                          | `internal/model/auth/device.go`, `views/device/DeviceView.vue`                                              |
| MCP OAuth server      | OAuth 2.1 authorization server for remote MCP: RFC 8414 metadata, RFC 9728 protected-resource metadata, PKCE (`S256`), 60 s single-use signed codes, 30-day MCP tokens, dynamic client registration (≤200, rate-limited) and CIMD support with 10-min cache; consent page is admin-only            | `internal/service/oauthserver/*`, `internal/model/oauthserver/protocol.go`, `views/oauth/AuthorizeView.vue` |
| Locale per user       | Each account stores `locale`; changed in account settings and applied immediately                                                                                                                                                                                                                  | `TheUserSetting.vue`                                                                                        |
| Multi-account         | Admin user manager: toggle admin, enable/disable, delete with typed-username confirmation; no account switcher (log out to switch)                                                                                                                                                                 | `TheUserManager.vue`                                                                                        |
| Profile               | Username, password, email, locale, avatar upload (local storage), role badge                                                                                                                                                                                                                       | `TheUserSetting.vue`                                                                                        |

---

## 6. Media & storage

| Feature          | Detail                                                                                                                                                                            | Path                                                                                     |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Upload paths     | (a) multipart to backend, (b) S3 presigned PUT direct from browser then metadata patch, (c) external URL registration without bytes                                               | `internal/router/file.go`, `web/src/lib/file/upload.ts`, `internal/service/file/file.go` |
| Validation       | Extension whitelist + MIME sniff; rejects HTML/SVG tricks; category limits; uploader must be author or admin when attaching                                                       | `internal/service/file/file.go`, `file_validation_test.go`                               |
| Size limits      | 20 MiB image, 20 MiB audio, 64 MiB video (env-overridable); allowed MIME list fixed in code                                                                                       | `internal/config/config.go`                                                              |
| Storage layout   | `images/`, `audios/`, `videos/`, `documents/`, `files/`; key = `<uid8>_<unix>_<8hex><ext>`                                                                                        | `internal/storage/schema.go`, `keygen.go`                                                |
| Local storage    | `data/files` by default; `/api/files/*` serves only the five media prefixes, directories 404, no listing                                                                          | `internal/storage/publicfs.go`, `internal/router/router.go`                              |
| S3-compatible    | AWS, Aliyun, Tencent, R2, MinIO, Other; endpoint, keys, bucket, region, SSL, path-style, CDN URL, path prefix, public-read flag; connection test via HeadBucket                   | `TheStorageSetting.vue`, `internal/storage/*`                                            |
| Public URL       | Snapshot stored at upload; resolved dynamically for local/object via `AfterFind`; addressing follows provider (virtual-hosted vs path-style)                                      | `internal/model/file/file.go`, changelog 5.9.x                                           |
| File manager     | Two collapsible roots (local/object), lazy tree with expand/collapse animation, cache, download, preview, refresh                                                                 | `TheStorageFileList.vue`                                                                 |
| Image galleries  | 5 layouts (waterfall, grid, horizontal with segmented scrubber, carousel, stack), aspect ratio from stored width/height, lazy load, PhotoSwipe lightbox                           | `media/image/*`                                                                          |
| Audio player     | Native single-track player, play/pause, seek, time                                                                                                                                | `media/audio/TheAudioPlayer.vue`                                                         |
| Video player     | Poster + muted hover preview (long-press on touch), play/pause, fullscreen lightbox, resume position, countdown tag, controls auto-hide, click unmutes + replays                  | `media/video/TheVideoPlayer.vue`                                                         |
| Music card       | Apple Music iframe; otherwise Meting-resolved single track with cover, synced word-level lyrics + translation, seek, Media Session; “no music source” notice when Meting is unset | `extension/cards/MusicPlayerCard.vue`                                                    |
| Video/link cards | Bilibili (`BV…`) or YouTube embeds with jump-out link; GitHub repo card; website card; tweet card; location card with map popover                                                 | `extension/cards/*`                                                                      |
| Temp GC          | 24 h TTL, confirmed on publish, 72-hour scheduled sweep; dry-run env var; failed blob deletes logged                                                                              | `internal/service/file/file.go`, `internal/task/scheduled/cleanup.go`                    |
| Quotas           | Per-file limits only; no per-user storage quota, no total quota                                                                                                                   | —                                                                                        |
| Image processing | No server-side resize/thumbnail/EXIF; only dimension probe; client-side compression only                                                                                          | `internal/util/img/img.go`, `compress.ts`                                                |
| External files   | `POST /api/files/external` registers a URL, infers content type, optional dimensions/name; temp-tracked until attached                                                            | `internal/service/file/file.go`                                                          |
| Streaming        | Authenticated `/api/file/{id}/stream` and `/api/file/stream?path=…` for non-public content                                                                                        | `internal/router/file.go`                                                                |

---

## 7. Federation & interconnect

| Feature                  | Detail                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Path                                                                                                                           |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| ActivityPub              | **Not implemented** (no WebFinger, actor, inbox/outbox; legacy `inboxes` tables dropped)                                                                                                                                                                                                                                                                                                                                                                  | grep + `internal/database/migration/legacy_table_drop_migrators.go`                                                            |
| Ech0 Connect             | Add peer root URL (admin, SSRF-validated, deduplicated); list with online/offline/checking status and peer version; delete; public `/api/connect` card (name, logo, counts, admin username, version); 60 s polling in widget; cached peer info revalidated                                                                                                                                                                                                | `TheConnectSetting.vue`, `internal/service/connect/connect.go`, `pkg/egress`                                                   |
| In-app Hub               | `/hub`: fetches Connect list, resolves each peer’s card, then k-way merges each peer’s public timeline (`POST /api/echo/page`), dedupes by server+id, sorts by time, virtual scroll, 5 s per-peer timeout, unreachable peers dropped                                                                                                                                                                                                                      | `web/src/stores/hub.ts`, `views/hub/modules/HubPage.vue`                                                                       |
| Standalone Hub           | Separate Vue app `hub/` deployed at hub.ech0.app: static `hub.json` registry, health gate (version ≥ 4.4.0 via `/healthz`), CORS requirement, PWA via vite-plugin-pwa, posts with extensions filtered out                                                                                                                                                                                                                                                 | `hub/README.md`, `hub/src/*`                                                                                                   |
| Cross-instance reactions | In-app Hub cards can react on the origin instance (PUT/DELETE with `X-Ech0-Visitor`); standalone hub is read-only                                                                                                                                                                                                                                                                                                                                         | `TheHubEcho.vue`, `TheEchoReactions.vue` `baseUrl`, changelog                                                                  |
| Webhooks                 | Events: `user.created/updated/deleted`, `echo.created/updated/deleted`, `comment.created/status.updated/deleted`, `resource.uploaded`, `system.snapshot`, `system.export`, `system.snapshot_schedule.updated`; JSON envelope `{topic,event_name,payload_raw,metadata,occurred_at}`; headers `X-Ech0-Event`, `-Event-ID`, `-Timestamp`, `-Signature` (HMAC-SHA256), User-Agent; inline retries, at-most-once; SSRF guard; admin test button records status | `internal/event/events.go`, `internal/webhook/*`, `TheWebhookSetting.vue`                                                      |
| MCP server               | `/mcp` streamable HTTP, protocol `2026-07-28` preferred (2025-11-25/06-18/03-26 legacy), stateless; 29 tools + 9 resources + `ech0://posts/{id}` template; bearer access token or OAuth 2.1; audience `mcp-remote`; manifest `GET /api/mcp/manifest` with scopes/read-only/destructive flags; destructive tools require an elicitation confirmation bound by HMAC to user+tool+args, 5-min TTL                                                            | `internal/mcp/*`, `internal/router/mcp.go`                                                                                     |
| MCP resources            | `ech0://posts/recent`, `ech0://posts/{id}`, `ech0://tags`, `ech0://comments/recent`, `ech0://stats/heatmap`, `ech0://stats/visitors`, `ech0://connect/self`, `ech0://profile/me`, `ech0://guide/file-upload`, `ech0://guide/integration-comment`                                                                                                                                                                                                          | `internal/mcp/adapter_*.go`                                                                                                    |
| Agent discovery          | `GET /llms.txt`, `/.well-known/ard.json` (+ legacy `/.well-known/ai-catalog.json`), `/mcp/server-card`; all public, content-free, absolute URLs; disabled by one switch → 404; robots.txt gains `Agentmap:` (comment says removed in code; actual code does not add it — see §11 drift)                                                                                                                                                                   | `internal/handler/common/discovery.go`, `internal/mcp/server_card.go`, `TheSystemSetting.vue`                                  |
| Copilot — recent summary | Public `GET /agent/recent`: AI summary of the owner’s recent posts, cached and fingerprinted by model/prompt/endpoint; disabled switch checked before cache                                                                                                                                                                                                                                                                                               | `internal/service/copilot/summary.go`, `TheRecentCard.vue`                                                                     |
| Copilot — chat           | Admin-only SSE (`POST /chat`); events `reasoning`, `reasoning_done`, `delta`, `searching`, `sources`, `coverage`, `ask`, `ask_closed`, `error`, `done`; multi-turn session persisted per user in KV; clear session; question navigator; suggestions; stop; retry; sources link to posts                                                                                                                                                                   | `internal/service/copilot/chat.go`, `views/chat/modules/TheChatBox.vue`                                                        |
| Copilot — tools          | `search_echos`, `summarize_echos`, `stats_overview`, `ask_user`, `create_echo`, `update_echo`, `delete_echo`; write tools are `agent.Mutation`s confirmed through an explicit question before execution; retrieval scoped to the caller’s own posts                                                                                                                                                                                                       | `internal/service/copilot/search.go`, `summary`/`aggregate.go`, `stats.go`, `ask_tool.go`, `echo_write.go`, `internal/agent/*` |
| Copilot — model settings | Enable, protocol (OpenAI / OpenAI Responses / Anthropic), model, key, base URL, context window (formatted tokens), optional temperature (0–2, omitted = provider default), system prompt, multimodal toggle, test connection                                                                                                                                                                                                                              | `TheAgentSetting.vue`, `internal/model/setting/setting.go`                                                                     |
| Embeddings               | Optional OpenAI-compatible embedding config (model presets, dim, key, base URL, batch size), sqlite-vec index, full reindex job with progress/cancel, dimension passed to provider                                                                                                                                                                                                                                                                        | `TheEmbeddingSetting.vue`, `internal/embedding/embedding.go`, `internal/handler/embedding/*`                                   |
| API/catalog              | `/api/_catalog` operation catalog with `X-Ech0-Catalog` fingerprint; stale fingerprint → 412 `catalog_stale`                                                                                                                                                                                                                                                                                                                                              | `internal/router/catalog.go`, `internal/openapi/catalog/catalog.go`                                                            |

---

## 8. Admin surface

Nav (admin): Dashboard, Settings, Account, Storage, Data management, Comments, SSO, Extensions, Advanced, System log; members see only Account (`PanelPage.vue`). Panel requires auth; admin-only routes redirect members to account.

| Page                         | Controls                                                                                                                                                                                                                                    | Path                                                                  |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| **Dashboard**                | 4 stat cards (total echoes, today, connected nodes, version), animated count-up, version card click = check update (update dot), 7-day publishing line chart, 7-day PV/UV bar chart                                                         | `TheDashboard.vue`, `TheActivityLog.vue`, `TheVisitorStatsWidget.vue` |
| **Settings → System**        | Logo upload, site title, server name, service URL, footer content/link, Meting API, custom CSS, custom JS, privacy policy Markdown + footer toggle, default locale, allow registration, agent discovery; edit/apply capsule with Ctrl/Cmd+S | `TheSystemSetting.vue`                                                |
| **Settings → Access tokens** | List (masked + copy), create (name, expiry, audience, scoped checkboxes by group), detail modal, delete                                                                                                                                     | `TheAccessTokenSetting.vue`                                           |
| **Storage → Object storage** | Enable, SSL, provider, path-style (Other only), endpoint, access/secret key, bucket, prefix, region (hidden for MinIO), CDN domain, test connection                                                                                         | `TheStorageSetting.vue`                                               |
| **Storage → Files**          | Local + object file trees, expand/collapse, download, preview, refresh                                                                                                                                                                      | `TheStorageFileList.vue`                                              |
| **Data → Import**            | Source cards Ech0 / Ech0 capsule / Memos (in development); capsule include-private toggle; upload zip; start / refresh / cancel / cleanup; progress card with phases, metrics, report                                                       | `TheMigrationSetting.vue`                                             |
| **Data → Export**            | Format cards Snapshot / Capsule (snapshot default); include-private for capsule; export; phase card; auto-download; “download again” honoring produced format; file name/size                                                               | `TheExportSetting.vue`                                                |
| **Data → Snapshot schedule** | Enable auto snapshot; cron editor (daily/weekly/monthly/hourly/custom) + human-readable summary; “create now”; progress card                                                                                                                | `TheSnapshotScheduleSetting.vue`, `CronScheduleEditor.vue`            |
| **Comments**                 | Settings tab (enable, require approval, captcha, SMTP + test email); Manage tab (search, status, hot filter, batch approve/reject/delete, per-row view/detail/hot/approve/reject/delete, pagination 10)                                     | `TheCommentManager.vue`                                               |
| **SSO → OAuth2**             | Enable, provider template, client ID/secret, callback, auth/token/userinfo URLs, scopes, OIDC toggle + issuer/JWKS, redirect allowlist, CORS origins, health check + autofill, bind current account                                         | `TheOAuth2Setting.vue`                                                |
| **SSO → Passkey**            | RP ID, allowed origins, health check + autofill, bind device (name), device table (name/AAGUID/time) with rename/delete                                                                                                                     | `ThePasskeySetting.vue`                                               |
| **Extensions → Connect**     | Add peer URL (http/https validation), table with health/version, disconnect                                                                                                                                                                 | `TheConnectSetting.vue`                                               |
| **Extensions → Copilot**     | Model tab (agent settings), Embedding tab (optional badge, reindex/cancel, progress/result)                                                                                                                                                 | `TheCopilotSetting.vue`                                               |
| **Extensions → MCP**         | Endpoint + copy, transport, audience, protocol versions, OAuth/discovery/token-policy summary, capability list grouped with danger legend, per-capability detail dialog, “create token” shortcut                                            | `TheMCPSetting.vue`                                                   |
| **Advanced**                 | Webhooks only: list, create/edit (name, URL, secret, active), enable toggle, test, delete, guide with topics/headers/body/example                                                                                                           | `TheAdvance.vue`, `TheWebhookSetting.vue`                             |
| **System log**               | Level filter, keyword, tail 50–1000, apply, clear view, auto-scroll, connection status, WS with SSE fallback, raw line expand                                                                                                               | `TheSystemLog.vue`                                                    |
| **Account**                  | Role badge, username, password, email, locale, avatar upload                                                                                                                                                                                | `TheUserSetting.vue`                                                  |
| **User manager**             | Admin toggle, active/disabled toggle, delete with typed username, last-admin protection, no self-delete                                                                                                                                     | `TheUserManager.vue`                                                  |
| **Update check**             | GitHub Releases API, 30-min cache, filters drafts/prereleases/`ech0-*`, semver canonicalization; returns latest version only (no self-update)                                                                                               | `internal/util/github/github.go`, `internal/handler/dashboard/*`      |

**Not present in admin:** CPU/memory/disk metrics, queue inspection, DB console, per-user content browser, audit log viewer, email log, backup restore button. The dashboard is content + visitor stats only.

---

## 9. Ops surfaces

| Area                   | Feature                                                                                                                                                                                                                                                                                                                | Path                                                                                                 |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Server binary CLI      | `ech0` (no args) → TUI; `serve` (blocking; `web` hidden alias), `tui`, `version`, `hello` (logo), `export capsule                                                                                                                                                                                                      | snapshot`, `import capsule                                                                           | snapshot`, `check`, `build` | `cmd/root.go`, `cmd/serve.go`, `cmd/capsule.go` |
| TUI                    | Catppuccin-themed select: start web service (or “running in another process”), About/version box, exit; clears screen and prints banner                                                                                                                                                                                | `internal/cli/cli.go`, `internal/util/tui/*`                                                         |
| Capsule CLI            | Export readable capsule (one Markdown file per echo, `ech0.yaml`, `comments.yaml`, `files/`), `--include-private`, `--zip`; import idempotently with `--dry-run`, `--include-private`; `check` with errors/warnings and `--fix` (missing ids); `build` static site with `--base-url`                                   | `internal/cli/capsule.go`, `internal/capsule/*`                                                      |
| Snapshot CLI           | `export snapshot [-o file]`; `import snapshot file.zip --yes`                                                                                                                                                                                                                                                          | `internal/cli/snapshot.go`                                                                           |
| Static site build      | Copies the full embedded SPA, writes `dataset.json`, `api/connect`, `api/files/…`, `rss.xml`, `sitemap.xml`, `404.html`; read-only interactions (reactions/comments/chat disabled, sign-in hidden)                                                                                                                     | `internal/capsule/build/*`, `web/src/service/request/static-adapter.ts`                              |
| Separate TS CLI        | `@useech0/cli` (Bun): profile-based credentials, keychain with `ECH0_NO_KEYCHAIN`, token/password/device login, scopes at login, dynamic commands generated from the server catalog, typed flags, destructive confirmation, JSON/YAML output, SSE, `install skills`, catalog refresh, error hints and exit codes 0/1/2 | `apps/cli/src/*`, `apps/cli/src/commands/*`                                                          |
| Docker                 | Single image, port 6277, `/app/data` volume, entrypoint chowns to 10001 then `su-exec`, never runs server as root                                                                                                                                                                                                      | `docker/Dockerfile`, `docker/entrypoint.sh`, `docker/docker-compose.yml`                             |
| Helm                   | Deployment, Service, Ingress, Gateway API HTTPRoute, HPA, PVC, ServiceAccount, TCP probes, restricted security context (10001, non-root, drop all caps, seccomp RuntimeDefault), `extraEnv`/`extraEnvFrom`, Artifact Hub + OCI publication                                                                             | `charts/ech0/*`, `charts/ech0/values.yaml`                                                           |
| Platforms              | Release builds Linux amd64/arm64 (musl baseline ISA), multi-arch images                                                                                                                                                                                                                                                | `.github/workflows/release.yml`                                                                      |
| DB                     | SQLite only (`ECH0_DB_TYPE` other → startup failure), WAL, busy timeout 5 s, `synchronous=NORMAL`, `txlock=immediate`                                                                                                                                                                                                  | `internal/database/database.go`, `docs/usage/configuration.md`                                       |
| Migrations             | GORM auto-migrate plus numbered legacy migrators: drop inboxes, drop `users.password`, collapse owner role, drop `fav_count`, time normalization UTC/unix, storage time validation, extension orphan cleanup, artifact directory move                                                                                  | `internal/database/migration/*`, `internal/model/common/common.go` keys                              |
| Health                 | `GET /healthz` → `{code, msg, data:{status:"ok",version}}` (public, outside `/api`)                                                                                                                                                                                                                                    | `internal/handler/common/common.go`, `internal/router/resource.go`                                   |
| Logging                | `log/slog` with JSON or console (tinted), lumberjack rotation (100 MB, 5 backups, 30 days, gzip), ring buffer for streaming, TUI log stream, recent-entries cap, drop policy                                                                                                                                           | `internal/config/config.go`, `pkg/log/*`                                                             |
| Request budget         | 300 req/min anonymous per IP, 600/min per user; sign-in 30/15 min IP + 10/15 min account; signup 10/h; route limits (reactions 10 rps burst 20, MCP 20/40, OAuth register 5/10, token 10/20, device owner 5/min); 429 + `Retry-After`; proxy-aware client IP                                                           | `internal/ratelimit/ratelimit.go`, `internal/middleware/ratelimit.go`, `internal/clientip/*`         |
| Captcha                | Built-in Cap proof-of-work server under `/api/cap/*`, difficulty/challenge/TTL/rate-limit envs, optional CORS and real-IP header                                                                                                                                                                                       | `internal/captcha/*`, `internal/config/config.go`                                                    |
| SSRF                   | Egress guard validates scheme (no userinfo), blocks loopback/private/CGNAT/reserved at validate and dial time, revalidates redirects, cap on redirects; used by Connect, webhooks, OAuth CIMD, website title scraping; `ECH0_EGRESS_ALLOW_PRIVATE` for local dev only                                                  | `pkg/egress/*`, `internal/service/connect/*`, `internal/service/common/common.go`                    |
| Media exposure         | Unauthenticated `/api/files/*` limited to five media prefixes; artifacts (snapshots/capsules/tmp) moved outside the served tree; downloads require admin auth                                                                                                                                                          | `internal/storage/publicfs.go`, `internal/migrator/artifact/*`                                       |
| CORS / origin          | Global CORS; MCP `OriginGuard` with allowlist + same-origin; OAuth2 CORS origins; `ECH0_WEB_CORS_ALLOWED_ORIGINS`                                                                                                                                                                                                      | `internal/middleware/cors.go`, `origin.go`, `internal/router/mcp.go`                                 |
| CSRF-ish               | Refresh cookie SameSite=Lax, path-scoped; admin actions need bearer session; no CSRF token                                                                                                                                                                                                                             | `internal/util/cookie/cookie.go`                                                                     |
| Maintenance write lock | `WriteGuard` returns 503 + `Retry-After: 30` for writes while DB is marked locked — the capability exists but no caller enables it (dead code)                                                                                                                                                                         | `internal/middleware/maintenance.go`; no `EnableWriteLock` callers                                   |
| Backup semantics       | Web export job (snapshot/capsule) with consistent `VACUUM INTO` DB copy; local snapshot dir keeps only latest; S3 snapshot prefix keeps 3; scheduled snapshots bypass the job row                                                                                                                                      | `internal/migrator/snapshot/*`, `internal/task/scheduled/snapshot.go`, `docs/dev/snapshot-design.md` |
| Restore semantics      | `import snapshot --yes` unpacks and runs the `ech0` importer, which inserts with `ON CONFLICT DO NOTHING` (content merge, settings only reported); it is **not** a live DB replacement and there is no zero-downtime restore. Full disaster recovery = stop and replace `data/` from the zip.                          | `internal/migrator/importer/ech0/importer.go`, `internal/cli/snapshot.go`                            |
| API docs               | Huma-generated OpenAPI at `/api/openapi.json`/`.yaml`, interactive `/api/docs` with Stoplight (CDN) or Scalar (self-hosted, gzipped embed)                                                                                                                                                                             | `internal/handler/humares/docs.go`, `internal/router/huma.go`                                        |

---

## 10. Small details worth stealing (25)

1. **Draft TTL + restore prompt** — 600 ms debounce, 24 h expiry, flush on page hide, confirm before restoring. `web/src/stores/editor/useDraftModule.ts`
2. **Publish as public/private as two explicit choices** instead of a toggle that users forget. `TheEditorButtons.vue`
3. **Reaction drag-pick** — press the pill and drag onto an emoji; release off-target = no reaction. `TheEchoReactions.vue`
4. **Emoji burst with reduced-motion kill switch** — five particles, random drift/blur, only on add. same
5. **Reaction pill caps at 3 emoji + total and drops the word count below 360 px** so the meta row never wraps. `TheEchoMeta.vue`
6. **Teleported action menu with keyboard nav** — one open menu globally, flips above trigger, closes on scroll/resize/route, disabled rows stay visible with the reason. `echo/EchoActionMenu.vue`
7. **Device-code approval as an 8-cell OTP** with paste, gap-preserving backspace, “Character n of 8”, auto-lookup on completion, countdown, success rings before the receipt. `BaseOtpInput.vue`, `DeviceView.vue`
8. **Viewport-derived feed page size** — fills the screen in one request instead of chasing the sentinel. `web/src/utils/timeline.ts`
9. **Cursor-chain restore in one request** — page + cursor chain stored under the filter signature; a chain from another query is discarded. `TheEchos.vue`
10. **Scroll-anchor opt-out on the feed tail** so appended pages don’t trigger a page-chasing loop. `TheEchos.vue`
11. **Load-more retries on its own** (1 s, 3 s) before showing a retry button. same
12. **Server-rendered SEO head for an SPA** — per-route table, article OG, JSON-LD, `<noscript>` body, private ids answer 404. `internal/handler/web/seo.go`
13. **RSS content negotiation** — one URL, Atom to readers, server-rendered HTML landing page to browsers, `Vary: Accept`. `internal/handler/common/common.go`
14. **Theme applied before first paint** by an inline script, with `theme-color`/`color-scheme` synced and a View Transition theme toggle. `web/index.html`, `stores/theme.ts`
15. **“Sunny” theme has a falling-leaves video atmosphere**, lazily imported only when selected. `App.vue`
16. **Hand-drawn seeded frame** — deterministic dashed stroke sampled from the real element size, reused by onboarding, init, preview. `TheSketchFrame.vue`
17. **Onboarding checklist derived from live state** (not stored progress) with one-click actions and a dismiss. `useSiteOnboarding.ts`, `TheOnboardingChecklist.vue`
18. **First-echo card only when total = 1 and the post is public** — a private first post isn’t shareable. `useSiteOnboarding.ts`
19. **Command palette shows an active-filter count badge and uses draft state** until Apply. `TheCommandPalette.vue`
20. **Filter chips strike through on hover** to signal removal. `TheFilter.vue`
21. **Uploader compression savings badge** (`−37%` with before/after tooltip) and never marks a failed compression as success. `TheUploader.vue`
22. **Paste screenshots into the uploader** anywhere on the page. same
23. **Attachment reorder is a real drag** and syncs immediately in update mode. same
24. **Image aspect ratio is reserved from stored dimensions** to avoid CLS; fallback 4:3 until load. `TheImageGallery.vue`
25. **Video hover preview with a countdown chip** that becomes “Paused”, click unmutes _and_ replays in the same gesture. `media/video/TheVideoPlayer.vue`
26. **Music card with word-level karaoke lyrics + translation** and Media Session metadata. `MusicPlayerCard.vue`
27. **Cron editor with presets + human sentence + raw expression**. `CronScheduleEditor.vue`
28. **About page has a draggable logo sticker that springs back**. `views/about/modules/AboutPage.vue`
29. **Comment reply jump flashes the target comment** for 1.6 s. `TheComment.vue`
30. **Private posts are 404 to anonymous visitors at the HTML level**, not just hidden in the feed. `internal/handler/web/seo.go` `publicEcho`

---

## 11. Explicitly not a feature (and doc drift)

| Not a feature                                               | Evidence / nuance                                                                                                                                  |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Server-side drafts**                                      | Drafts live only in browser localStorage (`useDraftModule.ts`); no draft status/table in `internal/model/echo`.                                    |
| **Scheduled publishing**                                    | No scheduler/publish-at column; `created_at` is settable at create time only (`EchoUpsertDto`), which allows backdating but not future scheduling. |
| **Post versioning / edit history / “edited” badge**         | No history table, no `updated_at` on echoes, no edited marker; edits preserve author and timestamp (`UpdateEcho`).                                 |
| **Per-post language / multilingual content**                | Echo has a single `content`; i18n applies to UI and server messages only.                                                                          |
| **Pinned posts**                                            | No pin field; only comments have a `hot` flag (badge + filter, not ordering).                                                                      |
| **Soft delete / trash / restore**                           | Echoes, comments, users, files are hard-deleted; user model comment says “no soft-delete state to restore from”.                                   |
| **Post reactions beyond the 7 fixed emoji**                 | `ReactionEmojis` is a fixed catalog; no custom emoji, no per-emoji customization.                                                                  |
| **Comment editing / comment likes / member self-delete**    | Routes only expose status/hot/delete (admin), create.                                                                                              |
| **Email verification, password reset, MFA/TOTP**            | No routes or UI; only passkeys/OAuth as alternate sign-in.                                                                                         |
| **ActivityPub / WebFinger / federated inbox**               | None; “federation” means Connect + Hub over the public REST API. Legacy inbox tables are dropped.                                                  |
| **Symmetric instance-to-instance auth**                     | Connect is just a stored URL; peers are read publicly; only reactions are proxied.                                                                 |
| **Write access from Hub**                                   | Standalone hub is read-only; in-app hub only proxies reactions.                                                                                    |
| **Multi-user workspaces / granular permissions**            | Two roles, ≤~5 accounts; private posts are shared by all signed-in users, not isolated per account.                                                |
| **Non-admin access tokens**                                 | Token minting/deletion is admin-only even though scopes are fine-grained (`internal/access/service.go` requires `IsAdmin`).                        |
| **OAuth auto-registration / multi-provider at once**        | OAuth login requires a pre-bound identity; one OAuth2 provider configured at a time.                                                               |
| **Full-text search engine**                                 | SQL `LIKE` substring search plus optional vector search; no inverted index, no operators.                                                          |
| **Dedicated tag pages / pretty URLs**                       | Tag filtering is in-place store state; no `/tag/:slug` route (only deprecated API `/echo/tag/:tagid`).                                             |
| **JSON Feed / XML sitemap index / paginated sitemap**       | Only Atom `/rss`; sitemap is a single 50 k-capped urlset.                                                                                          |
| **Offline PWA / service worker caching (main app)**         | Manifest + icons only; no SW registration in `web/`. (The separate `hub/` app does use vite-plugin-pwa.)                                           |
| **OS-following dark mode**                                  | Theme is an explicit 3-state choice persisted in localStorage.                                                                                     |
| **Server-side image resize/thumbnails/EXIF orientation**    | Only `DecodeConfig` dimensions; compression is client-side.                                                                                        |
| **CPU/memory/disk dashboard, queue/DB console, audit log**  | Dashboard is content counts + visitor PV/UV + 7-day charts only.                                                                                   |
| **Verified restore / zero-downtime restore from the panel** | Web panel only exports and schedules snapshots; restore is CLI-only and implemented as an idempotent merge importer.                               |
| **Windows release binaries**                                | Go code is portable, but `release.yml` builds Linux amd64/arm64 only (README’s “Windows” claim is stale).                                          |
| **Swagger UI at `/swagger/index.html`**                     | Docs mention it; actual routes are `/api/docs`, `/api/openapi.json                                                                                 | yaml`. |
| **Inbox / in-app notifications**                            | Legacy `inbox` tables are dropped; only SMTP comment mail exists.                                                                                  |
| **CLI `backup` command**                                    | Removed; CLI now has `export/import snapshot` and `capsule`, despite `docs/dev/snapshot-design.md` saying “web only, no CLI”.                      |
| **Agent discovery `Agentmap:` robots line**                 | Code comment in `GetRobotsTxt` explains it was removed as invalid RFC 9309; only `Sitemap:` is emitted.                                            |

**README/docs drift worth flagging:** README FAQ says private echoes are visible to “author and administrators”, but the code and `docs/dev/roles-and-permissions.md` say **all signed-in users**; README claims Windows support and a TUI for full management; `docs/usage/mcp-usage` claims only `POST /mcp` (code registers POST/GET/DELETE, with GET/DELETE rejected by the protocol layer); `site/docs` still mentions an “Inbox” editor mode that no longer exists.

---

## Appendix — API surface (feature map)

**Huma operations** (all under `/api`, grouped by tag; `★` = destructive-capable):

- **Init**: `GET /init/status`, `POST /init/owner`
- **Auth**: `POST /oauth/{provider}/bind`, `GET /oauth/info`, `GET /passkeys`, `DELETE /passkeys/{id}★`, `PUT /passkeys/{id}`
- **Common**: `GET /heatmap`, `GET /hello`, `GET /website/title`
- **Echo/Reaction/Tag**: `GET /reactions`, `PUT|DELETE /echo/{id}/reactions/{emoji}`, `GET /tags`, `POST /echo/query`, `GET|POST /echo/page` (deprecated), `GET /echo/tag/{tagid}` (deprecated), `GET /echo/today`, `GET /echo/hot`, `GET /echo/random`, `GET /echo/onthisday`, `GET /echo/{id}`, `POST /echo`, `PUT /echo`, `DELETE /echo/{id}★`, `POST /tag`, `DELETE /tag/{id}★`
- **Connect**: `GET /connect`, `GET /connect/list`, `GET /connects/info`, `GET /connects/health`, `POST /connects`, `DELETE /connects/{id}★`
- **User**: `POST /register`, `GET /users`, `GET /user`, `PUT /user`, `DELETE /user/{id}★`, `PUT /user/status/{id}`, `PUT /user/admin/{id}`
- **Settings**: `GET /settings`, `GET /oauth2/status`, `GET /passkey/status`, `GET /agent/info`, `PUT /settings`, `GET|PUT /s3/settings`, `POST /s3/settings/test`, `GET|PUT /oauth2/settings`, `GET|PUT /passkey/settings`, `GET|POST /webhook`, `PUT|DELETE /webhook/{id}★`, `POST /webhook/{id}/test`, `GET|POST /snapshot/schedule`, `GET|PUT /agent/settings`, `POST /agent/settings/test`, `GET|PUT /embedding/settings`, `GET|POST /access-tokens`, `DELETE /access-tokens/{id}★`
- **File**: `GET /files`, `GET /file/tree`, `GET /file/{id}`, `PUT /file/{id}/meta`, `POST /files/external`, `DELETE /file/{id}★`, `PUT /files/presign`
- **Dashboard**: `GET /system/check-update`, `GET /system/logs`, `GET /system/visitor-stats`
- **Copilot**: `GET /agent/recent`, `GET|DELETE /chat/session`, `POST /chat/answer`
- **Comment**: `GET /comments/form`, `GET /comments`, `GET /comments/public`, `POST /comments`, `POST /comments/integration`, `GET /panel/comments`, `GET /panel/comments/{id}`, `PATCH /panel/comments/{id}/status`, `PATCH /panel/comments/{id}/hot`, `DELETE /panel/comments/{id}★`, `POST /panel/comments/batch★`, `GET|PUT /panel/comments/settings`, `POST /panel/comments/settings/test-email`
- **Migration**: `POST /migration/start`, `GET /migration/status`, `POST /migration/cancel`, `POST /migration/cleanup★`, `POST /migration/export`, `GET /migration/export/status`, `POST /migration/export/cancel`
- **Embedding**: `POST /embedding/reindex`, `GET /embedding/reindex/status`, `POST /embedding/reindex/cancel`
- **MCP**: `GET /mcp/manifest`

**Raw Gin routes**: `/api/login`, `/api/passkey/login/begin|finish`, `/api/auth/refresh|logout|exchange`, `/api/auth/device/code|token`, `/api/auth/device/pending|approve`, `/api/passkey/register/begin|finish`, `/oauth/:provider/login|callback`, `/api/cap/*`, `/api/files/upload`, `/api/file/stream`, `/api/file/:id/stream`, `/api/files/*` (static media), `/api/migration/upload`, `/api/migration/export/download`, `/api/system/logs/stream` (SSE), `/ws/system/logs` (WS), `/api/consent`, `/api/consent/approve`, `/mcp` (POST/GET/DELETE), `/.well-known/oauth-protected-resource[/mcp]`, `/.well-known/oauth-authorization-server`, `/oauth/authorize`, `/oauth/token`, `/oauth/register`, `/robots.txt`, `/llms.txt`, `/.well-known/ard.json`, `/.well-known/ai-catalog.json`, `/mcp/server-card`, `/sitemap.xml`, `/rss`, `/healthz`, `/api/openapi.json|yaml`, `/api/docs`, `/api/_catalog`, and the SPA catch-all with per-route SEO.
