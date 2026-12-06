import { expect, test } from "@playwright/test";
import { SITE_BASE_URL, waitForHydration } from "../helpers";

test("site identity is editable from the CMS and applies without a deploy", async ({ page }) => {
  const response = await page.request.get("/admin/api/site/");
  expect(response.status()).toBe(200);
  const { site } = (await response.json()) as { site: Record<string, unknown> };

  const next = {
    ...site,
    name: "Identity E2E",
    tagline: "Test tagline",
    url: "https://identity.example",
    description: "A description from the site identity test.",
    author: {
      ...(site.author as Record<string, unknown>),
      name: "Auteur test",
      url: "https://identity.example/auteur/",
    },
  };

  try {
    const saved = await page.request.put("/admin/api/site/", { data: next });
    expect(saved.status()).toBe(200);

    const home = await (await page.request.get(`${SITE_BASE_URL}/`)).text();
    expect(home).toContain("<title>Identity E2E | Test tagline</title>");
    expect(home).toContain('rel="canonical" href="https://identity.example/"');
    expect(home).toContain("Auteur test");

    const llms = await (await page.request.get(`${SITE_BASE_URL}/llms.txt`)).text();
    expect(llms).toContain("# Identity E2E");
    expect(llms).toContain("https://identity.example/");

    const robots = await (await page.request.get(`${SITE_BASE_URL}/robots.txt`)).text();
    expect(robots).toContain("Sitemap: https://identity.example/sitemap-index.xml");
  } finally {
    await page.request.delete("/admin/api/site/");
  }
});

test("rejects a canonical URL with a path", async ({ page }) => {
  const response = await page.request.get("/admin/api/site/");
  const { site } = (await response.json()) as { site: Record<string, unknown> };
  const invalid = await page.request.put("/admin/api/site/", {
    data: { ...site, url: "https://identity.example/blog" },
  });
  expect(invalid.status()).toBe(400);
});

test("edits the site identity from the form and updates the preview live", async ({ page }) => {
  try {
    await page.goto("/admin/site/");
    await waitForHydration(page);
    await expect(page.getByRole("heading", { name: "Site identity" })).toBeVisible();
    await expect(page.getByTestId("site-save")).toBeDisabled();

    await page.getByTestId("site-name").fill("Form E2E");
    await page.getByTestId("site-tagline").fill("A live preview");
    await expect(page.locator("[data-preview-name]")).toHaveText("Form E2E");
    await expect(page.locator("[data-preview-tagline]")).toHaveText("A live preview");
    await expect(page.getByTestId("site-save")).toBeEnabled();

    const saved = page.waitForResponse(
      (response) =>
        response.url().endsWith("/admin/api/site/") && response.request().method() === "PUT",
    );
    await page.getByTestId("site-save").click();
    expect((await saved).status()).toBe(200);
    await expect(page.getByTestId("site-save")).toBeDisabled();

    const response = await page.request.get("/admin/api/site/");
    const { site } = (await response.json()) as { site: { name: string; tagline: string } };
    expect(site.name).toBe("Form E2E");
    expect(site.tagline).toBe("A live preview");

    await page.getByTestId("site-reset").click();
    await expect(page.getByText("Reset the site identity?")).toBeVisible();
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByText("Reset the site identity?")).toHaveCount(0);
  } finally {
    await page.request.delete("/admin/api/site/");
  }
});
