import { env } from "cloudflare:workers";
import { createContent } from "@pzz-cms/core";
import type { APIRoute } from "astro";
import { apiOk, validationError } from "../../../../../lib/api";
import { pingIndexNow } from "../../../../../lib/indexnow";
import {
  articleWebhook,
  dispatchWebhookEvent,
  runTask,
  siteUrl,
} from "../../../../../lib/webhooks";

const ACTIONS = ["publish", "unpublish", "delete", "category"] as const;
type Action = (typeof ACTIONS)[number];

interface BulkBody {
  action?: string;
  ids?: unknown;
  categoryId?: unknown;
}

/**
 * One request for a selection. Each id is handled independently so a partial
 * failure (a row deleted in another tab, an unknown category) is reported
 * instead of rolling back the rest.
 */
export const POST: APIRoute = async ({ request, locals }) => {
  const body = (await request.json().catch(() => ({}))) as BulkBody;
  const action = body.action as Action | undefined;

  if (!action || !ACTIONS.includes(action)) {
    return validationError([
      { path: "action", message: "action must be publish, unpublish, delete or category." },
    ]);
  }

  const ids = Array.isArray(body.ids)
    ? [
        ...new Set(
          body.ids.filter(
            (value): value is string => typeof value === "string" && value.trim() !== "",
          ),
        ),
      ]
    : [];

  if (ids.length === 0) {
    return validationError([{ path: "ids", message: "Select at least one article." }]);
  }
  if (ids.length > 100) {
    return validationError([{ path: "ids", message: "At most 100 articles per request." }]);
  }

  let categoryId: string | null = null;
  if (action === "category") {
    if (typeof body.categoryId !== "string" || !body.categoryId) {
      return validationError([{ path: "categoryId", message: "Choose a category." }]);
    }
    categoryId = body.categoryId;
  }

  const content = createContent(env.DB);
  if (action === "category" && !(await content.getCategoryById(categoryId as string))) {
    return validationError([{ path: "categoryId", message: "Unknown category." }]);
  }

  const results: { id: string; ok: boolean; error?: string }[] = [];
  for (const id of ids) {
    try {
      if (action === "publish") {
        await content.setStatus(id, "published");
      } else if (action === "unpublish") {
        await content.setStatus(id, "draft");
      } else if (action === "delete") {
        const existing = await content.getArticleById(id);
        await content.deleteArticle(id);
        if (existing) {
          const base = await siteUrl(content);
          const task = (async () => {
            await dispatchWebhookEvent(content, "article.deleted", articleWebhook(existing, base));
            if (existing.status === "published") {
              await pingIndexNow(content, [`${base}/${existing.slug}/`], base);
            }
          })();
          await runTask(locals, task);
        }
      } else {
        await content.updateArticle(id, { categoryId });
      }
      results.push({ id, ok: true });
    } catch (error) {
      results.push({
        id,
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return apiOk({ results });
};
