import {
  deleteMediaObjects,
  hasMediaKey,
  mediaKeysInHtml,
  mediaKeysInMarkdown,
  mediaObjectKey,
  mediaObjectKeys,
  mediaPublicPath,
  mediaSrcSet,
  mediaVariantKey,
  mediaVariantPath,
  mediaVariantWidths,
  optimizeBodyImages,
  replaceMediaKeyInHtml,
  replaceMediaKeyInText,
} from "@pzz-cms/core";
import { describe, expect, it } from "vitest";

describe("mediaObjectKey", () => {
  it("builds an ASCII webp key from the file name", () => {
    expect(mediaObjectKey("Mon Image.PNG", "abc123")).toBe("images/mon-image-abc123.webp");
  });

  it("removes accents", () => {
    expect(mediaObjectKey("Forêt d'été.jpg", "x")).toBe("images/foret-dete-x.webp");
  });

  it("falls back to 'image' for an empty name", () => {
    expect(mediaObjectKey("!!!.png", "x")).toBe("images/image-x.webp");
  });
});

describe("mediaPublicPath", () => {
  it("prefixes the key with /media/ and a trailing slash", () => {
    expect(mediaPublicPath("images/a-x.webp")).toBe("/media/images/a-x.webp/");
  });
});

describe("mediaKeysInHtml", () => {
  it("collects the media keys referenced by img tags", () => {
    const html =
      '<p><img src="/media/images/a.webp/" alt="a"/></p><img src="/media/images/b.webp/">';
    expect(mediaKeysInHtml(html)).toEqual(["images/a.webp", "images/b.webp"]);
  });
});

describe("media variants", () => {
  it("builds variant keys and paths", () => {
    expect(mediaVariantKey("images/a-b.webp", 800)).toBe("images/a-b@800.webp");
    expect(mediaVariantPath("images/a-b.webp", 800)).toBe("/media/images/a-b@800.webp/");
  });

  it("only lists variants smaller than the original", () => {
    expect(mediaVariantWidths(1600)).toEqual([480, 800, 1200]);
    expect(mediaVariantWidths(600)).toEqual([480]);
    expect(mediaVariantWidths(400)).toEqual([]);
  });

  it("builds a srcset with the variants and the original", () => {
    expect(mediaSrcSet("images/a-b.webp", 1600)).toBe(
      "/media/images/a-b@480.webp/ 480w, /media/images/a-b@800.webp/ 800w, /media/images/a-b@1200.webp/ 1200w, /media/images/a-b.webp/ 1600w",
    );
    expect(mediaSrcSet("images/a-b.webp", null)).toBeNull();
  });
});

describe("optimizeBodyImages", () => {
  it("adds dimensions and lazy loading", () => {
    const dimensions = new Map([["images/a.webp", { width: 800, height: 600 }]]);
    const html = optimizeBodyImages('<img src="/media/images/a.webp/" alt="a"/>', dimensions);
    expect(html).toContain('width="800"');
    expect(html).toContain('height="600"');
    expect(html).toContain('loading="lazy"');
    expect(html).toContain('decoding="async"');
    expect(html).toContain('srcset="/media/images/a@480.webp/ 480w, /media/images/a.webp/ 800w"');
    expect(html).toContain('sizes="(max-width: 680px) 100vw, 680px"');
  });

  it("keeps existing attributes and leaves unknown images untouched", () => {
    const html = optimizeBodyImages('<img src="/other/x.png" loading="eager"/>', new Map());
    expect(html).toContain('loading="eager"');
    expect(html).not.toContain("width=");
  });

  it("turns a standalone image into a figure with its alt as caption", () => {
    const html = optimizeBodyImages(
      '<p><img src="/media/images/a.webp/" alt="Une légende"/></p>',
      new Map(),
    );
    expect(html).toContain('<figure class="article-figure">');
    expect(html).toContain('<figcaption class="article-caption">Une légende</figcaption>');
  });

  it("does not caption an image with an empty alt", () => {
    const html = optimizeBodyImages('<p><img src="/media/images/a.webp/" alt=""/></p>', new Map());
    expect(html).not.toContain("figcaption");
  });

  it("does not wrap inline images or images already in a figure", () => {
    const inline = optimizeBodyImages(
      '<p>Texte <img src="/media/images/a.webp/" alt="a"/> suite</p>',
      new Map(),
    );
    const inFigure = optimizeBodyImages(
      '<figure data-figure><img src="/media/images/a.webp/" alt="a"/></figure>',
      new Map(),
    );
    expect(inline).not.toContain("article-figure");
    expect(inFigure).not.toContain("article-figure");
  });
});

