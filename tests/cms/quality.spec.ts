import { expect, test } from "@playwright/test";

test("shows lint issues and broken internal links", async ({ page }) => {
  const created = await page.request.post("/admin/api/articles/", {
    data: {
      title: "Qualité E2E",
      description: "Un article avec un lien cassé.",
      bodyMdx: "## Section\n\nUn [lien cassé](/lien-casse-e2e/).",
      bodyHtml: "<h2>Section</h2><p>Un lien cassé.</p>",
    },
  });
  expect(created.status()).toBe(201);

  await page.goto("/admin/quality/");
  await expect(page.getByRole("heading", { name: "Quality" })).toBeVisible();
  await expect(page.getByTestId("broken-links")).toContainText("/lien-casse-e2e/");
  await expect(page.getByTestId("quality-report")).toContainText("Broken links");
  // The seeded article starts with `#`, which the layout already renders.
  await expect(page.getByTestId("lint-issues")).toContainText("The body has an h1");
});
