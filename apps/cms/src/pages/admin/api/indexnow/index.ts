import { env } from "cloudflare:workers";
import { createContent } from "@pzz-cms/core";
import type { APIRoute } from "astro";
import { apiOk } from "../../../../lib/api";

function newKey(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export const GET: APIRoute = async () => {
  const content = createContent(env.DB);
  return apiOk({ key: await content.getSetting("indexnow_key") });
};

export const POST: APIRoute = async () => {
  const content = createContent(env.DB);
  const key = newKey();
  await content.setSetting("indexnow_key", key);
  return apiOk({ key });
};

export const DELETE: APIRoute = async () => {
  const content = createContent(env.DB);
  await content.deleteSetting("indexnow_key");
  return apiOk({ key: null });
};
