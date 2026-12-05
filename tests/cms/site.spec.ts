import { expect, test } from "@playwright/test";
import { SITE_BASE_URL } from "../helpers";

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
