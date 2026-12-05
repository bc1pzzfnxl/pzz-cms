import { env } from "cloudflare:workers";
import { createContent } from "@pzz-cms/core";
import type { APIRoute } from "astro";
import {
  apiOk,
  issues,
  notFoundError,
  redirectPathIssue,
  validationError,
} from "../../../../lib/api";

interface RedirectBody {
  fromPath?: unknown;
  toPath?: unknown;
}

/** Page paths are canonical with a trailing slash; the screen may omit it. */
function normalizePath(path: string): string {
  return path.endsWith("/") ? path : `${path}/`;
}

export const GET: APIRoute = async () => {
  const content = createContent(env.DB);
  return apiOk(await content.listRedirects());
};

export const POST: APIRoute = async ({ request }) => {
  const content = createContent(env.DB);
  const body = (await request.json().catch(() => ({}))) as RedirectBody;

  const problems = issues(
    redirectPathIssue(body.fromPath, "fromPath"),
    redirectPathIssue(body.toPath, "toPath"),
  );
  if (problems.length > 0) return validationError(problems);

  const fromPath = (body.fromPath as string).trim();
  const toPath = (body.toPath as string).trim();
  if (normalizePath(fromPath) === normalizePath(toPath)) {
    return validationError([
      { path: "toPath", message: "The target must differ from the source." },
    ]);
  }

  // A live article or document answers at that path before the redirect table
  // is consulted, so the entry would never fire.
  const single = /^\/([^/]+)\/?$/.exec(fromPath);
  if (single?.[1]) {
    const slug = single[1];
    const [article, document] = await Promise.all([
      content.getArticleBySlug(slug),
      content.getPublishedDocumentBySlug(slug),
    ]);
    if (article || document) {
      return validationError([
        { path: "fromPath", message: "An article or document already answers at this path." },
      ]);
    }
  }

  const redirect = await content.saveRedirect(fromPath, toPath);
  return apiOk(redirect, 201);
};

export const DELETE: APIRoute = async ({ url }) => {
  const content = createContent(env.DB);
  const fromPath = url.searchParams.get("from") ?? "";
  const issue = redirectPathIssue(fromPath, "from");
  if (issue) return validationError([issue]);
  const normalized = normalizePath(fromPath.trim());

  const existing = await content.getRedirect(normalized);
  if (!existing) return notFoundError(`No redirect for ${normalized}.`);

  await content.deleteRedirect(normalized);
  return apiOk({ deleted: normalized });
};
