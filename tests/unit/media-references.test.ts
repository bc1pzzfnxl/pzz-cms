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

const KEY = "images/ancienne-a1b2c3.webp";

describe("media references", () => {
  let content: Content;
  let sqlite: Sqlite;

  beforeEach(() => {
    sqlite = new Sqlite(":memory:");
    for (const migration of MIGRATIONS) applyMigration(sqlite, migration);
    content = createContent(createBunDatabase(sqlite));
  });

  it("finds articles, documents, revisions and site identity", async () => {
    await content.createMedia({ r2Key: KEY, width: 800, height: 600, alt: "Ancienne image" });
    await content.saveSite({
      ...(await content.getSite()),
      logo: `/media/${KEY}/`,
      defaultCover: "/images/autre.webp",
    });

    const article = await content.createArticle({
      title: "Avec image",
      status: "published",
      ogImageKey: KEY,
      bodyMdx: `![Une image](/media/${KEY}/)`,
      bodyHtml: `<p><img src="/media/${KEY}/" alt="Une image"></p>`,
    });
    const document = await content.createDocument({
      filename: "page.json",
      title: "Page",
      bodyJson: JSON.stringify({ sections: [{ image: `/media/${KEY}/` }] }),
    });
    const snippet = await content.createSnippet({
      name: "Encart",
      bodyMdx: `![Une image](/media/${KEY}/)`,
    });

    const references = await content.listMediaReferences(KEY);
    expect(references.articles).toHaveLength(1);
    expect(references.articles[0]).toMatchObject({
      id: article.id,
      status: "published",
      asCover: true,
      inBody: true,
    });
    expect(references.documents).toHaveLength(1);
    expect(references.documents[0]).toMatchObject({ id: document.id, inBody: true });
    expect(references.snippets).toHaveLength(1);
    expect(references.snippets[0]).toMatchObject({ id: snippet.id, name: "Encart" });
    expect(references.revisions.length).toBeGreaterThan(0);
    expect(references.revisions[0]?.articleId).toBe(article.id);
    expect(references.identity).toEqual({ logo: true, defaultCover: false });
  });

  it("counts the site identity in the usage index", async () => {
    await content.createMedia({ r2Key: KEY });
    await content.saveSite({ ...(await content.getSite()), logo: `/media/${KEY}/` });

    expect((await content.getMediaUsage())[KEY]).toBe(1);
  });

  it("returns the revision content that must be rewritten", async () => {
    await content.createMedia({ r2Key: KEY });
    const article = await content.createArticle({
      title: "Avec image",
      bodyMdx: `![Une image](/media/${KEY}/)`,
      bodyHtml: `<p><img src="/media/${KEY}/" alt="Une image"></p>`,
    });

    const revisions = await content.listRevisionMedia(KEY);
    expect(revisions).toHaveLength(1);
    expect(revisions[0]).toMatchObject({ articleId: article.id, ogImageKey: null });
    expect(revisions[0]?.bodyMdx).toContain(KEY);

    const revision = revisions[0];
    expect(revision).toBeDefined();
    await content.updateRevisionContent(revision?.id ?? "", {
      bodyMdx: "rewritten",
      bodyHtml: "<p>rewritten</p>",
      ogImageKey: "images/nouvelle.webp",
    });
    expect(await content.listRevisionMedia(KEY)).toHaveLength(0);
  });

  it("does not report a key used only as a substring", async () => {
    await content.createMedia({ r2Key: KEY });
    await content.createArticle({
      title: "Autre image",
      bodyMdx: "![x](/media/images/ancienne-a1b2c3-extra.webp/)",
    });

    expect((await content.listMediaReferences(KEY)).articles).toHaveLength(0);
  });
});
