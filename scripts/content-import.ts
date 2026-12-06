/**
 * Import the Git mirror (or a single `.md`/`.mdx` file) into D1.
 *
 *   bun run content:import -- --config=apps/site/wrangler.jsonc [--file=content/articles/x.mdx]
 *   bun run content:watch  -- --config=apps/site/wrangler.jsonc
 *
 * The importer is the file-authoring half of the CMS: a new file becomes a live
 * page as soon as it is imported, without a build. A slug rename creates a 301,
 * a publish fires webhooks and IndexNow, and `updated_at` is server-managed.
 * Images still live in R2; only their metadata is restored.
 */
import { existsSync, readdirSync, readFileSync, watch } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mdxComponents, renderMdxToHtml, signWebhook, site } from "@pzz-cms/core";
import { parseArticleMirror } from "@pzz-cms/core/mirror";
import matter from "gray-matter";
import { d1Query } from "./lib/d1";

const args = new Map<string, string>();
const rawArgs = process.argv.slice(2);
for (let index = 0; index < rawArgs.length; index += 1) {
  const arg = rawArgs[index];
  if (!arg.startsWith("--")) continue;
  const [key, ...rest] = arg.replace(/^--/, "").split("=");
  if (rest.length > 0) {
    args.set(key, rest.join("="));
  } else if (rawArgs[index + 1] && !rawArgs[index + 1].startsWith("--")) {
    args.set(key, rawArgs[index + 1]);
    index += 1;
  } else {
    args.set(key, "");
  }
}

const explicitConfig = args.get("config");
const config =
  explicitConfig ||
  (existsSync("wrangler.deploy.jsonc") ? "wrangler.deploy.jsonc" : "apps/site/wrangler.jsonc");
const dir = args.get("dir") || "content";
const file = args.get("file");
const dryRun = args.has("dry-run");
const local = args.has("local");
const watchMode = args.has("watch");
const initial = !args.has("no-initial");
const prune = args.has("prune");
const confirmed = args.has("yes");
const persistTo = args.get("persist-to") || ".wrangler/state";
const eventsEnabled = !local;
const siteBase = site.url.replace(/\/+$/, "");

if (file && prune) throw new Error("--prune cannot be combined with --file.");

interface CategoryFile {
  slug: string;
  name: string;
  description: string | null;
  position: number;
}

interface MediaFile {
  r2_key: string;
  width: number | null;
  height: number | null;
  alt: string | null;
}

interface SeriesFile {
  slug: string;
  name: string;
  description: string | null;
}

interface ExistingArticle {
  id: string;
  slug: string;
  status: string;
  published_at: string | null;
  rev: number;
  title: string;
  description: string;
  body_mdx: string;
  og_image_key: string | null;
  category_id: string | null;
  series_id: string | null;
  series_order: number | null;
  meta_title: string | null;
  meta_description: string | null;
  canonical_url: string | null;
  noindex: number;
  cover_alt: string | null;
}

interface WebhookRow {
  id: string;
  url: string;
  secret: string;
  events: string;
}

interface PlannedImport {
  article: ReturnType<typeof parseArticleMirror>;
  id: string;
  file: string;
  needsId: boolean;
  unchanged: boolean;
  existing: ExistingArticle | null;
  oldSlug: string | null;
  event: "article.published" | "article.unpublished" | "article.renamed" | null;
  statements: string[];
}

function sqlValue(value: string | null): string {
  return value === null ? "NULL" : `'${value.replace(/'/g, "''")}'`;
}

function now(): string {
  return new Date().toISOString();
}

function query<T>(sql: string): T[] {
  return d1Query<T>(sql, config, { local, persistTo });
}

function loadCategoriesFile(): CategoryFile[] {
  const path = join(dir, "categories.json");
  if (!existsSync(path)) return [];
  return JSON.parse(readFileSync(path, "utf8")) as CategoryFile[];
}

