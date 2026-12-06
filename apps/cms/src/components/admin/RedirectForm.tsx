import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useState } from "react";
import { ApiError, toApiError } from "../../lib/client";

interface Props {
  count: number;
  totalHits: number;
}

const toast = (message: string, kind: "success" | "danger" = "success") =>
  (window as Window & { toast?: (message: string, kind?: string) => void }).toast?.(message, kind);

const withSlash = (value: string) => (value.endsWith("/") ? value : `${value}/`);

export default function RedirectForm({ count, totalHits }: Props) {
  const [fromPath, setFromPath] = useState("");
  const [toPath, setToPath] = useState("");
  const [issues, setIssues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const validate = () => {
    const next: Record<string, string> = {};
    const from = fromPath.trim();
    const to = toPath.trim();
    if (!from.startsWith("/")) next.fromPath = "Use a root-relative path, starting with /.";
    if (!to.startsWith("/")) next.toPath = "Use a root-relative path, starting with /.";
    if (from && to && withSlash(from) === withSlash(to)) {
      next.toPath = "The target must differ from the source.";
    }
    setIssues(next);
    return Object.keys(next).length === 0;
  };

  async function submit() {
    if (busy || !validate()) return;

    setBusy(true);
    try {
      const response = await fetch("/admin/api/redirects/", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ fromPath: fromPath.trim(), toPath: toPath.trim() }),
      });
      if (!response.ok) {
        const error = await toApiError(response);
        setIssues({
          fromPath: error instanceof ApiError ? (error.issueFor("fromPath") ?? "") : "",
          toPath: error instanceof ApiError ? (error.issueFor("toPath") ?? "") : "",
        });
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
    <div className="card mb-4 p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="text-[15px] font-medium">New redirect</div>
        <div className="text-[12.5px] text-muted-foreground">
          {count} redirect{count === 1 ? "" : "s"} · {totalHits} hit{totalHits === 1 ? "" : "s"}
        </div>
      </div>

      <form
        className="mt-4 space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div className="grid gap-3 md:grid-cols-2">
          <Field name="fromPath">
            <FieldLabel className="field-label">Old path</FieldLabel>
            <Input
              data-testid="redirect-from"
              className="input font-mono"
              value={fromPath}
              placeholder="/ancien-slug/"
              required
              aria-invalid={issues.fromPath ? true : undefined}
              onChange={(event) => setFromPath(event.target.value)}
            />
            {issues.fromPath && <p className="field-error">{issues.fromPath}</p>}
          </Field>
          <Field name="toPath">
            <FieldLabel className="field-label">New path</FieldLabel>
            <Input
              data-testid="redirect-to"
              className="input font-mono"
              value={toPath}
              placeholder="/nouveau-slug/"
              required
              aria-invalid={issues.toPath ? true : undefined}
              onChange={(event) => setToPath(event.target.value)}
            />
            {issues.toPath && <p className="field-error">{issues.toPath}</p>}
          </Field>
        </div>

        <p className="text-[12.5px] text-muted-foreground">
          Both are root-relative page paths; the trailing slash is added for you. Point the old path
          at the page that replaced it.
        </p>

        <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
          {busy ? "Adding…" : "Add redirect"}
        </button>
      </form>
    </div>
  );
}
