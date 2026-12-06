import { parseArticleMirror, renderArticleMirror } from "@pzz-cms/core/mirror";
import { describe, expect, it } from "vitest";

const article = {
  id: "11111111-2222-4333-8444-555555555555",
  slug: "un-article-de-demonstration",
  title: "Un article de démonstration",
  description: "Une description de démonstration.",
  status: "published" as const,
  lang: "fr",
  publishedAt: "2026-07-04T00:00:00.000Z",
  updatedAt: "2026-09-06T00:00:00.000Z",
  imageKey: "images/exemple.webp",
  imageAlt: "Une image de démonstration",
  category: "theologie",
  series: "manuscrits",
  seriesOrder: 2,
  metaTitle: "Un titre meta de démonstration",
  metaDescription: "Une description meta de démonstration.",
  canonicalUrl: "/un-article-de-demonstration/",
  noindex: true,
  bodyMdx: "## Contexte\n\nUn texte.",
};

describe("content mirror", () => {
  it("round-trips an article through frontmatter", () => {
    const parsed = parseArticleMirror(renderArticleMirror(article));

    expect(parsed).toMatchObject({
      id: article.id,
      slug: article.slug,
      title: article.title,
      description: article.description,
      status: "published",
      lang: "fr",
      imageKey: article.imageKey,
      imageAlt: article.imageAlt,
      category: "theologie",
      series: "manuscrits",
      seriesOrder: 2,
      metaTitle: article.metaTitle,
      metaDescription: article.metaDescription,
      canonicalUrl: article.canonicalUrl,
      noindex: true,
    });
    expect(parsed.bodyMdx).toContain("## Contexte");
  });

  it("keeps drafts and missing images", () => {
    const parsed = parseArticleMirror(
      renderArticleMirror({ ...article, status: "draft", imageKey: null, imageAlt: null }),
    );

    expect(parsed.status).toBe("draft");
    expect(parsed.imageKey).toBeNull();
  });

  it("defaults a hand-written file to draft", () => {
    const parsed = parseArticleMirror("---\ntitle: Brouillon\nslug: brouillon\n---\n\nBody");
    expect(parsed.status).toBe("draft");
    expect(parsed.noindex).toBe(false);
  });

  it("accepts a hand-written date and rejects a reserved slug", () => {
    const parsed = parseArticleMirror(
      "---\ntitle: Publié\nslug: publie\ndate: 2026-12-05\nstatus: published\n---\n\nBody",
    );
    expect(parsed.publishedAt).toContain("2026-12-05");

    expect(() => parseArticleMirror("---\ntitle: Auteur\nslug: auteur\n---\n\nBody")).toThrow(
      /reserved/,
    );
  });

  it("accepts a slug-shaped stable id", () => {
    const parsed = parseArticleMirror(
      "---\nid: ancien-article\ntitle: Ancien article\nslug: ancien-article\n---\n\nBody",
    );
    expect(parsed.id).toBe("ancien-article");
  });

  it("rejects a file without a title", () => {
    expect(() => parseArticleMirror("---\nslug: x\n---\n\nBody")).toThrow(/title/);
  });
});
