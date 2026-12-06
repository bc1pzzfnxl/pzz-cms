import { expect, test } from "@playwright/test";

test("reports a local admin to the e2e guard", async ({ page }) => {
  const response = await page.request.get("/admin/api/environment/");
  expect(response.ok()).toBe(true);
  await expect(response.json()).resolves.toMatchObject({ remote: false });
});
