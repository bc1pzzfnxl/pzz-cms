import { slugify } from "./slug";

/** Object key for an uploaded image: `images/<slug>-<random>.webp`. */
export function mediaObjectKey(name: string, random: string): string {
  const base = slugify(name.replace(/\.[^.]+$/, "")) || "image";
  return `images/${base}-${random}.webp`;
}

/**
 * Public URL path for a media object key. Ends with a slash because the site
 * uses `trailingSlash: "always"`; the media route only matches with it.
 */
export function mediaPublicPath(r2Key: string): string {
  return `/media/${r2Key}/`;
}

/** Resized variants generated for an image; the original is kept untouched. */
export const MEDIA_VARIANT_WIDTHS = [480, 800, 1200] as const;

/** `sizes` for images inside the 680px article column. */
export const MEDIA_SIZES = "(max-width: 680px) 100vw, 680px";

/** `/images/x.webp` (or an absolute URL to it) becomes the media key `images/x.webp`. */
export function mediaKeyFromImageUrl(url: string | undefined): string | null {
  if (!url) return null;
  let pathname = url;
  try {
    pathname = url.startsWith("http") ? new URL(url).pathname : url;
  } catch {
    return null;
  }
  const match = pathname.match(/\/(?:media\/)?images\/(.+?)\/?$/);
  return match ? `images/${match[1]}` : null;
}

/** R2 key for a resized variant: `images/foo-abc@800.webp`. */
export function mediaVariantKey(r2Key: string, width: number): string {
  return r2Key.replace(/(\.[a-z0-9]+)$/i, `@${width}$1`);
}

/** Public path for a resized variant. */
export function mediaVariantPath(r2Key: string, width: number): string {
  return mediaPublicPath(mediaVariantKey(r2Key, width));
}

/** Variant widths smaller than the original. */
export function mediaVariantWidths(width?: number | null): number[] {
  if (!width) return [];
  return MEDIA_VARIANT_WIDTHS.filter((variant) => variant < width);
}

/** `srcset` for an image, with the variants and the original at its own width. */
export function mediaSrcSet(r2Key: string, width?: number | null): string | null {
  if (!width) return null;

  const entries = mediaVariantWidths(width).map(
    (variant) => `${mediaVariantPath(r2Key, variant)} ${variant}w`,
  );
  entries.push(`${mediaPublicPath(r2Key)} ${width}w`);

  return entries.join(", ");
}

export interface ImageDimensions {
  width: number;
  height: number;
}

