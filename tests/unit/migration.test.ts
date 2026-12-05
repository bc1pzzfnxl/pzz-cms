import {
  deriveDescription,
  mediaKeyFromImageUrl,
  parseArticleFile,
  referencedImages,
  rewriteImageUrls,
  slugFromFilename,
  toInsertSql,
} from "@pzz-cms/core/migration";
import { describe, expect, it } from "vitest";

const RAW = `---
title: Un article de démonstration
author: example
date: '2026-07-03T00:00:00.000Z'
dateModified: '2026-09-06'
image: 'https://example.com/images/exemple.webp'
imageAlt: Une image de démonstration
---

## Contexte

Un texte d'introduction assez long pour servir de description par défaut dans le résumé généré automatiquement par la migration.

![Une image](/images/exemple.webp)
`;

describe("slugFromFilename", () => {
  it("drops the extension", () => {
    expect(slugFromFilename("un-article-de-demonstration.md")).toBe("un-article-de-demonstration");
  });
});

describe("mediaKeyFromImageUrl", () => {
  it("extracts a media key from an absolute URL", () => {
    expect(mediaKeyFromImageUrl("https://example.com/images/exemple.webp")).toBe(
      "images/exemple.webp",
    );
  });

  it("returns null when there is no image", () => {
    expect(mediaKeyFromImageUrl(undefined)).toBeNull();
  });
});

describe("rewriteImageUrls", () => {
  it("rewrites /images/ to the media route with a trailing slash", () => {
    expect(rewriteImageUrls("![x](/images/a.webp)")).toBe("![x](/media/images/a.webp/)");
  });
});

describe("referencedImages", () => {
  it("collects unique media keys", () => {
    expect(referencedImages("a /images/x.webp b /images/x.webp c /images/y.webp")).toEqual([
      "images/x.webp",
      "images/y.webp",
    ]);
  });
});

describe("deriveDescription", () => {
  it("strips markdown and truncates", () => {
    const description = deriveDescription(`# Titre\n\nUn **texte** long.`);
    expect(description).toBe("Titre Un texte long.");
  });

  it("adds an ellipsis past the limit", () => {
    const description = deriveDescription("a".repeat(200), 10);
    expect(description).toBe(`${"a".repeat(10)}…`);
  });
});

describe("parseArticleFile", () => {
  it("maps frontmatter to a published article", () => {
    const { article, images, coverAlt } = parseArticleFile("un-article-de-demonstration.md", RAW);

    expect(article.slug).toBe("un-article-de-demonstration");
    expect(article.id).toBe("un-article-de-demonstration");
    expect(article.title).toBe("Un article de démonstration");
    expect(article.status).toBe("published");
    expect(article.ogImageKey).toBe("images/exemple.webp");
    expect(article.publishedAt).toBe("2026-07-03T00:00:00.000Z");
    expect(article.updatedAt).toBe("2026-09-06T00:00:00.000Z");
    expect(article.bodyMdx).toContain("/media/images/exemple.webp/");
    expect(images).toContain("images/exemple.webp");
    expect(coverAlt).toBe("Une image de démonstration");
  });
});

describe("toInsertSql", () => {
  it("escapes single quotes and emits inserts without a transaction", () => {
    const { article } = parseArticleFile("x.md", "---\ntitle: L'appel\n---\n\ncorps");
    article.bodyHtml = "<p>corps</p>";
    const sql = toInsertSql([article]);
    expect(sql).toContain("INSERT INTO articles");
    expect(sql).toContain("'L''appel'");
    expect(sql).not.toContain("BEGIN TRANSACTION");
  });
});
