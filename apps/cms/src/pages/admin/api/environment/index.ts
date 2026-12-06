import type { APIRoute } from "astro";
import { apiOk } from "../../../../lib/api";
import { isRemoteRequest } from "../../../../lib/environment";

/**
 * Reports whether the admin runs against remote bindings. The Playwright CMS
 * global setup calls it and refuses to run the destructive suite on production.
 */
export const GET: APIRoute = async ({ url }) => {
  return apiOk({ remote: isRemoteRequest(url), host: url.host });
};
