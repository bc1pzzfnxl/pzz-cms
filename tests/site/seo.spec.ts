import { expect, test } from "@playwright/test";

test("an article has a Markdown variant, and the site has full-text and JSON feeds", async ({
  page,
}) => {
  const markdown = await page.request.get("/premier-article.md");
  expect(markdown.status()).toBe(200);
  expect(markdown.headers()["content-type"]).toContain("text/markdown");
  const source = await markdown.text();
  expect(source).toContain("title: ");
  expect(source).toContain("url: ");
  expect(source).toContain("Contenu du premier article");

  const full = await page.request.get("/llms-full.txt");
  expect(full.status()).toBe(200);
  const fullText = await full.text();
  expect(fullText).toContain("## Premier article");
  expect(fullText).not.toContain("Page cachée");

  const feed = await page.request.get("/feed.json");
  expect(feed.status()).toBe(200);
  const data = (await feed.json()) as {
    version: string;
    items: { url: string }[];
  };
  expect(data.version).toBe("https://jsonfeed.org/version/1.1");
  expect(data.items.some((item) => item.url.endsWith("/premier-article/"))).toBe(true);
});

test("the meta overrides drive the head and the canonical", async ({ page }) => {
  const html = await (await page.request.get("/article-optimise/")).text();

  expect(html).toContain("<title>Titre méta optimisé</title>");
  expect(html).toContain('content="Description méta pour les moteurs de recherche."');
  // Host-agnostic: a deployment's site.ts replaces the template's origin.
  expect(html).toMatch(/rel="canonical" href="[^"]+\/canonique\/"/);
});

test("a noindex article is reachable but hidden from the sitemap and llms.txt", async ({
  page,
}) => {
  const html = await (await page.request.get("/page-cachee/")).text();
  expect(html).toContain('content="noindex, nofollow"');
  expect(html).not.toContain('rel="canonical"');

  const sitemap = await (await page.request.get("/sitemap.xml")).text();
  expect(sitemap).not.toContain("/page-cachee/");

  const full = await (await page.request.get("/llms-full.txt")).text();
  expect(full).not.toContain("Page cachée");
});

test("the sitemap and llms.txt list documents and categories", async ({ page }) => {
  const sitemap = await (await page.request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/programme-modele/");
  expect(sitemap).toContain("/categorie/theologie/");

  const llms = await (await page.request.get("/llms.txt")).text();
  expect(llms).toContain("## Documents");
  expect(llms).toContain("/programme-modele/");
  expect(llms).toContain("## Categories");
  expect(llms).toContain("/categorie/theologie/");

  const document = await page.request.get("/programme-modele/");
  expect(document.status()).toBe(200);
});
