import { expect, test } from "@playwright/test";
import { SITE_BASE_URL, waitForHydration } from "../helpers";

test("adds a redirect, counts its hits and deletes it", async ({ page }) => {
  await page.goto("/admin/redirects/");
  await waitForHydration(page);
  await page.getByTestId("redirect-from").fill("/e2e-ancien");
  await page.getByTestId("redirect-to").fill("/premier-article");
  await page.getByRole("button", { name: "Add redirect" }).click();

  const row = page.locator('[data-redirect-row="/e2e-ancien/"]');
  await expect(row).toBeVisible();
  await expect(row).toHaveAttribute("data-hits", "0");

  const redirected = await page.request.get(`${SITE_BASE_URL}/e2e-ancien/`, {
    maxRedirects: 0,
  });
  expect(redirected.status()).toBe(301);
  expect(redirected.headers().location).toBe("/premier-article/");

  await page.reload();
  await expect(page.locator('[data-redirect-row="/e2e-ancien/"]')).toHaveAttribute(
    "data-hits",
    "1",
  );

  await row.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("Delete the redirect");
  await page.getByRole("button", { name: "Delete redirect" }).click();
  await expect(page.locator('[data-redirect-row="/e2e-ancien/"]')).toHaveCount(0);
});

test("rejects a redirect whose source is a live article", async ({ page }) => {
  const response = await page.request.post("/admin/api/redirects/", {
    data: { fromPath: "/premier-article/", toPath: "/ailleurs/" },
  });
  expect(response.status()).toBe(400);
});

test("renames a category and keeps the old URL with a 301", async ({ page }) => {
  const list = await page.request.get("/admin/api/categories/");
  const categories = (await list.json()) as { id: string; slug: string }[];
  const category = categories.find((item) => item.slug === "theologie") ?? categories[0];
  expect(category).toBeTruthy();

  const nextSlug = `theologie-e2e-${Date.now()}`;
  const renamed = await page.request.put(`/admin/api/categories/${category?.id}/`, {
    data: { slug: nextSlug },
  });
  expect(renamed.status()).toBe(200);

  const old = await page.request.get(`${SITE_BASE_URL}/categorie/${category?.slug}/`, {
    maxRedirects: 0,
  });
  expect(old.status()).toBe(301);
  expect(old.headers().location).toBe(`/categorie/${nextSlug}/`);
});

test("warns that a published slug change creates a 301", async ({ page }) => {
  const title = `Slug E2E ${Date.now()}`;
  await page.goto("/admin/articles/");
  await page.getByRole("link", { name: "New article" }).click();
  await page.getByTestId("title").fill(title);
  await page.getByTestId("save").click();
  await page.waitForURL(/\/admin\/[0-9a-f-]{36}\/?$/);
  const id = page.url().match(/\/admin\/([0-9a-f-]{36})\/?$/)?.[1];
  expect(id).toBeTruthy();
  const oldSlug = await page.getByTestId("slug").inputValue();

  await page.getByTestId("publish").click();
  await page.waitForURL(/\/admin\/articles\/?$/);

  await page.goto(`/admin/${id}`);
  await page.getByTestId("slug").fill(`${oldSlug}-renomme`);
  await expect(page.getByTestId("slug-redirect-note")).toContainText(`/${oldSlug}/`);

  const saved = page.waitForResponse(
    (response) =>
      response.url().includes(`/admin/api/articles/${id}/`) &&
      response.request().method() === "PUT" &&
      response.status() === 200,
  );
  await page.getByTestId("save").click();
  await saved;

  const old = await page.request.get(`${SITE_BASE_URL}/${oldSlug}/`, { maxRedirects: 0 });
  expect(old.status()).toBe(301);
  expect(old.headers().location).toBe(`/${oldSlug}-renomme/`);
});
