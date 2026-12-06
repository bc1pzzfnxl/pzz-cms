import { load } from "js-yaml";
import type { ArticleStatus } from "../content/types";
import { mediaKeyFromImageUrl, mediaPublicPath } from "./media";
import { slugify } from "./slug";

export interface MirrorArticle {
  /** Stable row id, so a slug rename stays an update. */
  id: string | null;
  slug: string;
  title: string;
  description: string;
  status: ArticleStatus;
  lang: string;
  publishedAt: string | null;
  updatedAt: string | null;
  imageKey: string | null;
  imageAlt: string | null;
  category: string | null;
  series: string | null;
  seriesOrder: number | null;
  metaTitle: string | null;
  metaDescription: string | null;
  canonicalUrl: string | null;
  noindex: boolean;
  bodyMdx: string;
}

/** Paths the site already serves; an article cannot use them as a slug. */
const RESERVED_SLUGS = new Set([
  "admin",
  "api",
  "auteur",
  "categorie",
  "categories",
  "media",
  "preview",
  "serie",
  "series",
  "rss.xml",
  "feed.json",
  "robots.txt",
  "sitemap.xml",
  "sitemap-index.xml",
  "llms.txt",
  "llms-full.txt",
]);

/** Reject a slug that would collide with a fixed route or break the URL. */
export function assertUsableArticleSlug(slug: string): void {
  if (!slug) throw new Error("The slug is empty.");
  if (RESERVED_SLUGS.has(slug)) {
    throw new Error(`The slug "${slug}" is reserved by a fixed route.`);
  }
  if (slugify(slug) !== slug) {
    throw new Error(`The slug "${slug}" is not ASCII kebab-case (see docs/slug.md).`);
  }
}

/** A double-quoted YAML scalar. JSON strings are valid YAML. */
function yaml(value: string): string {
  return JSON.stringify(value);
}

/**
 * Render an article as a self-contained `.mdx` file with frontmatter. The
 * mirror is the Git history for text content; images stay in R2. No gray-matter
 * here: this module is bundled into the admin Worker, which has no `fs`.
 */
export function renderArticleMirror(article: MirrorArticle): string {
  const lines = ["---"];
  if (article.id) lines.push(`id: ${yaml(article.id)}`);
  lines.push(
    `title: ${yaml(article.title)}`,
    `slug: ${yaml(article.slug)}`,
    `description: ${yaml(article.description)}`,
    `status: ${yaml(article.status)}`,
    `lang: ${yaml(article.lang)}`,
  );
  if (article.publishedAt) lines.push(`date: ${yaml(article.publishedAt)}`);
  if (article.updatedAt) lines.push(`updatedAt: ${yaml(article.updatedAt)}`);
  if (article.imageKey) lines.push(`image: ${yaml(mediaPublicPath(article.imageKey))}`);
  if (article.imageAlt) lines.push(`imageAlt: ${yaml(article.imageAlt)}`);
  if (article.category) lines.push(`category: ${yaml(article.category)}`);
  if (article.series) lines.push(`series: ${yaml(article.series)}`);
  if (article.seriesOrder) lines.push(`seriesOrder: ${article.seriesOrder}`);
  if (article.metaTitle) lines.push(`metaTitle: ${yaml(article.metaTitle)}`);
  if (article.metaDescription) lines.push(`metaDescription: ${yaml(article.metaDescription)}`);
  if (article.canonicalUrl) lines.push(`canonical: ${yaml(article.canonicalUrl)}`);
  if (article.noindex) lines.push("noindex: true");
  lines.push("---", "", article.bodyMdx.trimEnd(), "");

  return lines.join("\n");
}

interface Frontmatter {
  data: Record<string, unknown>;
  content: string;
}

function parseFrontmatter(raw: string): Frontmatter {
  const normalized = raw.replace(/^\uFEFF/, "");
  const match = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)([\s\S]*)$/.exec(normalized);
  if (!match) return { data: {}, content: normalized };

  let data: unknown;
  try {
    data = load(match[1]);
  } catch (error) {
    throw new Error(
      `Invalid YAML frontmatter: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (data !== null && (typeof data !== "object" || Array.isArray(data))) {
    throw new Error("The frontmatter must be a YAML mapping.");
  }
  return { data: (data as Record<string, unknown>) ?? {}, content: match[2] };
}

function asString(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function asStatus(value: unknown): ArticleStatus {
  if (value === undefined || value === null) return "draft";
  if (value === "draft" || value === "published") return value;
  throw new Error('status must be "draft" or "published".');
}

function asBoolean(value: unknown): boolean {
  if (value === undefined || value === null) return false;
  if (typeof value === "boolean") return value;
  throw new Error("noindex must be a boolean.");
}

function asId(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string" || !value.trim()) {
    throw new Error("id must be a non-empty string.");
  }
  if (value.trim().length > 200) {
    throw new Error("id must be 200 characters or fewer.");
  }
  return value.trim();
}

/** A 1-based series position, or null when the file does not set one. */
function asOrder(value: unknown): number | null {
  if (value === undefined || value === null || value === "") return null;
  const order = typeof value === "string" ? Number(value) : value;
  if (typeof order !== "number" || !Number.isInteger(order) || order < 1) {
    throw new Error("seriesOrder must be a positive integer.");
  }
  return order;
}

/** Parse a mirrored `.mdx` file back into the fields needed to restore it. */
export function parseArticleMirror(raw: string, fallbackSlug?: string): MirrorArticle {
  const { data, content } = parseFrontmatter(raw);
  const slug = asString(data.slug) ?? fallbackSlug;
  const title = asString(data.title);

  if (!slug || !title) {
    throw new Error(`Mirror is missing a slug or title${fallbackSlug ? ` (${fallbackSlug})` : ""}`);
  }
  assertUsableArticleSlug(slug);

  return {
    id: asId(data.id),
    slug,
    title,
    description: asString(data.description) ?? "",
    status: asStatus(data.status),
    lang: asString(data.lang) ?? "fr",
    publishedAt: asString(data.date) ?? asString(data.publishedAt),
    updatedAt: asString(data.updatedAt),
    imageKey: mediaKeyFromImageUrl(asString(data.image) ?? undefined),
    imageAlt: asString(data.imageAlt),
    category: asString(data.category),
    series: asString(data.series),
    seriesOrder: asOrder(data.seriesOrder),
    metaTitle: asString(data.metaTitle),
    metaDescription: asString(data.metaDescription),
    canonicalUrl: asString(data.canonical),
    noindex: asBoolean(data.noindex),
    bodyMdx: content.trim(),
  };
}
