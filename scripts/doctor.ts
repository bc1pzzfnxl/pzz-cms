/**
 * Preflight for local development and deployment.
 *
 *   bun run doctor            # local development
 *   bun run doctor --remote   # the real Cloudflare resources
 *
 * Exits non-zero on a blocking problem, with a line per check.
 */
import { existsSync, readFileSync } from "node:fs";
import { parseSiteConfig } from "@pzz-cms/core";
import { d1Query } from "./lib/d1";
import {
  configIssues,
  configString,
  deployScopeIssues,
  hasPendingMigrations,
  identityIssues,
  r2BucketNames,
} from "./lib/deploy-guard";

const remote = process.argv.includes("--remote");
const errors: string[] = [];
const warnings: string[] = [];
const ok: string[] = [];

function check(condition: boolean, good: string, bad: string, warning = false): void {
  if (condition) ok.push(good);
  else if (warning) warnings.push(bad);
  else errors.push(bad);
}

check(
  Number(Bun.version.split(".")[0]) >= 1 && Number(Bun.version.split(".")[1]) >= 4,
  `Bun ${Bun.version}`,
  `Bun ${Bun.version} is too old; use Bun >= 1.4.`,
);

const node = Bun.spawnSync(["node", "--version"], { stdout: "pipe", stderr: "pipe" });
check(
  node.exitCode === 0,
  `Node ${node.stdout.toString().trim()}`,
  "Node is missing; `wrangler dev` (the CMS and the local workers) needs it.",
);

for (const file of ["apps/site/astro.config.mjs", "apps/cms/astro.config.mjs"]) {
  check(existsSync(file), `${file} present`, `${file} is missing.`);
}

check(
  existsSync("apps/cms"),
  "CMS present (local only)",
  "apps/cms is missing: this repository cannot run the admin.",
);

const siteConfigPath = existsSync("apps/site/wrangler.local.jsonc")
  ? "apps/site/wrangler.local.jsonc"
  : "apps/site/wrangler.jsonc";
const siteConfig = existsSync(siteConfigPath) ? readFileSync(siteConfigPath, "utf8") : "";
check(siteConfig.length > 0, `site config: ${siteConfigPath}`, "No site Wrangler config found.");

if (remote) {
  const issues = configIssues(siteConfig, siteConfigPath);
  check(issues.length === 0, `site config: ${siteConfigPath}`, issues.join(" "));

  const whoami = Bun.spawnSync(["bunx", "wrangler", "whoami"], {
    stdout: "pipe",
    stderr: "pipe",
    stdin: "ignore",
  });
  const loggedIn = whoami.exitCode === 0;
  check(loggedIn, "Cloudflare session", "Not logged in to Cloudflare: run `bunx wrangler login`.");

  if (loggedIn) {
    try {
      const rows = d1Query<{ ok: number }>("SELECT 1 AS ok", siteConfigPath);
      check(rows[0]?.ok === 1, "D1 reachable (SELECT 1)", "D1 returned an unexpected result.");
    } catch (error) {
      errors.push(
        `D1 unreachable: ${error instanceof Error ? error.message.split("\n")[0] : String(error)}`,
      );
    }

    const migrations = Bun.spawnSync(
      [
        "bunx",
        "wrangler",
        "d1",
        "migrations",
        "list",
        "DB",
        "--remote",
        "--config",
        siteConfigPath,
      ],
      { stdout: "pipe", stderr: "pipe", stdin: "ignore" },
    );
    if (migrations.exitCode !== 0) {
      errors.push(
        `Could not list migrations: ${migrations.stderr.toString().trim().split("\n")[0]}`,
      );
    } else {
      const pending = hasPendingMigrations(migrations.stdout.toString());
      if (pending === null) {
        errors.push("Unrecognized migration output.");
      } else {
        check(
          !pending,
          "no pending migrations",
          "Remote migrations are pending: run `bun run db:migrate:remote`.",
        );
      }
    }

    try {
      const rows = d1Query<{ value: string }>(
        "SELECT value FROM settings WHERE key = 'site'",
        siteConfigPath,
      );
      const identity = parseSiteConfig(rows[0]?.value ?? null);
      const urlIssues = identityIssues(identity.url);
      check(urlIssues.length === 0, `site URL: ${identity.url}`, urlIssues.join(" "));
    } catch (error) {
      errors.push(
        `Could not read the identity from D1: ${
          error instanceof Error ? error.message.split("\n")[0] : String(error)
        }`,
      );
    }

    const bucket = configString(siteConfig, "bucket_name");
    if (!bucket) {
      errors.push("The site config has no R2 bucket_name.");
    } else {
      const buckets = Bun.spawnSync(["bunx", "wrangler", "r2", "bucket", "list"], {
        stdout: "pipe",
        stderr: "pipe",
        stdin: "ignore",
      });
      if (buckets.exitCode !== 0) {
        errors.push(
          `Could not list R2 buckets: ${buckets.stderr.toString().trim().split("\n")[0]}`,
        );
      } else {
        const names = r2BucketNames(buckets.stdout.toString());
        check(
          names.includes(bucket),
          `R2 bucket: ${bucket}`,
          `The R2 bucket ${bucket} does not exist.`,
        );
      }
    }
  }

  const cmsConfigPath = existsSync("apps/cms/wrangler.local.jsonc")
    ? "apps/cms/wrangler.local.jsonc"
    : existsSync("apps/cms/wrangler.jsonc")
      ? "apps/cms/wrangler.jsonc"
      : null;
  const scopeIssues = deployScopeIssues(
    siteConfig,
    cmsConfigPath ? readFileSync(cmsConfigPath, "utf8") : undefined,
  );
  check(scopeIssues.length === 0, "deploy scope: apps/site only", scopeIssues.join(" "));
} else {
  for (const [port, label] of [
    [8787, "site"],
    [8788, "admin"],
  ] as const) {
    const busy = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(800) })
      .then(() => true)
      .catch(() => false);
    check(!busy, `port ${port} free for ${label}`, `Port ${port} is already in use (${label}).`);
  }
  warnings.push("local mode uses synthetic/demo data unless content/ is present.");
}

for (const line of ok) console.log(`  ok   ${line}`);
for (const line of warnings) console.log(`  warn ${line}`);
for (const line of errors) console.log(`  FAIL ${line}`);
console.log(
  errors.length === 0
    ? `\ndoctor: ${ok.length} ok, ${warnings.length} warning(s).`
    : `\ndoctor: ${errors.length} blocking problem(s).`,
);

if (errors.length > 0) process.exit(1);
