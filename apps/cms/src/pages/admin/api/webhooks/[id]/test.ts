import { env } from "cloudflare:workers";
import { createContent } from "@pzz-cms/core";
import type { APIRoute } from "astro";
import { apiError, apiOk, notFoundError } from "../../../../../lib/api";
import { deliverWebhook, siteUrl } from "../../../../../lib/webhooks";

/** Send a sample payload now and return the HTTP status (or the error). */
export const POST: APIRoute = async ({ params }) => {
  const id = params.id;
  if (!id) return apiError("VALIDATION", "Missing webhook id.", 400);

  const content = createContent(env.DB);
  const hook = await content.getWebhookById(id);
  const base = await siteUrl(content);
  if (!hook) return notFoundError("Webhook not found.");

  const result = await deliverWebhook(content, hook, "test", {
    event: "test",
    occurredAt: new Date().toISOString(),
    article: {
      id: "test",
      slug: "test",
      title: "Test delivery",
      url: `${base}/test/`,
      status: "draft",
      publishedAt: null,
    },
  });

  return apiOk(result);
};
