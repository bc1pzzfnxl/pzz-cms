import { env } from "cloudflare:workers";
import { createContent } from "@pzz-cms/core";
import type { APIRoute } from "astro";
import {
  apiOk,
  booleanIssue,
  canonicalIssue,
  issues,
  requiredText,
  seriesIdIssue,
  seriesOrderIssue,
  validationError,
} from "../../../../lib/api";

interface CreateBody {
  title?: string;
  description?: string;
  bodyMdx?: string;
  bodyHtml?: string;
  ogImageKey?: string | null;
  coverAlt?: string | null;
  categoryId?: string | null;
  seriesId?: string | null;
  seriesOrder?: number | null;
  metaTitle?: string | null;
  metaDescription?: string | null;
  canonicalUrl?: string | null;
  noindex?: boolean;
}

export const POST: APIRoute = async ({ request }) => {
  const content = createContent(env.DB);
  const body = (await request.json()) as CreateBody;

  const problems = issues(
    requiredText(body.title, "title", "The title"),
    canonicalIssue(body.canonicalUrl),
    booleanIssue(body.noindex, "noindex"),
    seriesIdIssue(body.seriesId),
    seriesOrderIssue(body.seriesOrder),
  );
  if (problems.length > 0) return validationError(problems);

  const article = await content.createArticle({
    title: (body.title as string).trim(),
    description: body.description,
    bodyMdx: body.bodyMdx,
    bodyHtml: body.bodyHtml,
    ogImageKey: body.ogImageKey,
    categoryId: body.categoryId,
    seriesId: body.seriesId,
    seriesOrder: body.seriesOrder,
    metaTitle: body.metaTitle,
    metaDescription: body.metaDescription,
    canonicalUrl: body.canonicalUrl,
    noindex: body.noindex,
  });

  if (article.ogImageKey && body.coverAlt !== undefined) {
    await content.updateMediaAlt(article.ogImageKey, body.coverAlt?.trim() || null);
  }

  return apiOk({ id: article.id, slug: article.slug, rev: article.rev }, 201);
};
