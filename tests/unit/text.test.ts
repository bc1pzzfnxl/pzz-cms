import { countWords, hasImageWithoutAlt, readingMinutes } from "@pzz-cms/core";
import { describe, expect, it } from "vitest";

describe("countWords", () => {
  it("returns zero for empty or whitespace-only input", () => {
    expect(countWords("")).toBe(0);
    expect(countWords("   \n\t ")).toBe(0);
  });

  it("counts prose words and ignores Markdown markers", () => {
    expect(countWords("Bonjour le monde")).toBe(3);
    expect(countWords("# Titre\n\nUn **mot** en gras.")).toBe(5);
  });

  it("drops code fences and keeps link labels", () => {
    const body = "Un [lien](https://example.com) utile.\n\n```ts\nconst x = 1;\n```";
    expect(countWords(body)).toBe(3);
  });

  it("drops JSX wrappers and image syntax", () => {
    expect(countWords('<Callout type="info">Trois mots ici</Callout>')).toBe(3);
    expect(countWords("![Une image](/media/x.webp)")).toBe(0);
  });
});

describe("readingMinutes", () => {
  it("never returns less than one minute", () => {
    expect(readingMinutes(0)).toBe(1);
    expect(readingMinutes(200)).toBe(1);
    expect(readingMinutes(201)).toBe(2);
  });
});

describe("hasImageWithoutAlt", () => {
  it("accepts an image with alt text", () => {
    expect(hasImageWithoutAlt("![Une mosaïque](/media/x.webp)")).toBe(false);
  });

  it("flags an empty Markdown alt", () => {
    expect(hasImageWithoutAlt("![](/media/x.webp)")).toBe(true);
    expect(hasImageWithoutAlt("![   ](/media/x.webp)")).toBe(true);
  });

  it("flags a raw img without alt or with an empty one", () => {
    expect(hasImageWithoutAlt('<img src="/media/x.webp">')).toBe(true);
    expect(hasImageWithoutAlt('<img src="/media/x.webp" alt="">')).toBe(true);
    expect(hasImageWithoutAlt('<img src="/media/x.webp" alt="Ravenne">')).toBe(false);
  });

  it("returns false when there is no image", () => {
    expect(hasImageWithoutAlt("Un texte sans image.")).toBe(false);
  });
});
