import { expect, test } from "@playwright/test";

test("reports a local, e2e-marked admin to the guard", async ({ page }) => {
  const response = await page.request.get("/admin/api/environment/");
  expect(response.ok()).toBe(true);
  await expect(response.json()).resolves.toMatchObject({ remote: false, e2e: true });
});
