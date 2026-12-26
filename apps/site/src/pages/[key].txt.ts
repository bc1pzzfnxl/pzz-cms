import type { APIRoute } from "astro";
import { content } from "../lib/content";

/**
 * IndexNow key file. The key lives in D1 (`settings.indexnow_key`) and is
 * generated from the admin; with no key, every path 404s.
 */
export const GET: APIRoute = async ({ params }) => {
  const requested = params.key ?? "";
  if (!requested) return new Response("Not found", { status: 404 });

  const key = await content.getSetting("indexnow_key");
  if (!key || requested !== key) {
    return new Response("Not found", { status: 404 });
  }

  return new Response(key, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
};
