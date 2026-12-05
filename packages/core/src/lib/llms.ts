import type { SiteConfig } from "./site";

export interface LlmsArticle {
  slug: string;
  title: string;
}

/**
 * Build `llms.txt` for AI answer engines. It lists the stable entry points, one
 * line per published article, plus the published documents and categories, so
 * it never goes stale when content changes.
 */
export function renderLlmsTxt(
  site: SiteConfig,
  articles: LlmsArticle[],
  documents: LlmsArticle[] = [],
  categories: LlmsArticle[] = [],
): string {
  const lines = [
    `# ${site.name}`,
    "",
    `> ${site.description}`,
    "",
    "## Pages",
    "",
    `- [Home](${site.url}/): article list, newest first.`,
    `- [About](${site.url}/auteur/): author and expertise.`,
    `- [Full text for LLMs](${site.url}/llms-full.txt)`,
    `- [Markdown feed](${site.url}/feed.json)`,
    `- [RSS feed](${site.url}/rss.xml)`,
    `- [Sitemap](${site.url}/sitemap-index.xml)`,
    "",
  ];

  if (articles.length > 0) {
    lines.push("## Articles", "");
    for (const article of articles) {
      lines.push(
        `- [${article.title}](${site.url}/${article.slug}/) ([Markdown](${site.url}/${article.slug}.md))`,
      );
    }
    lines.push("");
  }

  if (documents.length > 0) {
    lines.push("## Documents", "");
    for (const document of documents) {
      lines.push(`- [${document.title}](${site.url}/${document.slug}/)`);
    }
    lines.push("");
  }

  if (categories.length > 0) {
    lines.push("## Categories", "");
    for (const category of categories) {
      lines.push(`- [${category.title}](${site.url}/categorie/${category.slug}/)`);
    }
    lines.push("");
  }

  return lines.join("\n");
}
