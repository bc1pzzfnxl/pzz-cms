/** Pure helpers for scripts/setup-remote.ts. */
import { normalizeSiteConfig, type SiteConfig } from "@pzz-cms/core";

export interface WorkerConfigInput {
  workerName: string;
  databaseName: string;
  databaseId: string;
  bucketName: string;
  siteUrl?: string;
}

/**
 * Patch the committed Wrangler template while keeping its comments. The
 * generated file is gitignored and only used locally.
 */
export function renderWorkerConfig(template: string, input: WorkerConfigInput): string {
  let output = template;
  output = output.replace(/("name"\s*:\s*")[^"]*(")/, `$1${input.workerName}$2`);
  output = output.replace(/("database_name"\s*:\s*")[^"]*(")/, `$1${input.databaseName}$2`);
  output = output.replace(/("database_id"\s*:\s*")[^"]*(")/, `$1${input.databaseId}$2`);
  output = output.replace(/("bucket_name"\s*:\s*")[^"]*(")/, `$1${input.bucketName}$2`);
  if (input.siteUrl) {
    output = output.replace(/("SITE_PUBLIC_URL"\s*:\s*")[^"]*(")/, `$1${input.siteUrl}$2`);
  }
  return output;
}

export interface IdentityInput {
  name: string;
  url: string;
  description?: string;
  tagline?: string;
  locale?: string;
  contactEmail?: string;
  authorName: string;
  authorUrl?: string;
  bio?: string;
  logo?: string;
  defaultCover?: string;
}

export function buildIdentity(input: IdentityInput): SiteConfig {
  return normalizeSiteConfig({
    name: input.name,
    url: input.url,
    description: input.description ?? `Le blog ${input.name}.`,
    tagline: input.tagline ?? `Le blog ${input.name}.`,
    locale: input.locale ?? "fr",
    contactEmail: input.contactEmail ?? "",
    logo: input.logo ?? "/logo.png",
    defaultCover: input.defaultCover ?? "/images/default-cover.webp",
    author: {
      name: input.authorName,
      url: input.authorUrl ?? input.url,
      bio: input.bio ?? `Auteur du blog ${input.name}.`,
      sameAs: [],
    },
  });
}

/** SQL literal for the `settings.site` upsert. */
export function identityUpsertSql(identity: SiteConfig, now: string): string {
  const value = JSON.stringify(identity).replace(/'/g, "''");
  return `INSERT INTO settings (key, value, updated_at) VALUES ('site', '${value}', '${now.replace(
    /'/g,
    "''",
  )}') ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;`;
}
