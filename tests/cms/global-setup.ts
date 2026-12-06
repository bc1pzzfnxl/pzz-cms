import { request } from "@playwright/test";

/**
 * Refuse to run the CMS suite against a remote admin.
 *
 * `bun run admin:prod` serves the admin from the production D1/R2 through
 * Wrangler's remote proxy. The tests create, rename and delete articles,
 * documents, redirects and webhooks: running them there wrote test content to
 * the live blog on 2026-12-05. Local mode is the only supported target; the
 * stack is owned by `bun run e2e:cms`.
 */
export default async function globalSetup() {
  const baseURL = process.env.PLAYWRIGHT_CMS_BASE_URL ?? "http://127.0.0.1:8788";
  const context = await request.newContext({ baseURL });

  try {
    const response = await context.get("/admin/api/environment/");
    if (!response.ok()) {
      throw new Error(
        `Cannot read /admin/api/environment/ (HTTP ${response.status()}). Start the local stack with \`bun run e2e:cms\`.`,
      );
    }

    const data = (await response.json()) as { remote?: boolean };
    if (data.remote) {
      throw new Error(
        "Refusing to run the CMS e2e against a remote admin: it writes to the database it is bound to. Start the local stack with `bun run e2e:cms`.",
      );
    }
  } finally {
    await context.dispose();
  }
}
