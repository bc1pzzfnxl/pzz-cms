import { DEFAULT_THEME, isHexColor, type SiteTheme, type ThemePalette } from "@pzz-cms/core";
import { Input } from "@ui-sdk/react/input";
import { type CSSProperties, useState } from "react";
import { toApiError } from "../../lib/client";

interface Props {
  initial: SiteTheme;
}

type Mode = "light" | "dark";

const TOKENS: { key: keyof ThemePalette; label: string; hint: string }[] = [
  { key: "background", label: "Background", hint: "Page background" },
  { key: "text", label: "Text", hint: "Body text" },
  { key: "heading", label: "Headings", hint: "Headings and site name" },
  { key: "muted", label: "Muted", hint: "Dates, captions, footer" },
  { key: "border", label: "Borders", hint: "Tables, separators" },
  { key: "link", label: "Links", hint: "Link colour" },
];

const MODES: { id: Mode; label: string; selector: string }[] = [
  { id: "light", label: "Light", selector: ":root" },
  { id: "dark", label: "Dark", selector: "html.dark-mode" },
];

const toast = (message: string, kind: "success" | "danger" = "success") =>
  (window as Window & { toast?: (message: string, kind?: string) => void }).toast?.(message, kind);

const draftsFrom = (theme: SiteTheme) => {
  const drafts: Record<string, string> = {};
  for (const mode of MODES) {
    for (const token of TOKENS) {
      drafts[`${mode.id}.${token.key}`] = theme[mode.id][token.key];
    }
  }
  return drafts;
};

const cloneTheme = (theme: SiteTheme): SiteTheme => ({
  light: { ...theme.light },
  dark: { ...theme.dark },
});

