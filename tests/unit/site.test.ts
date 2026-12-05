import {
  normalizeSiteAsset,
  normalizeSiteConfig,
  normalizeSiteUrl,
  parseSiteConfig,
  site,
  siteAssetUrl,
  validateSiteConfig,
} from "@pzz-cms/core";
import { describe, expect, it } from "vitest";

describe("site identity", () => {
  it("normalizes a canonical origin and rejects paths", () => {
    expect(normalizeSiteUrl("https://example.com/")).toBe("https://example.com");
    expect(normalizeSiteUrl("https://example.com/blog")).toBeNull();
    expect(normalizeSiteUrl("ftp://example.com")).toBeNull();
    expect(normalizeSiteUrl("example.com")).toBeNull();
  });

  it("accepts absolute assets and root-relative paths", () => {
    expect(normalizeSiteAsset("https://cdn.example.com/logo.png")).toBe(
      "https://cdn.example.com/logo.png",
    );
    expect(normalizeSiteAsset("/media/images/logo.webp/")).toBe("/media/images/logo.webp/");
    expect(normalizeSiteAsset("logo.png")).toBeNull();
    expect(siteAssetUrl(site, "/logo.png")).toBe("https://example.com/logo.png");
  });

  it("validates the form shape", () => {
    const valid = {
      ...site,
      url: "https://example.com",
      author: { ...site.author, url: "https://example.com" },
    };
    expect(validateSiteConfig(valid)).toEqual([]);
    expect(validateSiteConfig({ ...valid, url: "https://example.com/blog" })).toContainEqual({
      path: "url",
      message: "Use an absolute http(s) origin, for example https://example.com.",
    });
    expect(validateSiteConfig({ ...valid, contactEmail: "nope" })).toContainEqual({
      path: "contactEmail",
      message: "The contact email is invalid.",
    });
    expect(validateSiteConfig({ ...valid, author: { ...valid.author, sameAs: ["nope"] } })).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: "author.sameAs.0" })]),
    );
  });

  it("merges partial overrides over the defaults", () => {
    const resolved = normalizeSiteConfig({
      name: "Mon blog",
      url: "https://blog.example",
      description: "",
      author: { name: "Auteur", sameAs: ["https://x.example/", "https://x.example"] },
    });
    expect(resolved.name).toBe("Mon blog");
    expect(resolved.url).toBe("https://blog.example");
    expect(resolved.description).toBe("");
    expect(resolved.author.name).toBe("Auteur");
    expect(resolved.author.sameAs).toEqual(["https://x.example/"]);
    expect(resolved.logo).toBe(site.logo);
  });

  it("falls back to defaults on invalid JSON", () => {
    expect(parseSiteConfig("{not json")).toEqual(site);
    expect(parseSiteConfig(null)).toEqual(site);
  });
});
