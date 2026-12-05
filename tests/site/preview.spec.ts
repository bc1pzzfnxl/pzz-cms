import { expect, test } from "@playwright/test";

test("a draft preview is reachable only with the right token", async ({ page }) => {
  const ok = await page.request.get("/preview/seed-3/?token=test-preview-token");
  expect(ok.status()).toBe(200);

  const html = await ok.text();
  expect(html).toContain("Brouillon");
  expect(html).toContain("Draft preview");
  expect(html).toContain('content="noindex, nofollow"');
  expect(html).not.toContain('rel="canonical"');
});

test("a wrong or missing token stays a 404", async ({ page }) => {
  const wrong = await page.request.get("/preview/seed-3/?token=wrong");
  expect(wrong.status()).toBe(404);

  const missing = await page.request.get("/preview/seed-3/");
  expect(missing.status()).toBe(404);
});

test("an article without a token cannot be read through the preview route", async ({ page }) => {
  const response = await page.request.get("/preview/seed-1/?token=test-preview-token");
  expect(response.status()).toBe(404);
});

test("the draft is still hidden from its public URL and from the sitemap", async ({ page }) => {
  const draft = await page.request.get("/brouillon/");
  expect(draft.status()).toBe(404);

  const sitemap = await page.request.get("/sitemap.xml");
  expect(await sitemap.text()).not.toContain("/brouillon/");
});
