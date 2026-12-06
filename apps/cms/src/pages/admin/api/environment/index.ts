import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import { apiOk } from "../../../../lib/api";
import { isRemoteRequest } from "../../../../lib/environment";

/**
 * Reports whether the admin runs against remote bindings, and whether it was
 * started by `bun run e2e:cms`. The Playwright CMS global setup only accepts a
 * stack with the `PZZ_E2E=1` marker, so the destructive suite cannot target
 * `admin:prod` or any server it did not start itself.
 */
export const GET: APIRoute = async ({ url }) => {
  return apiOk({
    remote: isRemoteRequest(url),
    e2e: env.PZZ_E2E === "1",
    host: url.host,
  });
};
