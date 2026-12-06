import { RevisionConflictError } from "../lib/errors";
import {
  hasMediaKey,
  mediaKeyFromImageUrl,
  mediaKeysInHtml,
  mediaKeysInMarkdown,
} from "../lib/media";
import { normalizeSiteConfig, parseSiteConfig, type SiteConfig } from "../lib/site";
import { slugify, uniqueSlug } from "../lib/slug";
import { countWords, hasImageWithoutAlt } from "../lib/text";
import { DEFAULT_THEME, normalizeTheme, type SiteTheme } from "../lib/theme";
import type {
  AdminArticleSummary,
  AdminDocumentSummary,
  Article,
  ArticleRevision,
  ArticleRevisionSummary,
  ArticleRow,
  ArticleStatus,
  ArticleSummary,
  Category,
  CategoryRow,
  CreateArticleInput,
  CreateCategoryInput,
  CreateDocumentInput,
  CreateMediaInput,
  CreateSeriesInput,
  CreateSnippetInput,
  CreateWebhookInput,
  Database,
  Document,
  DocumentRow,
  DocumentStatus,
  Media,
  MediaReferenceArticle,
  MediaReferenceDocument,
  MediaReferenceRevision,
  MediaReferenceSnippet,
  MediaReferences,
  MediaRevisionContent,
  MediaRow,
  Redirect,
  Series,
  SeriesArticle,
  SeriesNavigation,
  SeriesRow,
  SeriesSummary,
  Snippet,
  SnippetRow,
  UpdateArticleInput,
  UpdateCategoryInput,
  UpdateDocumentInput,
  UpdateSeriesInput,
  UpdateSnippetInput,
  UpdateWebhookInput,
  Webhook,
  WebhookDelivery,
} from "./types";

const ARTICLE_COLUMNS =
  "id, slug, title, description, body_mdx, body_html, status, lang, og_image_key, author, category_id, series_id, series_order, published_at, created_at, updated_at, rev, preview_token, meta_title, meta_description, canonical_url, noindex";

const DOCUMENT_COLUMNS =
  "id, slug, title, description, body_json, status, published_at, created_at, updated_at, rev";

const WEBHOOK_COLUMNS =
  "id, name, url, secret, events, active, last_status, last_error, last_triggered_at, created_at";

/** Drafts untouched for this long show up under "needs attention". */
const STALE_DRAFT_DAYS = 30;

function now(): string {
  return new Date().toISOString();
}

/** D1 stores the status as text; anything unknown is a draft. */
function toStatus(value: string): ArticleStatus {
  return value === "published" ? "published" : "draft";
}

function toArticle(row: ArticleRow): Article {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    bodyMdx: row.body_mdx,
    bodyHtml: row.body_html,
    status: toStatus(row.status),
    lang: row.lang,
    ogImageKey: row.og_image_key,
    author: row.author,
    categoryId: row.category_id,
    seriesId: row.series_id,
    seriesOrder: row.series_order,
    publishedAt: row.published_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    rev: row.rev,
    previewToken: row.preview_token,
    metaTitle: row.meta_title,
    metaDescription: row.meta_description,
    canonicalUrl: row.canonical_url,
    noindex: row.noindex === 1,
  };
}

/** Aggregates for the admin dashboard. Read-only, computed in D1. */
export interface DashboardStats {
  articles: { published: number; draft: number };
  documents: { published: number; draft: number };
  media: number;
  categories: number;
  series: number;
  snippets: number;
  /** Published articles per month, oldest first (six months max). */
  publicationsByMonth: { month: string; count: number }[];
  /** Published article count per category, highest first. */
  byCategory: { id: string; name: string; count: number }[];
  /** Most recently updated articles. */
  recent: AdminArticleSummary[];
}

/** A draft that has not moved for a while. */
export interface StaleDraft {
  id: string;
  title: string;
  slug: string;
  updatedAt: string;
}

/**
 * Work the dashboard can act on: content that is missing something a reader
 * would notice, or that has been left behind.
 */
export interface DashboardAttention {
  /** Drafts untouched for {@link STALE_DRAFT_DAYS} days, oldest first. */
  staleDrafts: StaleDraft[];
  staleDraftCount: number;
  /** Published articles with an empty description (used by search and social). */
  missingDescription: number;
  /** Published articles without a cover image. */
  missingCover: number;
  /** Published articles whose body has an image with empty alt text. */
  missingAlt: number;
  /** Media rows no article or document references. */
  orphanMedia: number;
}

/**
 * The content module. It is the only place that talks to the database. The
 * public site uses the read methods; the admin uses the write methods.
 */
export interface Content {
  // Public read path
  listPublished(): Promise<ArticleSummary[]>;
  /** Full published rows, for the Markdown/JSON feeds. */
  listPublishedArticles(): Promise<Article[]>;
  getPublishedBySlug(slug: string): Promise<Article | null>;
  getRedirect(fromPath: string): Promise<Redirect | null>;
  listRedirects(): Promise<Redirect[]>;
  /** Count a served redirect; called by the public site after a 301. */
  recordRedirectHit(fromPath: string): Promise<void>;
  /** Create or replace a redirect and return the stored row. */
  saveRedirect(fromPath: string, toPath: string): Promise<Redirect>;
  deleteRedirect(fromPath: string): Promise<void>;

  // Admin read path
  listAll(): Promise<AdminArticleSummary[]>;
  listArticles(): Promise<Article[]>;
  getArticleById(id: string): Promise<Article | null>;
  getArticleBySlug(slug: string): Promise<Article | null>;
  listSlugs(): Promise<string[]>;
  getStats(): Promise<DashboardStats>;
  getAttention(): Promise<DashboardAttention>;

  // Draft preview (ADR 0010)
  /** Read an article of any status when the token matches; null otherwise. */
  getPreviewArticle(id: string, token: string): Promise<Article | null>;
  /** Return the existing token, or create one. Does not bump `rev`. */
  ensurePreviewToken(id: string): Promise<string>;
  revokePreviewToken(id: string): Promise<void>;

  // Article history (last 25 saved states)
  listRevisions(articleId: string): Promise<ArticleRevisionSummary[]>;
  getRevision(articleId: string, revisionId: string): Promise<ArticleRevision | null>;
  /** Restore a revision's content. The slug is kept; a new revision is written. */
  restoreRevision(articleId: string, revisionId: string, expectedRev?: number): Promise<Article>;

  // Site settings (appearance)
  getTheme(): Promise<SiteTheme>;
  saveTheme(theme: SiteTheme): Promise<SiteTheme>;

  // Site identity (ADR 0017)
  /** Resolved identity: stored D1 overrides merged over the code defaults. */
  getSite(): Promise<SiteConfig>;
  saveSite(config: SiteConfig): Promise<SiteConfig>;
  /** Remove the overrides; the code defaults apply again. */
  resetSite(): Promise<void>;

  // Generic settings (the IndexNow key, …)
  getSetting(key: string): Promise<string | null>;
  setSetting(key: string, value: string): Promise<void>;
  deleteSetting(key: string): Promise<void>;

  // Outbound webhooks
  listWebhooks(): Promise<Webhook[]>;
  getWebhookById(id: string): Promise<Webhook | null>;
  createWebhook(input: CreateWebhookInput): Promise<Webhook>;
  updateWebhook(id: string, input: UpdateWebhookInput): Promise<Webhook>;
  deleteWebhook(id: string): Promise<void>;
  /** Record an attempt and update the hook's last status in one call. */
  recordWebhookDelivery(
    webhookId: string,
    event: string,
    status: number | null,
    error: string | null,
  ): Promise<void>;
  listWebhookDeliveries(webhookId: string): Promise<WebhookDelivery[]>;

  // Admin write path
  createArticle(input: CreateArticleInput): Promise<Article>;
  /**
   * Update an article. When `expectedRev` is given, the write only applies if
   * the row still has that revision; otherwise it throws
   * {@link RevisionConflictError}.
   */
  updateArticle(id: string, input: UpdateArticleInput, expectedRev?: number): Promise<Article>;
  /** Change the status between draft and published. */
  setStatus(id: string, status: ArticleStatus): Promise<Article>;
  /** Hard-delete an article and its history. */
  deleteArticle(id: string): Promise<void>;
  /** Hard-delete several articles and their history; returns the row count. */
  deleteArticles(ids: string[]): Promise<number>;
  /** Copy an article as a new draft, with a derived slug and a fresh history. */
  duplicateArticle(id: string): Promise<Article>;

