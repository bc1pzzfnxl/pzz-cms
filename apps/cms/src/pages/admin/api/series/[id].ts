import { env } from "cloudflare:workers";
import { createContent } from "@pzz-cms/core";
import type { APIRoute } from "astro";
import {
  apiError,
  apiOk,
  issues,
  notFoundError,
  requiredText,
  validationError,
} from "../../../../lib/api";

interface UpdateBody {
  name?: string;
  slug?: string;
  description?: string | null;
}

export const PUT: APIRoute = async ({ params, request }) => {
  const id = params.id;
  if (!id) return apiError("VALIDATION", "Missing series id.", 400);

  const content = createContent(env.DB);
  if (!(await content.getSeriesById(id))) return notFoundError("Series not found.");

  const body = (await request.json()) as UpdateBody;
  const problems = issues(
    body.name !== undefined ? requiredText(body.name, "name", "The name") : null,
  );
  if (problems.length > 0) return validationError(problems);

  const series = await content.updateSeries(id, {
    name: body.name !== undefined ? body.name.trim() : undefined,
    slug: body.slug,
    description: body.description,
  });

  return apiOk(series);
};

export const DELETE: APIRoute = async ({ params }) => {
  const id = params.id;
  if (!id) return apiError("VALIDATION", "Missing series id.", 400);

  const content = createContent(env.DB);
  if (!(await content.getSeriesById(id))) return notFoundError("Series not found.");

  await content.deleteSeries(id);
  return apiOk({ ok: true });
};
