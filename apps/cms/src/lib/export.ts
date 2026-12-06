import type {
  Article,
  Category,
  Content,
  Document,
  Media,
  Redirect,
  SeriesSummary,
  Snippet,
} from "@pzz-cms/core";
import { slugify } from "@pzz-cms/core";

/**
 * A portable snapshot of the content database. Media binaries are not included
 * (they live in R2); `media` carries the manifest so an importer can check what
 * is missing.
 */
export interface ExportBundle {
  version: 1;
  exportedAt: string;
  articles: Article[];
  documents: Document[];
  categories: Category[];
  series: SeriesSummary[];
  snippets: Snippet[];
  media: Media[];
  redirects: Redirect[];
}

export async function buildExport(content: Content): Promise<ExportBundle> {
  const [articles, documents, categories, series, snippets, media, redirects] = await Promise.all([
    content.listArticles(),
    content.listFullDocuments(),
    content.listCategories(),
    content.listSeries(),
    content.listSnippets(),
    content.listMedia(),
    content.listRedirects(),
  ]);

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    articles,
    documents,
    categories,
    series,
    snippets,
    media,
    redirects,
  };
}

/** JSON.stringify produces a valid YAML double-quoted scalar. */
function yaml(value: string): string {
  return JSON.stringify(value);
}

/**
 * Frontmatter keys match `packages/core/src/lib/migration.ts`, so an export can
 * be fed back to the importer: `title`, `description`, `date`, `dateModified`,
 * `author`, `image`, `imageAlt`.
 */
export function articleToMarkdown(
  article: Article,
  media: Media | undefined,
  seriesSlug?: string | null,
): string {
  const lines = ["---", `title: ${yaml(article.title)}`];
  if (article.description) lines.push(`description: ${yaml(article.description)}`);
  if (article.publishedAt) lines.push(`date: ${yaml(article.publishedAt)}`);
  lines.push(`dateModified: ${yaml(article.updatedAt)}`);
  if (article.author) lines.push(`author: ${yaml(article.author)}`);
  if (article.ogImageKey) {
    lines.push(`image: ${yaml(`/media/${article.ogImageKey}/`)}`);
    if (media?.alt) lines.push(`imageAlt: ${yaml(media.alt)}`);
  }
  if (seriesSlug) lines.push(`series: ${yaml(seriesSlug)}`);
  if (seriesSlug && article.seriesOrder) lines.push(`seriesOrder: ${article.seriesOrder}`);
  lines.push("---", "", article.bodyMdx.trim(), "");
  return lines.join("\n");
}

function readme(bundle: ExportBundle): string {
  return [
    "# pzz-cms export",
    "",
    `Exported on ${bundle.exportedAt}.`,
    "",
    "Layout:",
    "",
    "- `content/<slug>.mdx`: the article source, with frontmatter the importer understands.",
    "- `content/<slug>.json`: the same article as stored (metadata, compiled HTML, revision).",
    "- `documents/<slug>.json`: a JSON document page.",
    "- `snippets/<name>.mdx`: one reusable MDX fragment per snippet.",
    "- `articles.json`, `documents.json`, `categories.json`, `series.json`, `snippets.json`, `media.json`, `redirects.json`: the database rows.",
    "",
    "Media binaries are **not** in this archive. `media.json` lists every R2 key, its",
    "dimensions and its alt text. Copy the bucket with:",
    "",
    "```bash",
    "bunx wrangler r2 object get <bucket>/<key> --file <destination>",
    "```",
    "",
    "Restore the text with `bun run content:import <directory>`; restore the database",
    "with Cloudflare D1 Time Travel (`docs/backup.md`).",
    "",
  ].join("\n");
}

/** Every text file of the archive, keyed by its path inside the zip. */
export function bundleToFiles(bundle: ExportBundle): Record<string, string> {
  const mediaByKey = new Map(bundle.media.map((row) => [row.r2Key, row]));
  const seriesSlugById = new Map(bundle.series.map((row) => [row.id, row.slug]));
  const files: Record<string, string> = {
    "README.md": readme(bundle),
    "articles.json": JSON.stringify(bundle.articles, null, 2),
    "documents.json": JSON.stringify(bundle.documents, null, 2),
    "categories.json": JSON.stringify(bundle.categories, null, 2),
    "series.json": JSON.stringify(bundle.series, null, 2),
    "snippets.json": JSON.stringify(bundle.snippets, null, 2),
    "media.json": JSON.stringify(bundle.media, null, 2),
    "redirects.json": JSON.stringify(bundle.redirects, null, 2),
  };

  for (const article of bundle.articles) {
    files[`content/${article.slug}.mdx`] = articleToMarkdown(
      article,
      article.ogImageKey ? mediaByKey.get(article.ogImageKey) : undefined,
      article.seriesId ? seriesSlugById.get(article.seriesId) : null,
    );
    files[`content/${article.slug}.json`] = JSON.stringify(article, null, 2);
  }
  for (const document of bundle.documents) {
    files[`documents/${document.slug}.json`] = JSON.stringify(document, null, 2);
  }
  for (const snippet of bundle.snippets) {
    const slug = slugify(snippet.name) || snippet.id;
    files[`snippets/${slug}.mdx`] = `${snippet.bodyMdx.trimEnd()}\n`;
  }

  return files;
}
