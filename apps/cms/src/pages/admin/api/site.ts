import { env } from "cloudflare:workers";
import {
  createContent,
  site as defaults,
  type SiteConfig,
  validateSiteConfig,
} from "@pzz-cms/core";
import type { APIRoute } from "astro";
import { apiOk, validationError } from "../../../lib/api";

export const GET: APIRoute = async () => {
  const content = createContent(env.DB);
  return apiOk({ site: await content.getSite(), defaults });
};

export const PUT: APIRoute = async ({ request }) => {
  const body = (await request.json().catch(() => null)) as unknown;
  const issues = validateSiteConfig(body);
  if (issues.length > 0) return validationError(issues);

  const content = createContent(env.DB);
  return apiOk({ site: await content.saveSite(body as SiteConfig) });
};

export const DELETE: APIRoute = async () => {
  const content = createContent(env.DB);
  await content.resetSite();
  return apiOk({ site: await content.getSite() });
};
