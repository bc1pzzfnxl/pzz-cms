import { env } from "cloudflare:workers";
import { type Article, createContent, type LintIssue, lintArticle } from "@pzz-cms/core";
import { parseArticleMirror } from "@pzz-cms/core/mirror";
import type { APIRoute } from "astro";
import { apiOk, validationError } from "../../../../lib/api";
import { pingIndexNow } from "../../../../lib/indexnow";
import {
  articleWebhook,
  dispatchWebhookEvent,
  runTask,
  siteUrl,
  type WebhookEvent,
} from "../../../../lib/webhooks";

interface UploadedFile {
  name: string;
  raw: string;
  /** Compiled by the browser: Workers cannot run the MDX compiler (ADR 0005). */
  bodyHtml?: string;
}

type ImportAction = "created" | "updated" | "renamed" | "unchanged";

interface ImportResult {
  file: string;
  ok: boolean;
  action?: ImportAction;
  id?: string;
  slug?: string;
  title?: string;
  status?: string;
  error?: string;
  warnings?: LintIssue[];
}

const MAX_FILES = 50;
const MAX_FILE_BYTES = 2_000_000;
const MAX_TOTAL_BYTES = 10_000_000;

function readFiles(value: unknown): { files: UploadedFile[]; error?: string } {
  if (!Array.isArray(value) || value.length === 0) {
    return { files: [], error: "Choose at least one .md or .mdx file." };
  }
  if (value.length > MAX_FILES) {
    return { files: [], error: `Send at most ${MAX_FILES} files at once.` };
  }
  const files: UploadedFile[] = [];
  let total = 0;
  for (const item of value) {
    if (
      !item ||
      typeof item !== "object" ||
      typeof (item as UploadedFile).name !== "string" ||
      typeof (item as UploadedFile).raw !== "string"
    ) {
      return { files: [], error: "Each file needs a name and its Markdown text." };
    }
    const file = item as UploadedFile;
    if (!/\.mdx?$/i.test(file.name)) {
      return { files: [], error: `${file.name} is not a .md or .mdx file.` };
    }
    if (file.raw.length > MAX_FILE_BYTES) {
      return { files: [], error: `${file.name} is larger than 2 MB.` };
    }
    if (file.bodyHtml !== undefined && typeof file.bodyHtml !== "string") {
      return { files: [], error: `${file.name} carries an invalid compiled body.` };
    }
    total += file.raw.length + (file.bodyHtml?.length ?? 0);
    files.push({ name: file.name.replace(/^.*[\\/]/, ""), raw: file.raw, bodyHtml: file.bodyHtml });
  }
  if (total > MAX_TOTAL_BYTES) {
    return { files: [], error: "The batch is larger than 10 MB." };
  }
  return { files };
}

function sameContent(existing: Article, next: Article): boolean {
  return (
    existing.title === next.title &&
    existing.description === next.description &&
    existing.bodyMdx === next.bodyMdx &&
    existing.status === next.status &&
    existing.ogImageKey === next.ogImageKey &&
    existing.categoryId === next.categoryId &&
    existing.metaTitle === next.metaTitle &&
    existing.metaDescription === next.metaDescription &&
    existing.canonicalUrl === next.canonicalUrl &&
    existing.noindex === next.noindex
  );
}

