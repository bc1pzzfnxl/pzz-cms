import type { APIRoute } from "astro";
import { apiOk } from "../../../../lib/api";
import { content } from "../../../../lib/content";
import { buildQualityReport } from "../../../../lib/quality";

export const GET: APIRoute = async () => {
  return apiOk(await buildQualityReport(content));
};
