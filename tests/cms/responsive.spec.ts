import { expect, test } from "@playwright/test";
import { waitForHydration } from "../helpers";

const PAGES = [
  "/admin/site/",
  "/admin/appearance/",
  "/admin/media/",
  "/admin/series/",
  "/admin/snippets/",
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

for (const path of PAGES) {
  test(`fits a 320px screen without horizontal overflow: ${path}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 844 });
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

test("keeps the article editor usable on mobile", async ({ page }) => {
  const created = await page.request.post("/admin/api/articles/", {
    data: {
      title: "Editor mobile E2E",
      description: "A description long enough to wrap over several lines in the editor.",
    },
  });
  expect(created.status()).toBe(201);
  const article = (await created.json()) as { id: string };

  try {
    await page.setViewportSize({ width: 320, height: 844 });
    await page.goto(`/admin/${article.id}`);
    await waitForHydration(page);

    const narrowOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(narrowOverflow).toBeLessThanOrEqual(1);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await waitForHydration(page);

    const descriptionHeight = await page
      .getByTestId("description")
      .evaluate((element) => element.clientHeight);
    expect(descriptionHeight).toBeGreaterThan(60);

    let overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);

    await page.getByRole("button", { name: "History" }).click();
    await expect(page.getByTestId("history")).toBeVisible();

    overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);

    await page.getByRole("button", { name: "New link" }).click();
    await expect(page.getByRole("alertdialog")).toContainText("Generate a new preview link?");
    await page.getByRole("button", { name: "Cancel" }).click();
  } finally {
    await page.request.post("/admin/api/articles/bulk/", {
      data: { action: "delete", ids: [article.id] },
    });
  }
});
