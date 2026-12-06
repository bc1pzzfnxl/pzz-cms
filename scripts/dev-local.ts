/**
 * Local full stack: the site and the CMS on one local D1/R2, no Cloudflare.
 *
 *   bun run setup   # migrate + import content/, then exit
 *   bun run dev     # same, then serve the site on :8787 and the CMS on :8788
 *
 * The content mirror (`content/`) is imported when present; otherwise the
 * synthetic seed is applied. Nothing here reads or writes production.
 */
import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const persist = ".wrangler/state";
const siteConfig = existsSync("apps/site/wrangler.local.jsonc")
  ? "apps/site/wrangler.local.jsonc"
  : "apps/site/wrangler.jsonc";
const siteEnv = existsSync("apps/site/wrangler.local.jsonc")
  ? { SITE_WRANGLER_CONFIG: "wrangler.local.jsonc" }
  : {};
const cmsEnv = existsSync("apps/cms/wrangler.local.jsonc")
  ? { CMS_WRANGLER_CONFIG: "wrangler.local.jsonc" }
  : {};
const setupOnly = process.argv.includes("--setup-only");
const e2e = process.env.PZZ_E2E === "1";
const wranglerBin = fileURLToPath(
  new URL("bin/wrangler.js", import.meta.resolve("wrangler/package.json")),
);

function run(args: string[], label: string, env: Record<string, string> = {}): void {
  console.log(`\n[dev] ${label}`);
  const result = Bun.spawnSync(args, {
    stdout: "inherit",
    stderr: "inherit",
    env: { ...process.env, ...env },
  });
  if (result.exitCode !== 0) {
    throw new Error(`${label} failed (exit ${result.exitCode})`);
  }
}

run(
  [
    "bunx",
    "wrangler",
    "d1",
    "migrations",
    "apply",
    "DB",
    "--local",
    "--persist-to",
    persist,
    "--config",
    siteConfig,
  ],
  "applying local migrations",
);

if (existsSync("content/articles")) {
  const files = readdirSync("content/articles").filter((name) => /\.mdx?$/.test(name));
  if (files.length > 0) {
    run(
      [
        "bun",
        "scripts/content-import.ts",
        "--local",
        "--dir=content",
        "--config",
        siteConfig,
        `--persist-to=${persist}`,
      ],
      `importing ${files.length} article(s) from content/`,
    );
  } else {
    run(
      [
        "bunx",
        "wrangler",
        "d1",
        "execute",
        "DB",
        "--local",
        "--persist-to",
        persist,
        "--config",
        siteConfig,
        "--file=scripts/seed.sql",
      ],
      "seeding local content",
    );
  }
} else {
  run(
    [
      "bunx",
      "wrangler",
      "d1",
      "execute",
      "DB",
      "--local",
      "--persist-to",
      persist,
      "--config",
      siteConfig,
      "--file=scripts/seed.sql",
    ],
    "seeding local content",
  );
}

if (setupOnly) {
  console.log("\n[dev] local database ready. Run `bun run dev`.");
  process.exit(0);
}

run(["bun", "run", "build:site"], "building the site", siteEnv);
run(["bun", "run", "build:cms"], "building the CMS", cmsEnv);

async function ready(url: string): Promise<boolean> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(1500) });
    return response.status < 500;
  } catch {
    return false;
  }
}

for (const [url, label] of [
  ["http://127.0.0.1:8787/", "site"],
  ["http://127.0.0.1:8788/admin/", "admin"],
] as const) {
  if (await ready(url)) {
    console.error(`[dev] ${label} already answers on ${url}; stop it first.`);
    process.exit(1);
  }
}

const site = Bun.spawn(
  [
    "node",
    wranglerBin,
    "dev",
    "--config",
    "apps/site/dist/server/wrangler.json",
    "--persist-to",
    persist,
    "--port",
    "8787",
    "--ip",
    "127.0.0.1",
  ],
  { stdin: "inherit", stdout: "inherit", stderr: "inherit" },
);

for (let attempt = 0; attempt < 60; attempt += 1) {
  if (await ready("http://127.0.0.1:8787/")) break;
  await Bun.sleep(1000);
}

// The two local workers share one D1 state directory. Start the CMS only once
// the site is ready, or workerd can hit SQLITE_BUSY during recovery.
const cms = Bun.spawn(
  [
    "node",
    wranglerBin,
    "dev",
    "--config",
    "apps/cms/dist/server/wrangler.json",
    "--persist-to",
    persist,
    "--port",
    "8788",
    "--ip",
    "127.0.0.1",
    // Only `bun run e2e:cms` sets PZZ_E2E; the CMS Playwright global setup
    // refuses to run without this marker, so the destructive suite cannot
    // target `admin:prod` or any stack it did not start itself.
    ...(e2e ? ["--var", "PZZ_E2E:1"] : []),
  ],
  { stdin: "inherit", stdout: "inherit", stderr: "inherit" },
);

for (let attempt = 0; attempt < 60; attempt += 1) {
  if ((await ready("http://127.0.0.1:8787/")) && (await ready("http://127.0.0.1:8788/admin/"))) {
    console.log("\n[dev] site  → http://127.0.0.1:8787/");
    console.log("[dev] admin → http://127.0.0.1:8788/admin/");
    console.log("[dev] local D1/R2; no Cloudflare account is involved.\n");
    break;
  }
  await Bun.sleep(1000);
}

const stop = (code: number) => {
  site.kill();
  cms.kill();
  process.exit(code);
};
process.on("SIGINT", () => stop(130));
process.on("SIGTERM", () => stop(143));

await Promise.race([site.exited, cms.exited]);
stop(site.exitCode ?? cms.exitCode ?? 0);
