import { mdxComponents, normalizeMdxJsx, renderMdxToHtml } from "@pzz-cms/core";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Textarea } from "@ui-sdk/react/textarea";
import { useEffect, useState } from "react";
import { toApiError } from "../../lib/client";
import { confirmAction } from "../../lib/confirm";

type Snippet = {
  id: string;
  name: string;
  bodyMdx: string;
  createdAt: string;
  updatedAt: string;
};

interface Props {
  initial: Snippet[];
}

const componentNames = Object.keys(mdxComponents);

const toast = (message: string, kind: "success" | "danger" = "success") =>
  (window as Window & { toast?: (message: string, kind?: string) => void }).toast?.(message, kind);

/** Compile the snippet with the same compiler as the article page. */
function usePreview(body: string) {
  const [html, setHtml] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const rendered = await renderMdxToHtml(
          normalizeMdxJsx(body, componentNames),
          mdxComponents,
        );
        if (!cancelled) {
          setHtml(rendered);
          setError(null);
        }
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : String(cause));
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [body]);

  return { html, error };
}

function SnippetCard({
  snippet,
  onChanged,
}: {
  snippet: Snippet;
  onChanged: (snippet: Snippet | null) => void;
}) {
  const [name, setName] = useState(snippet.name);
  const [body, setBody] = useState(snippet.bodyMdx);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const { html, error } = usePreview(body);

  const dirty = name !== snippet.name || body !== snippet.bodyMdx;

  async function save() {
    if (busy || !dirty) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/admin/api/snippets/${snippet.id}/`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: name.trim(), bodyMdx: body }),
      });
      if (!res.ok) throw new Error((await toApiError(res)).message);
      const saved = (await res.json()) as Snippet;
      toast("Snippet saved.");
      onChanged(saved);
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    const yes = await confirmAction({
      title: "Delete this snippet?",
      description: "Articles that already inserted it keep their copy. This cannot be undone.",
      confirmLabel: "Delete snippet",
    });
    if (!yes) return;

    const res = await fetch(`/admin/api/snippets/${snippet.id}/`, { method: "DELETE" });
    if (!res.ok) {
      setMessage((await toApiError(res)).message);
      return;
    }
    toast("Snippet deleted.");
    onChanged(null);
  }

  return (
    <section className="card p-4" data-testid="snippet-card" data-snippet-id={snippet.id}>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2">
          <Field name="name">
            <FieldLabel className="field-label">Name</FieldLabel>
            <Input
              data-testid="snippet-card-name"
              className="input"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <Field name="bodyMdx">
            <FieldLabel className="field-label">MDX</FieldLabel>
            <Textarea
              data-testid="snippet-card-body"
              className="textarea font-mono text-[13px]"
              rows={8}
              value={body}
              onChange={(event) => setBody(event.target.value)}
            />
          </Field>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="snippet-save"
              className="btn btn-primary btn-sm"
              disabled={busy || !dirty}
              onClick={() => void save()}
            >
              Save
            </button>
            <button
              type="button"
              data-testid="snippet-delete"
              className="btn btn-ghost btn-sm text-destructive"
              disabled={busy}
              onClick={() => void remove()}
            >
              Delete
            </button>
            {message && <span className="text-xs text-destructive">{message}</span>}
          </div>
        </div>

        <div className="min-w-0">
          <span className="field-label">Preview</span>
          <div
            className="mdx-preview mt-1 min-h-24 rounded-md border p-3"
            // biome-ignore lint/security/noDangerouslySetInnerHtml: compiled locally from the author's own MDX
            dangerouslySetInnerHTML={{ __html: html }}
          />
          {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
        </div>
      </div>
    </section>
  );
}

export default function SnippetManager({ initial }: Props) {
  const [snippets, setSnippets] = useState(initial);
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [issue, setIssue] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function refresh() {
    const res = await fetch("/admin/api/snippets/");
    if (res.ok) setSnippets((await res.json()) as Snippet[]);
  }

  async function create() {
    if (!name.trim() || busy) return;
    setBusy(true);
    setIssue(null);
    try {
      const res = await fetch("/admin/api/snippets/", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: name.trim(), bodyMdx: body }),
      });
      if (!res.ok) {
        const error = await toApiError(res);
        setIssue(error.issueFor("name") ?? error.message);
        return;
      }
      setName("");
      setBody("");
      toast("Snippet created.");
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <form
        className="card p-6"
        onSubmit={(event) => {
          event.preventDefault();
          void create();
        }}
      >
        <div className="text-[15px] font-medium">New snippet</div>
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          <Field name="name">
            <FieldLabel className="field-label">Name</FieldLabel>
            <Input
              data-testid="snippet-name"
              className="input"
              value={name}
              placeholder="Encart manuscrits"
              aria-invalid={issue ? true : undefined}
              onChange={(event) => setName(event.target.value)}
            />
            {issue && <p className="mt-1 text-xs text-destructive">{issue}</p>}
          </Field>
          <Field name="bodyMdx">
            <FieldLabel className="field-label">MDX</FieldLabel>
            <Textarea
              data-testid="snippet-body"
              className="textarea font-mono text-[13px]"
              rows={5}
              value={body}
              placeholder={'<Callout type="tip">\\n\\nTexte.\\n\\n</Callout>'}
              onChange={(event) => setBody(event.target.value)}
            />
          </Field>
        </div>
        <button
          type="submit"
          data-testid="snippet-create"
          disabled={busy}
          className="btn btn-primary mt-3"
        >
          Add
        </button>
      </form>

      {snippets.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="text-sm font-medium">No snippets yet</p>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Save a reusable block above; the article editor's Insert menu lists it.
          </p>
        </div>
      ) : (
        <div className="space-y-4" data-testid="snippet-list">
          {snippets.map((snippet) => (
            <SnippetCard
              key={snippet.id}
              snippet={snippet}
              onChanged={(saved) => {
                if (saved) {
                  setSnippets((rows) => rows.map((row) => (row.id === saved.id ? saved : row)));
                } else {
                  setSnippets((rows) => rows.filter((row) => row.id !== snippet.id));
                }
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
