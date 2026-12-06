import { Database as Sqlite } from "bun:sqlite";
import { readFileSync } from "node:fs";
import type { Content } from "@pzz-cms/core";
import { createContent } from "@pzz-cms/core";
import { beforeEach, describe, expect, it } from "vitest";
import { createBunDatabase } from "../helpers/bun-d1";

const MIGRATIONS = [
  "../../migrations/0001_init.sql",
  "../../migrations/0002_documents.sql",
  "../../migrations/0003_categories.sql",
  "../../migrations/0004_category_description.sql",
  "../../migrations/0005_settings.sql",
  "../../migrations/0006_revisions.sql",
  "../../migrations/0007_editor_safety.sql",
  "../../migrations/0008_scheduled_publishing.sql",
  "../../migrations/0009_webhooks.sql",
  "../../migrations/0010_remove_scheduled_publishing.sql",
  "../../migrations/0011_seo_fields.sql",
  "../../migrations/0012_redirect_hits.sql",
  "../../migrations/0013_series.sql",
  "../../migrations/0014_snippets.sql",
].map((path) => readFileSync(new URL(path, import.meta.url), "utf8"));

function applyMigration(sqlite: Sqlite, sql: string) {
  const cleaned = sql
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n");
  for (const statement of cleaned.split(";")) {
    const trimmed = statement.trim();
    if (trimmed) sqlite.run(trimmed);
  }
}

describe("editorial series", () => {
  let content: Content;
  let sqlite: Sqlite;

  beforeEach(() => {
    sqlite = new Sqlite(":memory:");
    for (const migration of MIGRATIONS) applyMigration(sqlite, migration);
    content = createContent(createBunDatabase(sqlite));
  });

  it("creates a series with an ASCII slug", async () => {
    const series = await content.createSeries({ name: "Les manuscrits de la mer Morte" });
    expect(series.slug).toBe("les-manuscrits-de-la-mer-morte");
    expect(await content.getSeriesBySlug(series.slug)).toMatchObject({ name: series.name });
  });

  it("de-duplicates a series slug", async () => {
    await content.createSeries({ name: "Manuscrits" });
    const second = await content.createSeries({ name: "Manuscrits" });
    expect(second.slug).toBe("manuscrits-2");
  });

  it("appends new articles to the end of the series", async () => {
    const series = await content.createSeries({ name: "Manuscrits" });
    const first = await content.createArticle({
      title: "Premier",
      status: "published",
      seriesId: series.id,
    });
    const second = await content.createArticle({
      title: "Deuxième",
      status: "published",
      seriesId: series.id,
    });

    expect(first.seriesOrder).toBe(1);
    expect(second.seriesOrder).toBe(2);

    const summary = (await content.listSeries())[0];
    expect(summary).toMatchObject({ totalCount: 2, publishedCount: 2 });
    expect(summary?.articles.map((article) => article.slug)).toEqual([first.slug, second.slug]);
  });

  it("lists published articles in reading order and ignores drafts", async () => {
    const series = await content.createSeries({ name: "Manuscrits" });
    const first = await content.createArticle({
      title: "Premier",
      status: "published",
      seriesId: series.id,
    });
    const draft = await content.createArticle({ title: "Brouillon", seriesId: series.id });
    const second = await content.createArticle({
      title: "Deuxième",
      status: "published",
      seriesId: series.id,
    });

    const posts = await content.listPublishedBySeries(series.id);
    expect(posts.map((post) => post.slug)).toEqual([first.slug, second.slug]);
    expect(draft.seriesOrder).toBe(2);

    const summary = (await content.listSeries())[0];
    expect(summary).toMatchObject({ totalCount: 3, publishedCount: 2 });
  });

  it("computes previous and next among published entries", async () => {
    const series = await content.createSeries({ name: "Manuscrits" });
    const first = await content.createArticle({
      title: "Premier",
      status: "published",
      seriesId: series.id,
    });
    const second = await content.createArticle({
      title: "Deuxième",
      status: "published",
      seriesId: series.id,
    });

    const firstNav = await content.getSeriesNavigation(first.id);
    expect(firstNav).toMatchObject({ index: 1, total: 2, previous: null });
    expect(firstNav?.next?.slug).toBe(second.slug);

    const secondNav = await content.getSeriesNavigation(second.id);
    expect(secondNav).toMatchObject({ index: 2, total: 2, next: null });
    expect(secondNav?.previous?.slug).toBe(first.slug);

    expect(await content.getSeriesNavigation("unknown")).toBeNull();
  });

  it("includes the draft itself in a preview navigation", async () => {
    const series = await content.createSeries({ name: "Manuscrits" });
    await content.createArticle({ title: "Premier", status: "published", seriesId: series.id });
    const draft = await content.createArticle({ title: "Brouillon", seriesId: series.id });

    const nav = await content.getSeriesNavigation(draft.id);
    expect(nav).toMatchObject({ index: 2, total: 2 });
  });

  it("reorders a series", async () => {
    const series = await content.createSeries({ name: "Manuscrits" });
    const first = await content.createArticle({
      title: "Premier",
      status: "published",
      seriesId: series.id,
    });
    const second = await content.createArticle({
      title: "Deuxième",
      status: "published",
      seriesId: series.id,
    });

    await content.reorderSeries(series.id, [second.id, first.id]);

    const posts = await content.listPublishedBySeries(series.id);
    expect(posts.map((post) => post.slug)).toEqual([second.slug, first.slug]);
  });

  it("moves an article to another series when its id changes", async () => {
    const one = await content.createSeries({ name: "Un" });
    const two = await content.createSeries({ name: "Deux" });
    const article = await content.createArticle({ title: "Article", seriesId: one.id });

    const moved = await content.updateArticle(article.id, { seriesId: two.id });
    expect(moved.seriesId).toBe(two.id);
    expect(moved.seriesOrder).toBe(1);
  });

  it("creates a redirect when a series slug changes", async () => {
    const series = await content.createSeries({ name: "Manuscrits" });
    await content.updateSeries(series.id, { slug: "manuscrits-mer-morte" });

    expect(await content.getRedirect("/serie/manuscrits/")).toMatchObject({
      toPath: "/serie/manuscrits-mer-morte/",
    });
  });

  it("leaves articles in place when a series is deleted", async () => {
    const series = await content.createSeries({ name: "Manuscrits" });
    const article = await content.createArticle({ title: "Article", seriesId: series.id });

    await content.deleteSeries(series.id);

    expect(await content.getSeriesById(series.id)).toBeNull();
    const stored = await content.getArticleById(article.id);
    expect(stored).toMatchObject({ seriesId: null, seriesOrder: null });
  });

  it("keeps the series on a duplicate but appends it", async () => {
    const series = await content.createSeries({ name: "Manuscrits" });
    const article = await content.createArticle({
      title: "Article",
      status: "published",
      seriesId: series.id,
    });

    const copy = await content.duplicateArticle(article.id);
    expect(copy.seriesId).toBe(series.id);
    expect(copy.seriesOrder).toBeNull();
  });
});
