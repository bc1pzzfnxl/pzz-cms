import {
  blogPostingSchema,
  breadcrumbSchema,
  collectionPageSchema,
  personSchema,
  resolveArticleMeta,
  site,
  websiteSchema,
} from "@pzz-cms/core";
import { describe, expect, it } from "vitest";

describe("seo schemas", () => {
  it("builds a WebSite schema", () => {
    const schema = websiteSchema(site);
    expect(schema["@type"]).toBe("WebSite");
    expect(schema.url).toBe(site.url);
    expect(schema.inLanguage).toBe(site.locale);
    expect(schema.publisher.logo.url).toBe(site.logo);
  });

  it("builds a BlogPosting schema", () => {
    const schema = blogPostingSchema({
      title: "Un article de démonstration",
      description: "Résumé.",
      url: "https://example.com/un-article-de-demonstration/",
      image: "https://example.com/images/default-cover.webp",
      locale: "fr",
      publishedAt: "2026-01-02T00:00:00Z",
      modifiedAt: "2026-03-04T00:00:00Z",
      author: { name: "example", url: site.url },
      publisher: { name: site.name, url: site.url, logo: site.logo },
    });

    expect(schema["@type"]).toBe("BlogPosting");
    expect(schema.headline).toBe("Un article de démonstration");
    expect(schema.datePublished).toBe("2026-01-02T00:00:00Z");
    expect(schema.dateModified).toBe("2026-03-04T00:00:00Z");
    expect(schema.mainEntityOfPage["@id"]).toBe(schema.url);
  });

  it("falls back to publishedAt for dateModified", () => {
    const schema = blogPostingSchema({
      title: "T",
      description: "D",
      url: "https://example.com/t/",
      image: "https://example.com/i.webp",
      locale: "fr",
      publishedAt: "2026-01-02T00:00:00Z",
      modifiedAt: null,
      author: { name: "a", url: "https://example.com" },
      publisher: { name: "a", url: "https://example.com", logo: "https://example.com/l.png" },
    });
    expect(schema.dateModified).toBe("2026-01-02T00:00:00Z");
  });

  it("builds a BreadcrumbList with home then article", () => {
    const schema = breadcrumbSchema(site, "Titre", "https://example.com/titre/");
    expect(schema["@type"]).toBe("BreadcrumbList");
    expect(schema.itemListElement).toHaveLength(2);
    expect(schema.itemListElement[0]).toMatchObject({
      position: 1,
      name: site.name,
      item: site.url,
    });
    expect(schema.itemListElement[1]).toMatchObject({ position: 2, name: "Titre" });
  });

  it("builds a CollectionPage with an ItemList", () => {
    const schema = collectionPageSchema({
      name: "Bible",
      description: "Études bibliques.",
      url: "https://example.com/categorie/bible/",
      locale: "fr",
      articles: [
        { title: "Premier", url: "https://example.com/premier/" },
        { title: "Second", url: "https://example.com/second/" },
      ],
    });

    expect(schema["@type"]).toBe("CollectionPage");
    expect(schema.mainEntity["@type"]).toBe("ItemList");
    expect(schema.mainEntity.itemListElement).toHaveLength(2);
    expect(schema.mainEntity.itemListElement[1]).toMatchObject({ position: 2, name: "Second" });
  });

  it("builds a Person schema for the author", () => {
    const schema = personSchema(site);
    expect(schema["@type"]).toBe("Person");
    expect(schema.name).toBe(site.author.name);
    expect(Array.isArray(schema.sameAs)).toBe(true);
  });
});

describe("resolveArticleMeta", () => {
  const base = {
    title: "Titre visible",
    description: "Résumé visible.",
    slug: "titre-visible",
    metaTitle: null,
    metaDescription: null,
    canonicalUrl: null,
    noindex: false,
  };

  it("falls back to the article fields and builds the article URL", () => {
    expect(resolveArticleMeta(base, site.url)).toEqual({
      title: "Titre visible",
      description: "Résumé visible.",
      canonical: new URL("/titre-visible/", site.url).href,
      noindex: false,
    });
  });

  it("uses the overrides and resolves a root-relative canonical", () => {
    const meta = resolveArticleMeta(
      {
        ...base,
        metaTitle: "Titre méta",
        metaDescription: "Description méta.",
        canonicalUrl: "/canonique/",
      },
      site.url,
    );
    expect(meta.title).toBe("Titre méta");
    expect(meta.description).toBe("Description méta.");
    expect(meta.canonical).toBe(new URL("/canonique/", site.url).href);
  });

  it("keeps an absolute canonical and propagates noindex", () => {
    const meta = resolveArticleMeta(
      { ...base, canonicalUrl: "https://elsewhere.example/article/", noindex: true },
      site.url,
    );
    expect(meta.canonical).toBe("https://elsewhere.example/article/");
    expect(meta.noindex).toBe(true);
  });
});
