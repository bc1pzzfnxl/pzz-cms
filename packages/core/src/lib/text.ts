/**
 * Text metrics shared by the admin (editor header, article list) and the
 * content module (listing rows). Deliberately approximate: a French blog does
 * not need a Markdown parser to count words, and the listing must stay cheap.
 */

/** Remove the parts of MDX that are not prose (fences, tags, URLs, markers). */
function proseOf(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/~~~[\s\S]*?~~~/g, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_`~|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Approximate word count of an MDX body. */
export function countWords(markdown: string): number {
  if (!markdown.trim()) return 0;
  const text = proseOf(markdown);
  return text ? text.split(" ").length : 0;
}

/** Reading time in minutes at 200 words per minute, never zero. */
export function readingMinutes(words: number): number {
  return Math.max(1, Math.ceil(words / 200));
}

/**
 * True when the body contains a Markdown image with empty alt text, or a raw
 * `<img>` tag without an alt (an empty or missing alt is the same problem).
 */
export function hasImageWithoutAlt(markdown: string): boolean {
  for (const match of markdown.matchAll(/!\[([^\]]*)\]\([^)]*\)/g)) {
    if (!match[1].trim()) return true;
  }
  for (const match of markdown.matchAll(/<img\b[^>]*>/gi)) {
    const alt = match[0].match(/\balt\s*=\s*("([^"]*)"|'([^']*)')/i);
    if (!alt || !(alt[2] ?? alt[3] ?? "").trim()) return true;
  }
  return false;
}
