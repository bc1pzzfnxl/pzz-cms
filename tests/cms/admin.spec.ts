import { expect, type Page, test } from "@playwright/test";
import { gotoPublic, publicRequest, waitForHydration } from "../helpers";

/** Save a new article and return the editor URL once the app navigates to it. */
async function saveNewArticle(page: Page): Promise<string> {
  await page.getByTestId("save").click();
  await page.waitForURL(/\/admin\/[0-9a-f-]{36}\/?$/, { timeout: 30_000 });
  return page.url();
}

/** Publish the open article, wait for the API, then for the admin redirect. */
async function publish(page: Page) {
  const published = page.waitForResponse(
    (response) => response.url().includes("/status/") && response.status() === 200,
  );
  await page.getByTestId("publish").click();
  await published;
  // The editor navigates back to the articles list after a status change;
  // wait for it before the test issues its own navigation.
  await page.waitForURL(/\/admin\/articles\/?$/, { timeout: 30_000 });
}

test("create, publish and read back an article", async ({ page }) => {
  await page.goto("/admin/articles/");
  await expect(page.getByRole("heading", { name: "Articles" })).toBeVisible();

  await page.getByRole("link", { name: "New article" }).click();
  await expect(page).toHaveURL(/\/admin\/new\/?$/);

  await page.getByTestId("title").fill("Article de test E2E");
  await page.getByTestId("description").fill("Un article créé par le test de bout en bout.");

  const editor = page.locator('[data-testid="body-editor"] [contenteditable="true"]').first();
  await editor.click();
  await page.keyboard.type("Bonjour depuis le test.");
  await expect(editor).toContainText("Bonjour");

  await saveNewArticle(page);
  await publish(page);

  await gotoPublic(page, "/article-de-test-e2e/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Article de test E2E");
  await expect(page.locator("article")).toContainText("Bonjour depuis le test.");
});

test("a draft is not visible on the public site", async ({ page }) => {
  await page.goto("/admin/articles/");
  await page.getByRole("link", { name: "New article" }).click();

  await page.getByTestId("title").fill("Brouillon E2E");
  await saveNewArticle(page);

  const response = await publicRequest(page, "/brouillon-e2e/");
  expect(response.status()).toBe(404);
});

test("a stale save does not overwrite a newer one", async ({ page, browser }) => {
  await page.goto("/admin/articles/");
  await page.getByRole("link", { name: "New article" }).click();
  await page.getByTestId("title").fill("Revision E2E");
  await saveNewArticle(page);
  const editorUrl = page.url();

  // A second tab opens on the same revision.
  const secondContext = await browser.newContext();
  const secondPage = await secondContext.newPage();
  await secondPage.goto(editorUrl);

  // First tab saves: the revision moves on.
  await page.getByTestId("title").fill("Revision E2E first writer");
  const saved = page.waitForResponse(
    (response) => response.url().includes("/admin/api/articles/") && response.status() === 200,
  );
  await page.getByTestId("save").click();
  await saved;

  // The second tab still holds the old revision: the save is refused.
  await secondPage.getByTestId("title").fill("Revision E2E second writer");
  const rejected = secondPage.waitForResponse(
    (response) => response.url().includes("/admin/api/articles/") && response.status() === 409,
  );
  await secondPage.getByTestId("save").click();
  await rejected;
  await expect(secondPage.getByTestId("conflict")).toBeVisible();

  // The first writer's text survived.
  await page.reload();
  await expect(page.getByTestId("title")).toHaveValue("Revision E2E first writer");

  await secondContext.close();
});

test("autosaves a draft three seconds after typing stops", async ({ page }) => {
  await page.goto("/admin/articles/");
  await page.getByRole("link", { name: "New article" }).click();
  await page.getByTestId("title").fill("Autosave E2E");
  await saveNewArticle(page);

  await page.getByTestId("title").fill("Autosave E2E edited");
  const autosaved = page.waitForResponse(
    (response) =>
      response.url().includes("/admin/api/articles/") &&
      response.request().method() === "PUT" &&
      response.status() === 200,
    { timeout: 20_000 },
  );
  await autosaved;
  await expect(page.getByTestId("save-state")).toContainText("Saved");

  await page.reload();
  await expect(page.getByTestId("title")).toHaveValue("Autosave E2E edited");
});

