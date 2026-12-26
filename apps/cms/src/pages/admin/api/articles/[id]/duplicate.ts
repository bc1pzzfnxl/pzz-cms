import type { APIRoute } from "astro";
import { apiError, apiOk, notFoundError } from "../../../../../lib/api";
import { content } from "../../../../../lib/content";

/** Copy an article as a new draft (new slug, no dates, fresh history). */
export const POST: APIRoute = async ({ params }) => {
  const id = params.id;
  if (!id) return apiError("VALIDATION", "Missing article id.", 400);

  if (!(await content.getArticleById(id))) return notFoundError("Article not found.");

  const copy = await content.duplicateArticle(id);
  return apiOk({ id: copy.id, slug: copy.slug, rev: copy.rev }, 201);
};
