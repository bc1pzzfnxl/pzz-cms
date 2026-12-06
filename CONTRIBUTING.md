# Contributing

## Setup

```bash
bun install
bun run dev            # site + admin, local D1/R2
bun run dev:cms        # local admin only
bun run admin:prod     # admin against production D1/R2 (explicit)
```

Bun is the only supported package manager. Do not use npm, pnpm or Yarn.
The dev workers need Node.js: `wrangler dev` cannot run under Bun.

The CMS is local-only and unauthenticated; the public site has no admin
routes. See [`docs/spec/split-site-cms.md`](./docs/spec/split-site-cms.md) for
the app layout and [`docs/admin-ui.md`](./docs/admin-ui.md) for the admin
screens and conventions.

## Before you push

A pre-commit hook runs Biome, the typecheck and the unit tests. You can run the
same checks by hand:

```bash
bun run check
bun run e2e:cms   # CMS e2e from a clean local D1/R2
```

A change is done only when its checks pass (typecheck, lint, tests). For a
change that touches `apps/cms`, run `bun run e2e:cms` as well; it refuses to
start while `bun run dev` is running. The CMS suite is destructive by design:
it creates, renames and deletes content. It only runs on the stack started by
`bun run e2e:cms` (marker `PZZ_E2E`), and refuses a remote admin; never point it
at production.

## Template vs deployment

`pzz-cms` is the upstream template; each site is a deployment. Read
[`docs/deployment.md`](./docs/deployment.md) before syncing code:
never copy `site.ts`, Wrangler config, secrets, content or generated assets
between the two, and never sync `apps/cms` into a deployment.

## Authoring a slug page

See [`docs/slug.md`](./docs/slug.md) for the render pipeline (admin compile,
Worker SSR), the MDX rules, and the checklist for adding a component.

## Commits

[Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`,
`docs:`, `refactor:`, `test:`, `chore:`. Keep each commit focused on one change.

Branches: `feat/<slug>`, `fix/<slug>`, `chore/<slug>`.

### Pull requests

1. Branch from `main`.
2. Run `bun run check` (or let the pre-commit hook do it).
3. Open the pull request against `main`; CI runs lint, typecheck, unit tests,
   both builds, the site e2e and the CMS e2e.
4. Merge with a squash merge, so `main` keeps one commit per change.

## Code style

- TypeScript with `strict`. Type every public boundary.
- Biome formats and lints. Run `bun run lint:fix` before committing.
- Docs, comments and identifiers in English. Admin UI copy is English; article
  content stays in the site language.
- Prefer deep modules: a large surface of behaviour behind a small interface.

## Data policy

Never commit an article, Markdown content, image, database dump or secret. The
repository is public and holds code only. Local content lives in D1/R2 and the
throwaway `.wrangler/state` directory (gitignored).
