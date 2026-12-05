/**
 * Run the admin locally.
 *
 *   bun run dev:cms          # local D1/R2, no Cloudflare account needed
 *   bun run admin:prod       # wrangler dev --remote, writes production content
 *
 * Local is the default so working on the admin never touches production data.
 */
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { $ } from "bun";
import { watchFonts } from "./fonts-watch";

const remote = process.argv.includes("--remote");
const cmsLocal = existsSync("apps/cms/wrangler.local.jsonc");
const wranglerBin = fileURLToPath(
  new URL("bin/wrangler.js", import.meta.resolve("wrangler/package.json")),
);

if (remote || cmsLocal) {
  await $`CMS_WRANGLER_CONFIG=wrangler.local.jsonc bun run --filter @pzz-cms/cms build`;
} else {
  await $`bun run --filter @pzz-cms/cms build`;
}

const args = [
  "node",
  wranglerBin,
  "dev",
  "--config",
  "apps/cms/dist/server/wrangler.json",
  "--port",
  "8788",
  "--ip",
  "127.0.0.1",
];

if (remote) {
  args.push("--remote");
} else {
  args.push("--persist-to", ".wrangler/state", "--var", "SITE_PUBLIC_URL:http://127.0.0.1:8787");
}

const server = Bun.spawn(args, { stdin: "inherit", stdout: "inherit", stderr: "inherit" });
const stop = (code: number) => {
  server.kill();
  process.exit(code);
};
process.on("SIGINT", () => stop(130));
process.on("SIGTERM", () => stop(143));

if (remote) {
  // Font subsets follow the production content; local edits use the local site.
  try {
    await watchFonts({ isAlive: () => server.exitCode === null });
  } finally {
    server.kill();
  }
} else {
  console.log("[dev:cms] local mode: no Cloudflare account required");
  console.log("[dev:cms] admin → http://127.0.0.1:8788/admin/");
  await server.exited;
  process.exit(server.exitCode ?? 0);
}
