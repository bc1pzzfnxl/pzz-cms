import { env } from "cloudflare:workers";
import { absoluteUrl, createContent } from "@pzz-cms/core";
import type { APIRoute } from "astro";

function escapeXml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export const GET: APIRoute = async ({ locals }) => {
  const content = createContent(env.DB);
  const posts = (await content.listPublished()).filter((post) => !post.noindex);
  const documents = (await content.listDocuments()).filter(
    (document) => document.status === "published",
  );
  const categories = await content.listCategories();
  const series = await content.listSeries();

  const categoryEntries = categories
    .map((category) => {
      const categoryPosts = posts.filter((post) => post.category?.id === category.id);
      if (categoryPosts.length === 0) return null;
      const lastmod = categoryPosts
        .map((post) => post.updatedAt)
        .sort()
        .at(-1);
      return {
        loc: absoluteUrl(locals.site.url, `/categorie/${category.slug}/`),
        lastmod: lastmod ?? null,
      };
    })
    .filter((entry): entry is { loc: string; lastmod: string | null } => entry !== null);

  const seriesEntries = series
    .map((entry) => {
      const published = entry.articles.filter((article) => article.status === "published");
      if (published.length === 0) return null;
      const lastmod = published
        .map((article) => article.updatedAt)
        .sort()
        .at(-1);
      return {
        loc: absoluteUrl(locals.site.url, `/serie/${entry.slug}/`),
        lastmod: lastmod ?? null,
      };
    })
    .filter((entry): entry is { loc: string; lastmod: string | null } => entry !== null);

  const entries = [
    { loc: absoluteUrl(locals.site.url, "/"), lastmod: null as string | null },
    { loc: absoluteUrl(locals.site.url, "/auteur/"), lastmod: null },
    ...posts.map((post) => ({
      loc: absoluteUrl(locals.site.url, `/${post.slug}/`),
      lastmod: post.updatedAt,
    })),
    ...documents.map((document) => ({
      loc: absoluteUrl(locals.site.url, `/${document.slug}/`),
      lastmod: document.updatedAt,
    })),
    ...categoryEntries,
    ...seriesEntries,
  ];

  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries.map((entry) =>
      entry.lastmod
        ? `  <url><loc>${escapeXml(entry.loc)}</loc><lastmod>${escapeXml(entry.lastmod)}</lastmod></url>`
        : `  <url><loc>${escapeXml(entry.loc)}</loc></url>`,
    ),
    "</urlset>",
    "",
  ].join("\n");

  return new Response(body, {
    headers: { "content-type": "application/xml; charset=utf-8" },
  });
};
