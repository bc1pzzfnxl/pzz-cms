import rss from "@astrojs/rss";
import type { APIContext } from "astro";
import { content } from "../lib/content";

export async function GET({ locals }: APIContext) {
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
