import { env } from "cloudflare:workers";
import { createContent } from "@pzz-cms/core";
import type { APIRoute } from "astro";
import { apiOk, validationError } from "../../../../lib/api";
import { parseWebhookBody } from "../../../../lib/webhooks";

export const GET: APIRoute = async () => {
  const content = createContent(env.DB);
  return apiOk(await content.listWebhooks());
};

export const POST: APIRoute = async ({ request }) => {
  const content = createContent(env.DB);
  const parsed = parseWebhookBody(
    (await request.json().catch(() => ({}))) as {
      name?: unknown;
      url?: unknown;
      secret?: unknown;
      events?: unknown;
    },
    false,
  );
  if ("issues" in parsed) return validationError(parsed.issues);

  const hook = await content.createWebhook({
    name: parsed.value.name as string,
    url: parsed.value.url as string,
    secret: parsed.value.secret as string,
    events: parsed.value.events as string[],
  });
  return apiOk(hook, 201);
};
