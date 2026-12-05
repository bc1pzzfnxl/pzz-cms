import { collectContentLinks, findBrokenInternalLinks, lintArticle } from "@pzz-cms/core";
import { describe, expect, it } from "vitest";

const CLEAN = {
  title: "Guide complet pour écrire un article optimisé",
  description:
    "Une description assez longue pour les moteurs de recherche, avec le contexte et le bénéfice attendu par le lecteur.",
  slug: "guide-article-optimise",
  bodyMdx:
    "## Première section\n\nUn paragraphe avec un [lien interne](/premier-article/) et une image.\n\n![Un texte alternatif](/media/image.webp)",
};

describe("lintArticle", () => {
  it("passes a clean article", () => {
    expect(lintArticle(CLEAN)).toEqual([]);
  });

  it("flags metadata that search results truncate", () => {
    const issues = lintArticle({
      ...CLEAN,
      title: "x".repeat(61),
      description: "",
      slug: "titre-accents-é",
    });
    const rules = issues.map((issue) => issue.rule);
    expect(rules).toContain("title-long");
    expect(rules).toContain("description-empty");
    expect(rules).toContain("slug-ascii");
  });

  it("flags a body h1 and a skipped heading level", () => {
    const issues = lintArticle({ ...CLEAN, bodyMdx: "# Titre\n\n### Sous-section\n\nTexte." });
    const rules = issues.map((issue) => issue.rule);
    expect(rules).toContain("heading-h1");
    expect(rules).toContain("heading-skip");
  });

  it("flags images without alt text, markdown and JSX", () => {
    const markdown = lintArticle({ ...CLEAN, bodyMdx: "![](/media/image.webp)" });
    expect(markdown.map((issue) => issue.rule)).toContain("image-alt");

    const jsx = lintArticle({ ...CLEAN, bodyMdx: '<img src="/media/image.webp" />' });
    expect(jsx.map((issue) => issue.rule)).toContain("image-alt");
  });

  it("flags vague link text and an empty target", () => {
    const issues = lintArticle({
      ...CLEAN,
      bodyMdx: "[Cliquez ici](/premier-article/)\n\n[a]()",
    });
    const rules = issues.map((issue) => issue.rule);
    expect(rules).toContain("link-text");
    expect(rules).toContain("link-empty");
  });

  it("reports invalid MDX instead of throwing", () => {
    const issues = lintArticle({ ...CLEAN, bodyMdx: "# {unclosed" });
    expect(issues.map((issue) => issue.rule)).toContain("mdx-invalid");
  });
});

describe("links", () => {
  const body =
    '[Interne](/premier-article/)\n\n[Externe](https://example.com/page)\n\n[Ancre](#section)\n\n<a href="/categorie/theologie/">Catégorie</a>';

  it("splits internal and external links, and skips anchors", () => {
    const links = collectContentLinks(body);
    expect(links.internal.map((link) => link.href)).toEqual([
      "/premier-article/",
      "/categorie/theologie/",
    ]);
    expect(links.external.map((link) => link.href)).toEqual(["https://example.com/page"]);
  });

  it("finds broken internal links, resolving relative paths", () => {
    const broken = findBrokenInternalLinks(
      [
        {
          slug: "article",
          bodyMdx: "[ok](/b/)\n\n[bad](/missing/)\n\n[rel](../c/)\n\n[media](/media/x.webp)",
        },
      ],
      ["/b/", "/c/"],
    );
    expect(broken.map((link) => link.path)).toEqual(["/missing/"]);
    expect(broken[0]?.articleSlug).toBe("article");
  });
});
