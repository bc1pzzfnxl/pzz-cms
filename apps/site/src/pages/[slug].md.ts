import { env } from "cloudflare:workers";
import { absoluteUrl, createContent } from "@pzz-cms/core";
import type { APIRoute } from "astro";

/**
 * Markdown source of one article, for agents and humans who prefer the file
 * over the HTML. The frontmatter mirrors what the importer understands.
 */
export const GET: APIRoute = async ({ params, locals }) => {
  const slug = params.slug ?? "";
  const content = createContent(env.DB);
  const article = await content.getPublishedBySlug(slug);
  if (!article) return new Response("Not found", { status: 404 });

  const url = absoluteUrl(locals.site.url, `/${article.slug}/`);
  const frontmatter = [
    "---",
    `title: ${JSON.stringify(article.title)}`,
    `description: ${JSON.stringify(article.description)}`,
    `date: ${JSON.stringify(article.publishedAt ?? "")}`,
    `updated: ${JSON.stringify(article.updatedAt)}`,
    `url: ${JSON.stringify(url)}`,
    "---",
    "",
  ];

  return new Response([...frontmatter, article.bodyMdx.trim(), ""].join("\n"), {
    headers: {
      "content-type": "text/markdown; charset=utf-8",
      link: `<${url}>; rel="alternate"; type="text/html"`,
    },
  });
};
