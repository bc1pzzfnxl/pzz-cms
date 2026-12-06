import { expect, test } from "@playwright/test";
import { SITE_BASE_URL, waitForHydration } from "../helpers";

test("generates an IndexNow key, serves it and disables it", async ({ page }) => {
  const generated = await page.request.post("/admin/api/indexnow/");
  expect(generated.status()).toBe(200);
  const { key } = (await generated.json()) as { key: string };
  expect(key).toMatch(/^[0-9a-f]{32}$/);

  const file = await page.request.get(`${SITE_BASE_URL}/${key}.txt`);
  expect(file.status()).toBe(200);
  expect(await file.text()).toBe(key);

  const disabled = await page.request.delete("/admin/api/indexnow/");
  expect(disabled.status()).toBe(200);
  const after = await page.request.get(`${SITE_BASE_URL}/${key}.txt`);
  expect(after.status()).toBe(404);
});

test("creates a webhook, tests it, lists it and deletes it", async ({ page }) => {
  const created = await page.request.post("/admin/api/webhooks/", {
    data: {
      name: "E2E hook",
      url: `${SITE_BASE_URL}/does-not-exist`,
      secret: "12345678",
      events: ["article.published"],
    },
  });
  expect(created.status()).toBe(201);
  const hook = (await created.json()) as { id: string };

  const list = (await (await page.request.get("/admin/api/webhooks/")).json()) as {
    id: string;
  }[];
  expect(list.some((row) => row.id === hook.id)).toBe(true);

  const tested = await page.request.post(`/admin/api/webhooks/${hook.id}/test/`);
  expect(tested.status()).toBe(200);
  const result = (await tested.json()) as { status: number | null; error: string | null };
  expect(result.status).toBe(404);
  expect(result.error).toBe("HTTP 404");

  const pageResponse = await page.goto("/admin/webhooks/");
  expect(pageResponse?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Webhooks" })).toBeVisible();
  await expect(page.getByText("E2E hook")).toBeVisible();

  const deleted = await page.request.delete(`/admin/api/webhooks/${hook.id}/`);
  expect(deleted.status()).toBe(200);
});

test("creates a webhook from the form and lists it", async ({ page }) => {
  try {
    await page.goto("/admin/webhooks/");
    await waitForHydration(page);
    await expect(page.getByRole("heading", { name: "Webhooks" })).toBeVisible();

    await page.getByTestId("hook-name").fill("UI hook");
    await page.getByTestId("hook-url").fill(`${SITE_BASE_URL}/does-not-exist`);
    await page.getByTestId("hook-secret").fill("12345678");
    await page.getByTestId("hook-event-article.published").check();

    const created = page.waitForResponse(
      (response) =>
        response.url().endsWith("/admin/api/webhooks/") && response.request().method() === "POST",
    );
    await page.getByTestId("webhook-create").click();
    expect((await created).status()).toBe(201);

    await page.waitForLoadState("load");
    await expect(page.getByText("UI hook")).toBeVisible();
    await expect(page.getByText("secret: ••••••••")).toBeVisible();

    await page.getByRole("button", { name: "Reveal" }).first().click();
    await expect(page.getByText("secret: 12345678")).toBeVisible();
    await page.getByRole("button", { name: "Hide" }).first().click();
    await expect(page.getByText("secret: ••••••••")).toBeVisible();

    const card = page.locator("[data-hook]").filter({ hasText: "UI hook" });
    await card.getByRole("button", { name: "Delete" }).click();
    await expect(page.getByRole("alertdialog")).toContainText("Delete this webhook");
    await page.getByRole("button", { name: "Delete webhook" }).click();
    await expect(page.getByText("UI hook")).toHaveCount(0);
  } finally {
    const hooks = (await (await page.request.get("/admin/api/webhooks/")).json()) as {
      id: string;
      name: string;
    }[];
    for (const hook of hooks.filter((row) => row.name === "UI hook")) {
      await page.request.delete(`/admin/api/webhooks/${hook.id}/`);
    }
  }
});
