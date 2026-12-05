/**
 * Guarded deploy: site only, verified, with the identity and migrations checked
 * first.
 *
 *   bun run deploy             # full deploy + verify
 *   bun run deploy --dry-run   # checks + build, no upload
 *   bun run deploy --skip-verify
 */
import { existsSync, readFileSync } from "node:fs";
import { basename } from "node:path";
import { parseSiteConfig } from "@pzz-cms/core";
import { d1Query } from "./lib/d1";
import { configIssues, hasPendingMigrations, identityIssues } from "./lib/deploy-guard";

const dryRun = process.argv.includes("--dry-run");
const skipVerify = process.argv.includes("--skip-verify");
const config = existsSync("apps/site/wrangler.local.jsonc")
  ? "apps/site/wrangler.local.jsonc"
  : "apps/site/wrangler.jsonc";
const configFile = basename(config);

function fail(message: string): never {
  console.error(`\n[deploy] ${message}\n`);
  process.exit(1);
}

function run(args: string[], label: string, env: Record<string, string> = {}): void {
  console.log(`\n[deploy] ${label}`);
  const result = Bun.spawnSync(args, {
    stdout: "inherit",
    stderr: "inherit",
    env: { ...process.env, ...env },
  });
  if (result.exitCode !== 0) fail(`${label} failed (exit ${result.exitCode}).`);
}

if (!existsSync(config)) fail(`No site config found at ${config}.`);
const issues = configIssues(readFileSync(config, "utf8"), config);
if (issues.length > 0) fail(issues.join("\n"));

console.log(`[deploy] config: ${config}`);
console.log("[deploy] reading the site identity from D1…");
let identity: ReturnType<typeof parseSiteConfig>;
try {
  const rows = d1Query<{ value: string }>("SELECT value FROM settings WHERE key = 'site'", config);
  identity = parseSiteConfig(rows[0]?.value ?? null);
} catch (error) {
  fail(
    `Could not read D1. Are you logged in with \`bunx wrangler login\`?\n${
      error instanceof Error ? error.message : String(error)
    }`,
  );
}
const urlIssues = identityIssues(identity.url);
if (urlIssues.length > 0) fail(urlIssues.join("\n"));
console.log(`[deploy] site: ${identity.name} — ${identity.url}`);

console.log("[deploy] checking remote migrations…");
const migrations = Bun.spawnSync(
  ["bunx", "wrangler", "d1", "migrations", "list", "DB", "--remote", "--config", config],
  { stdout: "pipe", stderr: "pipe" },
);
if (migrations.exitCode !== 0) {
  fail(`Could not list migrations.\n${migrations.stderr.toString().trim()}`);
}
const pending = hasPendingMigrations(migrations.stdout.toString());
if (pending === null) {
  fail(`Unrecognized migration output.\n${migrations.stdout.toString().trim()}`);
}
if (pending) {
  fail(
    `Remote migrations are pending. Run:\n  bun run db:migrate:remote\n  (or \`bun run db:migrate:remote --check\` to list them)`,
  );
}

run(["bun", "scripts/fonts.ts", `--config=${config}`], "regenerating fonts");
run(["bun", "run", "build:site"], "building the site", { SITE_WRANGLER_CONFIG: configFile });

if (dryRun) {
  console.log(`\n[deploy] dry run: checks and build passed, nothing was uploaded.\n`);
  process.exit(0);
}

run(
  ["bunx", "wrangler", "deploy", "--config", "apps/site/dist/server/wrangler.json"],
  "uploading the site Worker",
);

if (!skipVerify) {
  run(["bun", "scripts/verify-deploy.ts", identity.url], `verifying ${identity.url}`);
}

console.log(`\n[deploy] done. Site: ${identity.url}\n`);