  // Media
  createMedia(input: CreateMediaInput): Promise<Media>;
  getMediaByKey(r2Key: string): Promise<Media | null>;
  updateMediaAlt(r2Key: string, alt: string | null): Promise<Media | null>;
  isMediaReferenced(r2Key: string): Promise<boolean>;
  deleteMedia(r2Key: string): Promise<void>;
  listMedia(): Promise<Media[]>;
  /** Number of article/document references per media key (0 means orphan). */
  getMediaUsage(): Promise<Record<string, number>>;
  /** Every article, document, revision and identity field that uses the key. */
  listMediaReferences(r2Key: string): Promise<MediaReferences>;
  /** Revision rows that use the key, with their content. */
  listRevisionMedia(r2Key: string): Promise<MediaRevisionContent[]>;
  /** Rewrite one revision after a media replacement. */
  updateRevisionContent(
    id: string,
    input: { bodyMdx?: string; bodyHtml?: string; ogImageKey?: string | null },
  ): Promise<void>;

  // Categories
  listCategories(): Promise<Category[]>;
  getCategoryById(id: string): Promise<Category | null>;
  getCategoryBySlug(slug: string): Promise<Category | null>;
  listPublishedByCategory(categoryId: string): Promise<ArticleSummary[]>;
  createCategory(input: CreateCategoryInput): Promise<Category>;
  updateCategory(id: string, input: UpdateCategoryInput): Promise<Category>;
  deleteCategory(id: string): Promise<void>;

  // Editorial series
  listSeries(): Promise<SeriesSummary[]>;
  getSeriesById(id: string): Promise<Series | null>;
  getSeriesBySlug(slug: string): Promise<Series | null>;
  /** Published articles of a series, in reading order. */
  listPublishedBySeries(seriesId: string): Promise<ArticleSummary[]>;
  /** Position, previous and next of an article in its series. */
  getSeriesNavigation(articleId: string): Promise<SeriesNavigation | null>;
  createSeries(input: CreateSeriesInput): Promise<Series>;
  updateSeries(id: string, input: UpdateSeriesInput): Promise<Series>;
  deleteSeries(id: string): Promise<void>;
  /** Renumber the series 1..n in the given order. */
  reorderSeries(seriesId: string, articleIds: string[]): Promise<void>;

  // MDX snippets
  listSnippets(): Promise<Snippet[]>;
  getSnippetById(id: string): Promise<Snippet | null>;
  createSnippet(input: CreateSnippetInput): Promise<Snippet>;
  updateSnippet(id: string, input: UpdateSnippetInput): Promise<Snippet>;
  deleteSnippet(id: string): Promise<void>;

  // JSON documents
  listDocuments(): Promise<AdminDocumentSummary[]>;
  listFullDocuments(): Promise<Document[]>;
  getDocumentById(id: string): Promise<Document | null>;
  getPublishedDocumentBySlug(slug: string): Promise<Document | null>;
  createDocument(input: CreateDocumentInput): Promise<Document>;
  /**
   * Update a document. Same revision contract as {@link updateArticle}.
   */
  updateDocument(id: string, input: UpdateDocumentInput, expectedRev?: number): Promise<Document>;
  setDocumentStatus(id: string, status: DocumentStatus): Promise<Document>;
}

