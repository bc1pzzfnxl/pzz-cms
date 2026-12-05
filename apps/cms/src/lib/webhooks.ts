import { env } from "cloudflare:workers";
import type { Article, Content, Webhook } from "@pzz-cms/core";
import { signWebhook } from "@pzz-cms/core";
import type { ApiIssue } from "./api";

/** Events a hook can subscribe to. Kept small on purpose (no autosave noise). */
export const WEBHOOK_EVENTS = [
  "article.published",
  "article.unpublished",
  "article.deleted",
  "article.renamed",
] as const;

export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

export interface WebhookArticle {
  id: string;
  slug: string;
  title: string;
  url: string;
  status: string;
  publishedAt: string | null;
  oldSlug?: string;
}

export interface WebhookPayload {
  event: WebhookEvent | "test";
  occurredAt: string;
  article?: WebhookArticle;
}

export interface WebhookInput {
  name?: string;
  url?: string;
  secret?: string;
  events?: string[];
}

/** Validate a create (`partial: false`) or update (`partial: true`) body. */
export function parseWebhookBody(
  body: { name?: unknown; url?: unknown; secret?: unknown; events?: unknown },
  partial: boolean,
): { issues: ApiIssue[] } | { value: WebhookInput } {
  const issues: ApiIssue[] = [];
  const value: WebhookInput = {};

  if (body.name !== undefined || !partial) {
    if (typeof body.name !== "string" || !body.name.trim()) {
      issues.push({ path: "name", message: "The name is required." });
    } else {
      value.name = body.name.trim();
    }
  }

  if (body.url !== undefined || !partial) {
    let valid = false;
    if (typeof body.url === "string") {
      try {
        const url = new URL(body.url);
        valid = url.protocol === "http:" || url.protocol === "https:";
      } catch {
        valid = false;
      }
    }
    if (!valid) {
      issues.push({ path: "url", message: "The URL must start with http:// or https://." });
    } else {
      value.url = (body.url as string).trim();
    }
  }

  if (body.secret !== undefined || !partial) {
    if (typeof body.secret !== "string" || body.secret.length < 8) {
      issues.push({ path: "secret", message: "The secret must be at least 8 characters." });
    } else {
      value.secret = body.secret;
    }
  }

  if (body.events !== undefined || !partial) {
    const events = Array.isArray(body.events)
      ? body.events.filter((event): event is string => typeof event === "string")
      : [];
    const unknown = events.filter((event) => !WEBHOOK_EVENTS.includes(event as never));
    if (events.length === 0) {
      issues.push({ path: "events", message: "Choose at least one event." });
    } else if (unknown.length > 0) {
      issues.push({ path: "events", message: `Unknown event: ${unknown[0]}.` });
    } else {
      value.events = events;
    }
  }

  return issues.length > 0 ? { issues } : { value };
}

export function siteUrl(): string {
  return (env.SITE_PUBLIC_URL ?? "").replace(/\/+$/, "");
}

export function articleWebhook(article: Article, oldSlug?: string): WebhookArticle {
  const base = siteUrl();
  return {
    id: article.id,
    slug: article.slug,
    title: article.title,
    url: `${base}/${article.slug}/`,
    status: article.status,
    publishedAt: article.publishedAt,
    ...(oldSlug ? { oldSlug } : {}),
  };
}

/**
 * Run a task after the response when the runtime allows it (`waitUntil`),
 * otherwise await it now: a webhook that never fires is worse than a publish
 * that takes 200 ms longer.
 */
export async function runTask(locals: unknown, task: Promise<unknown>): Promise<void> {
  const value = locals as
    | {
        waitUntil?: (promise: Promise<unknown>) => void;
        cfContext?: {
          waitUntil?: (promise: Promise<unknown>) => void;
          ctx?: { waitUntil?: (promise: Promise<unknown>) => void };
        };
      }
    | undefined;

  // `waitUntil` must be called as a method of its owner: extracting it and
  // calling it bare throws "Illegal invocation" in workerd.
  try {
    const context = value?.cfContext;
    if (context && typeof context.waitUntil === "function") {
      context.waitUntil(task);
      return;
    }
    if (context?.ctx && typeof context.ctx.waitUntil === "function") {
      context.ctx.waitUntil(task);
      return;
    }
    if (value && typeof value.waitUntil === "function") {
      value.waitUntil(task);
      return;
    }
  } catch (error) {
    console.error("waitUntil refused the task; awaiting it instead", error);
  }

  await task.catch((error) => console.error("Background task failed", error));
}

/** Deliver one payload to one hook and record the outcome. */
export async function deliverWebhook(
  content: Content,
  hook: Webhook,
  event: WebhookPayload["event"],
  payload: WebhookPayload,
): Promise<{ status: number | null; error: string | null }> {
  const body = JSON.stringify(payload);
  const signature = await signWebhook(hook.secret, body);

  try {
    const response = await fetch(hook.url, {
      method: "POST",
      headers: {
        "content-type": "application/json; charset=utf-8",
        "user-agent": "pzz-cms-webhook/1",
        "x-pzz-event": event,
        "x-pzz-delivery": crypto.randomUUID(),
        "x-pzz-signature": `sha256=${signature}`,
      },
      body,
      signal: AbortSignal.timeout(5000),
    });
    const error = response.ok ? null : `HTTP ${response.status}`;
    await content.recordWebhookDelivery(hook.id, event, response.status, error);
    return { status: response.status, error };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await content.recordWebhookDelivery(hook.id, event, null, message);
    return { status: null, error: message };
  }
}

/** Fan out an event to every active hook subscribed to it. */
export async function dispatchWebhookEvent(
  content: Content,
  event: WebhookEvent,
  article?: WebhookArticle,
): Promise<void> {
  const hooks = (await content.listWebhooks()).filter(
    (hook) => hook.active && hook.events.includes(event),
  );
  if (hooks.length === 0) return;

  const payload: WebhookPayload = {
    event,
    occurredAt: new Date().toISOString(),
    ...(article ? { article } : {}),
  };
  await Promise.allSettled(hooks.map((hook) => deliverWebhook(content, hook, event, payload)));
}
