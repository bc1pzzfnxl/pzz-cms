/**
 * Download the content export from a running CMS (see docs/backup.md).
 *
 *   bun run export
 *   bun run export -- --out=/tmp/blog.zip
 *   bun run export -- --url=http://127.0.0.1:8788
 *
 * The CMS must be running (`bun run dev:cms`). The archive contains the
 * Markdown sources and the database rows; media binaries stay in R2.
 */
const args = process.argv.slice(2);

function flag(name: string, fallback: string): string {
  const index = args.indexOf(name);
  const value = index >= 0 ? args[index + 1] : undefined;
  return value && !value.startsWith("--") ? value : fallback;
}

const base = flag("--url", "http://127.0.0.1:8788").replace(/\/+$/, "");
const out = flag("--out", `pzz-export-${new Date().toISOString().slice(0, 10)}.zip`);

const response = await fetch(`${base}/admin/api/export/?format=zip`);
if (!response.ok) {
  console.error(`Export failed (${response.status}): ${await response.text()}`);
  process.exit(1);
}

await Bun.write(out, response);
console.log(`Wrote ${out}`);
