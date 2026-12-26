import type { APIRoute } from "astro";
import { apiError, apiOk, notFoundError } from "../../../../../../lib/api";
import { content } from "../../../../../../lib/content";

export const GET: APIRoute = async ({ params }) => {
  const id = params.id;
  if (!id) return apiError("VALIDATION", "Missing article id.", 400);

  const article = await content.getArticleById(id);
  if (!article) return notFoundError("Article not found.");

  return apiOk(await content.listRevisions(id));
};