function loadMediaFile(): MediaFile[] {
  const path = join(dir, "media.json");
  if (!existsSync(path)) return [];
  return JSON.parse(readFileSync(path, "utf8")) as MediaFile[];
}

function loadSeriesFile(): SeriesFile[] {
  const path = join(dir, "series.json");
  if (!existsSync(path)) return [];
  return JSON.parse(readFileSync(path, "utf8")) as SeriesFile[];
}

function articleFiles(): string[] {
  const path = join(dir, "articles");
  if (!existsSync(path)) throw new Error(`No articles directory at ${path}`);
  return readdirSync(path)
    .filter((name) => name.endsWith(".mdx") || name.endsWith(".md"))
    .sort();
}

async function execute(sql: string): Promise<void> {
  const tempDir = await mkdtemp(join(tmpdir(), "content-import-"));
  const sqlPath = join(tempDir, "content-import.sql");
  await writeFile(sqlPath, sql, "utf8");
  try {
    const result = Bun.spawnSync(
      [
        "bunx",
        "wrangler",
        "d1",
        "execute",
        "DB",
        local ? "--local" : "--remote",
        ...(local ? ["--persist-to", persistTo] : []),
        "--config",
        config,
        `--file=${sqlPath}`,
      ],
      { stdout: "inherit", stderr: "inherit" },
    );
    if (result.exitCode !== 0) throw new Error("D1 import failed");
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

async function planFile(
  name: string,
  categories: Map<string, string>,
  series: Map<string, string>,
  claims: Map<string, string>,
  existingById: Map<string, ExistingArticle>,
  existingBySlug: Map<string, ExistingArticle>,
  documents: Set<string>,
): Promise<PlannedImport> {
  const raw = await readFile(join(dir, "articles", name), "utf8");
  const article = parseArticleMirror(raw, name.replace(/\.mdx?$/, ""));

  const byId = article.id ? existingById.get(article.id) : undefined;
  const bySlug = existingBySlug.get(article.slug);
  if (article.id && bySlug && bySlug.id !== article.id) {
    throw new Error(`The slug "${article.slug}" already belongs to another article.`);
  }
  if (byId && bySlug && byId.id !== bySlug.id) {
    throw new Error(`The id ${article.id} and the slug "${article.slug}" point at two rows.`);
  }
  if (!byId && documents.has(article.slug)) {
    throw new Error(`A JSON document already answers at /${article.slug}/.`);
  }
  const claimedBy = claims.get(article.slug);
  const targetId = byId?.id ?? bySlug?.id ?? article.id ?? crypto.randomUUID();
  if (claimedBy && claimedBy !== targetId) {
    throw new Error(`The slug "${article.slug}" is used twice in this import.`);
  }

  const categoryId = article.category ? (categories.get(article.category) ?? null) : null;
  if (article.category && !categoryId) {
    throw new Error(`Unknown category "${article.category}".`);
  }

  const seriesId = article.series ? (series.get(article.series) ?? null) : null;
  if (article.series && !seriesId) {
    throw new Error(`Unknown series "${article.series}".`);
  }
  const seriesOrder = seriesId === null ? null : article.seriesOrder;

  const existing = byId ?? bySlug ?? null;
  const oldSlug = existing && existing.slug !== article.slug ? existing.slug : null;
  const publishedAt =
    article.status === "published"
      ? (existing?.published_at ?? article.publishedAt ?? now())
      : (existing?.published_at ?? null);

  // The watch process starts with a full import: do not bump `updated_at` or
  // `rev` (and do not ping anyone) when the file and the row already agree.
  const unchanged = Boolean(
    existing &&
      existing.slug === article.slug &&
      existing.title === article.title &&
      existing.description === article.description &&
      existing.body_mdx === article.bodyMdx &&
      existing.status === article.status &&
      existing.og_image_key === article.imageKey &&
      existing.category_id === categoryId &&
      existing.series_id === seriesId &&
      existing.series_order === seriesOrder &&
      existing.published_at === publishedAt &&
      existing.meta_title === article.metaTitle &&
      existing.meta_description === article.metaDescription &&
      existing.canonical_url === article.canonicalUrl &&
      existing.noindex === (article.noindex ? 1 : 0) &&
      (article.imageKey === null || existing.cover_alt === article.imageAlt),
  );

  const updatedAt = now();
  let event: PlannedImport["event"] = null;
  if (!unchanged) {
    if (!existing) {
      event = article.status === "published" ? "article.published" : null;
    } else if (existing.status !== article.status) {
      event = article.status === "published" ? "article.published" : "article.unpublished";
    } else if (oldSlug) {
      event = "article.renamed";
    }
  }

  const statements: string[] = [];
  if (!unchanged) {
    const bodyHtml = await renderMdxToHtml(article.bodyMdx, mdxComponents);
    const fields = [
      `slug = ${sqlValue(article.slug)}`,
      `title = ${sqlValue(article.title)}`,
      `description = ${sqlValue(article.description)}`,
      `body_mdx = ${sqlValue(article.bodyMdx)}`,
      `body_html = ${sqlValue(bodyHtml)}`,
      `status = ${sqlValue(article.status)}`,
      `lang = ${sqlValue(article.lang)}`,
      `og_image_key = ${sqlValue(article.imageKey)}`,
      `category_id = ${sqlValue(categoryId)}`,
      `series_id = ${sqlValue(seriesId)}`,
      `series_order = ${seriesOrder ?? "NULL"}`,
      `published_at = ${sqlValue(publishedAt)}`,
      `updated_at = ${sqlValue(updatedAt)}`,
      `meta_title = ${sqlValue(article.metaTitle)}`,
      `meta_description = ${sqlValue(article.metaDescription)}`,
      `canonical_url = ${sqlValue(article.canonicalUrl)}`,
      `noindex = ${article.noindex ? 1 : 0}`,
    ];

    if (existing) {
      statements.push(
        `UPDATE articles SET ${fields.join(", ")}, rev = rev + 1 WHERE id = ${sqlValue(existing.id)};`,
      );
    } else {
      statements.push(
        `INSERT INTO articles (id, ${[
          "slug",
          "title",
          "description",
          "body_mdx",
          "body_html",
          "status",
          "lang",
          "og_image_key",
          "category_id",
          "series_id",
          "series_order",
          "published_at",
          "updated_at",
          "meta_title",
          "meta_description",
          "canonical_url",
          "noindex",
        ].join(", ")}) VALUES (${sqlValue(targetId)}, ${fields
          .map((field) => field.slice(field.indexOf("= ") + 2))
          .join(", ")});`,
      );
    }

    if (oldSlug) {
      statements.push(
        `DELETE FROM redirects WHERE from_path = ${sqlValue(`/${article.slug}/`)};`,
        `INSERT INTO redirects (from_path, to_path) VALUES (${sqlValue(`/${oldSlug}/`)}, ${sqlValue(
          `/${article.slug}/`,
        )}) ON CONFLICT(from_path) DO UPDATE SET to_path = excluded.to_path;`,
        `UPDATE redirects SET to_path = ${sqlValue(`/${article.slug}/`)} WHERE to_path = ${sqlValue(
          `/${oldSlug}/`,
        )};`,
      );
    }

    if (article.imageKey && article.imageAlt && existing?.cover_alt !== article.imageAlt) {
      statements.push(
        `UPDATE media SET alt = ${sqlValue(article.imageAlt)} WHERE r2_key = ${sqlValue(
          article.imageKey,
        )};`,
      );
    }
  }

  claims.set(article.slug, targetId);
  if (oldSlug) {
    claims.delete(oldSlug);
    existingBySlug.delete(oldSlug);
  }
  existingBySlug.set(article.slug, {
    id: targetId,
    slug: article.slug,
    status: article.status,
    published_at: publishedAt,
    rev: (existing?.rev ?? 0) + 1,
    title: article.title,
    description: article.description,
    body_mdx: article.bodyMdx,
    og_image_key: article.imageKey,
    category_id: categoryId,
    series_id: seriesId,
    series_order: seriesOrder,
    meta_title: article.metaTitle,
    meta_description: article.metaDescription,
    canonical_url: article.canonicalUrl,
    noindex: article.noindex ? 1 : 0,
    cover_alt: article.imageAlt,
  });
  existingById.set(targetId, existingBySlug.get(article.slug) as ExistingArticle);

  return {
    article,
    id: targetId,
    file: name,
    needsId: article.id === null,
    unchanged,
    existing,
    oldSlug,
    event,
    statements,
  };
}

async function importOnce(names: string[]): Promise<{ planned: PlannedImport[]; sql: string }> {
  const categoryRows = query<{ id: string; slug: string }>("SELECT id, slug FROM categories");
  const categories = new Map(categoryRows.map((row) => [row.slug, row.id]));
  const seriesRows = query<{ id: string; slug: string }>("SELECT id, slug FROM series");
  const series = new Map(seriesRows.map((row) => [row.slug, row.id]));
  const statements: string[] = [];

  for (const category of loadCategoriesFile()) {
    const id = categories.get(category.slug) ?? crypto.randomUUID();
    categories.set(category.slug, id);
    statements.push(
      `INSERT INTO categories (id, slug, name, description, position) VALUES (${sqlValue(
        id,
      )}, ${sqlValue(category.slug)}, ${sqlValue(category.name)}, ${sqlValue(
        category.description,
      )}, ${category.position})
       ON CONFLICT(slug) DO UPDATE SET name = excluded.name, description = excluded.description, position = excluded.position;`,
    );
  }

  for (const entry of loadSeriesFile()) {
    const id = series.get(entry.slug) ?? crypto.randomUUID();
    series.set(entry.slug, id);
    statements.push(
      `INSERT INTO series (id, slug, name, description, updated_at) VALUES (${sqlValue(
        id,
      )}, ${sqlValue(entry.slug)}, ${sqlValue(entry.name)}, ${sqlValue(
        entry.description,
      )}, ${sqlValue(now())})
       ON CONFLICT(slug) DO UPDATE SET name = excluded.name, description = excluded.description, updated_at = excluded.updated_at;`,
    );
  }

  for (const row of loadMediaFile()) {
    statements.push(
      `INSERT INTO media (id, r2_key, width, height, alt) VALUES (${sqlValue(
        crypto.randomUUID(),
      )}, ${sqlValue(row.r2_key)}, ${row.width ?? "NULL"}, ${row.height ?? "NULL"}, ${sqlValue(
        row.alt,
      )})
       ON CONFLICT(r2_key) DO UPDATE SET width = excluded.width, height = excluded.height, alt = excluded.alt;`,
    );
  }

  const existingRows = query<ExistingArticle>(
    `SELECT a.id, a.slug, a.status, a.published_at, a.rev, a.title, a.description,
            a.body_mdx, a.og_image_key, a.category_id, a.series_id, a.series_order,
            a.meta_title, a.meta_description, a.canonical_url, a.noindex,
            m.alt AS cover_alt
     FROM articles a
     LEFT JOIN media m ON m.r2_key = a.og_image_key`,
  );
  const existingById = new Map(existingRows.map((row) => [row.id, row]));
  const existingBySlug = new Map(existingRows.map((row) => [row.slug, row]));
  const claims = new Map<string, string>(existingRows.map((row) => [row.slug, row.id]));
  const documents = new Set(
    query<{ slug: string }>("SELECT slug FROM documents").map((row) => row.slug),
  );

  const planned: PlannedImport[] = [];
  for (const name of names) {
    const result = await planFile(
      name,
      categories,
      series,
      claims,
      existingById,
      existingBySlug,
      documents,
    );
    planned.push(result);
    statements.push(...result.statements);
    const action = result.unchanged ? "unchanged" : result.existing ? "updated" : "created";
    const rename = result.oldSlug ? `, /${result.oldSlug}/ -> /${result.article.slug}/` : "";
    console.log(
      `[content:import] ${action} /${result.article.slug}/ (${result.article.status}${rename})`,
    );
  }

  return { planned, sql: `${statements.join("\n")}\n` };
}

async function dispatchEvents(planned: PlannedImport[]): Promise<void> {
  if (!eventsEnabled) return;
  if (siteBase === "https://example.com") {
    console.log("[content:import] template site URL; skipping webhooks and IndexNow.");
    return;
  }
  const events = planned.filter((item) => item.event !== null);
  if (events.length === 0) return;

  const hooks = query<WebhookRow>("SELECT id, url, secret, events FROM webhooks WHERE active = 1");
  const key = query<{ value: string }>("SELECT value FROM settings WHERE key = 'indexnow_key'")[0]
    ?.value;

  for (const item of events) {
    const event = item.event as string;
    const payload = JSON.stringify({
      event,
      occurredAt: now(),
      article: {
        id: item.id,
        slug: item.article.slug,
        title: item.article.title,
        url: `${siteBase}/${item.article.slug}/`,
        status: item.article.status,
        publishedAt: item.existing?.published_at ?? item.article.publishedAt ?? null,
        ...(item.oldSlug ? { oldSlug: item.oldSlug } : {}),
      },
    });

    for (const hook of hooks) {
      if (!hook.events.split(",").includes(event)) continue;
      const signature = await signWebhook(hook.secret, payload);
      let status: number | null = null;
      let error: string | null = null;
      try {
        const response = await fetch(hook.url, {
          method: "POST",
          headers: {
            "content-type": "application/json; charset=utf-8",
            "user-agent": "pzz-cms-webhook/1",
            "x-pzz-event": event,
            "x-pzz-delivery": crypto.randomUUID(),
            "x-pzz-signature": `sha256=${signature}`,
          },
          body: payload,
          signal: AbortSignal.timeout(5000),
        });
        status = response.status;
        error = response.ok ? null : `HTTP ${response.status}`;
      } catch (cause) {
        error = cause instanceof Error ? cause.message : String(cause);
      }
      const statements = [
        `INSERT INTO webhook_deliveries (id, webhook_id, event, status, error) VALUES (${sqlValue(
          crypto.randomUUID(),
        )}, ${sqlValue(hook.id)}, ${sqlValue(event)}, ${status ?? "NULL"}, ${sqlValue(error)});`,
        `UPDATE webhooks SET last_status = ${status ?? "NULL"}, last_error = ${sqlValue(
          error,
        )}, last_triggered_at = ${sqlValue(now())} WHERE id = ${sqlValue(hook.id)};`,
        `DELETE FROM webhook_deliveries WHERE webhook_id = ${sqlValue(hook.id)}
         AND id NOT IN (SELECT id FROM webhook_deliveries WHERE webhook_id = ${sqlValue(
           hook.id,
         )} ORDER BY created_at DESC LIMIT 20);`,
      ];
      await execute(`${statements.join("\n")}\n`);
    }
  }

  if (key) {
    const urls = events.flatMap((item) => [
      ...(item.oldSlug ? [`${siteBase}/${item.oldSlug}/`] : []),
      `${siteBase}/${item.article.slug}/`,
    ]);
    try {
      await fetch("https://api.indexnow.org/indexnow", {
        method: "POST",
        headers: { "content-type": "application/json; charset=utf-8" },
        body: JSON.stringify({
          host: new URL(siteBase).host,
          key,
          keyLocation: `${siteBase}/${key}.txt`,
          urlList: [...new Set(urls)],
        }),
        signal: AbortSignal.timeout(5000),
      });
      console.log(`[content:import] IndexNow pinged for ${urls.length} URL(s)`);
    } catch (error) {
      console.error("[content:import] IndexNow ping failed", error);
    }
  }
}

async function writeIds(planned: PlannedImport[]): Promise<void> {
  for (const item of planned) {
    if (!item.needsId) continue;
    const path = join(dir, "articles", item.file);
    try {
      const raw = await readFile(path, "utf8");
      const parsed = matter(raw);
      parsed.data.id = item.id;
      await writeFile(path, matter.stringify(parsed.content, parsed.data), "utf8");
      console.log(`[content:import] wrote id ${item.id} to ${item.file}`);
    } catch (error) {
      console.error(`[content:import] could not write the id to ${item.file}`, error);
    }
  }
}

async function run(names: string[]): Promise<Set<string>> {
  const { planned, sql } = await importOnce(names);
  if (dryRun) {
    await writeFile("content-import.sql", sql, "utf8");
    console.log(`Dry run: ${planned.length} file(s) written to content-import.sql`);
    return new Set(planned.map((item) => item.id));
  }
  if (sql.trim()) {
    await execute(sql);
  } else {
    console.log("[content:import] no change to write.");
  }
  await writeIds(planned);
  await dispatchEvents(planned);
  console.log(`[content:import] ${planned.length} file(s) imported.`);
  return new Set(planned.map((item) => item.id));
}

async function pruneArticles(imported: Set<string>): Promise<void> {
  const rows = query<{ id: string; slug: string }>("SELECT id, slug FROM articles");
  const extra = rows.filter((row) => !imported.has(row.id));
  if (extra.length === 0) return;
  console.log(
    `[content:import] ${extra.length} article(s) have no file: ${extra
      .map((row) => `/${row.slug}/`)
      .join(", ")}`,
  );
  if (!confirmed) {
    console.log("[content:import] Re-run with --prune --yes to delete them.");
    return;
  }
  const ids = extra.map((row) => sqlValue(row.id)).join(", ");
  await execute(
    `DELETE FROM article_revisions WHERE article_id IN (${ids});\nDELETE FROM articles WHERE id IN (${ids});\n`,
  );
  console.log(`[content:import] Pruned ${extra.length} article(s).`);
}

async function importAll(): Promise<void> {
  const names = articleFiles();
  const imported = await run(names);
  if (prune && !dryRun) await pruneArticles(imported);
}

if (watchMode) {
  if (dryRun) throw new Error("--watch cannot be combined with --dry-run.");
  if (prune) throw new Error("--prune cannot be combined with --watch.");
  if (initial) await importAll();

  const articlesDir = join(dir, "articles");
  console.log(`[content:watch] watching ${articlesDir}`);
  const pending = new Set<string>();
  let running = false;

  const flush = async () => {
    if (running) return;
    running = true;
    while (pending.size > 0) {
      const names = [...pending];
      pending.clear();
      try {
        await run(names);
      } catch (error) {
        console.error(`[content:import] ${(error as Error).message}`);
      }
    }
    running = false;
  };

  let timer: ReturnType<typeof setTimeout> | null = null;
  watch(articlesDir, { recursive: true }, (_event, filename) => {
    if (!filename) return;
    const name = filename.toString().replace(/\\/g, "/");
    if (!/\.mdx?$/.test(name)) return;
    if (!existsSync(join(articlesDir, name))) {
      console.log(`[content:import] ${name} removed; run --prune to delete the row.`);
      return;
    }
    pending.add(name);
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void flush(), 500);
  });

  process.on("SIGINT", () => {
    console.log("\n[content:watch] stopped");
    process.exit(0);
  });
} else {
  const names = file ? [file.replace(/^.*[\\/]/, "")] : articleFiles();
  const imported = await run(names);
  if (prune && !dryRun) await pruneArticles(imported);
}
