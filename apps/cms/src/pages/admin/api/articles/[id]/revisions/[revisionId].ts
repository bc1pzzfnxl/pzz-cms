import { env } from "cloudflare:workers";
import { createContent } from "@pzz-cms/core";
import type { APIRoute } from "astro";
import { apiError, apiOk, notFoundError } from "../../../../../../lib/api";

export const GET: APIRoute = async ({ params }) => {
  const id = params.id;
  const revisionId = params.revisionId;
  if (!id || !revisionId) {
    return apiError("VALIDATION", "Missing article or revision id.", 400);
  }

  const content = createContent(env.DB);
  const revision = await content.getRevision(id, revisionId);
  if (!revision) return notFoundError("Revision not found.");

  return apiOk(revision);
};
