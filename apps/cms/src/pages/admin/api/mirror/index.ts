import { env } from "cloudflare:workers";
import { createContent } from "@pzz-cms/core";
import { renderArticleMirror } from "@pzz-cms/core/mirror";
import type { APIRoute } from "astro";
import { strToU8, zipSync } from "fflate";

/**
 * Download the same `content/` mirror `content:sync` writes, ready to commit.
 * Includes drafts: only download it into a private deployment repository.
 */
export const GET: APIRoute = async () => {
  const content = createContent(env.DB);
  const [articles, categories, series, media] = await Promise.all([
    content.listArticles(),
    content.listCategories(),
    content.listSeries(),
    content.listMedia(),
  ]);

  const mediaByKey = new Map(media.map((row) => [row.r2Key, row]));
  const files: Record<string, string> = {};

  for (const article of articles) {
    const cover = article.ogImageKey ? mediaByKey.get(article.ogImageKey) : undefined;
    files[`content/articles/${article.slug}.mdx`] = renderArticleMirror({
      id: article.id,
      slug: article.slug,
      title: article.title,
      description: article.description,
      status: article.status,
      lang: article.lang,
      publishedAt: article.publishedAt,
      updatedAt: article.updatedAt,
      imageKey: article.ogImageKey,
      imageAlt: cover?.alt ?? null,
      category: categories.find((category) => category.id === article.categoryId)?.slug ?? null,
      series: series.find((entry) => entry.id === article.seriesId)?.slug ?? null,
      seriesOrder: article.seriesOrder,
      metaTitle: article.metaTitle,
      metaDescription: article.metaDescription,
      canonicalUrl: article.canonicalUrl,
      noindex: article.noindex,
      bodyMdx: article.bodyMdx,
    });
  }

  files["content/categories.json"] = `${JSON.stringify(
    categories.map((category) => ({
      slug: category.slug,
      name: category.name,
      description: category.description,
      position: category.position,
    })),
    null,
    2,
  )}\n`;
  files["content/series.json"] = `${JSON.stringify(
    series.map((entry) => ({
      slug: entry.slug,
      name: entry.name,
      description: entry.description,
    })),
    null,
    2,
  )}\n`;
  files["content/media.json"] = `${JSON.stringify(
    media.map((row) => ({
      r2_key: row.r2Key,
      width: row.width,
      height: row.height,
      alt: row.alt,
    })),
    null,
    2,
  )}\n`;
  files["content/manifest.json"] = `${JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      mode: "all",
      articles: articles.map((article) => article.slug),
      media: media.map((row) => row.r2Key),
    },
    null,
    2,
  )}\n`;

  const entries = Object.fromEntries(
    Object.entries(files).map(([path, text]) => [path, strToU8(text)]),
  );
  const archive = zipSync(entries, { level: 6 });
  const filename = `pzz-content-${new Date().toISOString().slice(0, 10)}.zip`;

  return new Response(archive, {
    headers: {
      "content-type": "application/zip",
      "content-disposition": `attachment; filename="${filename}"`,
    },
  });
};
