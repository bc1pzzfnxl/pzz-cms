import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useState } from "react";
import { toApiError } from "../../lib/client";
import { confirmAction } from "../../lib/confirm";
import { StatusBadge } from "../spectrumui/status-badge";

type Status = "draft" | "published";

type SeriesArticle = {
  id: string;
  slug: string;
  title: string;
  status: Status;
  seriesOrder: number | null;
  publishedAt: string | null;
};

type Series = {
  id: string;
  slug: string;
  name: string;
  description: string;
  publishedCount: number;
  totalCount: number;
  articles: SeriesArticle[];
};

interface Props {
  initial: Series[];
}

const toast = (message: string, kind: "success" | "danger" = "success") =>
  (window as Window & { toast?: (message: string, kind?: string) => void }).toast?.(message, kind);

export default function SeriesManager({ initial }: Props) {
  const [series, setSeries] = useState(initial);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [nameIssue, setNameIssue] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function refresh() {
    const res = await fetch("/admin/api/series/");
    if (res.ok) setSeries((await res.json()) as Series[]);
  }

  async function create() {
    if (!name.trim() || busy) return;

    setBusy(true);
    setMessage(null);
    setNameIssue(null);
    try {
      const res = await fetch("/admin/api/series/", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: name.trim(), description: description.trim() || null }),
      });
      if (!res.ok) {
        const error = await toApiError(res);
        setNameIssue(error.issueFor("name") ?? null);
        setMessage(error.message);
        return;
      }
      setName("");
      setDescription("");
      toast("Series created.");
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function update(id: string, payload: { name?: string; description?: string | null }) {
    const res = await fetch(`/admin/api/series/${id}/`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const error = await toApiError(res);
      setMessage(error.message);
    } else {
      toast("Series saved.");
    }
    await refresh();
  }

  async function remove(item: Series) {
    const yes = await confirmAction({
      title: "Delete this series?",
      description:
        item.totalCount > 0
          ? `Its ${item.totalCount} article${item.totalCount === 1 ? "" : "s"} stay, without a series. This cannot be undone.`
          : "This cannot be undone.",
      confirmLabel: "Delete series",
    });
    if (!yes) return;
    const res = await fetch(`/admin/api/series/${item.id}/`, { method: "DELETE" });
    if (!res.ok) {
      const error = await toApiError(res);
      setMessage(error.message);
    } else {
      toast("Series deleted.");
    }
    await refresh();
  }

  async function move(item: Series, index: number, direction: -1 | 1) {
    const other = index + direction;
    if (other < 0 || other >= item.articles.length) return;

    const ids = item.articles.map((article) => article.id);
    [ids[index], ids[other]] = [ids[other] as string, ids[index] as string];

    const res = await fetch(`/admin/api/series/${item.id}/order/`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ articleIds: ids }),
    });
    if (!res.ok) {
      const error = await toApiError(res);
      setMessage(error.message);
    }
    await refresh();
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
        <div className="text-[15px] font-medium">New series</div>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <Field name="name">
            <FieldLabel className="field-label">Name</FieldLabel>
            <Input
              data-testid="series-name"
              className="input"
              value={name}
              placeholder="Les manuscrits de la mer Morte"
              aria-invalid={nameIssue ? true : undefined}
              onChange={(event) => setName(event.target.value)}
            />
            {nameIssue && <p className="mt-1 text-xs text-destructive">{nameIssue}</p>}
          </Field>
          <Field name="description">
            <FieldLabel className="field-label">Description (optional)</FieldLabel>
            <Input
              aria-label="New series description"
              className="input"
              value={description}
              placeholder="Shown on /serie/…"
              onChange={(event) => setDescription(event.target.value)}
            />
          </Field>
        </div>
        <button
          type="submit"
          data-testid="series-create"
          disabled={busy}
          className="btn btn-primary mt-3"
        >
          Add
        </button>
      </form>

      {message && <p className="text-sm text-muted-foreground">{message}</p>}

      {series.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="text-sm font-medium">No series yet</p>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Create one above to publish articles as an ordered reading path.
          </p>
        </div>
      ) : (
        <div className="space-y-4" data-testid="series-list">
          {series.map((item) => (
            <section key={item.id} className="card p-4 sm:p-5" data-testid="series-item">
              <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-start">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <input
                      aria-label={`Name of ${item.name}`}
                      className="input min-w-0 flex-1"
                      defaultValue={item.name}
                      onBlur={(event) => {
                        const value = event.target.value.trim();
                        if (value && value !== item.name) void update(item.id, { name: value });
                      }}
                    />
                    <span className="font-mono text-[11px] text-muted-foreground">
                      /serie/{item.slug}/
                    </span>
                  </div>
                  <input
                    aria-label={`Description of ${item.name}`}
                    className="input"
                    defaultValue={item.description}
                    placeholder="Description shown on /serie/…"
                    onBlur={(event) => {
                      const value = event.target.value.trim();
                      if (value !== item.description) {
                        void update(item.id, { description: value || null });
                      }
                    }}
                  />
                  <p className="text-[12px] text-muted-foreground">
                    {item.publishedCount} published · {item.totalCount} article
                    {item.totalCount === 1 ? "" : "s"}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm justify-self-start text-destructive sm:justify-self-end"
                  onClick={() => void remove(item)}
                >
                  Delete
                </button>
              </div>

              {item.articles.length > 0 ? (
                <ol className="mt-4 divide-y border-t" data-testid="series-articles">
                  {item.articles.map((article, index) => (
                    <li
                      key={article.id}
                      className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:gap-3"
                    >
                      <div className="flex gap-1">
                        <button
                          type="button"
                          aria-label={`Move ${article.title} up`}
                          className="btn btn-ghost btn-sm h-7 px-1.5 text-xs disabled:opacity-30"
                          disabled={index === 0}
                          onClick={() => void move(item, index, -1)}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          aria-label={`Move ${article.title} down`}
                          className="btn btn-ghost btn-sm h-7 px-1.5 text-xs disabled:opacity-30"
                          disabled={index === item.articles.length - 1}
                          onClick={() => void move(item, index, 1)}
                        >
                          ↓
                        </button>
                      </div>
                      <span className="w-6 shrink-0 font-mono text-xs text-muted-foreground">
                        {index + 1}
                      </span>
                      <a
                        href={`/admin/${article.id}`}
                        className="min-w-0 flex-1 truncate text-[14px] hover:underline"
                      >
                        {article.title}
                      </a>
                      <StatusBadge status={article.status}>{article.status}</StatusBadge>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-4 border-t pt-3 text-[13px] text-muted-foreground">
                  No article yet. Pick this series in the article editor to add one.
                </p>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
