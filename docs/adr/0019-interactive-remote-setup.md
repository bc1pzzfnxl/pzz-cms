# 0019 — Interactive remote setup

- **Status**: accepted
- **Date**: 2026-12-06

## Context

A fresh clone had no path from an empty Cloudflare account to a working deploy:
the user had to create D1/R2 in the dashboard or CLI, copy ids into two
gitignored files, apply migrations, write the identity, and only then run the
guarded deploy. The manual steps were the main source of setup errors.

## Decision

`bun run setup:remote` (scripts/setup-remote.ts) is an interactive, idempotent
setup:

1. requires a logged-in Wrangler session;
2. asks for the site name, canonical URL, Worker name, locale, author and
   optional contact email;
3. lists existing D1 databases and R2 buckets, or creates new ones named from
   the site slug;
4. writes `apps/site/wrangler.local.jsonc` and
   `apps/cms/wrangler.local.jsonc` from the committed templates, keeping the
   comments and replacing only the Worker name, database name/id and bucket;
5. applies the remote migrations;
6. writes the initial `settings.site` row with the requested identity.

It supports `--dry-run` (plan only), `--yes` (skip the confirmation), and direct
flags for non-interactive use: `--name`, `--url`, `--worker`, `--locale`,
`--author`, `--author-url`, `--email`, `--d1`, `--r2`.

The real ids stay in gitignored files. The script never commits, and the
committed Wrangler templates keep placeholders.

## Consequences

- The first-run path is one command plus a confirmation; no hand-edited JSON.
- Re-running it updates the local configs and the identity without recreating
  resources (choose existing entries).
- The identity write uses a single escaped SQL upsert; the site reads it at the
  next request, without a deploy.
- `setup:remote` is the remote counterpart of the local `setup`; the local path
  stays Cloudflare-free.
- Migrations can be re-applied later with `bun run db:migrate:remote`
  (`--check` lists them, `--yes` skips the confirmation).
- Pure rendering/identity helpers live in `scripts/lib/setup.ts` and are unit
  tested. The interactive network flow remains manual/acceptance tested.
