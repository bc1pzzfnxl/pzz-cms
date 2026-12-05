import { env } from "cloudflare:workers";
import { createContent } from "@pzz-cms/core";
import type { APIRoute } from "astro";
import { apiOk } from "../../../../lib/api";
import { buildQualityReport } from "../../../../lib/quality";

export const GET: APIRoute = async () => {
  const content = createContent(env.DB);
  return apiOk(await buildQualityReport(content));
};
