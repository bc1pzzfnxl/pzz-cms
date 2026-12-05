/**
 * Show how far this deployment is from the upstream template.
 *
 *   bun run upgrade --check
 *
 * `--check` never writes. It fetches the public template, compares the engine
 * directories, and lists every file that differs. Deployment-owned files
 * (Wrangler config, site identity, content, package.json) are excluded.
 */
const upstream = "https://github.com/bc1pzzfnxl/pzz-cms.git";

function git(args: string[]): string {
  const result = Bun.spawnSync(["git", ...args], { stdout: "pipe", stderr: "pipe" });
  if (result.exitCode !== 0) {
    throw new Error(result.stderr.toString().trim() || `git ${args.join(" ")} failed`);
  }
  return result.stdout.toString();
}

function ensureUpstream(): void {
  const remotes = git(["remote"]).split(/\r?\n/);
  if (!remotes.includes("upstream")) {
    console.log("[upgrade] adding the upstream remote");
    git(["remote", "add", "upstream", upstream]);
  }
}

ensureUpstream();
console.log("[upgrade] fetching upstream…");
git(["fetch", "upstream", "--tags", "--prune"]);

const tags = git(["for-each-ref", "--sort=-v:refname", "--format=%(refname:short)", "refs/tags"])
  .split(/\r?\n/)
  .filter(Boolean);
const target = tags[0] ?? "upstream/main";

const paths = ["apps/site", "apps/cms", "packages/core", "scripts", "migrations", "tests"];
const excludes = [
  ":(exclude)apps/site/wrangler.jsonc",
  ":(exclude)apps/site/wrangler.local.jsonc",
  ":(exclude)apps/cms/wrangler.jsonc",
  ":(exclude)apps/cms/wrangler.local.jsonc",
  ":(exclude)packages/core/src/lib/site.ts",
  ":(exclude)scripts/seed.sql",
  // Deployment-owned: branding, favicons, covers, and the config-local copies.
  ":(exclude)apps/site/public",
  ":(exclude)apps/site/migrations",
  ":(exclude)apps/cms/migrations",
];

const nameStatus = git(["diff", "--name-status", target, "--", ...paths, ...excludes]);
const lines = nameStatus.split(/\r?\n/).filter(Boolean);

if (lines.length === 0) {
  console.log(`[upgrade] up to date with ${target}.`);
  process.exit(0);
}

console.log(`\n[upgrade] ${lines.length} engine file(s) differ from ${target}:\n`);
for (const line of lines) {
  const [status, ...rest] = line.split("\t");
  console.log(`  ${status.padEnd(2)} ${rest.join(" -> ")}`);
}

console.log(
  "\n[upgrade] check only: no file was written. Review the diff with:\n" +
    `  git diff ${target} -- apps/site apps/cms packages/core scripts migrations tests\n` +
    "Then apply the changes deliberately, run `bun run doctor` and `bun run check`.",
);
