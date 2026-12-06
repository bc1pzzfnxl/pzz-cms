import { expect, type Page, test } from "@playwright/test";
import { gotoPublic, waitForHydration } from "../helpers";

/** Create and publish an article from the admin, optionally in a series. */
async function createPublishedArticle(page: Page, title: string, series?: string) {
  await page.goto("/admin/articles/");
  await page.getByRole("link", { name: "New article" }).click();
  await waitForHydration(page);

  await page.getByTestId("title").fill(title);
  if (series) await page.getByTestId("series").selectOption({ label: series });

  await page.getByTestId("save").click();
  await page.waitForURL(/\/admin\/[0-9a-f-]{36}\/?$/, { timeout: 30_000 });

  const published = page.waitForResponse(
    (response) => response.url().includes("/status/") && response.status() === 200,
  );
  await page.getByTestId("publish").click();
  await published;
  await page.waitForURL(/\/admin\/articles\/?$/, { timeout: 30_000 });
}

test("creates a series and publishes an ordered part", async ({ page }) => {
  await page.goto("/admin/series/");
  await waitForHydration(page);

  await page.getByTestId("series-name").fill("Parcours E2E");
  await page.getByTestId("series-create").click();

  const item = page.getByTestId("series-item").filter({ hasText: "/serie/parcours-e2e/" });
  await expect(item).toBeVisible();
  await expect(item).toContainText("/serie/parcours-e2e/");

  await createPublishedArticle(page, "Premiere partie E2E", "Parcours E2E");

  await gotoPublic(page, "/serie/parcours-e2e/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Parcours E2E");
  await expect(page.getByRole("link", { name: "Premiere partie E2E" })).toBeVisible();
});

test("reorders a series from the series page", async ({ page }) => {
  await page.goto("/admin/series/");
  await waitForHydration(page);
  await page.getByTestId("series-name").fill("Ordre E2E");
  await page.getByTestId("series-create").click();
  await expect(
    page.getByTestId("series-item").filter({ hasText: "/serie/ordre-e2e/" }),
  ).toBeVisible();

  await createPublishedArticle(page, "Alpha E2E", "Ordre E2E");
  await createPublishedArticle(page, "Beta E2E", "Ordre E2E");

  await gotoPublic(page, "/serie/ordre-e2e/");
  let links = page.locator(".series-link");
  await expect(links.nth(0)).toContainText("Alpha E2E");
  await expect(links.nth(1)).toContainText("Beta E2E");

  await page.goto("/admin/series/");
  await waitForHydration(page);
  const item = page.getByTestId("series-item").filter({ hasText: "/serie/ordre-e2e/" });
  await item.getByRole("button", { name: "Move Beta E2E up" }).click();
  await expect(item.locator("[data-testid='series-articles'] li").first()).toContainText(
    "Beta E2E",
  );

  await gotoPublic(page, "/serie/ordre-e2e/");
  links = page.locator(".series-link");
  await expect(links.nth(0)).toContainText("Beta E2E");
  await expect(links.nth(1)).toContainText("Alpha E2E");
});
