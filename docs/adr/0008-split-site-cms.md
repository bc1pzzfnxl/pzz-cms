# 0008 — Split the site and the CMS into two apps

- **Status**: accepted
- **Date**: 2026-10-29

> **Update 2026-12-06.** The split and the no-auth decision still hold. The
> local dev workflow changed after this ADR: `bun run dev` now starts both apps
> against local D1/R2, `bun run dev:cms` is the local admin only, and
> `bun run admin:prod` is the explicit opt-in for production bindings. The
> `wrangler dev --remote` lines below describe the original cutover, not the
> current default.
>
> A deployment may also be the **single-repo variant**: it keeps `apps/cms` next
> to `apps/site` and `content/`, and syncs the template with
> `git merge upstream/main`. The admin is never deployed in either variant, and
> the destructive CMS e2e only runs through `bun run e2e:cms` (the `PZZ_E2E`
> marker). See `docs/deployment.md`.

## Context

The admin (React + MDXEditor + better-auth + Tailwind) shipped inside the same
Astro app as the public site and was deployed on the same Worker. It enlarged
the public bundle and exposed an auth surface (password sign-in, Cloudflare
Access JWT verification, secrets) on the public internet.

The author works alone and edits from one machine. The content itself already
lives in Cloudflare (D1/R2).

## Decision

Split the repository into bun workspaces:

- `apps/site` (`@pzz-cms/site`) — the public site. The **only deployable app**.
- `apps/cms` (`@pzz-cms/cms`) — the admin. **Never deployed**. It originally
  ran with `wrangler dev --remote` and wrote directly to production D1/R2;
  today the default is local D1/R2 and `admin:prod` is the explicit remote mode
  (see the update above).
- `packages/core` (`@pzz-cms/core`) — the shared content module, helpers and
  MDX components.

All auth is removed — better-auth, jose, Access JWT, login/setup/password pages,
secrets — "as if it had never existed". Localhost is the security boundary.

Builds are split by command, not by flag inside one app:

- `bun run build:site` / `bun run build:cms`
- Originally: `bun run dev` (site on a local D1) / `bun run dev:cms` (admin on
  `--remote`). Current: `bun run dev` starts both on local D1/R2, and
  `admin:prod` is the remote mode.

Turborepo was considered and deferred: at two apps plus one package, bun's
`--filter` already gives parallel, dependency-ordered execution, while turbo's
cache wins need more contributors and packages (see
`docs/research/turborepo.md`).

## Consequences

- The public Worker shrinks to Astro + D1/R2 + Tailwind; React, the editor and
  auth leave its bundle. No auth routes, no secrets.
- Editing requires the author's machine with Cloudflare auth (wrangler login).
  Remote editing is gone.
- A site-only deployment repository (`my-blog-deploy`) contains `apps/site` +
  `packages/core` only. The single-repo variant keeps `apps/cms` and `content/`
  and merges the template; see the update above.
- Better-auth tables (`user`, `session`, `account`, `verification`) are dropped
  from production D1 and the `AUTH_*`/`BETTER_AUTH_*` secrets removed at cutover
  (runbook in `docs/backup.md`).
- CI covers both apps; the CMS e2e runs against a local D1, never `--remote`.
- Supersedes ADR 0003 (Cloudflare Access) and ADR 0007 (passkey auth).

See `docs/spec/split-site-cms.md` for the full plan.
