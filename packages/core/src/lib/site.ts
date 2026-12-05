/**
 * Site configuration. The template ships sensible defaults here; a deployment
 * stores its real identity in the D1 `settings` table (key `site`) and edits it
 * from /admin/site/. Everything else reads the resolved config at runtime.
 */
export interface SiteConfig {
  /** Short site name, used in the `<title>` suffix, the header and the admin. */
  name: string;
  /** Canonical origin, no trailing slash. */
  url: string;
  /** Default meta description, used when a page provides none. */
  description: string;
  /** Home page title suffix. */
  tagline: string;
  /** BCP 47 language tag for `<html lang>` and JSON-LD `inLanguage`. */
  locale: string;
  /** Public path or absolute URL to the publisher logo (JSON-LD). */
  logo: string;
  /** Public path or absolute URL to the fallback Open Graph image. */
  defaultCover: string;
  /**
   * Public contact email, rendered as a mailto link in the footer. Leave it
   * empty to omit the contact link.
   */
  contactEmail: string;
  /** Site author, used in JSON-LD and the author page. */
  author: {
    name: string;
    url: string;
    /** Short biography for the author page and E-E-A-T signals. */
    bio: string;
    /** Verified profiles, used as `sameAs` in Schema.org. */
    sameAs: string[];
  };
}

export interface SiteConfigIssue {
  path: string;
  message: string;
}

export const site: SiteConfig = {
  name: "Example",
  url: "https://example.com",
  description: "A short description of the site, used as the default meta description.",
  tagline: "A tagline shown next to the site name on the home page.",
  locale: "en",
  logo: "https://example.com/logo.png",
  defaultCover: "https://example.com/images/default-cover.webp",
  contactEmail: "",
  author: {
    name: "Your name",
    url: "https://example.com",
    bio: "A short biography for the author page.",
    sameAs: [],
  },
};

const LOCALE = /^[a-z]{2,3}(-[A-Z][a-z]{3})?(-[A-Z]{2})?$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A canonical origin: absolute http(s), no path, no trailing slash. */
export function normalizeSiteUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.pathname !== "/" || url.search || url.hash) return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** Any absolute http(s) URL, path allowed (author profiles, sameAs). */
export function normalizeAbsoluteUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

/** A root-relative path or an absolute http(s) URL. */
export function normalizeSiteAsset(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const trimmed = value.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  return normalizeAbsoluteUrl(trimmed);
}

/** Resolve a logo/cover to an absolute URL against the canonical origin. */
export function siteAssetUrl(site: SiteConfig, value: string): string {
  if (/^https?:\/\//i.test(value)) return value;
  return new URL(value.startsWith("/") ? value : `/${value}`, site.url).href;
}

/** Strict validation for the admin form. Normalization happens after it. */
export function validateSiteConfig(input: unknown): SiteConfigIssue[] {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return [{ path: "body", message: "The site settings must be a JSON object." }];
  }
  const value = input as Record<string, unknown>;
  const issues: SiteConfigIssue[] = [];

  const text = (key: string, label: string) => {
    if (typeof value[key] !== "string" || !(value[key] as string).trim()) {
      issues.push({ path: key, message: `${label} is required.` });
    }
  };

  text("name", "The site name");
  text("url", "The canonical URL");

  if (typeof value.url === "string" && !normalizeSiteUrl(value.url)) {
    issues.push({
      path: "url",
      message: "Use an absolute http(s) origin, for example https://example.com.",
    });
  }
  if (typeof value.description !== "string") {
    issues.push({ path: "description", message: "The description must be a string." });
  }
  if (typeof value.tagline !== "string") {
    issues.push({ path: "tagline", message: "The tagline must be a string." });
  }
  if (typeof value.locale !== "string" || !LOCALE.test(value.locale)) {
    issues.push({ path: "locale", message: "Use a BCP 47 locale, for example fr or fr-FR." });
  }
  if (typeof value.contactEmail !== "string") {
    issues.push({ path: "contactEmail", message: "The contact email must be a string." });
  } else if (value.contactEmail.trim() && !EMAIL.test(value.contactEmail.trim())) {
    issues.push({ path: "contactEmail", message: "The contact email is invalid." });
  }
  for (const key of ["logo", "defaultCover"]) {
    if (typeof value[key] !== "string" || !normalizeSiteAsset(value[key])) {
      issues.push({
        path: key,
        message: "Use an absolute http(s) URL or a path starting with /.",
      });
    }
  }

  const author = value.author as Record<string, unknown> | undefined;
  if (!author || typeof author !== "object") {
    issues.push({ path: "author", message: "The author block is required." });
  } else {
    if (typeof author.name !== "string" || !author.name.trim()) {
      issues.push({ path: "author.name", message: "The author name is required." });
    }
    if (typeof author.url !== "string" || !normalizeAbsoluteUrl(author.url)) {
      issues.push({
        path: "author.url",
        message: "Use an absolute http(s) origin for the author URL.",
      });
    }
    if (typeof author.bio !== "string") {
      issues.push({ path: "author.bio", message: "The author bio must be a string." });
    }
    if (!Array.isArray(author.sameAs)) {
      issues.push({ path: "author.sameAs", message: "sameAs must be an array of URLs." });
    } else {
      for (const [index, entry] of author.sameAs.entries()) {
        if (typeof entry !== "string" || !normalizeAbsoluteUrl(entry)) {
          issues.push({
            path: `author.sameAs.${index}`,
            message: "Each sameAs entry must be an absolute http(s) URL.",
          });
        }
      }
    }
  }

  return issues;
}

function text(value: unknown, fallback: string): string {
  return typeof value === "string" ? value.trim() : fallback;
}

/**
 * Merge a stored (or partial) config over the defaults. Invalid values fall
 * back per field, so a bad D1 row can never take the public site down.
 */
export function normalizeSiteConfig(input: unknown, defaults: SiteConfig = site): SiteConfig {
  const data = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const author = (data.author && typeof data.author === "object" ? data.author : {}) as Record<
    string,
    unknown
  >;
  const sameAs = Array.isArray(author.sameAs)
    ? author.sameAs
        .filter((entry): entry is string => typeof entry === "string")
        .map((entry) => normalizeAbsoluteUrl(entry))
        .filter((entry): entry is string => entry !== null)
    : defaults.author.sameAs;

  return {
    name: text(data.name, defaults.name) || defaults.name,
    url: normalizeSiteUrl(data.url) ?? defaults.url,
    description: text(data.description, defaults.description),
    tagline: text(data.tagline, defaults.tagline),
    locale:
      typeof data.locale === "string" && LOCALE.test(data.locale) ? data.locale : defaults.locale,
    logo: normalizeSiteAsset(data.logo) ?? defaults.logo,
    defaultCover: normalizeSiteAsset(data.defaultCover) ?? defaults.defaultCover,
    contactEmail: text(data.contactEmail, defaults.contactEmail),
    author: {
      name: text(author.name, defaults.author.name) || defaults.author.name,
      url: normalizeAbsoluteUrl(author.url) ?? defaults.author.url,
      bio: text(author.bio, defaults.author.bio),
      sameAs: [...new Set(sameAs)],
    },
  };
}

/** Parse the `settings.site` JSON; invalid JSON returns the defaults. */
export function parseSiteConfig(raw: string | null, defaults: SiteConfig = site): SiteConfig {
  if (!raw) return defaults;
  try {
    return normalizeSiteConfig(JSON.parse(raw), defaults);
  } catch {
    return defaults;
  }
}
