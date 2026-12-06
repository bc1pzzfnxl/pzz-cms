import { expect, test } from "@playwright/test";

test("a series page lists its published articles in reading order", async ({ page }) => {
  await page.goto("/serie/manuscrits/");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Les manuscrits");
  const links = page.locator(".series-link");
  await expect(links).toHaveCount(2);
  await expect(links.nth(0)).toContainText("Premier article");
  await expect(links.nth(1)).toContainText("Second article");
});

test("an unknown series returns 404", async ({ page }) => {
  const response = await page.request.get("/serie/inconnue/");
  expect(response.status()).toBe(404);
});

test("an article shows its series and the next part", async ({ page }) => {
  await page.goto("/premier-article/");

  await expect(page.locator(".article-series-line")).toContainText("Partie 1 sur 2");
  await expect(page.locator(".article-series-nav")).toContainText("Second article");
});

test("the sitemap lists the series page", async ({ page }) => {
  const response = await page.request.get("/sitemap.xml");
  expect(response.status()).toBe(200);
  expect(await response.text()).toContain("/serie/manuscrits/");
});
