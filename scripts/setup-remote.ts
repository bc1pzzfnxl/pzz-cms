/**
 * Interactive remote setup: Cloudflare resources, local Wrangler configs,
 * remote migrations and the initial site identity.
 *
 *   bun run setup:remote
 *   bun run setup:remote --dry-run
 *
 * Nothing is created or written without an explicit confirmation (skipped with
 * --yes). Real ids go to gitignored apps/<app>/wrangler.local.jsonc.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { normalizeSiteUrl, slugify } from "@pzz-cms/core";
import { buildIdentity, identityUpsertSql, renderWorkerConfig } from "./lib/setup";

const arg = (name: string): string | undefined => {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
};

const dryRun = process.argv.includes("--dry-run");
const assumeYes = process.argv.includes("--yes");
const rl = createInterface({ input: process.stdin, output: process.stdout });

const ask = async (question: string, fallback = ""): Promise<string> => {
  const answer = (await rl.question(`${question}${fallback ? ` [${fallback}]` : ""}: `)).trim();
  return answer || fallback;
};

const askYes = async (question: string): Promise<boolean> => {
  if (assumeYes) return true;
  const answer = (await rl.question(`${question} [y/N]: `)).trim().toLowerCase();
  return answer === "y" || answer === "yes";
};

function run(args: string[], label: string, stdin = "ignore"): { ok: boolean; out: string } {
  console.log(`\n[setup] ${label}`);
  const result = Bun.spawnSync(args, {
    stdout: "pipe",
    stderr: "pipe",
    stdin,
  });
  if (result.exitCode !== 0) {
    console.error(result.stderr.toString().trim());
    return { ok: false, out: result.stdout.toString() };
  }
  return { ok: true, out: result.stdout.toString() };
}

function parseJson<T>(text: string): T | null {
  const candidates = ["[", "{"].map((char) => text.indexOf(char)).filter((index) => index >= 0);
  if (candidates.length === 0) return null;
  const start = Math.min(...candidates);
  try {
    return JSON.parse(text.slice(start)) as T;
  } catch {
    return null;
  }
}

interface D1Row {
  uuid: string;
  name: string;
}

function listD1(): D1Row[] {
  const result = Bun.spawnSync(["bunx", "wrangler", "d1", "list", "--json"], {
    stdout: "pipe",
    stderr: "pipe",
    stdin: "ignore",
  });
  if (result.exitCode !== 0) return [];
  return parseJson<D1Row[]>(result.stdout.toString()) ?? [];
}

function listR2(): string[] {
  const result = Bun.spawnSync(["bunx", "wrangler", "r2", "bucket", "list"], {
    stdout: "pipe",
    stderr: "pipe",
    stdin: "ignore",
  });
  if (result.exitCode !== 0) return [];
  return [...result.stdout.toString().matchAll(/^name:\s+(\S+)/gm)].map(
    (match) => match[1] as string,
  );
}

const whoami = Bun.spawnSync(["bunx", "wrangler", "whoami"], {
  stdout: "pipe",
  stderr: "pipe",
  stdin: "ignore",
});
if (whoami.exitCode !== 0) {
  console.error("Not logged in to Cloudflare. Run `bunx wrangler login` first.");
  process.exit(1);
}

console.log("\n[setup] Remote setup for this blog. Real ids stay in gitignored files.\n");
const name = arg("name") ?? (await ask("Site name"));
const urlInput = arg("url") ?? (await ask("Canonical URL (https://your-domain)"));
const url = normalizeSiteUrl(urlInput.startsWith("http") ? urlInput : `https://${urlInput}`);
if (!url) {
  console.error("The canonical URL must be an absolute http(s) origin, without a path.");
  process.exit(1);
}
if (url.includes("example.com")) {
  console.error("Use your real domain or the workers.dev URL, not example.com.");
  process.exit(1);
}
const slug = slugify(name) || "blog";
const workerName =
  slugify(arg("worker") ?? (await ask("Worker name", `${slug}-blog`))) || `${slug}-blog`;
const locale = arg("locale") ?? (await ask("Locale", "fr"));
const authorName = arg("author") ?? (await ask("Author name", name));
const authorUrl = arg("author-url") ?? (assumeYes || dryRun ? url : await ask("Author URL", url));
const email = arg("email") ?? (assumeYes || dryRun ? "" : await ask("Contact email (optional)"));

const d1Rows = listD1();
const d1Choice =
  arg("d1") ??
  (await ask(
    `D1 database (number, or "new")\n${d1Rows
      .map((row, index) => `  ${index + 1}. ${row.name} (${row.uuid})`)
      .join("\n")}\nChoice`,
    "new",
  ));
let d1: D1Row;
if (d1Choice.toLowerCase() === "new") {
  const databaseName = `${slug}-db`;
  if (dryRun) {
    d1 = { uuid: "<new>", name: databaseName };
  } else {
    const created = run(
      ["bunx", "wrangler", "d1", "create", databaseName, "--json"],
      "creating D1",
    );
    const parsed = parseJson<D1Row | D1Row[]>(created.out);
    const row = Array.isArray(parsed) ? parsed[0] : parsed;
    if (!created.ok || !row) {
      console.error("Could not create the D1 database. If it already exists, choose it by number.");
      process.exit(1);
    }
    d1 = row;
  }
} else {
  const index = Number(d1Choice) - 1;
  if (!d1Rows[index]) {
    console.error("Unknown database choice.");
    process.exit(1);
  }
  d1 = d1Rows[index] as D1Row;
}

const r2Rows = listR2();
const r2Choice =
  arg("r2") ??
  (await ask(
    `R2 bucket (number, or "new")\n${r2Rows
      .map((row, index) => `  ${index + 1}. ${row}`)
      .join("\n")}\nChoice`,
    "new",
  ));
let bucket: string;
if (r2Choice.toLowerCase() === "new") {
  bucket = `${slug}-media`;
  if (!dryRun) {
    if (!run(["bunx", "wrangler", "r2", "bucket", "create", bucket], "creating R2 bucket").ok) {
      console.error("Could not create the R2 bucket. If it exists, choose it by number.");
      process.exit(1);
    }
  }
} else {
  const index = Number(r2Choice) - 1;
  if (!r2Rows[index]) {
    console.error("Unknown bucket choice.");
    process.exit(1);
  }
  bucket = r2Rows[index] as string;
}

const identity = buildIdentity({
  name,
  url,
  locale,
  contactEmail: email,
  authorName,
  authorUrl,
  logo: "/logo.png",
  defaultCover: "/images/default-cover.webp",
});

console.log("\n[setup] Plan");
console.log(`  site      ${identity.name} — ${identity.url}`);
console.log(`  worker    ${workerName}`);
console.log(`  D1        ${d1.name} (${d1.uuid})`);
console.log(`  R2        ${bucket}`);
console.log(`  author    ${identity.author.name} <${identity.author.url}>`);
console.log(`  locale    ${identity.locale}`);
console.log(`  files     apps/site/wrangler.local.jsonc, apps/cms/wrangler.local.jsonc`);
if (dryRun) {
  console.log("\n[setup] Dry run: nothing was created, written or migrated.\n");
  rl.close();
  process.exit(0);
}

if (!(await askYes("\nCreate/write/apply this plan?"))) {
  console.log("[setup] Cancelled.");
  rl.close();
  process.exit(0);
}

rl.close();

const siteTemplate = readFileSync("apps/site/wrangler.jsonc", "utf8");
const cmsTemplate = readFileSync("apps/cms/wrangler.jsonc", "utf8");
writeFileSync(
  "apps/site/wrangler.local.jsonc",
  renderWorkerConfig(siteTemplate, {
    workerName,
    databaseName: d1.name,
    databaseId: d1.uuid,
    bucketName: bucket,
  }),
  "utf8",
);
writeFileSync(
  "apps/cms/wrangler.local.jsonc",
  renderWorkerConfig(cmsTemplate, {
    workerName: `${workerName}-local`,
    databaseName: d1.name,
    databaseId: d1.uuid,
    bucketName: bucket,
    siteUrl: identity.url,
  }),
  "utf8",
);
console.log("\n[setup] Wrote the gitignored local configs.");

if (
  !run(
    [
      "bunx",
      "wrangler",
      "d1",
      "migrations",
      "apply",
      "DB",
      "--remote",
      "--config",
      "apps/site/wrangler.local.jsonc",
    ],
    "applying remote migrations",
    "inherit",
  ).ok
) {
  process.exit(1);
}

const sql = identityUpsertSql(identity, new Date().toISOString());
if (
  !run(
    [
      "bunx",
      "wrangler",
      "d1",
      "execute",
      "DB",
      "--remote",
      "--config",
      "apps/site/wrangler.local.jsonc",
      "--command",
      sql,
    ],
    "writing the site identity",
    "inherit",
  ).ok
) {
  process.exit(1);
}

console.log("\n[setup] Done. Next:");
console.log("  bun run doctor --remote");
console.log("  bun run deploy:dry");
console.log("  bun run deploy");
console.log("  bun run admin:prod   # edit the identity at /admin/site/\n");

rl.close();
