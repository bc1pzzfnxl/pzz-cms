import { renderLlmsTxt } from "@pzz-cms/core";
import type { APIRoute } from "astro";
import { content } from "../lib/content";

export const GET: APIRoute = async ({ locals }) => {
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
