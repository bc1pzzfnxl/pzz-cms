import { expect, test } from "@playwright/test";
import { waitForHydration } from "../helpers";

test("edits a palette colour, validates hex and publishes the theme", async ({ page }) => {
  const original = (await (await page.request.get("/admin/api/theme/")).json()) as Record<
    string,
    Record<string, string>
  >;

  try {
    await page.goto("/admin/appearance/");
    await waitForHydration(page);
    await expect(page.getByRole("heading", { name: "Site appearance" })).toBeVisible();

    const hex = page.getByTestId("hex-light-background");
    const publish = page.getByTestId("theme-publish");

    await hex.fill("nope");
    await hex.blur();
    await expect(page.getByText("Use a #rrggbb colour.")).toBeVisible();
    await expect(publish).toBeDisabled();

    await hex.fill("#fafafa");
    await hex.blur();
    await expect(page.getByText("Use a #rrggbb colour.")).toHaveCount(0);
    await expect(publish).toBeEnabled();

    const background = await page
      .locator("[data-preview]")
      .evaluate((element) => getComputedStyle(element).getPropertyValue("--site-bg").trim());
    expect(background).toBe("#fafafa");

    const published = page.waitForResponse(
      (response) =>
        response.url().endsWith("/admin/api/theme/") && response.request().method() === "PUT",
    );
    await publish.click();
    expect((await published).status()).toBe(200);
    await expect(publish).toBeDisabled();

    const saved = (await (await page.request.get("/admin/api/theme/")).json()) as Record<
      string,
      Record<string, string>
    >;
    expect(saved.light.background).toBe("#fafafa");
  } finally {
    await page.request.put("/admin/api/theme/", { data: original });
  }
});
