# 0021 — Cloudflare Workers Builds from build variables

- **Status**: accepted
- **Date**: 2026-12-29

## Context

Cloudflare Workers Builds clones only the Git repository. The real Wrangler
config with the deployment Worker name and D1 id lives in a gitignored
`apps/site/wrangler.local.jsonc`, so Workers Builds only saw the template
config with placeholders and could not upload the site. Committing the
deployment identity to the public template would leak real ids and break its
reusability; hard-coding it in a deployment copy of a tracked config makes
upstream syncs conflict.

## Decision

`bun run build:cloudflare` (`scripts/cloudflare-build.ts`) is the Workers
Builds entry point:

1. read the committed `apps/site/wrangler.jsonc` template;
2. render `apps/site/wrangler.cloudflare.jsonc` (gitignored) from build
   variables:
   - required: `CLOUDFLARE_WORKER_NAME`, `CLOUDFLARE_D1_DATABASE_ID`;
   - optional: `CLOUDFLARE_D1_DATABASE_NAME`, `CLOUDFLARE_R2_BUCKET`
     (default to the template values);
3. reject missing, malformed or placeholder values with the deploy guards;
4. run `build:site` with `SITE_WRANGLER_CONFIG=wrangler.cloudflare.jsonc`.

Workers Builds then deploys the generated adapter config with
`bunx wrangler deploy --config apps/site/dist/server/wrangler.json`. The
template config, setup script and public repository stay free of real ids and
site-specific names.

## Consequences

- A deployment sets its Worker name and D1 id once in Cloudflare build
  variables; no config file with ids is committed.
- `scripts/lib/cloudflare.ts` holds the pure validation/rendering logic and is
  unit tested; `scripts/cloudflare-build.ts` is the thin CLI wrapper.
- Local `bun run setup`/`bun run dev` and `bun run deploy` keep using
  `wrangler.local.jsonc`; `build:cloudflare` is only for the Cloudflare build.
- Workers Builds does not run tests or migrations; apply D1 migrations before
  pushing schema-dependent code, and keep a test gate if desired.
