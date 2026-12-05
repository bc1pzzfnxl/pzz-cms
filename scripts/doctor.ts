/**
 * Preflight for local development and deployment.
 *
 *   bun run doctor            # local development
 *   bun run doctor --remote   # the real Cloudflare resources
 *
 * Exits non-zero on a blocking problem, with a line per check.
 */
import { existsSync, readFileSync } from "node:fs";
import { site } from "@pzz-cms/core";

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
  const placeholder = siteConfig.includes("00000000-0000-0000-0000-000000000000");
  check(
    !placeholder,
    "site config has real IDs",
    "apps/site/wrangler.jsonc still has placeholder IDs.",
  );
  check(
    !site.url.includes("example.com"),
    `site URL: ${site.url}`,
    "site.url is still example.com; set the identity in the CMS or site.ts before deploying.",
  );
  const whoami = Bun.spawnSync(["bunx", "wrangler", "whoami"], {
    stdout: "pipe",
    stderr: "pipe",
  });
  check(
    whoami.exitCode === 0,
    "Cloudflare session",
    "Not logged in to Cloudflare: run `bunx wrangler login`.",
  );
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
