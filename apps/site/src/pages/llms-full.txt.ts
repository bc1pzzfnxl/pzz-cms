import { env } from "cloudflare:workers";
import { absoluteUrl, createContent } from "@pzz-cms/core";
import type { APIRoute } from "astro";

/** Keep the document small enough for a single LLM context. */
const MAX_BYTES = 1_000_000;

/**
 * Every published article as Markdown, for AI answer engines. `noindex`
 * articles are omitted, like the sitemap.
 */
export const GET: APIRoute = async ({ locals }) => {
  const content = createContent(env.DB);
  const articles = (await content.listPublishedArticles()).filter((article) => !article.noindex);

  const parts: string[] = [`# ${locals.site.name}`, "", `> ${locals.site.description}`, ""];
  let size = parts.join("\n").length;

  for (const article of articles) {
    const block = [
      `## ${article.title}`,
      "",
      `URL: ${absoluteUrl(locals.site.url, `/${article.slug}/`)}`,
      `Published: ${article.publishedAt ?? "unknown"}`,
      `Updated: ${article.updatedAt}`,
      "",
      article.bodyMdx.trim(),
      "",
    ].join("\n");

    if (size + block.length > MAX_BYTES) {
      parts.push("<!-- Truncated: the site is larger than the 1 MB budget for llms-full.txt. -->");
      break;
    }
    parts.push(block);
    size += block.length;
  }

  return new Response(parts.join("\n"), {
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
};
