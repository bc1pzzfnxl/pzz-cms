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

describe("snippets", () => {
  let content: Content;
  let sqlite: Sqlite;

  beforeEach(() => {
    sqlite = new Sqlite(":memory:");
    for (const migration of MIGRATIONS) applyMigration(sqlite, migration);
    content = createContent(createBunDatabase(sqlite));
  });

  it("creates a snippet and lists it by name", async () => {
    const first = await content.createSnippet({
      name: "Encart manuscrits",
      bodyMdx: '<Callout type="tip">Texte</Callout>',
    });
    await content.createSnippet({ name: "Ancien encart" });

    expect(first.name).toBe("Encart manuscrits");
    expect(first.bodyMdx).toContain("Callout");
    expect((await content.listSnippets()).map((snippet) => snippet.name)).toEqual([
      "Ancien encart",
      "Encart manuscrits",
    ]);
  });

  it("updates the name and the body", async () => {
    const snippet = await content.createSnippet({ name: "Avant", bodyMdx: "Avant" });
    const updated = await content.updateSnippet(snippet.id, {
      name: "Après",
      bodyMdx: "Après",
    });

    expect(updated).toMatchObject({ name: "Après", bodyMdx: "Après" });
    expect(await content.getSnippetById(snippet.id)).toMatchObject({ name: "Après" });
  });

  it("deletes a snippet", async () => {
    const snippet = await content.createSnippet({ name: "À supprimer" });
    await content.deleteSnippet(snippet.id);
    expect(await content.getSnippetById(snippet.id)).toBeNull();
  });
});
