import { env } from "cloudflare:workers";
import { createContent, RevisionConflictError } from "@pzz-cms/core";
import type { APIRoute } from "astro";
import {
  apiError,
  apiOk,
  conflictError,
  notFoundError,
  parseRev,
  validationError,
} from "../../../../../../../lib/api";

interface RestoreBody {
  rev?: number;
}

/** Restore a revision's content, using the article's current `rev` as a guard. */
export const POST: APIRoute = async ({ params, request }) => {
  const id = params.id;
  const revisionId = params.revisionId;
  if (!id || !revisionId) {
    return apiError("VALIDATION", "Missing article or revision id.", 400);
  }

  const body = (await request.json().catch(() => ({}))) as RestoreBody;
  const rev = parseRev(body.rev);
  if (rev !== undefined && typeof rev !== "number") return validationError([rev]);

  const content = createContent(env.DB);
  const revision = await content.getRevision(id, revisionId);
  if (!revision) return notFoundError("Revision not found.");

  try {
    const article = await content.restoreRevision(id, revisionId, rev);
    return apiOk({ id: article.id, slug: article.slug, rev: article.rev });
  } catch (error) {
    if (error instanceof RevisionConflictError) {
      return conflictError(
        "This article was changed elsewhere. Reload before restoring a version.",
        { rev: error.actual },
      );
    }
    throw error;
  }
};
