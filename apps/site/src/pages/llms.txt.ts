import { env } from "cloudflare:workers";
import { createContent, renderLlmsTxt } from "@pzz-cms/core";
import type { APIRoute } from "astro";

export const GET: APIRoute = async ({ locals }) => {
  const content = createContent(env.DB);
  const [articles, documents, categories] = await Promise.all([
    content.listPublished(),
    content.listDocuments(),
    content.listCategories(),
  ]);

  const body = renderLlmsTxt(
    locals.site,
    articles.filter((article) => !article.noindex),
    documents
      .filter((document) => document.status === "published")
      .map((document) => ({ slug: document.slug, title: document.title })),
    categories.map((category) => ({ slug: category.slug, title: category.name })),
  );

  return new Response(body, {
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
};
