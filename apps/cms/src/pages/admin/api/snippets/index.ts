import { env } from "cloudflare:workers";
import { createContent } from "@pzz-cms/core";
import type { APIRoute } from "astro";
import { apiError, apiOk, issues, requiredText, validationError } from "../../../../lib/api";

interface CreateBody {
  name?: string;
  bodyMdx?: string;
}

export const GET: APIRoute = async () => {
  const content = createContent(env.DB);
  return apiOk(await content.listSnippets());
};

export const POST: APIRoute = async ({ request }) => {
  const content = createContent(env.DB);
  const body = (await request.json()) as CreateBody;

  const problems = issues(requiredText(body.name, "name", "The name"));
  if (problems.length > 0) return validationError(problems);
  if (body.bodyMdx !== undefined && typeof body.bodyMdx !== "string") {
    return validationError([{ path: "bodyMdx", message: "bodyMdx must be a string." }]);
  }

  const name = (body.name as string).trim();
  const taken = (await content.listSnippets()).some(
    (snippet) => snippet.name.toLowerCase() === name.toLowerCase(),
  );
  if (taken) {
    return apiError("CONFLICT", "A snippet with this name already exists.", 409, {
      issues: [{ path: "name", message: "A snippet with this name already exists." }],
    });
  }

  const snippet = await content.createSnippet({ name, bodyMdx: body.bodyMdx ?? "" });
  return apiOk(snippet, 201);
};