export default function AppearanceEditor({ initial }: Props) {
  const [theme, setTheme] = useState<SiteTheme>(cloneTheme(initial));
  const [saved, setSaved] = useState<SiteTheme>(cloneTheme(initial));
  const [drafts, setDrafts] = useState<Record<string, string>>(() => draftsFrom(initial));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [previewMode, setPreviewMode] = useState<Mode>("light");
  const [busy, setBusy] = useState(false);

  const dirty = JSON.stringify(theme) !== JSON.stringify(saved);
  const hasInvalid = Object.values(drafts).some((value) => !isHexColor(value));
  const palette = theme[previewMode];

  const setColor = (mode: Mode, key: keyof ThemePalette, value: string) => {
    setTheme((current) => ({ ...current, [mode]: { ...current[mode], [key]: value } }));
    setDrafts((current) => ({ ...current, [`${mode}.${key}`]: value }));
    setErrors((current) => {
      const next = { ...current };
      delete next[`${mode}.${key}`];
      return next;
    });
  };

  const setHex = (mode: Mode, key: keyof ThemePalette, value: string) => {
    const id = `${mode}.${key}`;
    setDrafts((current) => ({ ...current, [id]: value }));
    if (isHexColor(value)) {
      setTheme((current) => ({
        ...current,
        [mode]: { ...current[mode], [key]: value.toLowerCase() },
      }));
      setErrors((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
    }
  };

  const checkHex = (mode: Mode, key: keyof ThemePalette) => {
    const id = `${mode}.${key}`;
    if (isHexColor(drafts[id])) {
      setErrors((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
      return;
    }
    setErrors((current) => ({ ...current, [id]: "Use a #rrggbb colour." }));
  };

  function reset() {
    const defaults = cloneTheme(DEFAULT_THEME);
    setTheme(defaults);
    setDrafts(draftsFrom(defaults));
    setErrors({});
    toast("Defaults loaded. Publish to apply them.");
  }

  async function publish() {
    if (busy || hasInvalid) return;
    setBusy(true);
    try {
      const response = await fetch("/admin/api/theme/", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(theme),
      });
      if (!response.ok) {
        const error = await toApiError(response);
        toast(error.message, "danger");
        return;
      }
      setSaved(cloneTheme(theme));
      toast("Appearance published. The site now uses these colours.");
    } catch {
      toast("Network unavailable.", "danger");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight">Site appearance</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Six colours per mode. Nothing is applied before you publish.
          </p>
          <p className="mt-1 min-h-[18px] text-[12.5px] text-muted-foreground" aria-live="polite">
            {busy
              ? "Publishing…"
              : hasInvalid
                ? "Fix the invalid colour first."
                : dirty
                  ? "Unsaved changes"
                  : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="xl:hidden">
            <a href="#appearance-preview" className="btn btn-ghost">
              Preview
            </a>
          </div>
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={reset}>
            Reset
          </button>
          <button
            type="button"
            className="btn btn-primary"
            data-testid="theme-publish"
            disabled={busy || !dirty || hasInvalid}
            onClick={() => void publish()}
          >
            {busy ? "Publishing…" : "Publish"}
          </button>
        </div>
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-2">
        <div className="space-y-4">
          {MODES.map((mode) => (
            <div className="card p-6" key={mode.id}>
              <div className="flex items-center justify-between gap-3">
                <div className="text-[15px] font-medium">{mode.label} palette</div>
                <span className="font-mono text-xs text-muted-foreground">{mode.selector}</span>
              </div>
              <div className="mt-4 space-y-3">
                {TOKENS.map((token) => {
                  const id = `${mode.id}.${token.key}`;
                  return (
                    <div
                      key={id}
                      className="grid grid-cols-[36px_1fr] items-start gap-x-3 gap-y-1.5 md:grid-cols-[40px_1fr_110px]"
                    >
                      <input
                        type="color"
                        className="mt-0.5 h-9 w-9 cursor-pointer rounded-md border bg-transparent p-0.5 md:h-10 md:w-10"
                        data-testid={`token-${mode.id}-${token.key}`}
                        value={theme[mode.id][token.key]}
                        aria-label={`${token.label} — ${mode.label}`}
                        onChange={(event) => setColor(mode.id, token.key, event.target.value)}
                      />
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium">{token.label}</div>
                        <div className="text-[11.5px] leading-snug text-muted-foreground">
                          {token.hint}
                        </div>
                      </div>
                      <div className="col-start-2 md:col-start-3">
                        <Input
                          className="input font-mono text-xs"
                          data-testid={`hex-${mode.id}-${token.key}`}
                          value={drafts[id] ?? ""}
                          spellCheck={false}
                          maxLength={7}
                          aria-label={`${token.label} hex code — ${mode.label}`}
                          aria-invalid={errors[id] ? true : undefined}
                          onChange={(event) => setHex(mode.id, token.key, event.target.value)}
                          onBlur={() => checkHex(mode.id, token.key)}
                        />
                        {errors[id] && <p className="field-error">{errors[id]}</p>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div
          id="appearance-preview"
          className="card scroll-mt-24 overflow-hidden xl:sticky xl:top-[88px]"
        >
          <div className="flex items-center justify-between gap-3 border-b px-5 py-3">
            <div className="text-[15px] font-medium">Preview</div>
            <fieldset className="flex min-w-0 items-center gap-1 rounded-md border p-0.5">
              <legend className="sr-only">Preview mode</legend>
              {MODES.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  className={`btn btn-sm ${previewMode === mode.id ? "btn-primary" : "btn-ghost"}`}
                  aria-pressed={previewMode === mode.id}
                  onClick={() => setPreviewMode(mode.id)}
                >
                  {mode.label}
                </button>
              ))}
            </fieldset>
          </div>
          <div className="p-5">
            <div
              className="site-reading rounded-lg border p-6"
              data-preview
              style={
                {
                  "--site-bg": palette.background,
                  "--site-text": palette.text,
                  "--site-heading": palette.heading,
                  "--site-muted": palette.muted,
                  "--site-border": palette.border,
                  "--site-link": palette.link,
                  background: "var(--site-bg)",
                } as CSSProperties
              }
            >
              <h1 style={{ fontSize: "1.9rem", marginTop: 0 }}>The silence of words</h1>
              <div className="article-meta" style={{ marginTop: 0 }}>
                November 12, 2026 · 6 min read
              </div>
              <p>
                Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor
                incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud{" "}
                <a href="/" onClick={(event) => event.preventDefault()}>
                  exercitation ullamco
                </a>{" "}
                laboris nisi ut aliquip ex ea commodo consequat.
              </p>
              <h2>A section</h2>
              <p>
                Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu
                fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident.
              </p>
              <blockquote>
                <strong>Form follows meaning</strong>
                <em>— An attentive reader</em>
                <p>Sunt in culpa qui officia deserunt mollit anim id est laborum.</p>
              </blockquote>
              <table>
                <thead>
                  <tr>
                    <th>Chapter</th>
                    <th>Pages</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Opening</td>
                    <td>12</td>
                  </tr>
                  <tr>
                    <td>Development</td>
                    <td>48</td>
                  </tr>
                </tbody>
              </table>
              <p>
                A command: <code>bun run dev</code>, then a list:
              </p>
              <ul>
                <li>First point</li>
                <li>Second point</li>
              </ul>
            </div>
          </div>
          <p className="border-t px-5 py-3 text-[12px] text-muted-foreground">
            Rendered with the site reading styles (same CSS rules, same font).
          </p>
        </div>
      </div>
    </div>
  );
}
