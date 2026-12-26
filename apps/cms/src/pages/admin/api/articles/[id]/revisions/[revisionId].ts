import type { APIRoute } from "astro";
import { apiError, apiOk, notFoundError } from "../../../../../../lib/api";
import { content } from "../../../../../../lib/content";

export const GET: APIRoute = async ({ params }) => {
  const id = params.id;
  const revisionId = params.revisionId;
  if (!id || !revisionId) {
    return apiError("VALIDATION", "Missing article or revision id.", 400);
  }

  const revision = await content.getRevision(id, revisionId);
  if (!revision) return notFoundError("Revision not found.");

  return apiOk(revision);
};
