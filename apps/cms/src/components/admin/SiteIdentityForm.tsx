import type { SiteConfig } from "@pzz-cms/core";
import { confirm } from "@ui-sdk/react/alert-dialog";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { OverlayHost } from "@ui-sdk/react/overlays";
import { Textarea } from "@ui-sdk/react/textarea";
import { useEffect, useState } from "react";
import { toApiError } from "../../lib/client";

interface Props {
  initial: SiteConfig;
}

const toast = (message: string, kind: "success" | "danger" = "success") =>
  (window as Window & { toast?: (message: string, kind?: string) => void }).toast?.(message, kind);

const normalize = (site: SiteConfig): SiteConfig => ({
  ...site,
  name: site.name.trim(),
  tagline: site.tagline.trim(),
  description: site.description.trim(),
  url: site.url.trim(),
  locale: site.locale.trim(),
  contactEmail: site.contactEmail.trim(),
  logo: site.logo.trim(),
  defaultCover: site.defaultCover.trim(),
  author: {
    ...site.author,
    name: site.author.name.trim(),
    url: site.author.url.trim(),
    bio: site.author.bio.trim(),
    sameAs: site.author.sameAs.map((line) => line.trim()).filter(Boolean),
  },
});

const resolveLogo = (site: SiteConfig) => {
  const raw = site.logo.trim();
  if (!raw) return null;
  try {
    return new URL(raw, site.url || "http://localhost").href;
  } catch {
    return raw;
  }
};

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .map((word) => word[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase() || "pz";

export default function SiteIdentityForm({ initial }: Props) {
  const [site, setSite] = useState<SiteConfig>(initial);
  const [saved, setSaved] = useState<SiteConfig>(initial);
  const [busy, setBusy] = useState(false);
  const [logoState, setLogoState] = useState<{ src: string; ok: boolean } | null>(null);

  const dirty = JSON.stringify(site) !== JSON.stringify(saved);
  const logoSrc = resolveLogo(site);
  const logoReady = Boolean(logoSrc && logoState?.src === logoSrc && logoState.ok);

  useEffect(() => {
    if (!logoSrc) {
      setLogoState(null);
      return;
    }
    let cancelled = false;
    const image = new Image();
    image.onload = () => {
      if (!cancelled) setLogoState({ src: logoSrc, ok: true });
    };
    image.onerror = () => {
      if (!cancelled) setLogoState({ src: logoSrc, ok: false });
    };
    image.src = logoSrc;
    return () => {
      cancelled = true;
    };
  }, [logoSrc]);

  const update = <K extends keyof SiteConfig>(key: K, value: SiteConfig[K]) => {
    setSite((current) => ({ ...current, [key]: value }));
  };

  const updateAuthor = (key: keyof SiteConfig["author"], value: string | string[]) => {
    setSite((current) => ({ ...current, author: { ...current.author, [key]: value } }));
  };

  async function save() {
    if (busy) return;

    const payload = normalize(site);
    setBusy(true);
    try {
      const response = await fetch("/admin/api/site/", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const error = await toApiError(response);
        toast(error.message, "danger");
        return;
      }
      setSite(payload);
      setSaved(payload);
      toast("Site identity saved.");
    } catch {
      toast("Network unavailable.", "danger");
    } finally {
      setBusy(false);
    }
  }

  async function reset() {
    const yes = await confirm({
      title: "Reset the site identity?",
      description: "The name, canonical URL, author and logo return to the template defaults.",
      confirmLabel: "Reset to defaults",
    });
    if (!yes) return;

    setBusy(true);
    try {
      const response = await fetch("/admin/api/site/", { method: "DELETE" });
      if (!response.ok) {
        const error = await toApiError(response);
        toast(error.message, "danger");
        return;
      }
      window.location.reload();
    } catch {
      toast("Network unavailable.", "danger");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight">Site identity</h1>
          <p className="mt-1 max-w-[680px] text-sm text-muted-foreground">
            Name, canonical URL, author, logo and social profiles. The public site reads this at
            every request: a save is live immediately, without a deploy.
          </p>
          <p className="mt-1 min-h-[18px] text-[12.5px] text-muted-foreground" aria-live="polite">
            {busy ? "Saving…" : dirty ? "Unsaved changes" : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="btn btn-ghost"
            data-testid="site-reset"
            disabled={busy}
            onClick={() => void reset()}
          >
            Reset to defaults
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            data-testid="site-save"
            disabled={busy || !dirty}
          >
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <div className="card space-y-4 p-6">
            <div className="text-[15px] font-medium">Identity</div>

            <Field name="name">
              <FieldLabel className="field-label">Site name</FieldLabel>
              <Input
                data-testid="site-name"
                className="input"
                value={site.name}
                required
                onChange={(event) => update("name", event.target.value)}
              />
            </Field>

            <Field name="tagline">
              <FieldLabel className="field-label">Tagline</FieldLabel>
              <Input
                data-testid="site-tagline"
                className="input"
                value={site.tagline}
                onChange={(event) => update("tagline", event.target.value)}
              />
            </Field>

            <Field name="description">
              <FieldLabel className="field-label">Default description</FieldLabel>
              <Textarea
                data-testid="site-description"
                className="textarea"
                rows={3}
                value={site.description}
                onChange={(event) => update("description", event.target.value)}
              />
            </Field>

            <div className="grid gap-4 md:grid-cols-2">
              <Field name="url">
                <FieldLabel className="field-label">Canonical URL</FieldLabel>
                <Input
                  data-testid="site-url"
                  className="input font-mono"
                  value={site.url}
                  required
                  onChange={(event) => update("url", event.target.value)}
                />
                <p className="field-help">
                  Origin only, e.g. https://example.com. Changing it updates canonicals, sitemap and
                  feeds immediately.
                </p>
              </Field>
              <Field name="locale">
                <FieldLabel className="field-label">Locale</FieldLabel>
                <Input
                  data-testid="site-locale"
                  className="input font-mono"
                  value={site.locale}
                  onChange={(event) => update("locale", event.target.value)}
                />
                <p className="field-help">
                  BCP 47, e.g. fr or fr-FR. It does not translate existing content.
                </p>
              </Field>
            </div>

            <Field name="contactEmail">
              <FieldLabel className="field-label">Contact email</FieldLabel>
              <Input
                data-testid="site-email"
                className="input"
                type="email"
                value={site.contactEmail}
                placeholder="Optional, shown in the footer"
                onChange={(event) => update("contactEmail", event.target.value)}
              />
            </Field>
          </div>

          <div className="card space-y-4 p-6">
            <div className="text-[15px] font-medium">Author</div>

            <div className="grid gap-4 md:grid-cols-2">
              <Field name="authorName">
                <FieldLabel className="field-label">Name</FieldLabel>
                <Input
                  data-testid="author-name"
                  className="input"
                  value={site.author.name}
                  required
                  onChange={(event) => updateAuthor("name", event.target.value)}
                />
              </Field>
              <Field name="authorUrl">
                <FieldLabel className="field-label">Profile URL</FieldLabel>
                <Input
                  data-testid="author-url"
                  className="input font-mono"
                  value={site.author.url}
                  required
                  onChange={(event) => updateAuthor("url", event.target.value)}
                />
              </Field>
            </div>

            <Field name="authorBio">
              <FieldLabel className="field-label">Bio</FieldLabel>
              <Textarea
                data-testid="author-bio"
                className="textarea"
                rows={3}
                value={site.author.bio}
                onChange={(event) => updateAuthor("bio", event.target.value)}
              />
            </Field>

            <Field name="authorSameAs">
              <FieldLabel className="field-label">Social profiles (one URL per line)</FieldLabel>
              <Textarea
                data-testid="author-same-as"
                className="textarea font-mono"
                rows={3}
                value={site.author.sameAs.join("\n")}
                onChange={(event) => updateAuthor("sameAs", event.target.value.split("\n"))}
              />
            </Field>
          </div>

          <div className="card space-y-4 p-6">
            <div className="text-[15px] font-medium">Logo and default cover</div>

            <Field name="logo">
              <FieldLabel className="field-label">Logo</FieldLabel>
              <Input
                data-testid="site-logo"
                className="input font-mono"
                value={site.logo}
                onChange={(event) => update("logo", event.target.value)}
              />
              <p className="field-help">Absolute URL or a path starting with /. Used by JSON-LD.</p>
            </Field>

            <Field name="defaultCover">
              <FieldLabel className="field-label">Default cover</FieldLabel>
              <Input
                data-testid="site-cover"
                className="input font-mono"
                value={site.defaultCover}
                onChange={(event) => update("defaultCover", event.target.value)}
              />
            </Field>
          </div>
        </div>

        <aside className="card p-5 xl:sticky xl:top-24">
          <div className="text-[12px] uppercase tracking-wide text-muted-foreground">Preview</div>
          <div className="mt-3 border-b pb-3">
            <div className="truncate text-[15px] font-medium" data-preview-name>
              {site.name || "Site name"}
            </div>
            <div className="truncate text-xs text-muted-foreground" data-preview-tagline>
              {site.tagline}
            </div>
          </div>
          <div className="mt-3 space-y-2 text-[13px]">
            <div className="truncate font-mono text-xs text-muted-foreground" data-preview-url>
              {site.url}
            </div>
            <p className="text-muted-foreground" data-preview-description>
              {site.description}
            </p>
            <div className="text-xs text-muted-foreground">
              <span data-preview-author>{site.author.name}</span>
              <span> · </span>
              <span data-preview-locale>{site.locale}</span>
            </div>
          </div>
          <div className="mt-4 flex h-24 items-center justify-center overflow-hidden rounded-md border bg-muted">
            {logoReady && logoSrc ? (
              <img
                data-preview-logo
                src={logoSrc}
                alt=""
                className="h-24 w-full object-contain p-3"
                onError={() => setLogoState({ src: logoSrc, ok: false })}
              />
            ) : (
              <div className="flex flex-col items-center gap-1 text-muted-foreground">
                <span className="grid size-10 place-items-center rounded-md border bg-background text-sm font-semibold text-foreground">
                  {initials(site.name)}
                </span>
                <span className="text-[11px]">No logo preview</span>
              </div>
            )}
          </div>
        </aside>
      </div>
      <OverlayHost />
    </form>
  );
}
