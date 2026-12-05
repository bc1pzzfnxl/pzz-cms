/** Pure helpers for the guarded deploy (scripts/deploy.ts). */

export const PLACEHOLDER_DATABASE_ID = "00000000-0000-0000-0000-000000000000";
export const TEMPLATE_WORKER_NAME = "pzz-cms-site";

/** Blocking problems found in a Wrangler config before a deploy. */
export function configIssues(config: string, label: string): string[] {
  const issues: string[] = [];
  if (config.includes(PLACEHOLDER_DATABASE_ID)) {
    issues.push(`${label} still has the placeholder D1 id.`);
  }
  if (!config.includes('"DB"') || !config.includes('"MEDIA"')) {
    issues.push(`${label} is missing the DB or MEDIA binding.`);
  }
  if (new RegExp(`"name"\\s*:\\s*"${TEMPLATE_WORKER_NAME}"`).test(config)) {
    issues.push(`${label} still uses the template Worker name (${TEMPLATE_WORKER_NAME}).`);
  }
  return issues;
}

/** `null` when Wrangler's output is not recognized. */
export function hasPendingMigrations(output: string): boolean | null {
  if (/no migrations to apply/i.test(output)) return false;
  if (/migrations to be applied/i.test(output)) return true;
  return null;
}

/** First string value for a key in a Wrangler jsonc file. */
export function configString(config: string, key: string): string | null {
  const match = new RegExp(`"${key}"\\s*:\\s*"([^"]*)"`).exec(config);
  return match ? (match[1] as string) : null;
}

/**
 * The deploy only ever targets apps/site. The CMS is local-only, so it must
 * never share the site Worker name and the site config must not reference it.
 */
export function deployScopeIssues(siteConfig: string, cmsConfig?: string): string[] {
  const issues: string[] = [];
  if (/apps[\\/]cms|@pzz-cms\/cms/.test(siteConfig)) {
    issues.push("The site config references the CMS; only apps/site may deploy.");
  }
  const siteName = configString(siteConfig, "name");
  if (!siteName) {
    issues.push("The site config has no Worker name.");
  } else if (cmsConfig) {
    const cmsName = configString(cmsConfig, "name");
    if (cmsName === siteName) {
      issues.push(
        `The CMS and the site share the Worker name (${siteName}); a site deploy would overwrite the CMS.`,
      );
    }
  }
  return issues;
}

/** Bucket names from `wrangler r2 bucket list`. */
export function r2BucketNames(output: string): string[] {
  return [...output.matchAll(/^name:\s+(\S+)/gm)].map((match) => match[1] as string);
}

/** The canonical URL must be a real origin, never the template default. */
export function identityIssues(url: string): string[] {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return ["The site URL must be http(s)."];
    }
    if (parsed.hostname === "example.com" || parsed.hostname.endsWith(".example.com")) {
      return ["The site URL is still example.com; set it in /admin/site/ before deploying."];
    }
    if (parsed.pathname !== "/" || parsed.search || parsed.hash) {
      return ["The site URL must be an origin, without a path or query."];
    }
    return [];
  } catch {
    return ["The site URL is not a valid absolute URL."];
  }
}
