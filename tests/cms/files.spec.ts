import { expect, test } from "@playwright/test";
import { gotoPublic } from "../helpers";

const SOURCE = `---
title: "Fichier E2E"
slug: fichier-e2e
description: "Importé depuis la page Content files."
status: published
lang: fr
date: 2026-12-05
metaTitle: "Fichier E2E — meta"
metaDescription: "La description SEO du fichier importé."
canonical: /fichier-e2e/
---

## Importé par l'interface

Un paragraphe arrivé par upload.
`;

test("imports a Markdown file from the admin and publishes it", async ({ page }) => {
  await page.goto("/admin/files/");
  await page.getByTestId("file-input").setInputFiles({
    name: "fichier-e2e.mdx",
    mimeType: "text/markdown",
    buffer: Buffer.from(SOURCE),
  });

  await expect(page.locator("[data-preview]")).toBeVisible();
  await expect(page.locator("[data-preview-body]")).toContainText("created");
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await expect(page.locator("[data-results]")).toContainText("Import result");

  await gotoPublic(page, "/fichier-e2e/");
  await expect(page).toHaveTitle("Fichier E2E — meta");
  await expect(page.locator("article")).toContainText("Un paragraphe arrivé par upload.");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/fichier-e2e\/$/);
});

test("downloads the Git mirror as a zip", async ({ page }) => {
  const response = await page.request.get("/admin/api/mirror/");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("application/zip");
  const body = await response.body();
  expect(body.subarray(0, 2).toString()).toBe("PK");
});
