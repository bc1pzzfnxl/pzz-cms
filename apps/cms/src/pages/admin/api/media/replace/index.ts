import { env } from "cloudflare:workers";
import {
  createContent,
  deleteMediaObjects,
  mediaObjectKey,
  mediaVariantKey,
  replaceMediaKeyInHtml,
  replaceMediaKeyInText,
} from "@pzz-cms/core";
import type { APIRoute } from "astro";
import { apiError, apiOk, notFoundError, validationError } from "../../../../../lib/api";

/**
 * Replace an image: upload it under a new key, rewrite every reference (article
 * bodies and covers, documents, revisions, site identity), then delete the old
 * objects. A new key is required because the cached `/media/` URL cannot change
 * content safely. The Worker cannot compile MDX, so the compiled HTML drops its
 * derived dimensions and the site re-derives them from the new media row.
 */
export const POST: APIRoute = async ({ request }) => {
  const content = createContent(env.DB);
  const form = await request.formData();

  const oldKey = String(form.get("oldKey") ?? "");
  if (!oldKey)
    return validationError([{ path: "oldKey", message: "The old media key is required." }]);

  const current = await content.getMediaByKey(oldKey);
  if (!current) return notFoundError("Media not found.");

  const references = await content.listMediaReferences(oldKey);
  const confirmed = form.get("confirm") === "true";
  const inUse =
    references.articles.length > 0 ||
    references.documents.length > 0 ||
    references.snippets.length > 0 ||
    references.identity.logo ||
    references.identity.defaultCover;
  if (inUse && !confirmed) {
    return apiError(
      "CONFLICT",
      "This image is used by content; confirm the replacement to rewrite it.",
      409,
    );
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return validationError([{ path: "file", message: "No file was uploaded." }]);
  }
  if (file.type !== "image/webp") {
    return validationError([
      { path: "file", message: "WebP is required (the browser converts before upload)." },
    ]);
  }
  if (file.size > 1024 * 1024) {
    return apiError("VALIDATION", "The image is too large: 1 MB maximum.", 413, {
      issues: [{ path: "file", message: "The image is too large: 1 MB maximum." }],
    });
  }

  const width = Number(form.get("width")) || null;
  const height = Number(form.get("height")) || null;
  const altValue = form.get("alt");
  const alt = typeof altValue === "string" && altValue.trim() ? altValue.trim() : current.alt;

  const newKey = mediaObjectKey(file.name || "image.webp", crypto.randomUUID().slice(0, 8));
  await env.MEDIA.put(newKey, await file.arrayBuffer(), {
    httpMetadata: { contentType: "image/webp" },
  });
  for (const field of form.keys()) {
    if (!field.startsWith("variant-")) continue;
    const value = form.get(field);
    if (!(value instanceof File) || value.type !== "image/webp") continue;
    const variantWidth = Number(field.slice("variant-".length));
    if (!Number.isFinite(variantWidth) || variantWidth <= 0) continue;
    await env.MEDIA.put(mediaVariantKey(newKey, variantWidth), await value.arrayBuffer(), {
      httpMetadata: { contentType: "image/webp" },
    });
  }

  await content.createMedia({ r2Key: newKey, width, height, alt });

  const report = {
    articles: 0,
    documents: 0,
    snippets: 0,
    revisions: 0,
    identity: false,
  };

  for (const reference of references.articles) {
    const article = await content.getArticleById(reference.id);
    if (!article) continue;
    const bodyMdx = replaceMediaKeyInText(article.bodyMdx, oldKey, newKey);
    const ogImageKey = article.ogImageKey === oldKey ? newKey : article.ogImageKey;
    await content.updateArticle(
      article.id,
      {
        bodyMdx,
        bodyHtml: replaceMediaKeyInHtml(article.bodyHtml, oldKey, newKey),
        ogImageKey,
      },
      article.rev,
    );
    report.articles += 1;
  }

  for (const reference of references.documents) {
    const document = await content.getDocumentById(reference.id);
    if (!document) continue;
    await content.updateDocument(
      document.id,
      { bodyJson: replaceMediaKeyInText(document.bodyJson, oldKey, newKey) },
      document.rev,
    );
    report.documents += 1;
  }

  for (const reference of references.snippets) {
    const snippet = await content.getSnippetById(reference.id);
    if (!snippet) continue;
    await content.updateSnippet(snippet.id, {
      bodyMdx: replaceMediaKeyInText(snippet.bodyMdx, oldKey, newKey),
    });
    report.snippets += 1;
  }

  if (references.identity.logo || references.identity.defaultCover) {
    const site = await content.getSite();
    await content.saveSite({
      ...site,
      logo: replaceMediaKeyInText(site.logo, oldKey, newKey),
      defaultCover: replaceMediaKeyInText(site.defaultCover, oldKey, newKey),
    });
    report.identity = true;
  }

  for (const revision of await content.listRevisionMedia(oldKey)) {
    await content.updateRevisionContent(revision.id, {
      bodyMdx: replaceMediaKeyInText(revision.bodyMdx, oldKey, newKey),
      bodyHtml: replaceMediaKeyInHtml(revision.bodyHtml, oldKey, newKey),
      ogImageKey: revision.ogImageKey === oldKey ? newKey : revision.ogImageKey,
    });
    report.revisions += 1;
  }

  try {
    await deleteMediaObjects(env.MEDIA, oldKey);
  } catch (error) {
    console.error(`Media object delete failed for ${oldKey}`, error);
  }
  await content.deleteMedia(oldKey);

  return apiOk({ key: newKey, url: `/media/${newKey}`, report });
};
