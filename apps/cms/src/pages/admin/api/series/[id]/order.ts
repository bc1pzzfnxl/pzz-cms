import { env } from "cloudflare:workers";
import { createContent } from "@pzz-cms/core";
import type { APIRoute } from "astro";
import { apiError, apiOk, notFoundError, validationError } from "../../../../../lib/api";

interface OrderBody {
  articleIds?: unknown;
}

/** Renumber a series from an explicit list of article ids, top to bottom. */
export const POST: APIRoute = async ({ params, request }) => {
  const id = params.id;
  if (!id) return apiError("VALIDATION", "Missing series id.", 400);

  const content = createContent(env.DB);
  if (!(await content.getSeriesById(id))) return notFoundError("Series not found.");

  const body = (await request.json()) as OrderBody;
  if (
    !Array.isArray(body.articleIds) ||
    body.articleIds.some((value) => typeof value !== "string")
  ) {
    return validationError([
      { path: "articleIds", message: "articleIds must be an array of ids." },
    ]);
  }

  await content.reorderSeries(id, body.articleIds as string[]);
  return apiOk({ ok: true });
};
