import { Database as Sqlite } from "bun:sqlite";
import { readFileSync } from "node:fs";
import type { Content } from "@pzz-cms/core";
import { createContent, site } from "@pzz-cms/core";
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

function seed(sqlite: Sqlite) {
  for (const migration of MIGRATIONS) applyMigration(sqlite, migration);
  sqlite
    .query(
      "INSERT INTO articles (id, slug, title, description, body_mdx, status, published_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .run(
      "1",
      "premier-article",
      "Premier article",
      "Résumé 1",
      "# Bonjour",
      "published",
      "2026-01-02T00:00:00Z",
    );
  sqlite
    .query(
      "INSERT INTO articles (id, slug, title, description, body_mdx, status, published_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .run(
      "2",
      "second-article",
      "Second article",
      "Résumé 2",
      "# Salut",
      "published",
      "2026-03-04T00:00:00Z",
    );
  sqlite
    .query(
      "INSERT INTO articles (id, slug, title, description, body_mdx, status) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .run("3", "brouillon", "Brouillon", "Pas publié", "# Draft", "draft");
  sqlite
    .query("INSERT INTO redirects (from_path, to_path) VALUES (?, ?)")
    .run("/ancien-slug/", "/premier-article/");
  sqlite
    .query("INSERT INTO categories (id, slug, name, position) VALUES (?, ?, ?, ?)")
    .run("c1", "theologie", "Théologie", 0);
  sqlite.query("UPDATE articles SET category_id = ? WHERE id = ?").run("c1", "1");
}

describe("content module", () => {
  let content: Content;
  let sqlite: Sqlite;

  beforeEach(() => {
    sqlite = new Sqlite(":memory:");
    seed(sqlite);
    content = createContent(createBunDatabase(sqlite));
  });

  it("lists only published articles, newest first", async () => {
    const posts = await content.listPublished();
    expect(posts.map((p) => p.slug)).toEqual(["second-article", "premier-article"]);
    expect(posts[0]).toMatchObject({
      slug: "second-article",
      title: "Second article",
      description: "Résumé 2",
    });
  });

  it("returns a published article by slug", async () => {
    const article = await content.getPublishedBySlug("premier-article");
    expect(article?.title).toBe("Premier article");
    expect(article?.status).toBe("published");
  });

  it("does not return a draft from the public read path", async () => {
    expect(await content.getPublishedBySlug("brouillon")).toBeNull();
  });

  it("returns a draft from the admin read path", async () => {
    const article = await content.getArticleBySlug("brouillon");
    expect(article?.status).toBe("draft");
  });

  it("returns null for an unknown slug", async () => {
    expect(await content.getPublishedBySlug("inconnu")).toBeNull();
  });

  it("resolves a redirect", async () => {
    expect(await content.getRedirect("/ancien-slug/")).toEqual({
      fromPath: "/ancien-slug/",
      toPath: "/premier-article/",
      hits: 0,
      lastHitAt: null,
    });
    expect(await content.getRedirect("/jamais-vu/")).toBeNull();
  });
});

describe("content module — admin write path", () => {
  let content: Content;
  let sqlite: Sqlite;

  beforeEach(() => {
    sqlite = new Sqlite(":memory:");
    seed(sqlite);
    content = createContent(createBunDatabase(sqlite));
  });

  it("creates a draft with a slug derived from the title", async () => {
    const article = await content.createArticle({ title: "Un article de test" });
    expect(article.slug).toBe("un-article-de-test");
    expect(article.status).toBe("draft");
    expect(article.publishedAt).toBeNull();
  });

  it("de-duplicates slugs on collision", async () => {
    const article = await content.createArticle({ title: "Premier article" });
    expect(article.slug).toBe("premier-article-2");
  });

  it("creates a published article with a publication date", async () => {
    const article = await content.createArticle({
      title: "Nouveau",
      status: "published",
      bodyMdx: "# Nouveau",
      bodyHtml: "<h1>Nouveau</h1>",
    });
    expect(article.status).toBe("published");
    expect(article.publishedAt).not.toBeNull();
    expect(await content.getPublishedBySlug(article.slug)).not.toBeNull();
  });

  it("creates an article with its SEO overrides", async () => {
    const article = await content.createArticle({
      title: "Avec SEO",
      metaTitle: "Titre méta",
      metaDescription: "Description méta.",
      canonicalUrl: "/canonique/",
      noindex: true,
    });
    expect(article.metaTitle).toBe("Titre méta");
    expect(article.metaDescription).toBe("Description méta.");
    expect(article.canonicalUrl).toBe("/canonique/");
    expect(article.noindex).toBe(true);
  });

  it("updates fields and bumps updated_at", async () => {
    const created = await content.createArticle({ title: "Titre initial" });
    const updated = await content.updateArticle(created.id, {
      title: "Titre modifié",
      bodyHtml: "<p>Corps</p>",
    });
    expect(updated.title).toBe("Titre modifié");
    expect(updated.bodyHtml).toBe("<p>Corps</p>");
    expect(updated.updatedAt >= updated.createdAt).toBe(true);
  });

  it("publishes then unpublishes", async () => {
    const created = await content.createArticle({ title: "À publier" });
    const published = await content.setStatus(created.id, "published");
    expect(published.status).toBe("published");
    expect(published.publishedAt).not.toBeNull();

    const drafted = await content.setStatus(created.id, "draft");
    expect(drafted.status).toBe("draft");
    expect(await content.getPublishedBySlug(created.slug)).toBeNull();
  });

  it("lists drafts and published articles for the admin", async () => {
    const rows = await content.listAll();
    expect(rows).toHaveLength(3);
    expect(rows.some((row) => row.status === "draft")).toBe(true);
  });

  it("exposes description, cover, alt and length flags on the admin list", async () => {
    const rows = await content.listAll();
    const premier = rows.find((row) => row.slug === "premier-article");
    expect(premier).toMatchObject({
      hasDescription: true,
      hasCover: false,
      missingAlt: false,
    });
    expect(premier?.words).toBeGreaterThan(0);
  });

  it("creates a 301 redirect when a published article's slug changes", async () => {
    const created = await content.createArticle({ title: "Ancien titre", status: "published" });
    const updated = await content.updateArticle(created.id, { slug: "nouveau-titre" });

    expect(updated.slug).toBe("nouveau-titre");
    expect(await content.getRedirect("/ancien-titre/")).toMatchObject({
      fromPath: "/ancien-titre/",
      toPath: "/nouveau-titre/",
    });
  });

  it("does not create a redirect for a draft", async () => {
    const created = await content.createArticle({ title: "Brouillon titre" });
    await content.updateArticle(created.id, { slug: "brouillon-renomme" });
    expect(await content.getRedirect("/brouillon-titre/")).toBeNull();
  });

  it("de-duplicates a slug on update", async () => {
    const created = await content.createArticle({ title: "Unique" });
    const updated = await content.updateArticle(created.id, { slug: "premier-article" });
    expect(updated.slug).toBe("premier-article-2");
  });

  it("re-points an existing redirect instead of chaining", async () => {
    const created = await content.createArticle({ title: "Chaine", status: "published" });
    await content.updateArticle(created.id, { slug: "chaine-2" });
    await content.updateArticle(created.id, { slug: "chaine-3" });

    expect(await content.getRedirect("/chaine/")).toMatchObject({
      fromPath: "/chaine/",
      toPath: "/chaine-3/",
    });
  });

  it("counts redirect hits with a timestamp", async () => {
    await content.recordRedirectHit("/ancien-slug/");
    await content.recordRedirectHit("/ancien-slug/");

    const redirect = await content.getRedirect("/ancien-slug/");
    expect(redirect?.hits).toBe(2);
    expect(redirect?.lastHitAt).not.toBeNull();
  });

  it("saves a manual redirect with a canonical trailing slash", async () => {
    const saved = await content.saveRedirect("/vieux", "/premier-article");
    expect(saved).toMatchObject({
      fromPath: "/vieux/",
      toPath: "/premier-article/",
      hits: 0,
    });
    expect((await content.listRedirects()).map((item) => item.fromPath)).toContain("/vieux/");

    await content.deleteRedirect("/vieux/");
    expect(await content.getRedirect("/vieux/")).toBeNull();
  });

  it("records media and reads it back", async () => {
    const media = await content.createMedia({
      r2Key: "images/a-x.webp",
      width: 800,
      height: 600,
      alt: "Une image",
    });

    expect(media).toMatchObject({
      r2Key: "images/a-x.webp",
      width: 800,
      height: 600,
      alt: "Une image",
    });
    expect(await content.getMediaByKey("images/a-x.webp")).toEqual(media);
    expect(await content.getMediaByKey("images/absent.webp")).toBeNull();
  });

  it("updates a media alt", async () => {
    await content.createMedia({ r2Key: "images/a-x.webp", width: 800, height: 600, alt: null });

    const media = await content.updateMediaAlt("images/a-x.webp", "Mosaïque de Ravenne");

    expect(media?.alt).toBe("Mosaïque de Ravenne");
    expect((await content.getMediaByKey("images/a-x.webp"))?.alt).toBe("Mosaïque de Ravenne");
  });

  it("detects media references and deletes an unused row", async () => {
    await content.createMedia({ r2Key: "images/a-x.webp", width: 800, height: 600, alt: null });
    expect(await content.isMediaReferenced("images/a-x.webp")).toBe(false);

    await content.updateArticle("1", {
      bodyMdx: "![x](/media/images/a-x.webp/)",
      bodyHtml: '<img src="/media/images/a-x.webp/">',
    });
    expect(await content.isMediaReferenced("images/a-x.webp")).toBe(true);

    await content.deleteMedia("images/a-x.webp");
    expect(await content.getMediaByKey("images/a-x.webp")).toBeNull();
    expect(await content.listMedia()).toEqual([]);
  });

  it("returns the category of a published article", async () => {
    const posts = await content.listPublished();

    expect(posts.find((post) => post.slug === "premier-article")?.category).toEqual({
      id: "c1",
      slug: "theologie",
      name: "Théologie",
    });
    expect(posts.find((post) => post.slug === "second-article")?.category).toBeNull();
  });

  it("reads a category by slug and lists its published articles", async () => {
    const category = await content.getCategoryBySlug("theologie");
    expect(category).toMatchObject({ id: "c1", name: "Théologie" });
    expect(await content.getCategoryBySlug("absent")).toBeNull();

    const posts = await content.listPublishedByCategory("c1");
    expect(posts.map((post) => post.slug)).toEqual(["premier-article"]);
  });

  it("creates, renames and deletes categories", async () => {
    const created = await content.createCategory({
      name: "Histoire",
      description: "Histoire des religions.",
    });
    expect(created.slug).toBe("histoire");
    expect(created.position).toBe(1);
    expect(created.description).toBe("Histoire des religions.");

    const renamed = await content.updateCategory(created.id, {
      name: "Histoire ancienne",
      description: "Antiquité tardive.",
    });
    expect(renamed.name).toBe("Histoire ancienne");
    expect(renamed.description).toBe("Antiquité tardive.");

    await content.deleteCategory("c1");
    expect((await content.listCategories()).map((category) => category.slug)).toEqual(["histoire"]);

    const posts = await content.listPublished();
    expect(posts.find((post) => post.slug === "premier-article")?.category).toBeNull();
  });

  it("creates a 301 when a category slug changes", async () => {
    await content.updateCategory("c1", { slug: "theologie-chretienne" });

    expect(await content.getRedirect("/categorie/theologie/")).toMatchObject({
      fromPath: "/categorie/theologie/",
      toPath: "/categorie/theologie-chretienne/",
    });
  });

  it("returns the shipped theme until one is saved, then round-trips it", async () => {
    const initial = await content.getTheme();
    expect(initial.light.background).toBe("#ffffff");
    expect(initial.dark.background).toBe("#111111");

    const saved = await content.saveTheme({
      light: { ...initial.light, background: "#fdf6e3", link: "#b58900" },
      dark: initial.dark,
    });
    expect(saved.light.background).toBe("#fdf6e3");

    const readBack = await content.getTheme();
    expect(readBack.light.background).toBe("#fdf6e3");
    expect(readBack.light.link).toBe("#b58900");
    expect(readBack.dark.background).toBe("#111111");
  });

  it("falls back to the defaults when the stored theme is corrupted", async () => {
    await sqlite.query("INSERT INTO settings (key, value) VALUES ('theme', ?)").run("not json");
    expect((await content.getTheme()).light.background).toBe("#ffffff");

    await sqlite
      .query("UPDATE settings SET value = ? WHERE key = 'theme'")
      .run(JSON.stringify({ light: { background: "red" } }));
    expect((await content.getTheme()).light.background).toBe("#ffffff");
  });

  it("round-trips the site identity and resets it", async () => {
    const defaults = await content.getSite();
    const saved = await content.saveSite({
      ...defaults,
      name: "Mon blog",
      url: "https://blog.example",
      author: { ...defaults.author, name: "Auteur test" },
    });
    expect(saved.name).toBe("Mon blog");
    expect((await content.getSite()).url).toBe("https://blog.example");

    await content.resetSite();
    expect((await content.getSite()).name).toBe(defaults.name);
  });

  it("falls back to the defaults when the stored site is corrupted", async () => {
    await sqlite.query("INSERT INTO settings (key, value) VALUES ('site', ?)").run("{nope");
    expect((await content.getSite()).name).toBe(site.name);
  });

  describe("revisions", () => {
    it("bumps the revision on every update", async () => {
      const before = await content.getArticleById("1");
      expect(before?.rev).toBe(1);

      const saved = await content.updateArticle("1", { title: "Renamed" }, before?.rev);
      expect(saved.rev).toBe(2);
      expect(saved.title).toBe("Renamed");
    });

    it("rejects a write based on a stale revision", async () => {
      const first = await content.getArticleById("1");
      await content.updateArticle("1", { title: "First writer" }, first?.rev);

      await expect(
        content.updateArticle("1", { title: "Second writer" }, first?.rev),
      ).rejects.toMatchObject({ code: "REVISION_CONFLICT" });

      const current = await content.getArticleById("1");
      expect(current?.title).toBe("First writer");
      expect(current?.rev).toBe(2);
    });

    it("keeps unconditional writes working for scripts", async () => {
      const saved = await content.updateArticle("1", { title: "No token" });
      expect(saved.rev).toBe(2);
    });

    it("does not bump the revision when only the status changes", async () => {
      const before = await content.getArticleById("1");
      const published = await content.setStatus("1", "draft");
      expect(published.rev).toBe(before?.rev);
    });
  });

  describe("attention", () => {
    it("reports stale drafts, missing metadata and orphan media", async () => {
      // A draft untouched for years, one published article with no description
      // and no cover, one referenced image and one orphan.
      sqlite
        .query(
          "INSERT INTO articles (id, slug, title, description, body_mdx, body_html, status, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .run(
          "old",
          "vieux-brouillon",
          "Old draft",
          "",
          "![img](/media/images/used.webp)",
          '<img src="/media/images/used.webp">',
          "draft",
          "2020-01-01T00:00:00Z",
        );
      sqlite
        .query(
          "INSERT INTO articles (id, slug, title, description, body_mdx, status) VALUES (?, ?, ?, ?, ?, ?)",
        )
        .run("bare", "sans-meta", "No metadata", "", "![](/media/images/noalt.webp)", "published");
      sqlite
        .query("INSERT INTO media (id, r2_key) VALUES (?, ?), (?, ?)")
        .run("m1", "images/used.webp", "m2", "images/orphan.webp");

      const attention = await content.getAttention();

      expect(attention.staleDraftCount).toBe(1);
      expect(attention.staleDrafts.map((draft) => draft.slug)).toEqual(["vieux-brouillon"]);
      expect(attention.missingDescription).toBe(1);
      expect(attention.missingCover).toBe(3);
      expect(attention.missingAlt).toBe(1);
      expect(attention.orphanMedia).toBe(1);
    });

    it("reports nothing when the blog is healthy", async () => {
      sqlite.query("DELETE FROM articles").run();
      const attention = await content.getAttention();
      expect(attention).toEqual({
        staleDrafts: [],
        staleDraftCount: 0,
        missingDescription: 0,
        missingCover: 0,
        missingAlt: 0,
        orphanMedia: 0,
      });
    });
  });

  describe("draft preview", () => {
    it("creates a token on demand, idempotently", async () => {
      const first = await content.ensurePreviewToken("3");
      expect(first).toMatch(/^[0-9a-f]{32}$/);
      expect(await content.ensurePreviewToken("3")).toBe(first);
    });

    it("returns a draft only with the right token", async () => {
      const token = await content.ensurePreviewToken("3");
      expect((await content.getPreviewArticle("3", token))?.slug).toBe("brouillon");
      expect(await content.getPreviewArticle("3", "wrong")).toBeNull();
      expect(await content.getPreviewArticle("3", "")).toBeNull();
      expect(await content.getPreviewArticle("1", token)).toBeNull();
    });

    it("revokes the token", async () => {
      const token = await content.ensurePreviewToken("3");
      await content.revokePreviewToken("3");
      expect(await content.getPreviewArticle("3", token)).toBeNull();
    });

    it("does not bump the revision", async () => {
      const before = await content.getArticleById("3");
      await content.ensurePreviewToken("3");
      expect((await content.getArticleById("3"))?.rev).toBe(before?.rev);
    });
  });

  describe("article history", () => {
    it("records the initial state and each distinct save", async () => {
      const created = await content.createArticle({ title: "Historique" });
      let revisions = await content.listRevisions(created.id);
      expect(revisions).toHaveLength(1);
      expect(revisions[0]).toMatchObject({ rev: 1, title: "Historique" });

      await content.updateArticle(created.id, { title: "Historique 2" });
      revisions = await content.listRevisions(created.id);
      expect(revisions).toHaveLength(2);
      expect(revisions[0].rev).toBe(2);
      expect(revisions[0].title).toBe("Historique 2");
    });

    it("folds identical saves into the latest revision", async () => {
      const created = await content.createArticle({
        title: "Identique",
        bodyMdx: "a",
        bodyHtml: "a",
      });
      await content.updateArticle(created.id, { bodyMdx: "a", bodyHtml: "a" });
      await content.updateArticle(created.id, { bodyMdx: "a", bodyHtml: "a" });

      const revisions = await content.listRevisions(created.id);
      expect(revisions).toHaveLength(1);
      expect(revisions[0].rev).toBe(3);
    });

    it("restores content and keeps the slug", async () => {
      const created = await content.createArticle({
        title: "Avant",
        bodyMdx: "v1",
        bodyHtml: "<p>v1</p>",
      });
      const second = await content.updateArticle(created.id, {
        title: "Après",
        bodyMdx: "v2",
        bodyHtml: "<p>v2</p>",
      });
      const first = (await content.listRevisions(created.id)).find((row) => row.rev === 1);
      expect(first).toBeDefined();

      const restored = await content.restoreRevision(created.id, first?.id as string, second.rev);
      expect(restored.title).toBe("Avant");
      expect(restored.bodyMdx).toBe("v1");
      expect(restored.slug).toBe(created.slug);
      expect(restored.rev).toBe(second.rev + 1);
    });

    it("rejects a restore based on a stale revision", async () => {
      const created = await content.createArticle({ title: "Conflit" });
      const first = (await content.listRevisions(created.id))[0];
      const second = await content.updateArticle(created.id, { title: "Deux" });
      await content.updateArticle(created.id, { title: "Trois" });

      await expect(content.restoreRevision(created.id, first.id, second.rev)).rejects.toMatchObject(
        { code: "REVISION_CONFLICT" },
      );
    });
  });

  describe("media usage", () => {
    it("counts referencing articles and reports orphans", async () => {
      await content.createMedia({ r2Key: "images/used.webp" });
      await content.createMedia({ r2Key: "images/orphan.webp" });
      await content.updateArticle("1", {
        bodyMdx: "![x](/media/images/used.webp/)",
        bodyHtml: '<img src="/media/images/used.webp/">',
      });

      const usage = await content.getMediaUsage();
      expect(usage["images/used.webp"]).toBe(1);
      expect(usage["images/orphan.webp"]).toBe(0);
    });
  });

  describe("deletion and duplication", () => {
    it("duplicates an article as a draft with a derived slug", async () => {
      const created = await content.createArticle({
        title: "Original",
        description: "Résumé",
        bodyMdx: "corps",
        bodyHtml: "<p>corps</p>",
        status: "published",
      });

      const copy = await content.duplicateArticle(created.id);
      expect(copy.id).not.toBe(created.id);
      expect(copy.slug).toBe(`${created.slug}-copy`);
      expect(copy.title).toBe("Original (copy)");
      expect(copy.status).toBe("draft");
      expect(copy.publishedAt).toBeNull();
      expect(copy.bodyMdx).toBe("corps");
      expect(copy.rev).toBe(1);
      expect(await content.listRevisions(copy.id)).toHaveLength(1);
    });

    it("de-duplicates the copy slug", async () => {
      const created = await content.createArticle({ title: "Double" });
      await content.duplicateArticle(created.id);
      const second = await content.duplicateArticle(created.id);
      expect(second.slug).toBe(`${created.slug}-copy-2`);
    });

    it("deletes an article and its history", async () => {
      const created = await content.createArticle({ title: "À supprimer" });
      await content.updateArticle(created.id, { title: "À supprimer 2" });
      expect(await content.listRevisions(created.id)).toHaveLength(2);

      await content.deleteArticle(created.id);
      expect(await content.getArticleById(created.id)).toBeNull();
      expect(await content.listRevisions(created.id)).toHaveLength(0);
    });

    it("deletes several articles in one call", async () => {
      expect(await content.deleteArticles(["1", "2"])).toBe(2);
      expect(await content.getArticleById("1")).toBeNull();
      expect((await content.listAll()).map((row) => row.id)).toEqual(["3"]);
    });
  });

  describe("settings and webhooks", () => {
    it("stores, overwrites and deletes a setting", async () => {
      expect(await content.getSetting("indexnow_key")).toBeNull();

      await content.setSetting("indexnow_key", "abc");
      expect(await content.getSetting("indexnow_key")).toBe("abc");

      await content.setSetting("indexnow_key", "def");
      expect(await content.getSetting("indexnow_key")).toBe("def");

      await content.deleteSetting("indexnow_key");
      expect(await content.getSetting("indexnow_key")).toBeNull();
    });

    it("creates, updates and deletes a webhook", async () => {
      const hook = await content.createWebhook({
        name: "Discord",
        url: "https://example.com/hook",
        secret: "12345678",
        events: ["article.published"],
      });
      expect(hook).toMatchObject({
        name: "Discord",
        active: true,
        events: ["article.published"],
        lastStatus: null,
      });
      expect((await content.listWebhooks()).map((row) => row.id)).toEqual([hook.id]);

      const updated = await content.updateWebhook(hook.id, {
        name: "Discord 2",
        active: false,
        events: ["article.published", "article.unpublished"],
      });
      expect(updated.name).toBe("Discord 2");
      expect(updated.active).toBe(false);
      expect(updated.events).toHaveLength(2);

      await content.deleteWebhook(hook.id);
      expect(await content.listWebhooks()).toEqual([]);
    });

    it("records deliveries, keeps the last 20 and prunes with the hook", async () => {
      const hook = await content.createWebhook({
        name: "Relay",
        url: "https://example.com/relay",
        secret: "12345678",
        events: ["article.published"],
      });

      for (let index = 0; index < 25; index += 1) {
        await content.recordWebhookDelivery(hook.id, "article.published", 200, null);
      }
      expect(await content.listWebhookDeliveries(hook.id)).toHaveLength(20);

      const refreshed = await content.getWebhookById(hook.id);
      expect(refreshed?.lastStatus).toBe(200);
      expect(refreshed?.lastError).toBeNull();
      expect(refreshed?.lastTriggeredAt).not.toBeNull();

      await content.deleteWebhook(hook.id);
      expect(await content.listWebhookDeliveries(hook.id)).toEqual([]);
    });
  });
});
