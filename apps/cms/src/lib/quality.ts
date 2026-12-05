import {
  type Content,
  collectContentLinks,
  findBrokenInternalLinks,
  type LintIssue,
  lintArticle,
} from "@pzz-cms/core";

/** Routes that always exist, whatever the content. */
const STATIC_PATHS = [
  "/",
  "/auteur/",
  "/rss.xml",
  "/feed.json",
  "/sitemap.xml",
  "/sitemap-index.xml",
  "/robots.txt",
  "/llms.txt",
  "/llms-full.txt",
  "/404",
  "/404/",
];

export interface LintedArticle {
  id: string;
  slug: string;
  title: string;
  status: string;
  issues: LintIssue[];
}

export interface ExternalLink {
  href: string;
  articles: string[];
}

export interface QualityReport {
  articles: LintedArticle[];
  brokenLinks: ReturnType<typeof findBrokenInternalLinks>;
  externalLinks: ExternalLink[];
}

/** Lint every article and resolve its internal links against the live routes. */
export async function buildQualityReport(content: Content): Promise<QualityReport> {
  const [articles, documents, categories] = await Promise.all([
    content.listArticles(),
    content.listDocuments(),
    content.listCategories(),
  ]);

  const linted: LintedArticle[] = articles.map((article) => ({
    id: article.id,
    slug: article.slug,
    title: article.title,
    status: article.status,
    issues: lintArticle({
      title: article.title,
      description: article.description,
      slug: article.slug,
      metaTitle: article.metaTitle,
      metaDescription: article.metaDescription,
      bodyMdx: article.bodyMdx,
    }),
  }));

  const validPaths = new Set<string>([
    ...STATIC_PATHS,
    ...articles.map((article) => `/${article.slug}/`),
    ...documents.map((document) => `/${document.slug}/`),
    ...categories.map((category) => `/categorie/${category.slug}/`),
  ]);

  const brokenLinks = findBrokenInternalLinks(
    articles.map((article) => ({ slug: article.slug, bodyMdx: article.bodyMdx })),
    validPaths,
  );

  const external = new Map<string, string[]>();
  for (const article of articles) {
    for (const link of collectContentLinks(article.bodyMdx).external) {
      const slugs = external.get(link.href) ?? [];
      if (!slugs.includes(article.slug)) slugs.push(article.slug);
      external.set(link.href, slugs);
    }
  }

  return {
    articles: linted,
    brokenLinks,
    externalLinks: [...external].map(([href, slugs]) => ({ href, articles: slugs })),
  };
}
