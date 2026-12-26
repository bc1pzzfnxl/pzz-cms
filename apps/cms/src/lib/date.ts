const DATE: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" };
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = JSON.stringify(options);
  let value = formatters.get(key);
  if (!value) {
    value = new Intl.DateTimeFormat("en", options);
    formatters.set(key, value);
  }
  return value;
}

/** Format a date for the admin (English short month, raw value on invalid dates). */
export function formatDate(
  value: string | null | undefined,
  options: Intl.DateTimeFormatOptions = DATE,
): string {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : formatter(options).format(date);
}

/** Article editor dates use an em dash when there is no date yet. */
export const formatEditorDate = (value: string | null | undefined): string =>
  formatDate(value) || "—";

/** Date and time for delivery logs and redirect hits. */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "never";
  return formatDate(value, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}
