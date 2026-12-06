import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { waitForHydration } from "../helpers";

const PAGES = [
  "/admin/",
  "/admin/articles/",
  "/admin/categories/",
  "/admin/series/",
  "/admin/snippets/",
  "/admin/documents/",
  "/admin/files/",
  "/admin/media/",
  "/admin/quality/",
  "/admin/redirects/",
  "/admin/site/",
  "/admin/appearance/",
  "/admin/webhooks/",
  "/admin/seed-1",
];

for (const path of PAGES) {
  test(`has no WCAG A/AA violation: ${path}`, async ({ page }) => {
    await page.goto(path);
    await waitForHydration(page);

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();

    const violations = results.violations.map(
      (violation) =>
        `${violation.id} (${violation.impact}): ${violation.nodes
          .map((node) => node.target.join(" "))
          .join(", ")}`,
    );
    expect(violations).toEqual([]);
  });
}

for (const path of PAGES) {
  test(`has no WCAG A/AA violation in dark mode: ${path}`, async ({ page }) => {
    await page.addInitScript(() => {
      try {
        localStorage.setItem("pzz-admin-theme", "dark");
      } catch {
        // Storage can be unavailable; the test would then fail on the class.
      }
    });
    await page.goto(path);
    await waitForHydration(page);
    await expect(page.locator("html")).toHaveClass(/dark/);

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();

    const violations = results.violations.map(
      (violation) =>
        `${violation.id} (${violation.impact}): ${violation.nodes
          .map((node) => node.target.join(" "))
          .join(", ")}`,
    );
    expect(violations).toEqual([]);
  });
}
