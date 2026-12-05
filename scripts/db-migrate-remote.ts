/**
 * Apply the D1 migrations to the remote database.
 *
 *   bun run db:migrate:remote --check   # list only, exit 1 when something is pending
 *   bun run db:migrate:remote           # warn, confirm, apply, verify
 *   bun run db:migrate:remote --yes     # skip the confirmation
 *
 * Wrangler migrations can drop or rewrite data (`--remote` is the production
 * database), hence the explicit confirmation. The real database id stays in a
 * gitignored Wrangler config.
 */
import { existsSync } from "node:fs";
import { basename } from "node:path";
import { createInterface } from "node:readline/promises";
import { hasPendingMigrations } from "./lib/deploy-guard";

const checkOnly = process.argv.includes("--check");
const assumeYes = process.argv.includes("--yes");
const configArg = process.argv
  .find((arg) => arg.startsWith("--config="))
  ?.slice("--config=".length);
const config =
  configArg ??
  (existsSync("apps/site/wrangler.local.jsonc")
    ? "apps/site/wrangler.local.jsonc"
    : "apps/site/wrangler.jsonc");

function fail(message: string): never {
  console.error(`\n[db:migrate] ${message}\n`);
  process.exit(1);
}

function listMigrations(): string {
  console.log(`[db:migrate] listing remote migrations (${config})…`);
  const result = Bun.spawnSync(
    ["bunx", "wrangler", "d1", "migrations", "list", "DB", "--remote", "--config", config],
    { stdout: "pipe", stderr: "pipe" },
  );
  if (result.exitCode !== 0) {
    fail(
      `Could not list migrations. Are you logged in with \`bunx wrangler login\`?\n${result.stderr
        .toString()
        .trim()}`,
    );
  }
  return result.stdout.toString();
}

function pendingFrom(output: string): boolean {
  const pending = hasPendingMigrations(output);
  if (pending === null) {
    fail(`Unrecognized migration output:\n${output.trim()}`);
  }
  return pending;
}

if (!existsSync(config)) fail(`No Wrangler config found at ${config}.`);

const before = listMigrations();
const pending = pendingFrom(before);
if (!pending) {
  console.log(`\n[db:migrate] ${basename(config)} is up to date. Nothing to apply.\n`);
  process.exit(0);
}

if (checkOnly) {
  console.log(`\n${before.trim()}\n`);
  fail("Remote migrations are pending. Run `bun run db:migrate:remote` to apply them.");
}

console.log(`\n${before.trim()}\n`);
console.log(
  "[db:migrate] WARNING: this writes to the remote D1 and a migration can drop or rewrite data.",
);
if (!assumeYes) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = (await rl.question("Apply these migrations now? [y/N]: ")).trim().toLowerCase();
  rl.close();
  if (answer !== "y" && answer !== "yes") {
    console.log("[db:migrate] Cancelled.");
    process.exit(0);
  }
}

console.log("[db:migrate] applying…");
const apply = Bun.spawnSync(
  ["bunx", "wrangler", "d1", "migrations", "apply", "DB", "--remote", "--config", config],
  { stdout: "inherit", stderr: "inherit", stdin: "inherit" },
);
if (apply.exitCode !== 0) fail(`Migration failed (exit ${apply.exitCode}).`);

const after = listMigrations();
if (pendingFrom(after)) fail("Migrations are still pending after apply.");

console.log(`\n[db:migrate] done. ${basename(config)} is up to date.\n`);