export function createContent(db: Database): Content {
  async function getArticleById(id: string): Promise<Article | null> {
    const row = await db
      .prepare(`SELECT ${ARTICLE_COLUMNS} FROM articles WHERE id = ?`)
      .bind(id)
      .first<ArticleRow>();
    return row ? toArticle(row) : null;
  }

  async function getArticleOrThrow(id: string): Promise<Article> {
    const article = await getArticleById(id);
    if (!article) throw new Error(`Article not found: ${id}`);
    return article;
  }

  async function listSlugs(): Promise<string[]> {
    const { results } = await db.prepare("SELECT slug FROM articles").all<{ slug: string }>();
    return results.map((row) => row.slug);
  }

  /**
   * Record a permanent redirect and re-point any redirect that targeted the old
   * path, so chains never build up.
   */
  async function createRedirect(fromPath: string, toPath: string): Promise<void> {
    if (fromPath === toPath) return;
    await db
      .prepare(
        "INSERT INTO redirects (from_path, to_path) VALUES (?, ?) ON CONFLICT(from_path) DO UPDATE SET to_path = excluded.to_path",
      )
      .bind(fromPath, toPath)
      .run();
    await db
      .prepare("UPDATE redirects SET to_path = ? WHERE to_path = ?")
      .bind(toPath, fromPath)
      .run();
  }

  /** Page paths are canonical with a trailing slash; manual entries may omit it. */
  function normalizeRedirectPath(path: string): string {
    const trimmed = path.trim();
    return trimmed.endsWith("/") ? trimmed : `${trimmed}/`;
  }

  function toRedirect(row: {
    from_path: string;
    to_path: string;
    hits: number;
    last_hit_at: string | null;
  }): Redirect {
    return {
      fromPath: row.from_path,
      toPath: row.to_path,
      hits: row.hits,
      lastHitAt: row.last_hit_at,
    };
  }

  /** 32 hex characters from the platform CSPRNG. */
  function randomToken(): string {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  }

  /** Constant-time comparison, so a preview token cannot be guessed by timing. */
  function tokensMatch(expected: string, given: string): boolean {
    if (expected.length !== given.length) return false;
    let diff = 0;
    for (let index = 0; index < expected.length; index += 1) {
      diff |= expected.charCodeAt(index) ^ given.charCodeAt(index);
    }
    return diff === 0;
  }

  interface AdminSummaryRow {
    id: string;
    slug: string;
    title: string;
    description: string;
    status: string;
    category_id: string | null;
    published_at: string | null;
    updated_at: string;
    og_image_key: string | null;
    body_mdx: string;
  }

  function toAdminSummary(row: AdminSummaryRow): AdminArticleSummary {
    return {
      id: row.id,
      slug: row.slug,
      title: row.title,
      status: toStatus(row.status),
      categoryId: row.category_id,
      publishedAt: row.published_at,
      updatedAt: row.updated_at,
      hasDescription: row.description.trim() !== "",
      hasCover: row.og_image_key !== null,
      missingAlt: hasImageWithoutAlt(row.body_mdx),
      words: countWords(row.body_mdx),
    };
  }

  /**
   * Number of articles/documents that reference each media key. One scan of
   * every body: cheap for a blog, and the same data powers orphan detection.
   */
  async function mediaReferenceCounts(): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    const add = (key: string | null) => {
      if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
    };

    const { results: articles } = await db
      .prepare("SELECT og_image_key, body_mdx, body_html FROM articles")
      .all<{ og_image_key: string | null; body_mdx: string; body_html: string }>();
    for (const row of articles) {
      const keys = new Set<string>();
      if (row.og_image_key) keys.add(row.og_image_key);
      for (const key of mediaKeysInHtml(row.body_html)) keys.add(key);
      for (const key of mediaKeysInMarkdown(row.body_mdx)) keys.add(key);
      for (const key of keys) add(key);
    }

    const { results: documents } = await db
      .prepare("SELECT body_json FROM documents")
      .all<{ body_json: string }>();
    for (const row of documents) {
      const keys = new Set(mediaKeysInMarkdown(row.body_json));
      for (const key of keys) add(key);
    }

    const { results: snippets } = await db
      .prepare("SELECT body_mdx FROM snippets")
      .all<{ body_mdx: string }>();
    for (const row of snippets) {
      const keys = new Set(mediaKeysInMarkdown(row.body_mdx));
      for (const key of keys) add(key);
    }

    // The site logo and default cover are media keys too: an image used there
    // is not an orphan, and `media:gc` must keep it.
    const siteRow = await db
      .prepare("SELECT value FROM settings WHERE key = 'site'")
      .first<{ value: string }>();
    if (siteRow) {
      const site = parseSiteConfig(siteRow.value);
      add(mediaKeyFromImageUrl(site.logo));
      add(mediaKeyFromImageUrl(site.defaultCover));
    }

    return counts;
  }

  /**
   * Keep the last 25 distinct states of an article. Autosave calls this on
   * every save, so identical content is folded into the latest revision
   * instead of evicting real history.
   */
  async function snapshotRevision(article: Article): Promise<void> {
    const latest = await db
      .prepare(
        `SELECT id, rev, title, description, body_mdx, body_html, og_image_key, category_id
         FROM article_revisions
         WHERE article_id = ?
         ORDER BY created_at DESC, rev DESC
         LIMIT 1`,
      )
      .bind(article.id)
      .first<{
        id: string;
        rev: number;
        title: string;
        description: string;
        body_mdx: string;
        body_html: string;
        og_image_key: string | null;
        category_id: string | null;
      }>();

    const unchanged =
      latest &&
      latest.title === article.title &&
      latest.description === article.description &&
      latest.body_mdx === article.bodyMdx &&
      latest.body_html === article.bodyHtml &&
      latest.og_image_key === article.ogImageKey &&
      latest.category_id === article.categoryId;

    if (unchanged) {
      if (latest.rev !== article.rev) {
        await db
          .prepare("UPDATE article_revisions SET rev = ? WHERE id = ?")
          .bind(article.rev, latest.id)
          .run();
      }
      return;
    }

    await db
      .prepare(
        "INSERT INTO article_revisions (id, article_id, rev, title, description, body_mdx, body_html, og_image_key, category_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(
        crypto.randomUUID(),
        article.id,
        article.rev,
        article.title,
        article.description,
        article.bodyMdx,
        article.bodyHtml,
        article.ogImageKey,
        article.categoryId,
      )
      .run();

    await db
      .prepare(
        `DELETE FROM article_revisions
         WHERE article_id = ?
           AND id NOT IN (
             SELECT id FROM article_revisions
             WHERE article_id = ?
             ORDER BY created_at DESC, rev DESC
             LIMIT 25
           )`,
      )
      .bind(article.id, article.id)
      .run();
  }

  function toCategory(row: CategoryRow): Category {
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      description: row.description,
      position: row.position,
      createdAt: row.created_at,
    };
  }

  async function getCategoryById(id: string): Promise<Category | null> {
    const row = await db
      .prepare(
        "SELECT id, slug, name, description, position, created_at FROM categories WHERE id = ?",
      )
      .bind(id)
      .first<CategoryRow>();
    return row ? toCategory(row) : null;
  }

  async function getCategoryBySlug(slug: string): Promise<Category | null> {
    const row = await db
      .prepare(
        "SELECT id, slug, name, description, position, created_at FROM categories WHERE slug = ?",
      )
      .bind(slug)
      .first<CategoryRow>();
    return row ? toCategory(row) : null;
  }

  async function categorySlugs(): Promise<string[]> {
    const { results } = await db.prepare("SELECT slug FROM categories").all<{ slug: string }>();
    return results.map((row) => row.slug);
  }

  function toSeries(row: SeriesRow): Series {
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      description: row.description,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  function toSnippet(row: SnippetRow): Snippet {
    return {
      id: row.id,
      name: row.name,
      bodyMdx: row.body_mdx,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  async function getSnippetById(id: string): Promise<Snippet | null> {
    const row = await db
      .prepare("SELECT id, name, body_mdx, created_at, updated_at FROM snippets WHERE id = ?")
      .bind(id)
      .first<SnippetRow>();
    return row ? toSnippet(row) : null;
  }

  async function getSeriesById(id: string): Promise<Series | null> {
    const row = await db
      .prepare(
        "SELECT id, slug, name, description, created_at, updated_at FROM series WHERE id = ?",
      )
      .bind(id)
      .first<SeriesRow>();
    return row ? toSeries(row) : null;
  }

  async function getSeriesBySlug(slug: string): Promise<Series | null> {
    const row = await db
      .prepare(
        "SELECT id, slug, name, description, created_at, updated_at FROM series WHERE slug = ?",
      )
      .bind(slug)
      .first<SeriesRow>();
    return row ? toSeries(row) : null;
  }

  async function seriesSlugs(): Promise<string[]> {
    const { results } = await db.prepare("SELECT slug FROM series").all<{ slug: string }>();
    return results.map((row) => row.slug);
  }

  /** Next free position in a series; null series orders sort last anyway. */
  async function nextSeriesOrder(seriesId: string): Promise<number> {
    const row = await db
      .prepare(
        "SELECT COALESCE(MAX(series_order), 0) + 1 AS next FROM articles WHERE series_id = ?",
      )
      .bind(seriesId)
      .first<{ next: number }>();
    return row?.next ?? 1;
  }

  /** Articles of a series in reading order; null orders sort last. */
  async function seriesArticles(seriesId: string): Promise<SeriesArticle[]> {
    const { results } = await db
      .prepare(
        `SELECT id, slug, title, status, series_order, published_at, updated_at
         FROM articles
         WHERE series_id = ?
         ORDER BY CASE WHEN series_order IS NULL THEN 1 ELSE 0 END,
                  series_order ASC, published_at ASC, title ASC`,
      )
      .bind(seriesId)
      .all<{
        id: string;
        slug: string;
        title: string;
        status: string;
        series_order: number | null;
        published_at: string | null;
        updated_at: string;
      }>();

    return results.map(
      (row): SeriesArticle => ({
        id: row.id,
        slug: row.slug,
        title: row.title,
        status: row.status === "published" ? "published" : "draft",
        seriesOrder: row.series_order,
        publishedAt: row.published_at,
        updatedAt: row.updated_at,
      }),
    );
  }

  function toMedia(row: MediaRow): Media {
    return {
      id: row.id,
      r2Key: row.r2_key,
      width: row.width,
      height: row.height,
      alt: row.alt,
      createdAt: row.created_at,
    };
  }

  async function getMediaByKey(r2Key: string): Promise<Media | null> {
    const row = await db
      .prepare("SELECT id, r2_key, width, height, alt, created_at FROM media WHERE r2_key = ?")
      .bind(r2Key)
      .first<MediaRow>();
    return row ? toMedia(row) : null;
  }

  function toDocument(row: DocumentRow): Document {
    return {
      id: row.id,
      slug: row.slug,
      title: row.title,
      description: row.description,
      bodyJson: row.body_json,
      status: row.status === "published" ? "published" : "draft",
      publishedAt: row.published_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      rev: row.rev,
    };
  }

  async function getDocumentById(id: string): Promise<Document | null> {
    const row = await db
      .prepare(`SELECT ${DOCUMENT_COLUMNS} FROM documents WHERE id = ?`)
      .bind(id)
      .first<DocumentRow>();
    return row ? toDocument(row) : null;
  }

  interface WebhookRow {
    id: string;
    name: string;
    url: string;
    secret: string;
    events: string;
    active: number;
    last_status: number | null;
    last_error: string | null;
    last_triggered_at: string | null;
    created_at: string;
  }

  function toWebhook(row: WebhookRow): Webhook {
    return {
      id: row.id,
      name: row.name,
      url: row.url,
      secret: row.secret,
      events: row.events ? row.events.split(",").filter(Boolean) : [],
      active: row.active === 1,
      lastStatus: row.last_status,
      lastError: row.last_error,
      lastTriggeredAt: row.last_triggered_at,
      createdAt: row.created_at,
    };
  }

  async function getWebhookById(id: string): Promise<Webhook | null> {
    const row = await db
      .prepare(`SELECT ${WEBHOOK_COLUMNS} FROM webhooks WHERE id = ?`)
      .bind(id)
      .first<WebhookRow>();
    return row ? toWebhook(row) : null;
  }

  async function documentSlugs(): Promise<string[]> {
    const { results } = await db.prepare("SELECT slug FROM documents").all<{ slug: string }>();
    return results.map((row) => row.slug);
  }

  /** Title from the JSON body (`meta.titre`, `titre`, `title`, `name`), or a fallback. */
  function titleFromJson(bodyJson: string, fallback: string): string {
    try {
      const data = JSON.parse(bodyJson) as Record<string, unknown>;
      const meta = (data.meta ?? data) as Record<string, unknown>;
      const candidate =
        meta.titre ?? meta.title ?? meta.name ?? data.titre ?? data.title ?? data.name;
      return typeof candidate === "string" && candidate.trim() ? candidate.trim() : fallback;
    } catch {
      return fallback;
    }
  }

  const content: Content = {
    // ── Public read path ──────────────────────────────────────────────────
    async listPublished() {
      const { results } = await db
        .prepare(
          `SELECT a.slug, a.title, a.description, a.noindex, a.published_at, a.updated_at, a.category_id,
                  c.slug AS category_slug, c.name AS category_name
           FROM articles a
           LEFT JOIN categories c ON c.id = a.category_id
           WHERE a.status = 'published'
           ORDER BY a.published_at DESC`,
        )
        .all<{
          slug: string;
          title: string;
          description: string;
          noindex: number;
          published_at: string | null;
          updated_at: string;
          category_id: string | null;
          category_slug: string | null;
          category_name: string | null;
        }>();

      return results.map(
        (row): ArticleSummary => ({
          slug: row.slug,
          title: row.title,
          description: row.description,
          publishedAt: row.published_at,
          updatedAt: row.updated_at,
          noindex: row.noindex === 1,
          category:
            row.category_id && row.category_slug && row.category_name
              ? { id: row.category_id, slug: row.category_slug, name: row.category_name }
              : null,
        }),
      );
    },

    async listPublishedArticles() {
      const { results } = await db
        .prepare(
          `SELECT ${ARTICLE_COLUMNS} FROM articles WHERE status = 'published' ORDER BY published_at DESC`,
        )
        .all<ArticleRow>();
      return results.map(toArticle);
    },

    async listPublishedByCategory(categoryId) {
      const { results } = await db
        .prepare(
          `SELECT a.slug, a.title, a.description, a.noindex, a.published_at, a.updated_at, a.category_id,
                  c.slug AS category_slug, c.name AS category_name
           FROM articles a
           JOIN categories c ON c.id = a.category_id
           WHERE a.status = 'published' AND a.category_id = ?
           ORDER BY a.published_at DESC`,
        )
        .bind(categoryId)
        .all<{
          slug: string;
          title: string;
          description: string;
          noindex: number;
          published_at: string | null;
          updated_at: string;
          category_id: string;
          category_slug: string;
          category_name: string;
        }>();

      return results.map(
        (row): ArticleSummary => ({
          slug: row.slug,
          title: row.title,
          description: row.description,
          publishedAt: row.published_at,
          updatedAt: row.updated_at,
          noindex: row.noindex === 1,
          category: { id: row.category_id, slug: row.category_slug, name: row.category_name },
        }),
      );
    },

    async getPublishedBySlug(slug) {
      const row = await db
        .prepare(`SELECT ${ARTICLE_COLUMNS} FROM articles WHERE slug = ? AND status = 'published'`)
        .bind(slug)
        .first<ArticleRow>();
      return row ? toArticle(row) : null;
    },

    async getRedirect(fromPath) {
      const row = await db
        .prepare("SELECT from_path, to_path, hits, last_hit_at FROM redirects WHERE from_path = ?")
        .bind(fromPath)
        .first<{ from_path: string; to_path: string; hits: number; last_hit_at: string | null }>();
      return row ? toRedirect(row) : null;
    },

    async listRedirects() {
      const { results } = await db
        .prepare(
          "SELECT from_path, to_path, hits, last_hit_at FROM redirects ORDER BY from_path ASC",
        )
        .all<{ from_path: string; to_path: string; hits: number; last_hit_at: string | null }>();
      return results.map(toRedirect);
    },

    async recordRedirectHit(fromPath) {
      await db
        .prepare("UPDATE redirects SET hits = hits + 1, last_hit_at = ? WHERE from_path = ?")
        .bind(now(), fromPath)
        .run();
    },

    async saveRedirect(fromPath, toPath) {
      const from = normalizeRedirectPath(fromPath);
      const to = normalizeRedirectPath(toPath);
      await createRedirect(from, to);
      const redirect = await db
        .prepare("SELECT from_path, to_path, hits, last_hit_at FROM redirects WHERE from_path = ?")
        .bind(from)
        .first<{ from_path: string; to_path: string; hits: number; last_hit_at: string | null }>();
      if (!redirect) throw new Error(`Redirect not found after save: ${from}`);
      return toRedirect(redirect);
    },

    async deleteRedirect(fromPath) {
      await db.prepare("DELETE FROM redirects WHERE from_path = ?").bind(fromPath).run();
    },

    // ── Admin read path ───────────────────────────────────────────────────
    async listAll() {
      const { results } = await db
        .prepare(
          `SELECT id, slug, title, description, status, category_id, published_at, updated_at,
                  og_image_key, body_mdx
           FROM articles
           ORDER BY updated_at DESC`,
        )
        .all<AdminSummaryRow>();

      return results.map(toAdminSummary);
    },

    async listArticles() {
      const { results } = await db
        .prepare(`SELECT ${ARTICLE_COLUMNS} FROM articles ORDER BY updated_at DESC`)
        .all<ArticleRow>();
      return results.map(toArticle);
    },

    getArticleById,

    async getArticleBySlug(slug) {
      const row = await db
        .prepare(`SELECT ${ARTICLE_COLUMNS} FROM articles WHERE slug = ?`)
        .bind(slug)
        .first<ArticleRow>();
      return row ? toArticle(row) : null;
    },

    // ── Draft preview ──────────────────────────────────────────────────────
    async getPreviewArticle(id, token) {
      if (!token) return null;
      const article = await getArticleById(id);
      if (!article?.previewToken) return null;
      return tokensMatch(article.previewToken, token) ? article : null;
    },

    async ensurePreviewToken(id) {
      const article = await getArticleOrThrow(id);
      if (article.previewToken) return article.previewToken;

      const token = randomToken();
      await db.prepare("UPDATE articles SET preview_token = ? WHERE id = ?").bind(token, id).run();
      return token;
    },

    async revokePreviewToken(id) {
      await db.prepare("UPDATE articles SET preview_token = NULL WHERE id = ?").bind(id).run();
    },

    // ── Article history ────────────────────────────────────────────────────
    async listRevisions(articleId) {
      const { results } = await db
        .prepare(
          `SELECT id, rev, title, created_at
           FROM article_revisions
           WHERE article_id = ?
           ORDER BY rev DESC
           LIMIT 25`,
        )
        .bind(articleId)
        .all<{ id: string; rev: number; title: string; created_at: string }>();

      return results.map(
        (row): ArticleRevisionSummary => ({
          id: row.id,
          rev: row.rev,
          title: row.title,
          createdAt: row.created_at,
        }),
      );
    },

    async getRevision(articleId, revisionId) {
      const row = await db
        .prepare(
          `SELECT id, rev, title, description, body_mdx, body_html, og_image_key, category_id, created_at
           FROM article_revisions
           WHERE article_id = ? AND id = ?`,
        )
        .bind(articleId, revisionId)
        .first<{
          id: string;
          rev: number;
          title: string;
          description: string;
          body_mdx: string;
          body_html: string;
          og_image_key: string | null;
          category_id: string | null;
          created_at: string;
        }>();

      if (!row) return null;
      return {
        id: row.id,
        rev: row.rev,
        title: row.title,
        description: row.description,
        bodyMdx: row.body_mdx,
        bodyHtml: row.body_html,
        ogImageKey: row.og_image_key,
        categoryId: row.category_id,
        createdAt: row.created_at,
      };
    },

    async restoreRevision(articleId, revisionId, expectedRev) {
      const revision = await content.getRevision(articleId, revisionId);
      if (!revision) throw new Error(`Revision not found: ${revisionId}`);

      // The slug stays as it is: restoring prose must not break links.
      return content.updateArticle(
        articleId,
        {
          title: revision.title,
          description: revision.description,
          bodyMdx: revision.bodyMdx,
          bodyHtml: revision.bodyHtml,
          ogImageKey: revision.ogImageKey,
          categoryId: revision.categoryId,
        },
        expectedRev,
      );
    },

    async listSlugs() {
      return listSlugs();
    },

    // ── Admin write path ──────────────────────────────────────────────────
    async createArticle(input) {
      const id = crypto.randomUUID();
      const slug = uniqueSlug(slugify(input.slug ?? input.title), await listSlugs());
      const status: ArticleStatus = input.status === "published" ? "published" : "draft";
      const publishedAt = status === "published" ? (input.publishedAt ?? now()) : null;
      const seriesId = input.seriesId ?? null;
      const seriesOrder =
        seriesId === null ? null : (input.seriesOrder ?? (await nextSeriesOrder(seriesId)));

      await db
        .prepare(
          "INSERT INTO articles (id, slug, title, description, body_mdx, body_html, status, og_image_key, category_id, series_id, series_order, published_at, meta_title, meta_description, canonical_url, noindex) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(
          id,
          slug,
          input.title,
          input.description ?? "",
          input.bodyMdx ?? "",
          input.bodyHtml ?? "",
          status,
          input.ogImageKey ?? null,
          input.categoryId ?? null,
          seriesId,
          seriesOrder,
          publishedAt,
          input.metaTitle?.trim() || null,
          input.metaDescription?.trim() || null,
          input.canonicalUrl?.trim() || null,
          input.noindex ? 1 : 0,
        )
        .run();

      const article = await getArticleOrThrow(id);
      await snapshotRevision(article);
      return article;
    },

    async updateArticle(id, input, expectedRev) {
      const sets: string[] = [];
      const values: unknown[] = [];

      if (input.title !== undefined) {
        sets.push("title = ?");
        values.push(input.title);
      }
      if (input.slug !== undefined) {
        const current = await getArticleById(id);
        const base = slugify(input.slug);
        const taken = (await listSlugs()).filter((slug) => slug !== current?.slug);
        const nextSlug = uniqueSlug(base, taken);

        if (current && nextSlug !== current.slug && current.status === "published") {
          await createRedirect(`/${current.slug}/`, `/${nextSlug}/`);
        }

        sets.push("slug = ?");
        values.push(nextSlug);
      }
      if (input.description !== undefined) {
        sets.push("description = ?");
        values.push(input.description);
      }
      if (input.bodyMdx !== undefined) {
        sets.push("body_mdx = ?");
        values.push(input.bodyMdx);
      }
      if (input.bodyHtml !== undefined) {
        sets.push("body_html = ?");
        values.push(input.bodyHtml);
      }
      if (input.ogImageKey !== undefined) {
        sets.push("og_image_key = ?");
        values.push(input.ogImageKey);
      }
      if (input.categoryId !== undefined) {
        sets.push("category_id = ?");
        values.push(input.categoryId);
      }
      if (input.seriesId !== undefined) {
        sets.push("series_id = ?");
        values.push(input.seriesId);
        if (input.seriesId === null) {
          sets.push("series_order = NULL");
        } else {
          const current = await getArticleById(id);
          if (input.seriesOrder !== undefined && input.seriesOrder !== null) {
            sets.push("series_order = ?");
            values.push(input.seriesOrder);
          } else if (current?.seriesId !== input.seriesId) {
            // Joining a series without an explicit position: go to the end.
            sets.push("series_order = ?");
            values.push(await nextSeriesOrder(input.seriesId));
          }
        }
      } else if (input.seriesOrder !== undefined) {
        sets.push("series_order = ?");
        values.push(input.seriesOrder);
      }
      if (input.metaTitle !== undefined) {
        sets.push("meta_title = ?");
        values.push(input.metaTitle?.trim() || null);
      }
      if (input.metaDescription !== undefined) {
        sets.push("meta_description = ?");
        values.push(input.metaDescription?.trim() || null);
      }
      if (input.canonicalUrl !== undefined) {
        sets.push("canonical_url = ?");
        values.push(input.canonicalUrl?.trim() || null);
      }
      if (input.noindex !== undefined) {
        sets.push("noindex = ?");
        values.push(input.noindex ? 1 : 0);
      }

      sets.push("updated_at = ?", "rev = rev + 1");
      values.push(now());

      if (expectedRev !== undefined) {
        values.push(id, expectedRev);
        const result = (await db
          .prepare(`UPDATE articles SET ${sets.join(", ")} WHERE id = ? AND rev = ?`)
          .bind(...values)
          .run()) as { meta?: { changes?: number } };

        if (result.meta?.changes === 0) {
          const current = await getArticleById(id);
          if (!current) throw new Error(`Article not found: ${id}`);
          throw new RevisionConflictError(id, expectedRev, current.rev);
        }
      } else {
        values.push(id);
        await db
          .prepare(`UPDATE articles SET ${sets.join(", ")} WHERE id = ?`)
          .bind(...values)
          .run();
      }

      const article = await getArticleOrThrow(id);
      await snapshotRevision(article);
      return article;
    },

    async setStatus(id, status) {
      const timestamp = now();

      if (status === "published") {
        await db
          .prepare(
            "UPDATE articles SET status = 'published', published_at = COALESCE(published_at, ?), updated_at = ? WHERE id = ?",
          )
          .bind(timestamp, timestamp, id)
          .run();
      } else {
        await db
          .prepare("UPDATE articles SET status = 'draft', updated_at = ? WHERE id = ?")
          .bind(timestamp, id)
          .run();
      }

      return getArticleOrThrow(id);
    },

    async deleteArticle(id) {
      await db.prepare("DELETE FROM article_revisions WHERE article_id = ?").bind(id).run();
      await db.prepare("DELETE FROM articles WHERE id = ?").bind(id).run();
    },

    async deleteArticles(ids) {
      if (ids.length === 0) return 0;
      const placeholders = ids.map(() => "?").join(", ");
      await db
        .prepare(`DELETE FROM article_revisions WHERE article_id IN (${placeholders})`)
        .bind(...ids)
        .run();
      const result = (await db
        .prepare(`DELETE FROM articles WHERE id IN (${placeholders})`)
        .bind(...ids)
        .run()) as { meta?: { changes?: number } };
      return result.meta?.changes ?? 0;
    },

    async duplicateArticle(id) {
      const source = await getArticleOrThrow(id);
      const newId = crypto.randomUUID();
      const slug = uniqueSlug(`${source.slug}-copy`, await listSlugs());

      await db
        .prepare(
          `INSERT INTO articles
             (id, slug, title, description, body_mdx, body_html, status, lang,
              og_image_key, author, category_id, series_id, series_order, published_at,
              meta_title, meta_description, noindex)
           VALUES (?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?)`,
        )
        .bind(
          newId,
          slug,
          `${source.title} (copy)`,
          source.description,
          source.bodyMdx,
          source.bodyHtml,
          source.lang,
          source.ogImageKey,
          source.author,
          source.categoryId,
          source.seriesId,
          source.metaTitle,
          source.metaDescription,
          source.noindex ? 1 : 0,
        )
        .run();

      const created = await getArticleOrThrow(newId);
      await snapshotRevision(created);
      return created;
    },

    // ── Media ─────────────────────────────────────────────────────────────
    async createMedia(input) {
      const id = crypto.randomUUID();
      await db
        .prepare("INSERT INTO media (id, r2_key, width, height, alt) VALUES (?, ?, ?, ?, ?)")
        .bind(id, input.r2Key, input.width ?? null, input.height ?? null, input.alt ?? null)
        .run();

      const media = await getMediaByKey(input.r2Key);
      if (!media) throw new Error(`Media not found after insert: ${input.r2Key}`);
      return media;
    },

    async updateMediaAlt(r2Key, alt) {
      await db.prepare("UPDATE media SET alt = ? WHERE r2_key = ?").bind(alt, r2Key).run();
      return getMediaByKey(r2Key);
    },

    async isMediaReferenced(r2Key) {
      const pattern = `%${r2Key}%`;
      const row = await db
        .prepare(
          `SELECT 1 AS used FROM articles
           WHERE og_image_key = ? OR body_mdx LIKE ? OR body_html LIKE ?
           UNION ALL
           SELECT 1 AS used FROM documents WHERE body_json LIKE ?
           LIMIT 1`,
        )
        .bind(r2Key, pattern, pattern, pattern)
        .first<{ used: number }>();
      return Boolean(row);
    },

    async deleteMedia(r2Key) {
      await db.prepare("DELETE FROM media WHERE r2_key = ?").bind(r2Key).run();
    },

    async listMedia() {
      const { results } = await db
        .prepare(
          "SELECT id, r2_key, width, height, alt, created_at FROM media ORDER BY created_at ASC",
        )
        .all<MediaRow>();
      return results.map(toMedia);
    },

    async getMediaUsage() {
      const counts = await mediaReferenceCounts();
      const { results } = await db.prepare("SELECT r2_key FROM media").all<{ r2_key: string }>();
      const usage: Record<string, number> = {};
      for (const row of results) usage[row.r2_key] = counts.get(row.r2_key) ?? 0;
      return usage;
    },

    async listMediaReferences(r2Key) {
      const articles: MediaReferenceArticle[] = [];
      const { results: articleRows } = await db
        .prepare(
          `SELECT id, slug, title, status, og_image_key, body_mdx, body_html
           FROM articles
           ORDER BY updated_at DESC`,
        )
        .all<{
          id: string;
          slug: string;
          title: string;
          status: string;
          og_image_key: string | null;
          body_mdx: string;
          body_html: string;
        }>();
      for (const row of articleRows) {
        const asCover = row.og_image_key === r2Key;
        const inBody = hasMediaKey(row.body_mdx, r2Key) || hasMediaKey(row.body_html, r2Key);
        if (!asCover && !inBody) continue;
        articles.push({
          id: row.id,
          slug: row.slug,
          title: row.title,
          status: row.status === "published" ? "published" : "draft",
          asCover,
          inBody,
        });
      }

      const documents: MediaReferenceDocument[] = [];
      const { results: documentRows } = await db
        .prepare(
          "SELECT id, slug, title, status, body_json FROM documents ORDER BY updated_at DESC",
        )
        .all<{
          id: string;
          slug: string;
          title: string;
          status: string;
          body_json: string;
        }>();
      for (const row of documentRows) {
        if (!hasMediaKey(row.body_json, r2Key)) continue;
        documents.push({
          id: row.id,
          slug: row.slug,
          title: row.title,
          status: row.status === "published" ? "published" : "draft",
          inBody: true,
        });
      }

      const snippets: MediaReferenceSnippet[] = [];
      const { results: snippetRows } = await db
        .prepare("SELECT id, name, body_mdx FROM snippets ORDER BY name COLLATE NOCASE ASC")
        .all<{ id: string; name: string; body_mdx: string }>();
      for (const row of snippetRows) {
        if (!hasMediaKey(row.body_mdx, r2Key)) continue;
        snippets.push({ id: row.id, name: row.name, inBody: true });
      }

      const revisions: MediaReferenceRevision[] = [];
      const { results: revisionRows } = await db
        .prepare(
          `SELECT r.id, r.article_id, a.title AS article_title, r.og_image_key, r.body_mdx, r.body_html
           FROM article_revisions r
           JOIN articles a ON a.id = r.article_id`,
        )
        .all<{
          id: string;
          article_id: string;
          article_title: string;
          og_image_key: string | null;
          body_mdx: string;
          body_html: string;
        }>();
      for (const row of revisionRows) {
        const asCover = row.og_image_key === r2Key;
        const inBody = hasMediaKey(row.body_mdx, r2Key) || hasMediaKey(row.body_html, r2Key);
        if (!asCover && !inBody) continue;
        revisions.push({
          id: row.id,
          articleId: row.article_id,
          articleTitle: row.article_title,
          asCover,
          inBody,
        });
      }

      const site = await content.getSite();
      return {
        articles,
        documents,
        snippets,
        revisions,
        identity: {
          logo: mediaKeyFromImageUrl(site.logo) === r2Key,
          defaultCover: mediaKeyFromImageUrl(site.defaultCover) === r2Key,
        },
      };
    },

    async listRevisionMedia(r2Key) {
      const { results } = await db
        .prepare(
          `SELECT r.id, r.article_id, a.title AS article_title, r.body_mdx, r.body_html, r.og_image_key
           FROM article_revisions r
           JOIN articles a ON a.id = r.article_id`,
        )
        .all<{
          id: string;
          article_id: string;
          article_title: string;
          body_mdx: string;
          body_html: string;
          og_image_key: string | null;
        }>();

      return results
        .filter(
          (row) =>
            row.og_image_key === r2Key ||
            hasMediaKey(row.body_mdx, r2Key) ||
            hasMediaKey(row.body_html, r2Key),
        )
        .map(
          (row): MediaRevisionContent => ({
            id: row.id,
            articleId: row.article_id,
            articleTitle: row.article_title,
            bodyMdx: row.body_mdx,
            bodyHtml: row.body_html,
            ogImageKey: row.og_image_key,
          }),
        );
    },

    async updateRevisionContent(id, input) {
      const sets: string[] = [];
      const values: unknown[] = [];
      if (input.bodyMdx !== undefined) {
        sets.push("body_mdx = ?");
        values.push(input.bodyMdx);
      }
      if (input.bodyHtml !== undefined) {
        sets.push("body_html = ?");
        values.push(input.bodyHtml);
      }
      if (input.ogImageKey !== undefined) {
        sets.push("og_image_key = ?");
        values.push(input.ogImageKey);
      }
      if (sets.length === 0) return;

      values.push(id);
      await db
        .prepare(`UPDATE article_revisions SET ${sets.join(", ")} WHERE id = ?`)
        .bind(...values)
        .run();
    },

    async getStats() {
      const count = async (sql: string) => (await db.prepare(sql).first<{ n: number }>())?.n ?? 0;

      const [
        articlesPublished,
        articlesDraft,
        documentsPublished,
        documentsDraft,
        media,
        categories,
        series,
        snippets,
      ] = await Promise.all([
        count("SELECT COUNT(*) AS n FROM articles WHERE status = 'published'"),
        count("SELECT COUNT(*) AS n FROM articles WHERE status = 'draft'"),
        count("SELECT COUNT(*) AS n FROM documents WHERE status = 'published'"),
        count("SELECT COUNT(*) AS n FROM documents WHERE status = 'draft'"),
        count("SELECT COUNT(*) AS n FROM media"),
        count("SELECT COUNT(*) AS n FROM categories"),
        count("SELECT COUNT(*) AS n FROM series"),
        count("SELECT COUNT(*) AS n FROM snippets"),
      ]);

      const { results: months } = await db
        .prepare(
          `SELECT substr(published_at, 1, 7) AS month, COUNT(*) AS n
           FROM articles
           WHERE status = 'published' AND published_at IS NOT NULL
           GROUP BY month
           ORDER BY month DESC
           LIMIT 6`,
        )
        .all<{ month: string; n: number }>();

      const { results: perCategory } = await db
        .prepare(
          `SELECT c.id AS id, c.name AS name, COUNT(a.id) AS n
           FROM categories c
           LEFT JOIN articles a ON a.category_id = c.id AND a.status = 'published'
           GROUP BY c.id
           ORDER BY n DESC, c.position ASC, c.name ASC`,
        )
        .all<{ id: string; name: string; n: number }>();

      const { results: recent } = await db
        .prepare(
          `SELECT id, slug, title, description, status, category_id, published_at, updated_at,
                  og_image_key, body_mdx
           FROM articles
           ORDER BY updated_at DESC
           LIMIT 5`,
        )
        .all<AdminSummaryRow>();

      return {
        articles: { published: articlesPublished, draft: articlesDraft },
        documents: { published: documentsPublished, draft: documentsDraft },
        media,
        categories,
        series,
        snippets,
        publicationsByMonth: months.map((row) => ({ month: row.month, count: row.n })).reverse(),
        byCategory: perCategory.map((row) => ({ id: row.id, name: row.name, count: row.n })),
        recent: recent.map(toAdminSummary),
      };
    },

    async getAttention() {
      const threshold = new Date(Date.now() - STALE_DRAFT_DAYS * 86_400_000).toISOString();

      const [stale, staleCount, missingDescription, missingCover] = await Promise.all([
        db
          .prepare(
            "SELECT id, title, slug, updated_at FROM articles WHERE status = 'draft' AND updated_at < ? ORDER BY updated_at ASC LIMIT 5",
          )
          .bind(threshold)
          .all<{ id: string; title: string; slug: string; updated_at: string }>(),
        db
          .prepare("SELECT COUNT(*) AS n FROM articles WHERE status = 'draft' AND updated_at < ?")
          .bind(threshold)
          .first<{ n: number }>(),
        db
          .prepare(
            "SELECT COUNT(*) AS n FROM articles WHERE status = 'published' AND (description IS NULL OR trim(description) = '')",
          )
          .first<{ n: number }>(),
        db
          .prepare(
            "SELECT COUNT(*) AS n FROM articles WHERE status = 'published' AND og_image_key IS NULL",
          )
          .first<{ n: number }>(),
      ]);

      const { results: altRows } = await db
        .prepare("SELECT body_mdx FROM articles WHERE status = 'published'")
        .all<{ body_mdx: string }>();
      const missingAlt = altRows.filter((row) => hasImageWithoutAlt(row.body_mdx)).length;

      // Media nothing points at any more: one scan of every body, compared
      // with the media table. Cheap for a blog and avoids a query per file.
      const [referenced, mediaRows] = await Promise.all([
        mediaReferenceCounts(),
        db.prepare("SELECT r2_key FROM media").all<{ r2_key: string }>(),
      ]);

      return {
        staleDrafts: stale.results.map(
          (row): StaleDraft => ({
            id: row.id,
            title: row.title,
            slug: row.slug,
            updatedAt: row.updated_at,
          }),
        ),
        staleDraftCount: staleCount?.n ?? 0,
        missingDescription: missingDescription?.n ?? 0,
        missingCover: missingCover?.n ?? 0,
        missingAlt,
        orphanMedia: mediaRows.results.filter((row) => !referenced.has(row.r2_key)).length,
      };
    },

    // ── Site settings ─────────────────────────────────────────────────────
    async getTheme() {
      const row = await db
        .prepare("SELECT value FROM settings WHERE key = 'theme'")
        .first<{ value: string }>();
      if (!row) return normalizeTheme(DEFAULT_THEME);
      try {
        return normalizeTheme(JSON.parse(row.value));
      } catch {
        return normalizeTheme(DEFAULT_THEME);
      }
    },

    async saveTheme(theme) {
      const normalized = normalizeTheme(theme);
      await db
        .prepare(
          "INSERT INTO settings (key, value, updated_at) VALUES ('theme', ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
        )
        .bind(JSON.stringify(normalized), now())
        .run();
      return normalized;
    },

    async getSite() {
      const row = await db
        .prepare("SELECT value FROM settings WHERE key = 'site'")
        .first<{ value: string }>();
      return parseSiteConfig(row?.value ?? null);
    },

    async saveSite(config) {
      const normalized = normalizeSiteConfig(config);
      await db
        .prepare(
          "INSERT INTO settings (key, value, updated_at) VALUES ('site', ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
        )
        .bind(JSON.stringify(normalized), now())
        .run();
      return normalized;
    },

    async resetSite() {
      await db.prepare("DELETE FROM settings WHERE key = 'site'").run();
    },

    // ── Generic settings ──────────────────────────────────────────────────
    async getSetting(key) {
      const row = await db
        .prepare("SELECT value FROM settings WHERE key = ?")
        .bind(key)
        .first<{ value: string }>();
      return row?.value ?? null;
    },

    async setSetting(key, value) {
      await db
        .prepare(
          "INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
        )
        .bind(key, value, now())
        .run();
    },

    async deleteSetting(key) {
      await db.prepare("DELETE FROM settings WHERE key = ?").bind(key).run();
    },

    // ── Webhooks ──────────────────────────────────────────────────────────
    async listWebhooks() {
      const { results } = await db
        .prepare(`SELECT ${WEBHOOK_COLUMNS} FROM webhooks ORDER BY created_at ASC`)
        .all<WebhookRow>();
      return results.map(toWebhook);
    },

    getWebhookById,

    async createWebhook(input) {
      const id = crypto.randomUUID();
      await db
        .prepare("INSERT INTO webhooks (id, name, url, secret, events) VALUES (?, ?, ?, ?, ?)")
        .bind(id, input.name, input.url, input.secret, input.events.join(","))
        .run();

      const hook = await getWebhookById(id);
      if (!hook) throw new Error(`Webhook not found after insert: ${id}`);
      return hook;
    },

    async updateWebhook(id, input) {
      const sets: string[] = [];
      const values: unknown[] = [];

      if (input.name !== undefined) {
        sets.push("name = ?");
        values.push(input.name);
      }
      if (input.url !== undefined) {
        sets.push("url = ?");
        values.push(input.url);
      }
      if (input.secret !== undefined) {
        sets.push("secret = ?");
        values.push(input.secret);
      }
      if (input.events !== undefined) {
        sets.push("events = ?");
        values.push(input.events.join(","));
      }
      if (input.active !== undefined) {
        sets.push("active = ?");
        values.push(input.active ? 1 : 0);
      }

      if (sets.length > 0) {
        values.push(id);
        await db
          .prepare(`UPDATE webhooks SET ${sets.join(", ")} WHERE id = ?`)
          .bind(...values)
          .run();
      }

      const hook = await getWebhookById(id);
      if (!hook) throw new Error(`Webhook not found: ${id}`);
      return hook;
    },

    async deleteWebhook(id) {
      await db.prepare("DELETE FROM webhook_deliveries WHERE webhook_id = ?").bind(id).run();
      await db.prepare("DELETE FROM webhooks WHERE id = ?").bind(id).run();
    },

    async recordWebhookDelivery(webhookId, event, status, error) {
      const timestamp = now();
      await db
        .prepare(
          "INSERT INTO webhook_deliveries (id, webhook_id, event, status, error) VALUES (?, ?, ?, ?, ?)",
        )
        .bind(crypto.randomUUID(), webhookId, event, status, error)
        .run();
      await db
        .prepare(
          "UPDATE webhooks SET last_status = ?, last_error = ?, last_triggered_at = ? WHERE id = ?",
        )
        .bind(status, error, timestamp, webhookId)
        .run();

      await db
        .prepare(
          `DELETE FROM webhook_deliveries
           WHERE webhook_id = ?
             AND id NOT IN (
               SELECT id FROM webhook_deliveries
               WHERE webhook_id = ?
               ORDER BY created_at DESC, id DESC
               LIMIT 20
             )`,
        )
        .bind(webhookId, webhookId)
        .run();
    },

    async listWebhookDeliveries(webhookId) {
      const { results } = await db
        .prepare(
          `SELECT id, event, status, error, created_at
           FROM webhook_deliveries
           WHERE webhook_id = ?
           ORDER BY created_at DESC, id DESC
           LIMIT 20`,
        )
        .bind(webhookId)
        .all<{
          id: string;
          event: string;
          status: number | null;
          error: string | null;
          created_at: string;
        }>();

      return results.map(
        (row): WebhookDelivery => ({
          id: row.id,
          event: row.event,
          status: row.status,
          error: row.error,
          createdAt: row.created_at,
        }),
      );
    },

    getMediaByKey,

    // ── Categories ────────────────────────────────────────────────────────
    async listCategories() {
      const { results } = await db
        .prepare(
          "SELECT id, slug, name, description, position, created_at FROM categories ORDER BY position ASC, name ASC",
        )
        .all<CategoryRow>();
      return results.map(toCategory);
    },

    getCategoryById,
    getCategoryBySlug,

    async createCategory(input) {
      const id = crypto.randomUUID();
      const slug = uniqueSlug(slugify(input.slug ?? input.name), await categorySlugs());
      const { results } = await db
        .prepare("SELECT COALESCE(MAX(position), -1) + 1 AS next FROM categories")
        .all<{ next: number }>();

      await db
        .prepare(
          "INSERT INTO categories (id, slug, name, description, position) VALUES (?, ?, ?, ?, ?)",
        )
        .bind(
          id,
          slug,
          input.name,
          input.description?.trim() || null,
          input.position ?? results[0]?.next ?? 0,
        )
        .run();

      const category = await getCategoryById(id);
      if (!category) throw new Error(`Category not found after insert: ${id}`);
      return category;
    },

    async updateCategory(id, input) {
      const current = await getCategoryById(id);
      if (!current) throw new Error(`Category not found: ${id}`);

      const sets: string[] = [];
      const values: unknown[] = [];
      let slugRedirect: { from: string; to: string } | null = null;

      if (input.name !== undefined) {
        sets.push("name = ?");
        values.push(input.name);
      }
      if (input.slug !== undefined) {
        const base = slugify(input.slug);
        const taken = (await categorySlugs()).filter((slug) => slug !== current.slug);
        const next = uniqueSlug(base, taken);
        if (next !== current.slug) {
          slugRedirect = { from: `/categorie/${current.slug}/`, to: `/categorie/${next}/` };
        }
        sets.push("slug = ?");
        values.push(next);
      }
      if (input.description !== undefined) {
        sets.push("description = ?");
        values.push(input.description?.trim() || null);
      }
      if (input.position !== undefined) {
        sets.push("position = ?");
        values.push(input.position);
      }

      if (sets.length > 0) {
        values.push(id);
        await db
          .prepare(`UPDATE categories SET ${sets.join(", ")} WHERE id = ?`)
          .bind(...values)
          .run();
      }

      if (slugRedirect) {
        await createRedirect(slugRedirect.from, slugRedirect.to);
      }

      const category = await getCategoryById(id);
      if (!category) throw new Error(`Category not found: ${id}`);
      return category;
    },

    async deleteCategory(id) {
      await db
        .prepare("UPDATE articles SET category_id = NULL WHERE category_id = ?")
        .bind(id)
        .run();
      await db.prepare("DELETE FROM categories WHERE id = ?").bind(id).run();
    },

    // ── Editorial series ──────────────────────────────────────────────────
    async listSeries() {
      const { results } = await db
        .prepare(
          `SELECT id, slug, name, description, created_at, updated_at
           FROM series
           ORDER BY name COLLATE NOCASE ASC`,
        )
        .all<SeriesRow>();

      const summary = new Map<string, SeriesSummary>();
      for (const row of results) {
        summary.set(row.id, {
          ...toSeries(row),
          publishedCount: 0,
          totalCount: 0,
          articles: [],
        });
      }

      const { results: articles } = await db
        .prepare(
          `SELECT id, slug, title, status, series_order, published_at, updated_at, series_id
           FROM articles
           WHERE series_id IS NOT NULL`,
        )
        .all<{
          id: string;
          slug: string;
          title: string;
          status: string;
          series_order: number | null;
          published_at: string | null;
          updated_at: string;
          series_id: string;
        }>();

      const order = (a: SeriesArticle) =>
        [a.seriesOrder === null ? 1 : 0, a.seriesOrder ?? 0, a.publishedAt ?? "", a.title] as const;

      const grouped = new Map<string, SeriesArticle[]>();
      for (const row of articles) {
        const list = grouped.get(row.series_id) ?? [];
        list.push({
          id: row.id,
          slug: row.slug,
          title: row.title,
          status: row.status === "published" ? "published" : "draft",
          seriesOrder: row.series_order,
          publishedAt: row.published_at,
          updatedAt: row.updated_at,
        });
        grouped.set(row.series_id, list);
      }

      return results.map((row) => {
        const entry = summary.get(row.id) as SeriesSummary;
        const list = (grouped.get(row.id) ?? []).sort((a, b) => {
          const [aNull, aOrder, aDate, aTitle] = order(a);
          const [bNull, bOrder, bDate, bTitle] = order(b);
          return (
            aNull - bNull ||
            aOrder - bOrder ||
            aDate.localeCompare(bDate) ||
            aTitle.localeCompare(bTitle)
          );
        });
        entry.articles = list;
        entry.totalCount = list.length;
        entry.publishedCount = list.filter((article) => article.status === "published").length;
        return entry;
      });
    },

    getSeriesById,
    getSeriesBySlug,

    async listPublishedBySeries(seriesId) {
      const { results } = await db
        .prepare(
          `SELECT a.slug, a.title, a.description, a.noindex, a.published_at, a.updated_at, a.category_id,
                  c.slug AS category_slug, c.name AS category_name
           FROM articles a
           LEFT JOIN categories c ON c.id = a.category_id
           WHERE a.status = 'published' AND a.series_id = ?
           ORDER BY CASE WHEN a.series_order IS NULL THEN 1 ELSE 0 END,
                    a.series_order ASC, a.published_at ASC, a.title ASC`,
        )
        .bind(seriesId)
        .all<{
          slug: string;
          title: string;
          description: string;
          noindex: number;
          published_at: string | null;
          updated_at: string;
          category_id: string | null;
          category_slug: string | null;
          category_name: string | null;
        }>();

      return results.map(
        (row): ArticleSummary => ({
          slug: row.slug,
          title: row.title,
          description: row.description,
          publishedAt: row.published_at,
          updatedAt: row.updated_at,
          noindex: row.noindex === 1,
          category:
            row.category_id && row.category_slug && row.category_name
              ? { id: row.category_id, slug: row.category_slug, name: row.category_name }
              : null,
        }),
      );
    },

    async getSeriesNavigation(articleId) {
      const row = await db
        .prepare("SELECT series_id, status FROM articles WHERE id = ?")
        .bind(articleId)
        .first<{ series_id: string | null; status: string }>();
      if (!row?.series_id) return null;

      const series = await getSeriesById(row.series_id);
      if (!series) return null;

      const articles = await seriesArticles(row.series_id);
      // The public page only walks published entries; the draft preview also
      // needs to find the draft it is showing.
      const entries =
        row.status === "published"
          ? articles.filter((entry) => entry.status === "published")
          : articles;
      const index = entries.findIndex((entry) => entry.id === articleId);
      if (index === -1) return null;

      const link = (entry: SeriesArticle) => ({ slug: entry.slug, title: entry.title });
      return {
        series,
        index: index + 1,
        total: entries.length,
        previous: index > 0 ? link(entries[index - 1] as SeriesArticle) : null,
        next: index < entries.length - 1 ? link(entries[index + 1] as SeriesArticle) : null,
      };
    },

    async createSeries(input) {
      const id = crypto.randomUUID();
      const slug = uniqueSlug(slugify(input.slug ?? input.name), await seriesSlugs());
      const timestamp = now();

      await db
        .prepare(
          "INSERT INTO series (id, slug, name, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
        )
        .bind(id, slug, input.name, input.description?.trim() || "", timestamp, timestamp)
        .run();

      const series = await getSeriesById(id);
      if (!series) throw new Error(`Series not found after insert: ${id}`);
      return series;
    },

    async updateSeries(id, input) {
      const current = await getSeriesById(id);
      if (!current) throw new Error(`Series not found: ${id}`);

      const sets: string[] = [];
      const values: unknown[] = [];
      let slugRedirect: { from: string; to: string } | null = null;

      if (input.name !== undefined) {
        sets.push("name = ?");
        values.push(input.name);
      }
      if (input.slug !== undefined) {
        const base = slugify(input.slug);
        const taken = (await seriesSlugs()).filter((slug) => slug !== current.slug);
        const next = uniqueSlug(base, taken);
        if (next !== current.slug) {
          slugRedirect = { from: `/serie/${current.slug}/`, to: `/serie/${next}/` };
        }
        sets.push("slug = ?");
        values.push(next);
      }
      if (input.description !== undefined) {
        sets.push("description = ?");
        values.push(input.description?.trim() || "");
      }

      if (sets.length > 0) {
        sets.push("updated_at = ?");
        values.push(now(), id);
        await db
          .prepare(`UPDATE series SET ${sets.join(", ")} WHERE id = ?`)
          .bind(...values)
          .run();
      }

      if (slugRedirect) {
        await createRedirect(slugRedirect.from, slugRedirect.to);
      }

      const series = await getSeriesById(id);
      if (!series) throw new Error(`Series not found: ${id}`);
      return series;
    },

    async deleteSeries(id) {
      await db
        .prepare("UPDATE articles SET series_id = NULL, series_order = NULL WHERE series_id = ?")
        .bind(id)
        .run();
      await db.prepare("DELETE FROM series WHERE id = ?").bind(id).run();
    },

    async reorderSeries(seriesId, articleIds) {
      for (const [index, articleId] of articleIds.entries()) {
        await db
          .prepare("UPDATE articles SET series_order = ? WHERE id = ? AND series_id = ?")
          .bind(index + 1, articleId, seriesId)
          .run();
      }
    },

    // ── MDX snippets ──────────────────────────────────────────────────────
    async listSnippets() {
      const { results } = await db
        .prepare(
          "SELECT id, name, body_mdx, created_at, updated_at FROM snippets ORDER BY name COLLATE NOCASE ASC",
        )
        .all<SnippetRow>();
      return results.map(toSnippet);
    },

    getSnippetById,

    async createSnippet(input) {
      const id = crypto.randomUUID();
      await db
        .prepare("INSERT INTO snippets (id, name, body_mdx) VALUES (?, ?, ?)")
        .bind(id, input.name.trim(), input.bodyMdx ?? "")
        .run();

      const snippet = await getSnippetById(id);
      if (!snippet) throw new Error(`Snippet not found after insert: ${id}`);
      return snippet;
    },

    async updateSnippet(id, input) {
      const sets: string[] = [];
      const values: unknown[] = [];
      if (input.name !== undefined) {
        sets.push("name = ?");
        values.push(input.name.trim());
      }
      if (input.bodyMdx !== undefined) {
        sets.push("body_mdx = ?");
        values.push(input.bodyMdx);
      }

      if (sets.length > 0) {
        sets.push("updated_at = ?");
        values.push(now(), id);
        await db
          .prepare(`UPDATE snippets SET ${sets.join(", ")} WHERE id = ?`)
          .bind(...values)
          .run();
      }

      const snippet = await getSnippetById(id);
      if (!snippet) throw new Error(`Snippet not found: ${id}`);
      return snippet;
    },

    async deleteSnippet(id) {
      await db.prepare("DELETE FROM snippets WHERE id = ?").bind(id).run();
    },

    // ── JSON documents ────────────────────────────────────────────────────
    async listDocuments() {
      const { results } = await db
        .prepare(
          "SELECT id, slug, title, status, published_at, updated_at FROM documents ORDER BY updated_at DESC",
        )
        .all<{
          id: string;
          slug: string;
          title: string;
          status: string;
          published_at: string | null;
          updated_at: string;
        }>();

      return results.map(
        (row): AdminDocumentSummary => ({
          id: row.id,
          slug: row.slug,
          title: row.title,
          status: row.status === "published" ? "published" : "draft",
          publishedAt: row.published_at,
          updatedAt: row.updated_at,
        }),
      );
    },

    async listFullDocuments() {
      const { results } = await db
        .prepare(`SELECT ${DOCUMENT_COLUMNS} FROM documents ORDER BY updated_at DESC`)
        .all<DocumentRow>();
      return results.map(toDocument);
    },

    getDocumentById,

    async getPublishedDocumentBySlug(slug) {
      const row = await db
        .prepare(
          `SELECT ${DOCUMENT_COLUMNS} FROM documents WHERE slug = ? AND status = 'published'`,
        )
        .bind(slug)
        .first<DocumentRow>();
      return row ? toDocument(row) : null;
    },

    async createDocument(input) {
      const id = crypto.randomUUID();
      const base = slugify(input.filename.replace(/\.json$/i, "")) || "document";
      const slug = uniqueSlug(base, await documentSlugs());
      const title = input.title?.trim() || titleFromJson(input.bodyJson, slug);

      await db
        .prepare(
          "INSERT INTO documents (id, slug, title, description, body_json, status, published_at) VALUES (?, ?, ?, ?, ?, 'published', ?)",
        )
        .bind(id, slug, title, input.description ?? "", input.bodyJson, now())
        .run();

      const document = await getDocumentById(id);
      if (!document) throw new Error(`Document not found after insert: ${id}`);
      return document;
    },

    async updateDocument(id, input, expectedRev) {
      const sets: string[] = [];
      const values: unknown[] = [];

      if (input.title !== undefined) {
        sets.push("title = ?");
        values.push(input.title);
      }
      if (input.slug !== undefined) {
        const base = slugify(input.slug);
        const taken = (await documentSlugs()).filter((slug) => slug !== input.slug);
        sets.push("slug = ?");
        values.push(uniqueSlug(base, taken));
      }
      if (input.description !== undefined) {
        sets.push("description = ?");
        values.push(input.description);
      }
      if (input.bodyJson !== undefined) {
        sets.push("body_json = ?");
        values.push(input.bodyJson);
      }

      sets.push("updated_at = ?", "rev = rev + 1");
      values.push(now());

      if (expectedRev !== undefined) {
        values.push(id, expectedRev);
        const result = (await db
          .prepare(`UPDATE documents SET ${sets.join(", ")} WHERE id = ? AND rev = ?`)
          .bind(...values)
          .run()) as { meta?: { changes?: number } };

        if (result.meta?.changes === 0) {
          const current = await getDocumentById(id);
          if (!current) throw new Error(`Document not found: ${id}`);
          throw new RevisionConflictError(id, expectedRev, current.rev);
        }
      } else {
        values.push(id);
        await db
          .prepare(`UPDATE documents SET ${sets.join(", ")} WHERE id = ?`)
          .bind(...values)
          .run();
      }

      const document = await getDocumentById(id);
      if (!document) throw new Error(`Document not found: ${id}`);
      return document;
    },

    async setDocumentStatus(id, status) {
      if (status === "published") {
        const timestamp = now();
        await db
          .prepare(
            "UPDATE documents SET status = 'published', published_at = COALESCE(published_at, ?), updated_at = ? WHERE id = ?",
          )
          .bind(timestamp, timestamp, id)
          .run();
      } else {
        await db
          .prepare("UPDATE documents SET status = 'draft', updated_at = ? WHERE id = ?")
          .bind(now(), id)
          .run();
      }

      const document = await getDocumentById(id);
      if (!document) throw new Error(`Document not found: ${id}`);
      return document;
    },
  };

  return content;
}
