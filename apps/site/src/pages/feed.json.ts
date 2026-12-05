import { env } from "cloudflare:workers";
import { absoluteUrl, createContent, mediaPublicPath, site } from "@pzz-cms/core";
import type { APIRoute } from "astro";

/** JSON Feed 1.1, next to the RSS feed. */
export const GET: APIRoute = async () => {
  const content = createContent(env.DB);
  const articles = (await content.listPublishedArticles()).filter((article) => !article.noindex);

  const feed = {
    version: "https://jsonfeed.org/version/1.1",
    title: site.name,
    home_page_url: site.url,
    feed_url: absoluteUrl(site.url, "/feed.json"),
    description: site.description,
    language: site.locale,
    items: articles.map((article) => {
      const url = absoluteUrl(site.url, `/${article.slug}/`);
      return {
        id: url,
        url,
        title: article.metaTitle ?? article.title,
        summary: article.metaDescription ?? article.description,
        content_html: article.bodyHtml,
        date_published: article.publishedAt,
        date_modified: article.updatedAt,
        image: article.ogImageKey
          ? absoluteUrl(site.url, mediaPublicPath(article.ogImageKey))
          : site.defaultCover,
      };
    }),
  };

  return new Response(JSON.stringify(feed, null, 2), {
    headers: { "content-type": "application/feed+json; charset=utf-8" },
  });
};
