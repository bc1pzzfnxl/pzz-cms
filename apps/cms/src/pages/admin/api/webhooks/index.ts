import type { APIRoute } from "astro";
import { apiOk, validationError } from "../../../../lib/api";
import { content } from "../../../../lib/content";
import { parseWebhookBody } from "../../../../lib/webhooks";

export const GET: APIRoute = async () => {
  return apiOk(await content.listWebhooks());
};

export const POST: APIRoute = async ({ request }) => {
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
