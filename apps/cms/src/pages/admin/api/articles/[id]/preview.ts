import { env } from "cloudflare:workers";
import { createContent } from "@pzz-cms/core";
import type { APIRoute } from "astro";
import { apiError, apiOk, notFoundError } from "../../../../../lib/api";

/**
 * Create (or return) the draft preview link for an article (ADR 0010).
 * `?rotate=1` revokes the previous token first, invalidating old links.
 */
async function previewBase(content: ReturnType<typeof createContent>): Promise<string> {
  return (await content.getSite()).url;
}

export const POST: APIRoute = async ({ params, request }) => {
  const id = params.id;
  if (!id) return apiError("VALIDATION", "Missing article id.", 400);

  const content = createContent(env.DB);
  const article = await content.getArticleById(id);
  if (!article) return notFoundError("Article not found.");

  if (new URL(request.url).searchParams.get("rotate") === "1") {
    await content.revokePreviewToken(id);
  }

  const token = await content.ensurePreviewToken(id);
  return apiOk({
    token,
    url: `${await previewBase(content)}/preview/${id}/?token=${token}`,
  });
};

export const DELETE: APIRoute = async ({ params }) => {
  const id = params.id;
  if (!id) return apiError("VALIDATION", "Missing article id.", 400);

  const content = createContent(env.DB);
  const article = await content.getArticleById(id);
  if (!article) return notFoundError("Article not found.");

  await content.revokePreviewToken(id);
  return apiOk({ revoked: true });
};
