import { expect, test } from "@playwright/test";

/**
 * Guards the visual regression that shipped with the site/CMS split: Tailwind
 * only scans the app root, and the MDX components live in `packages/core`, so
 * their utilities were missing from the public CSS. Every page still answered
 * 200 and the text rendered; only the layout of quotes and tables broke.
 *
 * Two layers, both deterministic across platforms:
 * - the built stylesheet must contain the classes the components use;
 * - the rendered DOM must compute the expected values (a missing utility
 *   changes them).
 */
const UTILITIES = [
  "text-graph-muted",
  "border-graph-accent",
  "items-baseline",
  "my-8",
  "m-0",
  "not-italic",
] as const;

test.use({ viewport: { width: 1280, height: 900 } });

test("the public stylesheet carries the MDX component utilities", async ({ page }) => {
  const home = await page.request.get("/");
  expect(home.status()).toBe(200);

  const href = (await home.text()).match(/href="([^"]+\.css)"/)?.[1];
  expect(href, "the home page must link a stylesheet").toBeTruthy();

  const css = await (await page.request.get(href as string)).text();
  const missing = UTILITIES.filter((name) => !css.includes(`.${name}`));
  expect(missing, `stylesheet is missing: ${missing.join(", ")}`).toEqual([]);
});

test("the Verse and table fixtures keep their layout", async ({ page }) => {
  await page.goto("/composants-demo/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Composants (demo)");

  const figure = page.locator("figure[data-verse]");
  await expect(figure).toBeVisible();
  const figureStyle = await figure.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      marginTop: style.marginTop,
      borderLeftWidth: style.borderLeftWidth,
      paddingLeft: style.paddingLeft,
    };
  });
  expect(figureStyle.marginTop).toBe("32px");
  expect(figureStyle.borderLeftWidth).toBe("2px");
  expect(figureStyle.paddingLeft).toBe("24px");

  const quoteStyle = await page.locator("blockquote.verse-text").evaluate((element) => {
    const style = getComputedStyle(element);
    return { marginTop: style.marginTop, borderLeftWidth: style.borderLeftWidth };
  });
  expect(quoteStyle.marginTop).toBe("0px");
  expect(quoteStyle.borderLeftWidth).toBe("0px");

  const captionStyle = await page.locator("figure[data-verse] figcaption").evaluate((element) => {
    const style = getComputedStyle(element);
    return { display: style.display, alignItems: style.alignItems };
  });
  expect(captionStyle.display).toBe("flex");
  expect(captionStyle.alignItems).toBe("baseline");

  const table = page.locator(".article-body table");
  await expect(table).toBeVisible();
  await expect(table.locator("td").first()).toHaveText("Exemple");
});