export const POST: APIRoute = async ({ request, url, locals }) => {
  const content = createContent(env.DB);
  const body = (await request.json().catch(() => ({}))) as { files?: unknown };
  const parsed = readFiles(body.files);
  if (parsed.error) return validationError([{ path: "files", message: parsed.error }]);

  const dryRun = url.searchParams.get("dry") === "1";
  const [categories, documents] = await Promise.all([
    content.listCategories(),
    content.listFullDocuments(),
  ]);
  const categoryIds = new Map(categories.map((category) => [category.slug, category.id]));
  const documentSlugs = new Set(documents.map((document) => document.slug));

  const results: ImportResult[] = [];
  const events: { event: WebhookEvent; article: Article; oldSlug?: string }[] = [];
  const base = await siteUrl(content);
  const publishedUrls: string[] = [];

  for (const file of parsed.files) {
    try {
      const article = parseArticleMirror(file.raw, file.name.replace(/\.mdx?$/i, ""));
      const categoryId = article.category ? categoryIds.get(article.category) : null;
      if (article.category && !categoryId) {
        throw new Error(`Unknown category "${article.category}".`);
      }

      const byId = article.id ? await content.getArticleById(article.id) : null;
      const bySlug = await content.getArticleBySlug(article.slug);
      if (byId && bySlug && byId.id !== bySlug.id) {
        throw new Error(`The id ${article.id} and the slug "${article.slug}" point at two rows.`);
      }
      const existing = byId ?? bySlug;
      if (documentSlugs.has(article.slug)) {
        throw new Error(`A JSON document already answers at /${article.slug}/.`);
      }

      const next = {
        id: existing?.id ?? article.id ?? "",
        slug: article.slug,
        title: article.title,
        description: article.description,
        bodyMdx: article.bodyMdx,
        status: article.status,
        ogImageKey: article.imageKey,
        categoryId,
        metaTitle: article.metaTitle,
        metaDescription: article.metaDescription,
        canonicalUrl: article.canonicalUrl,
        noindex: article.noindex,
      } as Article;

      const action: ImportAction = !existing
        ? "created"
        : existing.slug !== article.slug
          ? "renamed"
          : sameContent(existing, next)
            ? "unchanged"
            : "updated";

      const warnings = lintArticle({
        title: article.title,
        description: article.description,
        slug: article.slug,
        metaTitle: article.metaTitle,
        metaDescription: article.metaDescription,
        bodyMdx: article.bodyMdx,
      });

      if (dryRun) {
        results.push({
          file: file.name,
          ok: true,
          action,
          slug: article.slug,
          title: article.title,
          status: article.status,
          warnings,
        });
        continue;
      }

      if (action === "unchanged") {
        results.push({
          file: file.name,
          ok: true,
          action,
          id: existing?.id,
          slug: article.slug,
          title: article.title,
          status: article.status,
          warnings,
        });
        continue;
      }

      const bodyHtml = file.bodyHtml;
      if (!bodyHtml) {
        throw new Error("The browser did not compile this file; reload the page and try again.");
      }
      let saved: Article;
      if (existing) {
        saved = await content.updateArticle(existing.id, {
          title: article.title,
          slug: article.slug,
          description: article.description,
          bodyMdx: article.bodyMdx,
          bodyHtml,
          ogImageKey: article.imageKey,
          categoryId,
          metaTitle: article.metaTitle,
          metaDescription: article.metaDescription,
          canonicalUrl: article.canonicalUrl,
          noindex: article.noindex,
        });
        if (saved.status !== article.status) {
          saved = await content.setStatus(saved.id, article.status);
        }
      } else {
        saved = await content.createArticle({
          title: article.title,
          slug: article.slug,
          description: article.description,
          bodyMdx: article.bodyMdx,
          bodyHtml,
          status: article.status,
          publishedAt: article.publishedAt,
          ogImageKey: article.imageKey,
          categoryId,
          metaTitle: article.metaTitle,
          metaDescription: article.metaDescription,
          canonicalUrl: article.canonicalUrl,
          noindex: article.noindex,
        });
      }

      if (saved.ogImageKey && article.imageAlt) {
        await content.updateMediaAlt(saved.ogImageKey, article.imageAlt);
      }

      if (!existing) {
        if (saved.status === "published") {
          events.push({ event: "article.published", article: saved });
        }
      } else {
        if (existing.status !== saved.status) {
          events.push({
            event: saved.status === "published" ? "article.published" : "article.unpublished",
            article: saved,
          });
        }
        if (existing.slug !== saved.slug) {
          events.push({ event: "article.renamed", article: saved, oldSlug: existing.slug });
        }
      }
      if (saved.status === "published") {
        publishedUrls.push(`${base}/${saved.slug}/`);
      }

      results.push({
        file: file.name,
        ok: true,
        action,
        id: saved.id,
        slug: saved.slug,
        title: saved.title,
        status: saved.status,
        warnings,
      });
    } catch (error) {
      results.push({
        file: file.name,
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  if (!dryRun) {
    const task = (async () => {
      for (const item of events) {
        await dispatchWebhookEvent(
          content,
          item.event,
          articleWebhook(item.article, base, item.oldSlug),
        );
      }
      await pingIndexNow(content, [...new Set(publishedUrls)], base);
    })();
    await runTask(locals, task);
  }

  return apiOk({ dryRun, results });
};
