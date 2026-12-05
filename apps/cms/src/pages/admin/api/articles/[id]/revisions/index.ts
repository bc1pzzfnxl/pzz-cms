import { env } from "cloudflare:workers";
import { createContent } from "@pzz-cms/core";
import type { APIRoute } from "astro";
import { apiError, apiOk, notFoundError } from "../../../../../../lib/api";

export const GET: APIRoute = async ({ params }) => {
  const id = params.id;
  if (!id) return apiError("VALIDATION", "Missing article id.", 400);

  const content = createContent(env.DB);
  const article = await content.getArticleById(id);
  if (!article) return notFoundError("Article not found.");

  return apiOk(await content.listRevisions(id));
};
