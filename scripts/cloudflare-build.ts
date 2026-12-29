/**
 * Cloudflare Workers Builds entry point: generate the gitignored site Wrangler
 * config from build variables, then run the normal site build.
 *
 * Required build variables:
 *   CLOUDFLARE_WORKER_NAME
 *   CLOUDFLARE_D1_DATABASE_ID
 * Optional:
 *   CLOUDFLARE_D1_DATABASE_NAME (defaults to the committed template value)
 *   CLOUDFLARE_R2_BUCKET (defaults to the committed template value)
 *   SITE_WRANGLER_CONFIG is set to the generated file for the Astro build.
 */
import { readFileSync, writeFileSync } from "node:fs";
import {
  CLOUDFLARE_CONFIG_FILE,
  CLOUDFLARE_CONFIG_PATH,
  renderCloudflareWorkerConfig,
} from "./lib/cloudflare";

let generated: ReturnType<typeof renderCloudflareWorkerConfig>;
try {
  const template = readFileSync("apps/site/wrangler.jsonc", "utf8");
  generated = renderCloudflareWorkerConfig(template, process.env);
} catch (error) {
  console.error(`[cloudflare] ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}

writeFileSync(CLOUDFLARE_CONFIG_PATH, generated.config, "utf8");
console.log(`[cloudflare] generated ${CLOUDFLARE_CONFIG_PATH} for Worker ${generated.workerName}`);

const build = Bun.spawnSync(["bun", "run", "build:site"], {
  stdin: "inherit",
  stdout: "inherit",
  stderr: "inherit",
  env: { ...process.env, SITE_WRANGLER_CONFIG: CLOUDFLARE_CONFIG_FILE },
});
process.exit(build.exitCode);