describe("mediaKeysInMarkdown", () => {
  it("collects keys from MDX image links", () => {
    const md = "![a](/media/images/a.webp/) and ![b](/media/images/b@800.webp/)";
    expect(mediaKeysInMarkdown(md)).toEqual(["images/a.webp", "images/b@800.webp"]);
  });
});

describe("mediaObjectKeys", () => {
  it("includes the original and every variant", () => {
    expect(mediaObjectKeys("images/a.webp")).toEqual([
      "images/a.webp",
      "images/a@480.webp",
      "images/a@800.webp",
      "images/a@1200.webp",
    ]);
  });

  it("deletes every object and ignores missing ones", async () => {
    const deleted: string[] = [];
    await deleteMediaObjects(
      {
        async delete(key: string) {
          deleted.push(key);
        },
      },
      "images/a.webp",
    );
    expect(deleted).toHaveLength(4);
    expect(deleted).toContain("images/a@800.webp");
  });
});

describe("replaceMediaKeyInText", () => {
  it("rewrites a Markdown link and a public URL", () => {
    expect(
      replaceMediaKeyInText(
        "![a](/media/images/a.webp/) and https://example.com/media/images/a.webp/",
        "images/a.webp",
        "images/b.webp",
      ),
    ).toBe("![a](/media/images/b.webp/) and https://example.com/media/images/b.webp/");
  });

  it("keeps the variant width in a srcset", () => {
    expect(
      replaceMediaKeyInText(
        "/media/images/a@480.webp/ 480w, /media/images/a@800.webp/ 800w, /media/images/a.webp/ 1600w",
        "images/a.webp",
        "images/b.webp",
      ),
    ).toBe(
      "/media/images/b@480.webp/ 480w, /media/images/b@800.webp/ 800w, /media/images/b.webp/ 1600w",
    );
  });

  it("leaves other keys and unrelated text alone", () => {
    expect(replaceMediaKeyInText("/media/images/aa.webp/", "images/a.webp", "images/b.webp")).toBe(
      "/media/images/aa.webp/",
    );
  });

  it("detects a key or one of its variants", () => {
    expect(hasMediaKey("/media/images/a.webp/", "images/a.webp")).toBe(true);
    expect(hasMediaKey("/media/images/a@800.webp/", "images/a.webp")).toBe(true);
    expect(hasMediaKey("/media/images/ab.webp/", "images/a.webp")).toBe(false);
  });
});

describe("replaceMediaKeyInHtml", () => {
  it("rewrites the source and drops stale dimensions for that image only", () => {
    const html =
      '<p><img src="/media/images/a.webp/" width="800" height="600" srcset="/media/images/a@480.webp/ 480w" sizes="680px" alt="A"></p>' +
      '<p><img src="/media/images/other.webp/" width="10" height="10" alt="Autre"></p>';

    const replaced = replaceMediaKeyInHtml(html, "images/a.webp", "images/b.webp");

    expect(replaced).toContain('src="/media/images/b.webp/"');
    expect(replaced).toContain('alt="A"');
    expect(replaced).not.toContain('width="800"');
    expect(replaced).not.toContain("a@480");
    expect(replaced).toContain(
      '<img src="/media/images/other.webp/" width="10" height="10" alt="Autre">',
    );
  });
});
