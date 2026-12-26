import type { APIRoute } from "astro";
import { apiOk } from "../../../../lib/api";
import { content } from "../../../../lib/content";

function newKey(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export const GET: APIRoute = async () => {
  return apiOk({ key: await content.getSetting("indexnow_key") });
};

export const POST: APIRoute = async () => {
  const key = newKey();
  await content.setSetting("indexnow_key", key);
  return apiOk({ key });
};

export const DELETE: APIRoute = async () => {
  await content.deleteSetting("indexnow_key");
  return apiOk({ key: null });
};
