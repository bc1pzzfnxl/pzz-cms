/**
 * Browser-side client for the admin API. Turns the shared error envelope into
 * an `ApiError` that carries the code and the per-field issues.
 */

export interface ApiIssue {
  path: string;
  message: string;
}

export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly issues: ApiIssue[] = [],
    readonly status = 0,
  ) {
    super(message);
    this.name = "ApiError";
  }

  /** The message for one field, if the API rejected it. */
  issueFor(path: string): string | undefined {
    return this.issues.find((issue) => issue.path === path)?.message;
  }
}

function isIssue(value: unknown): value is ApiIssue {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as ApiIssue).path === "string" &&
    typeof (value as ApiIssue).message === "string"
  );
}

export async function toApiError(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => null)) as {
    error?: { code?: unknown; message?: unknown; details?: { issues?: unknown } };
  } | null;

  const code = typeof body?.error?.code === "string" ? body.error.code : "INTERNAL";
  const message =
    typeof body?.error?.message === "string" && body.error.message
      ? body.error.message
      : `Request failed (${response.status}).`;
  const rawIssues = body?.error?.details?.issues;
  const issues = Array.isArray(rawIssues) ? rawIssues.filter(isIssue) : [];

  return new ApiError(code, message, issues, response.status);
}

/** Show a toast from a React island or an Astro page script. */
export const toast = (message: string, kind: "success" | "danger" = "success") =>
  (window as Window & { toast?: (message: string, kind?: string) => void }).toast?.(message, kind);

/** Fetch init for a JSON request body. */
export function jsonRequest(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  };
}
