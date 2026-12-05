import { slugify, uniqueSlug } from "@pzz-cms/core";
import { describe, expect, it } from "vitest";

describe("slugify", () => {
  it("removes accents and lowercases", () => {
    expect(slugify("Un article de démonstration")).toBe("un-article-de-demonstration");
  });

  it("produces pure ASCII kebab-case", () => {
    expect(slugify("Café, thé & entreprise !")).toBe("cafe-the-entreprise");
  });

  it("drops apostrophes without a dash", () => {
    expect(slugify("L'appel d'été")).toBe("lappel-dete");
  });

  it("collapses separators and trims dashes", () => {
    expect(slugify("  --Hello   World--  ")).toBe("hello-world");
  });

  it("handles an empty result", () => {
    expect(slugify("!!!")).toBe("");
  });
});

describe("uniqueSlug", () => {
  it("returns the base when it is free", () => {
    expect(uniqueSlug("hello", [])).toBe("hello");
  });

  it("appends a counter when taken", () => {
    expect(uniqueSlug("hello", ["hello"])).toBe("hello-2");
    expect(uniqueSlug("hello", ["hello", "hello-2"])).toBe("hello-3");
  });

  it("falls back to 'article' for an empty base", () => {
    expect(uniqueSlug("", [])).toBe("article");
  });
});