/** Media keys referenced by `<img>` tags in an HTML fragment. */
export function mediaKeysInHtml(html: string): string[] {
  const keys = new Set<string>();
  for (const match of html.matchAll(/\/media\/(images\/[^"'\s>]+?)\/?(?=["'\s>])/g)) {
    keys.add(match[1]);
  }
  return [...keys];
}

/** Media keys referenced by Markdown/MDX (`/media/images/...`). */
export function mediaKeysInMarkdown(markdown: string): string[] {
  const keys = new Set<string>();
  for (const match of markdown.matchAll(/\/media\/(images\/[^"')\s]+?)\/?(?=["')\s>]|$)/g)) {
    keys.add(match[1]);
  }
  return [...keys];
}

/** Every R2 object belonging to a media original: the file and its variants. */
export function mediaObjectKeys(r2Key: string): string[] {
  return [r2Key, ...MEDIA_VARIANT_WIDTHS.map((width) => mediaVariantKey(r2Key, width))];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Regex matching a media key and its `@800` variants inside a text field. */
function mediaKeyPattern(r2Key: string): RegExp {
  const dot = r2Key.lastIndexOf(".");
  const stem = dot === -1 ? r2Key : r2Key.slice(0, dot);
  const extension = dot === -1 ? "" : r2Key.slice(dot);
  return new RegExp(`${escapeRegExp(stem)}(?:@(\\d+))?${escapeRegExp(extension)}`, "g");
}

/** True when a text field (MDX, HTML, JSON) references the key or a variant. */
export function hasMediaKey(text: string, r2Key: string): boolean {
  if (!text || !r2Key) return false;
  return mediaKeyPattern(r2Key).test(text);
}

/**
 * Replace a media key and its resized variants inside a text field (MDX, HTML,
 * JSON), keeping the surrounding URL form (`/media/…/`, absolute URL, `srcset`).
 */
export function replaceMediaKeyInText(text: string, r2Key: string, nextKey: string): string {
  if (!text || !r2Key || r2Key === nextKey) return text;
  return text.replace(mediaKeyPattern(r2Key), (match, width?: string) =>
    width ? mediaVariantKey(nextKey, Number(width)) : nextKey,
  );
}

/**
 * Replace a key in compiled HTML and drop the derived `width`/`height`/`srcset`
 * of the affected `<img>` tags. The site re-derives them from the media table at
 * render time (`optimizeBodyImages`), which is the only correct source once the
 * new image has different dimensions. The Worker cannot recompile MDX (the
 * compiler needs `eval`), so this is the server-side path used by a replacement.
 */
export function replaceMediaKeyInHtml(html: string, r2Key: string, nextKey: string): string {
  const replaced = replaceMediaKeyInText(html, r2Key, nextKey);
  return replaced.replace(/<img\b[^>]*>/gi, (tag) => {
    if (!hasMediaKey(tag, nextKey)) return tag;
    return tag.replace(/\s(?:width|height|srcset|sizes)=(?:"[^"]*"|'[^']*')/gi, "");
  });
}

/** Delete a media original and all its variants from R2. Missing objects are ignored. */
export async function deleteMediaObjects(
  bucket: { delete(key: string): Promise<void> },
  r2Key: string,
): Promise<void> {
  await Promise.all(mediaObjectKeys(r2Key).map((key) => bucket.delete(key)));
}

function mediaKeyFromSrc(src: string): string | null {
  const match = src.match(/\/media\/(images\/[^"'\s>]+?)\/?$/);
  return match ? match[1] : null;
}

/**
 * Wrap a standalone body image (the only child of its paragraph) in a figure
 * whose visible caption is its alt text. Images that already live in a figure
 * (the `Figure` component) and inline images inside prose are left alone.
 */
function addImageCaptions(html: string): string {
  return html.replace(
    /<p>(\s*)(<img\b[^>]*>)(\s*)<\/p>/gi,
    (match, before: string, img: string) => {
      const alt = img.match(/\balt="([^"]*)"/i)?.[1]?.trim();
      if (!alt) return match;
      return `<figure class="article-figure">${before}${img}<figcaption class="article-caption">${alt}</figcaption></figure>`;
    },
  );
}

/**
 * Add intrinsic dimensions, `srcset`/`sizes`, and lazy loading to body images,
 * so article pages have no layout shift and download the right size. Standalone
 * images also get a visible caption built from their alt text.
 * Idempotent: existing attributes are kept.
 */
export function optimizeBodyImages(html: string, dimensions: Map<string, ImageDimensions>): string {
  const optimized = html.replace(/<img\b[^>]*>/gi, (tag) => {
    const src = tag.match(/\bsrc="([^"]+)"/i)?.[1];
    const key = src ? mediaKeyFromSrc(src) : null;
    const dims = key ? dimensions.get(key) : undefined;

    let out = tag;
    if (dims && key) {
      if (!/\bwidth=/i.test(out)) out = out.replace(/<img\b/i, `<img width="${dims.width}"`);
      if (!/\bheight=/i.test(out)) out = out.replace(/<img\b/i, `<img height="${dims.height}"`);
      if (!/\bsrcset=/i.test(out)) {
        const srcset = mediaSrcSet(key, dims.width);
        if (srcset) out = out.replace(/<img\b/i, `<img srcset="${srcset}" sizes="${MEDIA_SIZES}"`);
      }
    }
    if (!/\bloading=/i.test(out)) out = out.replace(/<img\b/i, '<img loading="lazy"');
    if (!/\bdecoding=/i.test(out)) out = out.replace(/<img\b/i, '<img decoding="async"');
    return out;
  });

  return addImageCaptions(optimized);
}
