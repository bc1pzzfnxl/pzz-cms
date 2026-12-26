import { convertToWebp, convertToWebpVariants, MEDIA_VARIANT_WIDTHS } from "@pzz-cms/core";

export interface PreparedMediaUpload {
  form: FormData;
  width: number;
  height: number;
}

/**
 * Convert an image to WebP in the browser and build the multipart payload the
 * admin media endpoints expect: the original, its smaller variants, dimensions
 * and alt text.
 */
export async function prepareMediaUpload(file: File, alt: string): Promise<PreparedMediaUpload> {
  const { blob, width, height } = await convertToWebp(file);
  const variants = await convertToWebpVariants(
    file,
    MEDIA_VARIANT_WIDTHS.filter((variantWidth) => variantWidth < width),
    0.85,
  );
  const form = new FormData();
  const name = `${file.name.replace(/\.[^.]+$/, "") || "image"}.webp`;
  form.append("file", new File([blob], name, { type: "image/webp" }));
  for (const variant of variants) {
    form.append(
      `variant-${variant.width}`,
      new File([variant.blob], `${name.replace(/\.webp$/, "")}-${variant.width}.webp`, {
        type: "image/webp",
      }),
    );
  }
  form.append("width", String(width));
  form.append("height", String(height));
  form.append("alt", alt);
  return { form, width, height };
}
