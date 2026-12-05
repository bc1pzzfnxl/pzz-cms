import { env } from "cloudflare:workers";
import { createContent } from "@pzz-cms/core";
import type { APIRoute } from "astro";
import { apiError, apiOk, notFoundError } from "../../../../../lib/api";
import { pingIndexNow } from "../../../../../lib/indexnow";
import {
  articleWebhook,
  dispatchWebhookEvent,
  runTask,
  siteUrl,
} from "../../../../../lib/webhooks";

interface StatusBody {
  status?: string;
}

export const POST: APIRoute = async ({ params, request, locals }) => {
  const id = params.id;
  if (!id) return apiError("VALIDATION", "Missing article id.", 400);

  const content = createContent(env.DB);
  if (!(await content.getArticleById(id))) return notFoundError("Article not found.");

  const body = (await request.json()) as StatusBody;
  if (body.status !== "draft" && body.status !== "published") {
    return apiError("VALIDATION", "status must be 'draft' or 'published'.", 400, {
      issues: [{ path: "status", message: "status must be 'draft' or 'published'." }],
    });
  }

  const article = await content.setStatus(id, body.status);
  const event = article.status === "published" ? "article.published" : "article.unpublished";
  const base = await siteUrl(content);
  const task = (async () => {
    await dispatchWebhookEvent(content, event, articleWebhook(article, base));
    await pingIndexNow(content, [`${base}/${article.slug}/`], base);
  })();
  await runTask(locals, task);

  return apiOk({
    id: article.id,
    slug: article.slug,
    status: article.status,
    rev: article.rev,
  });
};