test("shows the saved versions of an article", async ({ page }) => {
  await page.goto("/admin/articles/");
  await page.getByRole("link", { name: "New article" }).click();
  await page.getByTestId("title").fill("History E2E v1");
  await saveNewArticle(page);

  await page.getByTestId("title").fill("History E2E v2");
  const saved = page.waitForResponse(
    (response) =>
      response.url().includes("/admin/api/articles/") &&
      response.request().method() === "PUT" &&
      response.status() === 200,
  );
  await page.getByTestId("save").click();
  await saved;

  await page.getByRole("button", { name: "History" }).click();
  await expect(page.getByTestId("history")).toBeVisible();
  await expect(page.getByTestId("history")).toContainText("v1");
  await expect(page.getByTestId("history")).toContainText("v2");
});

test("publishes several drafts at once", async ({ page }) => {
  for (const title of ["Bulk A", "Bulk B"]) {
    const created = await page.request.post("/admin/api/articles/", { data: { title } });
    expect(created.status()).toBe(201);
  }

  await page.goto("/admin/articles/");
  await page.getByRole("checkbox", { name: "Select Bulk A" }).check();
  await page.getByRole("checkbox", { name: "Select Bulk B" }).check();
  await expect(page.getByTestId("bulk-count")).toHaveText("2 selected");

  const loaded = page.waitForEvent("load");
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await loaded;

  await expect(page.getByRole("row", { name: /Bulk A/ })).toContainText("published");
  await expect(page.getByRole("row", { name: /Bulk B/ })).toContainText("published");
});

test("deletes selected articles after confirmation", async ({ page }) => {
  const ids: string[] = [];
  for (const title of ["Bulk delete A", "Bulk delete B"]) {
    const created = await page.request.post("/admin/api/articles/", { data: { title } });
    expect(created.status()).toBe(201);
    const article = (await created.json()) as { id: string };
    ids.push(article.id);
  }

  try {
    await page.goto("/admin/articles/");
    await waitForHydration(page);
    await page.getByRole("checkbox", { name: "Select Bulk delete A" }).check();
    await page.getByRole("checkbox", { name: "Select Bulk delete B" }).check();

    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByRole("alertdialog")).toContainText("Delete 2 articles?");
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    await expect(page.getByRole("row", { name: /Bulk delete A/ })).toBeVisible();

    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await page.getByRole("button", { name: "Delete 2 articles" }).click();
    await expect(page.getByRole("row", { name: /Bulk delete A/ })).toHaveCount(0);
  } finally {
    await page.request.post("/admin/api/articles/bulk/", { data: { action: "delete", ids } });
  }
});

test("duplicates an article as a draft", async ({ page }) => {
  const created = await page.request.post("/admin/api/articles/", {
    data: { title: "Duplicate E2E" },
  });
  expect(created.status()).toBe(201);

  await page.goto("/admin/articles/");
  const row = page.getByRole("row", { name: /Duplicate E2E/ });
  await row.getByRole("button", { name: "Duplicate" }).click();
  await page.waitForURL(/\/admin\/[0-9a-f-]{36}\/?$/);

  await expect(page.getByTestId("title")).toHaveValue("Duplicate E2E (copy)");
});

test("edits the SEO overrides and publishes them", async ({ page }) => {
  await page.goto("/admin/articles/");
  await page.getByRole("link", { name: "New article" }).click();
  await page.getByTestId("title").fill("SEO E2E");
  await page.getByTestId("meta-title").fill("SEO E2E — meta");
  await page.getByTestId("meta-description").fill("Description méta du test.");
  await page.getByTestId("canonical-url").fill("/seo-e2e/");
  await expect(page.getByTestId("serp-preview")).toContainText("SEO E2E — meta");
  await saveNewArticle(page);
  await publish(page);

  await gotoPublic(page, "/seo-e2e/");
  await expect(page).toHaveTitle("SEO E2E — meta");
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    "Description méta du test.",
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/seo-e2e\/$/);
});

test("a noindex article is reachable but absent from the sitemap", async ({ page }) => {
  const created = await page.request.post("/admin/api/articles/", {
    data: { title: "Noindex E2E" },
  });
  expect(created.status()).toBe(201);
  const { id } = (await created.json()) as { id: string };

  const updated = await page.request.put(`/admin/api/articles/${id}/`, {
    data: { noindex: true, rev: 1 },
  });
  expect(updated.status()).toBe(200);
  const published = await page.request.post(`/admin/api/articles/${id}/status/`, {
    data: { status: "published" },
  });
  expect(published.status()).toBe(200);

  await gotoPublic(page, "/noindex-e2e/");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);

  const sitemap = await publicRequest(page, "/sitemap.xml");
  expect(await sitemap.text()).not.toContain("/noindex-e2e/");
});
