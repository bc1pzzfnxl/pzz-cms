import { env } from "cloudflare:workers";
import { createContent, deleteMediaObjects } from "@pzz-cms/core";
import type { APIRoute } from "astro";
import { apiError, apiOk, notFoundError, validationError } from "../../../../lib/api";

/** A rest param may carry a trailing slash; media keys never end with one. */
function mediaKey(value: string | undefined): string {
  return (value ?? "").replace(/\/+$/, "");
}

export const PATCH: APIRoute = async ({ params, request }) => {
  const key = mediaKey(params.key);
  if (!key) return apiError("VALIDATION", "Missing media key.", 400);

  const content = createContent(env.DB);
  if (!(await content.getMediaByKey(key))) return notFoundError("Media not found.");

  const body = (await request.json()) as { alt?: string | null };
  if (body.alt !== undefined && body.alt !== null && typeof body.alt !== "string") {
    return validationError([{ path: "alt", message: "alt must be a string or null." }]);
  }

  const alt = typeof body.alt === "string" ? body.alt.trim() || null : null;
  const media = await content.updateMediaAlt(key, alt);
  return apiOk({ key, alt: media?.alt ?? null });
};

export const DELETE: APIRoute = async ({ params }) => {
  const key = mediaKey(params.key);
  if (!key) return apiError("VALIDATION", "Missing media key.", 400);

  const content = createContent(env.DB);
  if (!(await content.getMediaByKey(key))) return notFoundError("Media not found.");

  const references = await content.listMediaReferences(key);
  const inUse =
    references.articles.length > 0 ||
    references.documents.length > 0 ||
    references.snippets.length > 0 ||
    references.identity.logo ||
    references.identity.defaultCover;
  if (inUse) {
    return apiError(
      "CONFLICT",
      "This image is still used by content. Replace it instead of deleting it.",
      409,
    );
  }

  try {
    await deleteMediaObjects(env.MEDIA, key);
  } catch (error) {
    // The row still goes: an orphan R2 object is better than a listed file
    // that cannot be served. `media:gc` is the safety net for the bucket.
    console.error(`Media object delete failed for ${key}`, error);
  }
  await content.deleteMedia(key);

  return apiOk({ ok: true });
};
