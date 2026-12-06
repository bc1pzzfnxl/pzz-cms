import { expect, test } from "@playwright/test";
import { gotoPublic, waitForHydration } from "../helpers";

test("creates, edits and deletes a snippet", async ({ page }) => {
  await page.goto("/admin/snippets/");
  await waitForHydration(page);

  await page.getByTestId("snippet-name").fill("Snippet CRUD E2E");
  await page.getByTestId("snippet-body").fill("Version un");
  await page.getByTestId("snippet-create").click();

  const rows = (await (await page.request.get("/admin/api/snippets/")).json()) as {
    id: string;
    name: string;
  }[];
  const snippet = rows.find((row) => row.name === "Snippet CRUD E2E");
  if (!snippet) throw new Error("the snippet was not created");

  const card = page.locator(`[data-snippet-id="${snippet.id}"]`);
  await expect(card).toBeVisible();
  await expect(card).toContainText("Version un");

  await card.getByTestId("snippet-card-name").fill("Snippet CRUD renommé");
  await card.getByTestId("snippet-card-body").fill("Version deux");
  await card.getByTestId("snippet-save").click();
  await expect(card).toContainText("Version deux");

  await card.getByTestId("snippet-delete").click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete snippet" }).click();

  await expect(card).toHaveCount(0);
});

test("inserts a snippet and a component, then publishes them", async ({ page }) => {
  await page.goto("/admin/snippets/");
  await waitForHydration(page);
  await page.getByTestId("snippet-name").fill("Encart E2E");
  await page
    .getByTestId("snippet-body")
    .fill('<Callout type="tip">\n\nUn encart réutilisable.\n\n</Callout>');
  await page.getByTestId("snippet-create").click();
  await expect(
    page.getByTestId("snippet-card").filter({ hasText: "Un encart réutilisable" }),
  ).toBeVisible();

  await page.goto("/admin/articles/");
  await page.getByRole("link", { name: "New article" }).click();
  await waitForHydration(page);
  await page.getByTestId("title").fill("Article insertion E2E");

  // `/` in an empty block opens the Insert menu.
  const editor = page.locator('[data-testid="body-editor"] [contenteditable="true"]').first();
  await editor.click();
  await page.keyboard.type("/");
  await expect(page.getByTestId("insert-panel")).toBeVisible();
  await page.getByTestId("insert-quote").click();
  await expect(editor).toContainText("Une citation.");

  // The toolbar button opens the same menu; the snippet is listed under Snippets.
  await page.getByTestId("insert-menu").click();
  await expect(page.getByTestId("insert-panel")).toBeVisible();
  await page.getByRole("button", { name: "Encart E2E" }).click();
  await expect(editor).toContainText("Un encart réutilisable.");

  await page.getByTestId("save").click();
  await page.waitForURL(/\/admin\/[0-9a-f-]{36}\/?$/, { timeout: 30_000 });

  const published = page.waitForResponse(
    (response) => response.url().includes("/status/") && response.status() === 200,
  );
  await page.getByTestId("publish").click();
  await published;
  await page.waitForURL(/\/admin\/articles\/?$/, { timeout: 30_000 });

  await gotoPublic(page, "/article-insertion-e2e/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Article insertion E2E");
  await expect(page.locator("article")).toContainText("Une citation.");
  await expect(page.locator("article")).toContainText("Un encart réutilisable.");
});
