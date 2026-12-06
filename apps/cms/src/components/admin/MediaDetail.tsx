import { convertToWebp, convertToWebpVariants, MEDIA_VARIANT_WIDTHS } from "@pzz-cms/core";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useRef, useState } from "react";
import { toApiError } from "../../lib/client";
import { confirmAction } from "../../lib/confirm";

interface Media {
  id: string;
  r2Key: string;
  width: number | null;
  height: number | null;
  alt: string | null;
  createdAt: string;
}

interface Props {
  media: Media;
  usage: number;
  articles: number;
  publishedArticles: number;
  documents: number;
  snippets: number;
  revisions: number;
  identity: boolean;
}

const toast = (message: string, kind: "success" | "danger" = "success") =>
  (window as Window & { toast?: (message: string, kind?: string) => void }).toast?.(message, kind);

export default function MediaDetail({
  media,
  usage,
  articles,
  publishedArticles,
  documents,
  snippets,
  revisions,
  identity,
}: Props) {
  const [alt, setAlt] = useState(media.alt ?? "");
  const [savedAlt, setSavedAlt] = useState(media.alt ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const dirty = alt.trim() !== savedAlt;

  async function saveAlt() {
    if (busy || !dirty) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/admin/api/media/${media.r2Key}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ alt: alt.trim() || null }),
      });
      if (!res.ok) throw new Error((await toApiError(res)).message);
      setSavedAlt(alt.trim());
      toast("Alt text saved.");
      setMessage("Alt text saved.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  function impact(): string {
    const parts: string[] = [];
    if (articles > 0) {
      const published = publishedArticles > 0 ? ` (${publishedArticles} published)` : "";
      parts.push(`${articles} article${articles === 1 ? "" : "s"}${published}`);
    }
    if (documents > 0) parts.push(`${documents} document${documents === 1 ? "" : "s"}`);
    if (snippets > 0) parts.push(`${snippets} snippet${snippets === 1 ? "" : "s"}`);
    if (identity) parts.push("the site identity");
    if (revisions > 0) parts.push(`${revisions} saved revision${revisions === 1 ? "" : "s"}`);
    return parts.length > 0 ? parts.join(", ") : "nothing yet";
  }

  async function replace(file: File) {
    if (busy) return;
    setError(null);
    setMessage(null);

    const confirmed = await confirmAction({
      title: "Replace this image?",
      description: `The new file gets a new URL. It will be rewritten in ${impact()}, then the old file is deleted.`,
      confirmLabel: "Replace image",
    });
    if (!confirmed) {
      if (fileRef.current) fileRef.current.value = "";
      return;
    }

    setBusy(true);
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
      form.append("oldKey", media.r2Key);
      form.append("width", String(width));
      form.append("height", String(height));
      form.append("alt", alt.trim());
      form.append("confirm", "true");

      const res = await fetch("/admin/api/media/replace/", { method: "POST", body: form });
      if (!res.ok) throw new Error((await toApiError(res)).message);
      const data = (await res.json()) as { key: string };
      toast("Image replaced. Opening the new file.");
      window.location.href = `/admin/media/${data.key}`;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      if (fileRef.current) fileRef.current.value = "";
      setBusy(false);
    }
  }

  async function remove() {
    if (busy) return;
    const warning =
      revisions > 0
        ? ` ${revisions} saved revision${revisions === 1 ? "" : "s"} still point at it: restoring one will show a broken image.`
        : "";
    const confirmed = await confirmAction({
      title: "Delete this image?",
      description: `The file and its variants are deleted from R2. This cannot be undone.${warning}`,
      confirmLabel: "Delete image",
    });
    if (!confirmed) return;

    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/admin/api/media/${media.r2Key}`, { method: "DELETE" });
      if (!res.ok) throw new Error((await toApiError(res)).message);
      toast("Image deleted.");
      window.location.href = "/admin/media/";
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      setBusy(false);
    }
  }

  const inUse = usage > 0;

  return (
    <div className="space-y-4">
      <div className="card p-4">
        <Field name="alt">
          <FieldLabel className="field-label">Alt text</FieldLabel>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              data-testid="media-detail-alt"
              className="input"
              value={alt}
              placeholder="Describe the image: subject, source, date"
              onChange={(event) => setAlt(event.target.value)}
            />
            <button
              type="button"
              data-testid="media-detail-alt-save"
              className="btn btn-primary"
              disabled={busy || !dirty}
              onClick={() => void saveAlt()}
            >
              Save alt
            </button>
          </div>
          <p className="field-help">
            Stored with the image; the detail page and the copy actions use it. Alternative text in
            an article body is still written in the MDX.
          </p>
        </Field>
      </div>

      <div className="card p-4">
        <p className="text-[15px] font-medium">Replace the file</p>
        <p className="mt-1 text-[13px] text-muted-foreground">
          Used by {impact()}. The new image is uploaded under a new URL, every reference is
          rewritten, and the old R2 objects are deleted. Saved article revisions are rewritten too,
          so a restore keeps a working image.
        </p>
        <input
          ref={fileRef}
          id="replace-file"
          type="file"
          accept="image/*"
          className="sr-only"
          disabled={busy}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void replace(file);
          }}
        />
        <label
          htmlFor="replace-file"
          className={`btn btn-outline mt-3 inline-flex ${busy ? "pointer-events-none opacity-60" : ""}`}
        >
          Choose a replacement…
        </label>
        {busy && <p className="mt-2 text-xs text-muted-foreground">Uploading and rewriting…</p>}
      </div>

      <div className="card p-4">
        <p className="text-[15px] font-medium">Delete</p>
        <p className="mt-1 text-[13px] text-muted-foreground">
          {inUse
            ? "This image is still used by content. Replace it, or remove its references first."
            : "Only an unused image can be deleted. The file and its 480 / 800 / 1200 variants leave R2."}
        </p>
        <button
          type="button"
          data-testid="media-detail-delete"
          className="btn btn-ghost mt-3 text-destructive"
          disabled={busy || inUse}
          onClick={() => void remove()}
        >
          Delete image
        </button>
      </div>

      {message && (
        <p role="status" className="text-sm text-muted-foreground">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
    </div>
  );
}
