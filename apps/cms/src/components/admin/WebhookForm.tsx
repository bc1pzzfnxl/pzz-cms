import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useState } from "react";
import { ApiError, toApiError } from "../../lib/client";

const EVENTS = [
  "article.published",
  "article.unpublished",
  "article.deleted",
  "article.renamed",
] as const;

const toast = (message: string, kind: "success" | "danger" = "success") =>
  (window as Window & { toast?: (message: string, kind?: string) => void }).toast?.(message, kind);

export default function WebhookForm() {
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [secret, setSecret] = useState("");
  const [events, setEvents] = useState<string[]>([]);
  const [issues, setIssues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const toggleEvent = (event: string) => {
    setEvents((current) =>
      current.includes(event) ? current.filter((value) => value !== event) : [...current, event],
    );
  };

  async function submit() {
    if (busy) return;

    const next: Record<string, string> = {};
    if (events.length === 0) next.events = "Choose at least one event.";
    if (secret.length < 8) next.secret = "The secret must be at least 8 characters.";
    setIssues(next);
    if (Object.keys(next).length > 0) return;

    setBusy(true);
    try {
      const response = await fetch("/admin/api/webhooks/", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: name.trim(), url: url.trim(), secret, events }),
      });
      if (!response.ok) {
        const error = await toApiError(response);
        if (error instanceof ApiError) {
          setIssues({
            name: error.issueFor("name") ?? "",
            url: error.issueFor("url") ?? "",
            secret: error.issueFor("secret") ?? "",
            events: error.issueFor("events") ?? "",
          });
        }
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
      <div className="text-[15px] font-medium">New webhook</div>
      <form
        className="mt-4 space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div className="grid gap-4 md:grid-cols-2">
          <Field name="name">
            <FieldLabel className="field-label">Name</FieldLabel>
            <Input
              data-testid="hook-name"
              className="input"
              value={name}
              placeholder="Discord — new posts"
              required
              aria-invalid={issues.name ? true : undefined}
              onChange={(event) => setName(event.target.value)}
            />
            {issues.name && <p className="field-error">{issues.name}</p>}
          </Field>
          <Field name="url">
            <FieldLabel className="field-label">URL</FieldLabel>
            <Input
              data-testid="hook-url"
              className="input"
              type="url"
              value={url}
              placeholder="https://…"
              required
              aria-invalid={issues.url ? true : undefined}
              onChange={(event) => setUrl(event.target.value)}
            />
            {issues.url && <p className="field-error">{issues.url}</p>}
          </Field>
        </div>

        <Field name="secret">
          <FieldLabel className="field-label">Secret</FieldLabel>
          <Input
            data-testid="hook-secret"
            className="input font-mono"
            value={secret}
            placeholder="A long random string (8+ characters)"
            required
            autoComplete="off"
            spellCheck={false}
            aria-invalid={issues.secret ? true : undefined}
            onChange={(event) => setSecret(event.target.value)}
          />
          <p className="field-help">8+ characters, used for the HMAC signature.</p>
          {issues.secret && <p className="field-error">{issues.secret}</p>}
        </Field>

        <Field name="events">
          <div className="field-label">Events</div>
          <div className="grid gap-x-5 gap-y-2 sm:grid-cols-2 lg:grid-cols-4">
            {EVENTS.map((event) => (
              <label key={event} className="flex items-center gap-2 text-[13px]">
                <input
                  type="checkbox"
                  className="h-4 w-4"
                  data-testid={`hook-event-${event}`}
                  checked={events.includes(event)}
                  onChange={() => toggleEvent(event)}
                />
                <span className="font-mono text-xs">{event}</span>
              </label>
            ))}
          </div>
          {issues.events && <p className="field-error">{issues.events}</p>}
        </Field>

        <button
          type="submit"
          className="btn btn-primary btn-sm"
          data-testid="webhook-create"
          disabled={busy}
        >
          {busy ? "Creating…" : "Create webhook"}
        </button>
      </form>
    </div>
  );
}
