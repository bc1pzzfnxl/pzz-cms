/** Pure helpers for scripts/cloudflare-build.ts (Cloudflare Workers Builds). */
import { configIssues, configString } from "./deploy-guard";
import { renderWorkerConfig } from "./setup";

export const CLOUDFLARE_CONFIG_PATH = "apps/site/wrangler.cloudflare.jsonc";
export const CLOUDFLARE_CONFIG_FILE = "wrangler.cloudflare.jsonc";

const WORKER_NAME = /^[a-z0-9][a-z0-9-]*$/;
const DATABASE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function envValue(env: Record<string, string | undefined>, key: string): string {
  return env[key]?.trim() ?? "";
}

/**
 * Render the gitignored site Wrangler config for a Cloudflare Workers Builds
 * run. Deployment identity comes from build variables so the public template
 * never carries real ids or a site-specific Worker name.
 */
export function renderCloudflareWorkerConfig(
  template: string,
  env: Record<string, string | undefined>,
): { config: string; workerName: string; databaseId: string } {
  const workerName = envValue(env, "CLOUDFLARE_WORKER_NAME");
  const databaseId = envValue(env, "CLOUDFLARE_D1_DATABASE_ID");
  const missing = [
    !workerName ? "CLOUDFLARE_WORKER_NAME" : "",
    !databaseId ? "CLOUDFLARE_D1_DATABASE_ID" : "",
  ].filter(Boolean);
  if (missing.length > 0) {
    throw new Error(`Missing Cloudflare build variable(s): ${missing.join(", ")}.`);
  }
  if (!WORKER_NAME.test(workerName)) {
    throw new Error("CLOUDFLARE_WORKER_NAME must use lowercase letters, digits and hyphens.");
  }
  if (!DATABASE_ID.test(databaseId)) {
    throw new Error("CLOUDFLARE_D1_DATABASE_ID must be a D1 database UUID.");
  }
  const databaseName =
    envValue(env, "CLOUDFLARE_D1_DATABASE_NAME") ||
    configString(template, "database_name") ||
    "pzz-cms";
  const bucketName =
    envValue(env, "CLOUDFLARE_R2_BUCKET") ||
    configString(template, "bucket_name") ||
    "pzz-cms-media";
  const config = renderWorkerConfig(template, {
    workerName,
    databaseName,
    databaseId,
    bucketName,
  });
  const issues = configIssues(config, "Generated Cloudflare config");
  if (issues.length > 0) throw new Error(issues.join("\n"));
  return { config, workerName: workerName, databaseId };
}
