import { expect, test } from "@playwright/test";
import { SITE_BASE_URL } from "../helpers";

const SAMPLE = {
  meta: { titre: "Programme test", auteur: "Auteur test", principes_directeurs: ["Principe A"] },
  themes: [
    {
      id: 1,
      nom: "Souveraineté",
      choix_explicites: { sortie: "Article 50" },
      a_confirmer: ["Qui audite ?"],
    },
  ],
  questions_pour_affiner: ["Question 1"],
};

test("upload a JSON document and render its page", async ({ page }) => {
  await page.goto("/admin/documents/");
  await expect(page.getByTestId("document-upload")).toHaveAttribute("data-ready", "true");
  await page.getByTestId("document-upload").setInputFiles({
    name: "mon-programme-politique.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(SAMPLE, null, 2)),
  });
  await page.waitForURL(/\/admin\/documents\/[0-9a-f-]{36}\/?$/);

  const response = await page.goto(`${SITE_BASE_URL}/mon-programme-politique/`);
  console.log("read-back status:", response?.status());
  if (response?.status() !== 200) {
    console.log("read-back body:", (await response?.text())?.slice(0, 800));
  }
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1, name: "Programme test" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Themes" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Souveraineté" })).toBeVisible();
  await expect(page.getByText("Article 50")).toBeVisible();
});
