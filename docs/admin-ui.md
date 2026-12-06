# Admin UI

The admin is a local-only Astro app (`apps/cms`). It reads and writes the same
D1 database as the public site, but it is never deployed. This page records the
screen map and the conventions the UI follows.

## Screens

| Route                | Purpose                                           |
| -------------------- | ------------------------------------------------- |
| `/admin/`            | Overview: counts, attention list, recent activity |
| `/admin/articles/`   | Article list, filters, bulk actions, mobile cards |
| `/admin/new/`        | New article editor                                |
| `/admin/[id]/`       | Article editor: content, SEO, cover, history      |
| `/admin/categories/` | Category CRUD with inline rename                  |
| `/admin/series/`     | Series CRUD, ordered articles, reorder controls   |
| `/admin/snippets/`   | Reusable MDX snippets with a live preview         |
| `/admin/documents/`  | JSON document list and editor                     |
| `/admin/files/`      | Markdown import, content files, Git mirror        |
| `/admin/media/`      | Upload, WebP conversion, copy URL/Markdown        |
| `/admin/media/<key>` | Alt text, usage, replace with rewrite, delete     |
| `/admin/site/`       | Site identity and preview                         |
| `/admin/appearance/` | Six-colour palettes and live preview              |
| `/admin/quality/`    | Content lint, broken links, external checks       |
| `/admin/redirects/`  | 301 management                                    |
| `/admin/webhooks/`   | IndexNow and signed outbound hooks                |

`/admin/apparence/` (French slug) is a permanent 301 to `/admin/appearance/`.

## Conventions

- **Monochrome first.** Status chips use `StatusBadge` (`published`, `draft`,
  `warning`, `danger`, `neutral`). `destructive` is reserved for real errors and
  destructive actions.
- **Forms.** Use `ui-sdk` `Field`, `FieldLabel`, `Input` and `Textarea` inside
  React islands. Native selects keep the `.select` class. Textareas use
  `.textarea`, never `.input`.
- **Confirmations.** One `ConfirmHost` in `AdminLayout` owns the ui-sdk overlay
  store. Call `confirmAction()` from `apps/cms/src/lib/confirm.ts`; it works in
  both Astro scripts and React islands. The unsaved-navigation guard stays
  native because `beforeunload` cannot be styled.
- **Motion.** 120 ms colour/opacity transitions and a subtle press scale. No
  entrance animations on lists or page load; `prefers-reduced-motion` is
  respected.
- **Responsive.** Check 320, 390, 768 and 1440 px. Tables hide low-priority
  columns on small screens; destructive row actions stay reachable. Long paths
  and URLs use `break-all`.
- **Dark mode.** Colours come from the shadcn tokens in
  `apps/cms/src/styles/admin.css`. Never hardcode a hex value in a component.
- **Ordering.** Series reordering uses explicit `↑`/`↓` buttons with named
  accessible labels, not drag-and-drop: it stays keyboard operable and the e2e
  test can target each move.
- **Insertion.** The article editor's **Insert** menu is the only component
  picker; typing `/` in an empty block opens it. Templates live in
  `apps/cms/src/lib/insert-templates.ts`: one per registered component, valid
  MDX, with placeholder text the author replaces.
- **Remote mode.** `admin:prod` serves the admin through Wrangler's remote proxy.
  `/admin/api/environment/` reports `remote` and `e2e`, the layout shows a
  production banner, and the CMS e2e's global setup only accepts a stack started
  by `bun run e2e:cms` (the `PZZ_E2E` marker). The suite creates and deletes
  content; it only runs on that local stack.
- **Cache.** The admin is localhost-only. There is no auth; do not add one
  without an ADR.

## Commands

```bash
bun run dev          # site + admin on local D1/R2
bun run e2e:cms      # clean local state, start the stack, run CMS e2e, reset
bun run check        # Biome + both typechecks + unit tests
bun run build:cms    # admin build only; stop `bun run dev` first
```

`bun run e2e:cms` refuses to start if ports 8787/8788 are already in use. It
deletes `.wrangler/state` before and after the run, so local test data never
leaks between runs. Pass Playwright arguments after `--`:

```bash
bun run e2e:cms -- tests/cms/a11y.spec.ts
```

## Known limits

- Media alt text is set at upload time; there is no `PATCH` endpoint to edit it
  later.
- `bun run media:gc` targets the remote bucket; there is no local cleanup
  command.
- Clicking an in-admin link with unsaved article changes uses the browser
  confirmation, not the shared styled dialog.
- The article body is edited with MDXEditor, whose toolbar has its own styles;
  only contrast fixes are applied in `admin.css`.
