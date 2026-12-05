import { env } from "cloudflare:workers";
import rss from "@astrojs/rss";
import { createContent } from "@pzz-cms/core";
import type { APIContext } from "astro";

export async function GET({ locals }: APIContext) {
  const content = createContent(env.DB);
  const posts = await content.listPublished();

  return rss({
    title: locals.site.name,
    description: locals.site.description,
    site: locals.site.url,
    items: posts.map((post) => ({
      title: post.title,
      description: post.description,
      link: `/${post.slug}/`,
      pubDate: post.publishedAt ? new Date(post.publishedAt) : new Date(),
    })),
    customData: `<language>${locals.site.locale}</language>`,
  });
}
