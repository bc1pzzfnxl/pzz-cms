import { request } from "@playwright/test";

/**
 * True when the current Playwright run includes the destructive `cms` project.
 *
 * Playwright only supports a top-level `globalSetup`; this setup runs for the
 * site project too, so it returns early unless `cms` is selected. With no
 * `--project` filter, both projects run, so the CMS guard applies.
 */
function cmsSelected(): boolean {
  const args = process.argv.slice(2);
  const projects: string[] = [];
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--project" || arg === "-p") {
      const value = args[index + 1];
      if (value) projects.push(value);
      index += 1;
    } else if (arg?.startsWith("--project=")) {
      projects.push(arg.slice("--project=".length));
    }
  }
  return projects.length === 0 || projects.includes("cms");
}

/**
 * Refuse to run the CMS suite on any stack not started by `bun run e2e:cms`.
 *
 * `bun run admin:prod` serves the admin from the production D1/R2 through
 * Wrangler's remote proxy. The tests create, rename and delete articles,
 * documents, redirects and webhooks: running them there wrote test content to
 * the live blog on 2026-12-05. The local e2e script injects `PZZ_E2E=1` into
 * the CMS worker; without it (or on a remote host) the suite refuses.
 */
export default async function globalSetup() {
  if (!cmsSelected()) return;

  const baseURL = process.env.PLAYWRIGHT_CMS_BASE_URL ?? "http://127.0.0.1:8788";
  const context = await request.newContext({ baseURL });

  try {
    const response = await context.get("/admin/api/environment/");
    if (!response.ok()) {
      throw new Error(
        `Cannot read /admin/api/environment/ (HTTP ${response.status()}). Start the local stack with \`bun run e2e:cms\`.`,
      );
    }

    const data = (await response.json()) as { remote?: boolean; e2e?: boolean };
    if (data.remote) {
      throw new Error(
        "Refusing to run the CMS e2e against a remote admin: it writes to the database it is bound to. Start the local stack with `bun run e2e:cms`.",
      );
    }
    if (data.e2e !== true) {
      throw new Error(
        "Refusing to run the CMS e2e on a stack it did not start. Use `bun run e2e:cms` instead of `bun run dev` or `admin:prod`.",
      );
    }
  } finally {
    await context.dispose();
  }
}
