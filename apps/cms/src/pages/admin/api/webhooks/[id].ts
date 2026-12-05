import { env } from "cloudflare:workers";
import { createContent } from "@pzz-cms/core";
import type { APIRoute } from "astro";
import { apiError, apiOk, notFoundError, validationError } from "../../../../lib/api";
import { parseWebhookBody } from "../../../../lib/webhooks";

interface UpdateBody {
  name?: unknown;
  url?: unknown;
  secret?: unknown;
  events?: unknown;
  active?: unknown;
}

export const PUT: APIRoute = async ({ params, request }) => {
  const id = params.id;
  if (!id) return apiError("VALIDATION", "Missing webhook id.", 400);

  const content = createContent(env.DB);
  if (!(await content.getWebhookById(id))) return notFoundError("Webhook not found.");

  const body = (await request.json().catch(() => ({}))) as UpdateBody;
  const parsed = parseWebhookBody(body, true);
  if ("issues" in parsed) return validationError(parsed.issues);

  const hook = await content.updateWebhook(id, {
    ...parsed.value,
    ...(typeof body.active === "boolean" ? { active: body.active } : {}),
  });
  return apiOk(hook);
};

export const DELETE: APIRoute = async ({ params }) => {
  const id = params.id;
  if (!id) return apiError("VALIDATION", "Missing webhook id.", 400);

  const content = createContent(env.DB);
  if (!(await content.getWebhookById(id))) return notFoundError("Webhook not found.");

  await content.deleteWebhook(id);
  return apiOk({ deleted: true });
};
