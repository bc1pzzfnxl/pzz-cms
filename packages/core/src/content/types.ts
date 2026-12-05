/**
 * Minimal structural interface over a Cloudflare D1 database. The content
 * module depends on this, not on the concrete `D1Database` type, so it can be
 * driven by a real D1 binding at runtime and by an in-memory SQLite database in
 * tests. `D1Database` satisfies it as-is.
 */
export interface PreparedStatement {
  bind(...values: unknown[]): PreparedStatement;
  all<T = unknown>(): Promise<{ results: T[] }>;
  first<T = unknown>(): Promise<T | null>;
  run(): Promise<unknown>;
}

export interface Database {
  prepare(query: string): PreparedStatement;
}

export type ArticleStatus = "draft" | "published";
/** JSON documents are static pages, with the same two states. */
export type DocumentStatus = "draft" | "published";

export interface Article {
  id: string;
  slug: string;
  title: string;
  description: string;
  bodyMdx: string;
  /** MDX pre-rendered to HTML at save time (Workers cannot run the MDX compiler). */
  bodyHtml: string;
  status: ArticleStatus;
  lang: string;
  ogImageKey: string | null;
  author: string | null;
  categoryId: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** Optimistic concurrency token. Bumped by every body update. */
  rev: number;
  /** Bearer token for `/preview/<id>/`, null until a link is requested. */
  previewToken: string | null;
  /** Overrides the visible title in `<head>`, Open Graph and Twitter. */
  metaTitle: string | null;
  /** Overrides the excerpt in `<head>`, Open Graph and Twitter. */
  metaDescription: string | null;
  /** Overrides the canonical URL (absolute, or a path starting with `/`). */
  canonicalUrl: string | null;
  /** Keeps the article out of the sitemap and llms.txt, with `noindex`. */
  noindex: boolean;
}

/** The fields a listing needs. Kept small so index queries stay cheap. */
export interface ArticleSummary {
  slug: string;
  title: string;
  description: string;
  publishedAt: string | null;
  /** Last content change, used as the sitemap `lastmod`. */
  updatedAt: string;
  category: { id: string; slug: string; name: string } | null;
  /** Excluded from the sitemap and llms.txt when true. */
  noindex: boolean;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  position: number;
  createdAt: string;
}

export interface CategoryRow {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  position: number;
  created_at: string;
}

export interface CreateCategoryInput {
  name: string;
  slug?: string;
  description?: string | null;
  position?: number;
}

export interface UpdateCategoryInput {
  name?: string;
  slug?: string;
  description?: string | null;
  position?: number;
}

/** Admin listing row: includes drafts and status. */
export interface AdminArticleSummary {
  id: string;
  slug: string;
  title: string;
  status: ArticleStatus;
  categoryId: string | null;
  publishedAt: string | null;
  updatedAt: string;
  /** False when the description is blank (search and social fall back to it). */
  hasDescription: boolean;
  /** False when no cover image is set. */
  hasCover: boolean;
  /** True when the body contains an image with empty alt text. */
  missingAlt: boolean;
  /** Approximate word count of the MDX body. */
  words: number;
}

/** One saved state of an article, newest first in the history panel. */
export interface ArticleRevisionSummary {
  id: string;
  rev: number;
  title: string;
  createdAt: string;
}

/** A revision with its full content, used by the preview and the restore. */
export interface ArticleRevision extends ArticleRevisionSummary {
  description: string;
  bodyMdx: string;
  bodyHtml: string;
  ogImageKey: string | null;
  categoryId: string | null;
}

export interface CreateArticleInput {
  title: string;
  slug?: string;
  description?: string;
  bodyMdx?: string;
  bodyHtml?: string;
  status?: ArticleStatus;
  /** Original publication date, when importing an older article. */
  publishedAt?: string | null;
  ogImageKey?: string | null;
  categoryId?: string | null;
  metaTitle?: string | null;
  metaDescription?: string | null;
  canonicalUrl?: string | null;
  noindex?: boolean;
}

export interface UpdateArticleInput {
  title?: string;
  slug?: string;
  description?: string;
  bodyMdx?: string;
  bodyHtml?: string;
  ogImageKey?: string | null;
  categoryId?: string | null;
  metaTitle?: string | null;
  metaDescription?: string | null;
  canonicalUrl?: string | null;
  noindex?: boolean;
}

export interface Redirect {
  fromPath: string;
  toPath: string;
  /** Successful 301s served for `fromPath`. */
  hits: number;
  /** ISO timestamp of the latest hit, null until the first one. */
  lastHitAt: string | null;
}

/** An outbound webhook. The secret signs every delivery. */
export interface Webhook {
  id: string;
  name: string;
  url: string;
  secret: string;
  /** Subscribed event names, for example `article.published`. */
  events: string[];
  active: boolean;
  lastStatus: number | null;
  lastError: string | null;
  lastTriggeredAt: string | null;
  createdAt: string;
}

export interface WebhookDelivery {
  id: string;
  event: string;
  /** HTTP status, or null when the request never got a response. */
  status: number | null;
  error: string | null;
  createdAt: string;
}

export interface CreateWebhookInput {
  name: string;
  url: string;
  secret: string;
  events: string[];
}

export interface UpdateWebhookInput {
  name?: string;
  url?: string;
  secret?: string;
  events?: string[];
  active?: boolean;
}

export interface Media {
  id: string;
  r2Key: string;
  width: number | null;
  height: number | null;
  alt: string | null;
  createdAt: string;
}

export interface CreateMediaInput {
  r2Key: string;
  width?: number | null;
  height?: number | null;
  alt?: string | null;
}

/** Shape of a `media` row as stored in D1. */
export interface MediaRow {
  id: string;
  r2_key: string;
  width: number | null;
  height: number | null;
  alt: string | null;
  created_at: string;
}

/** A JSON document rendered as a page at /<slug>/. */
export interface Document {
  id: string;
  slug: string;
  title: string;
  description: string;
  bodyJson: string;
  status: DocumentStatus;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** Optimistic concurrency token. Bumped by every body update. */
  rev: number;
}

export interface AdminDocumentSummary {
  id: string;
  slug: string;
  title: string;
  status: DocumentStatus;
  publishedAt: string | null;
  updatedAt: string;
}

export interface CreateDocumentInput {
  filename: string;
  title?: string;
  description?: string;
  bodyJson: string;
}

export interface UpdateDocumentInput {
  title?: string;
  slug?: string;
  description?: string;
  bodyJson?: string;
}

export interface DocumentRow {
  id: string;
  slug: string;
  title: string;
  description: string;
  body_json: string;
  status: string;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  rev: number;
}

/** Shape of an `articles` row as stored in D1. */
export interface ArticleRow {
  id: string;
  slug: string;
  title: string;
  description: string;
  body_mdx: string;
  body_html: string;
  status: string;
  lang: string;
  og_image_key: string | null;
  author: string | null;
  category_id: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  rev: number;
  preview_token: string | null;
  meta_title: string | null;
  meta_description: string | null;
  canonical_url: string | null;
  noindex: number;
}
