/** Format a date in the site locale, falling back to the raw value. */
export function formatDate(
  value: string | null | undefined,
  locale = "fr-FR",
  options: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" },
): string {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(locale, options).format(date);
}
