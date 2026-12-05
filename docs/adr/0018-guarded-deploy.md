# 0018 — Guarded deploy

- **Status**: accepted
- **Date**: 2026-12-06

## Context

`bun run deploy` was a shell one-liner. The template used the committed
placeholder Wrangler config, the blog hardcoded `https://bc1pzzfnxl.com` for
verification and disabled TLS validation with `NODE_TLS_REJECT_UNAUTHORIZED=0`.
A deploy could therefore target the wrong database, publish `example.com`
canonicals, or skip the post-deploy check.

## Decision

`scripts/deploy.ts` is the only deploy path, in the template and every
deployment.

Before uploading it:

1. resolves `apps/site/wrangler.local.jsonc`, else `apps/site/wrangler.jsonc`;
2. refuses placeholder D1 ids, the template Worker name, or a missing DB/MEDIA
   binding;
3. reads `settings.site` from remote D1 (fallback `site.ts`) and refuses
   `example.com`, a path, or an invalid origin;
4. lists remote migrations and refuses when any is pending;
5. runs `fonts` with the same config, then builds with `SITE_WRANGLER_CONFIG`;
6. deploys the built site config only (`apps/site/dist/server/wrangler.json`);
7. runs `verify-deploy` against the identity URL.

`--dry-run` stops after the build. `--skip-verify` is the only escape hatch,
for a network outage.

`NODE_TLS_REJECT_UNAUTHORIZED=0` is removed. If a machine intercepts TLS, use
`NODE_EXTRA_CA_CERTS` locally instead of disabling validation globally.

## Consequences

- A deploy either targets the intended database and canonical URL, or stops
  before uploading.
- The hardcoded deployment URL and the TLS bypass disappear from the blog.
- A pending migration blocks the deploy; the error prints the exact
  `wrangler d1 migrations apply` command.
- The guard is pure text/URL logic in `scripts/lib/deploy-guard.ts` and is unit
  tested; the network checks are Wrangler commands.
- `db:migrate:remote` remains a separate command (lot 2c); deploy does not
  mutate the schema.
