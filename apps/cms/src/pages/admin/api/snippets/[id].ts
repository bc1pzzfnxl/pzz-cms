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
  bodyMdx?: string;
}

export const PUT: APIRoute = async ({ params, request }) => {
  const id = params.id;
  if (!id) return apiError("VALIDATION", "Missing snippet id.", 400);

  const content = createContent(env.DB);
  const existing = await content.getSnippetById(id);
  if (!existing) return notFoundError("Snippet not found.");

  const body = (await request.json()) as UpdateBody;
  const problems = issues(
    body.name !== undefined ? requiredText(body.name, "name", "The name") : null,
  );
  if (problems.length > 0) return validationError(problems);
  if (body.bodyMdx !== undefined && typeof body.bodyMdx !== "string") {
    return validationError([{ path: "bodyMdx", message: "bodyMdx must be a string." }]);
  }

  if (body.name !== undefined) {
    const name = body.name.trim();
    const taken = (await content.listSnippets()).some(
      (snippet) => snippet.id !== id && snippet.name.toLowerCase() === name.toLowerCase(),
    );
    if (taken) {
      return apiError("CONFLICT", "A snippet with this name already exists.", 409, {
        issues: [{ path: "name", message: "A snippet with this name already exists." }],
      });
    }
  }

  const snippet = await content.updateSnippet(id, {
    name: body.name !== undefined ? body.name.trim() : undefined,
    bodyMdx: body.bodyMdx,
  });
  return apiOk(snippet);
};

export const DELETE: APIRoute = async ({ params }) => {
  const id = params.id;
  if (!id) return apiError("VALIDATION", "Missing snippet id.", 400);

  const content = createContent(env.DB);
  if (!(await content.getSnippetById(id))) return notFoundError("Snippet not found.");
  await content.deleteSnippet(id);
  return apiOk({ ok: true });
};
