import type { APIRoute } from "astro";
import { apiOk, issues, requiredText, validationError } from "../../../../lib/api";
import { content } from "../../../../lib/content";

interface CreateBody {
  name?: string;
  slug?: string;
  description?: string | null;
}

export const GET: APIRoute = async () => {
  return apiOk(await content.listSeries());
};

export const POST: APIRoute = async ({ request }) => {
  const body = (await request.json()) as CreateBody;

  const problems = issues(requiredText(body.name, "name", "The name"));
  if (problems.length > 0) return validationError(problems);

  const series = await content.createSeries({
    name: (body.name as string).trim(),
    slug: body.slug,
    description: body.description ?? null,
  });

  return apiOk(series, 201);
};
