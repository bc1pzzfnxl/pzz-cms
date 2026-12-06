import { convertToWebp, convertToWebpVariants, MEDIA_VARIANT_WIDTHS } from "@pzz-cms/core";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useState } from "react";
import { toApiError } from "../../lib/client";

/**
 * Standalone media upload: converts to WebP in the browser, generates the
 * width variants and posts everything to the existing media endpoint.
 */
export default function MediaUpload() {
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [alt, setAlt] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    try {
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
      form.append("alt", alt.trim());

      const res = await fetch("/admin/api/media/", { method: "POST", body: form });
      if (!res.ok) {
        const apiError = await toApiError(res);
        throw new Error(apiError.message);
      }
      window.location.reload();
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : String(uploadError));
    } finally {
      setBusy(false);
    }
  }

  const takeFile = (file: File | undefined) => {
    if (file) void upload(file);
  };

  return (
    <div className="card p-4">
      <Field name="alt">
        <FieldLabel className="field-label">Alt text</FieldLabel>
        <Input
          data-testid="media-alt"
          className="input max-w-md"
          value={alt}
          placeholder="Describe the image: subject, source, date"
          onChange={(event) => setAlt(event.target.value)}
        />
        <p className="field-help max-w-md">
          Stored with the image and reused by the site and the Markdown copy.
        </p>
      </Field>

      <label
        className={`dropzone mt-3 block ${
          busy ? "pointer-events-none opacity-60" : dragging ? "border-foreground bg-muted/60" : ""
        }`}
        onDragOver={(event) => {
          event.preventDefault();
          if (!busy) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (busy) return;
          takeFile(event.dataTransfer.files?.[0]);
        }}
      >
        <input
          id="media-file"
          type="file"
          accept="image/*"
          className="hidden"
          disabled={busy}
          onChange={(event) => {
            takeFile(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        {busy
          ? "Converting and uploading…"
          : dragging
            ? "Drop to upload"
            : "Drop an image or click — converted to WebP in the browser"}
      </label>
      <p className="field-help">
        1 MB maximum after conversion; 480 / 800 / 1200 variants are generated on upload.
      </p>

      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
    </div>
  );
}
