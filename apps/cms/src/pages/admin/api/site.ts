import { site as defaults, type SiteConfig, validateSiteConfig } from "@pzz-cms/core";
import type { APIRoute } from "astro";
import { apiOk, validationError } from "../../../lib/api";
import { content } from "../../../lib/content";

export const GET: APIRoute = async () => {
  return apiOk({ site: await content.getSite(), defaults });
};

export const PUT: APIRoute = async ({ request }) => {
  const body = (await request.json().catch(() => null)) as unknown;
  const issues = validateSiteConfig(body);
  if (issues.length > 0) return validationError(issues);

  return apiOk({ site: await content.saveSite(body as SiteConfig) });
};

export const DELETE: APIRoute = async () => {
  await content.resetSite();
  return apiOk({ site: await content.getSite() });
};
