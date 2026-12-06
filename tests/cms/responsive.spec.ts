import { expect, test } from "@playwright/test";

const PAGES = [
  "/admin/site/",
  "/admin/appearance/",
  "/admin/media/",
  "/admin/quality/",
  "/admin/redirects/",
  "/admin/webhooks/",
];

for (const path of PAGES) {
  test(`fits a 390px screen without horizontal overflow: ${path}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    await page.waitForLoadState("load");

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });
}

test("keeps the redirect delete button reachable on mobile", async ({ page }) => {
  const fromPath = "/mobile-e2e/";
  await page.request.delete(`/admin/api/redirects/?from=${encodeURIComponent(fromPath)}`);

  const created = await page.request.post("/admin/api/redirects/", {
    data: { fromPath, toPath: "/premier-article/" },
  });
  expect(created.status()).toBe(201);

  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/admin/redirects/");

    const row = page.locator(`[data-redirect-row="${fromPath}"]`);
    await expect(row).toBeVisible();
    await expect(row.getByText("hits", { exact: false })).toBeVisible();

    const button = row.getByRole("button", { name: "Delete" });
    await button.scrollIntoViewIfNeeded();
    const box = await button.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      expect(box.x + box.width).toBeLessThanOrEqual(391);
    }
  } finally {
    await page.request.delete(`/admin/api/redirects/?from=${encodeURIComponent(fromPath)}`);
  }
});
