import { env } from "cloudflare:workers";
import { createContent } from "@pzz-cms/core";
import type { APIRoute } from "astro";
import { strToU8, zipSync } from "fflate";
import { buildExport, bundleToFiles } from "../../../../lib/export";

/**
 * Download everything the CMS holds as JSON, or as a zip of Markdown files
 * plus the database rows. Media binaries stay in R2 and are listed in
 * `media.json` (ADR-free convenience endpoint; see docs/backup.md).
 */
export const GET: APIRoute = async ({ request }) => {
  const content = createContent(env.DB);
  const bundle = await buildExport(content);
  const format = new URL(request.url).searchParams.get("format") ?? "json";
  const filename = `pzz-export-${new Date().toISOString().slice(0, 10)}`;

  if (format === "zip") {
    const files = bundleToFiles(bundle);
    const entries = Object.fromEntries(
      Object.entries(files).map(([path, text]) => [path, strToU8(text)]),
    );
    const archive = zipSync(entries, { level: 6 });

    return new Response(archive, {
      headers: {
        "content-type": "application/zip",
        "content-disposition": `attachment; filename="${filename}.zip"`,
      },
    });
  }

  return new Response(JSON.stringify(bundle, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="${filename}.json"`,
    },
  });
};
