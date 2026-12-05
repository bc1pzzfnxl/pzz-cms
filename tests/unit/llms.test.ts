import type { SiteConfig } from "@pzz-cms/core";
import { renderLlmsTxt } from "@pzz-cms/core";
import { describe, expect, it } from "vitest";

const site: SiteConfig = {
  name: "Example",
  url: "https://example.com",
  description: "A test blog.",
  tagline: "Test",
  locale: "en",
  logo: "https://example.com/logo.png",
  defaultCover: "https://example.com/cover.webp",
  author: {
    name: "Author",
    url: "https://example.com",
    bio: "Bio.",
    sameAs: [],
  },
};

describe("renderLlmsTxt", () => {
  it("lists the stable entry points", () => {
    const txt = renderLlmsTxt(site, []);

    expect(txt).toContain("# Example");
    expect(txt).toContain("https://example.com/sitemap-index.xml");
    expect(txt).toContain("https://example.com/llms-full.txt");
    expect(txt).toContain("https://example.com/feed.json");
    expect(txt).not.toContain("## Articles");
  });

  it("lists published articles", () => {
    const txt = renderLlmsTxt(site, [
      { slug: "premier-article", title: "Premier article" },
      { slug: "second-article", title: "Second article" },
    ]);

    expect(txt).toContain("## Articles");
    expect(txt).toContain("- [Premier article](https://example.com/premier-article/)");
    expect(txt).toContain("([Markdown](https://example.com/premier-article.md))");
    expect(txt).toContain("- [Second article](https://example.com/second-article/)");
  });

  it("lists documents and categories", () => {
    const txt = renderLlmsTxt(
      site,
      [],
      [{ slug: "programme", title: "Programme" }],
      [{ slug: "theologie", title: "Théologie" }],
    );

    expect(txt).toContain("## Documents");
    expect(txt).toContain("- [Programme](https://example.com/programme/)");
    expect(txt).toContain("## Categories");
    expect(txt).toContain("- [Théologie](https://example.com/categorie/theologie/)");
  });
});
