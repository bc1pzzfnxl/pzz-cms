import { fileURLToPath } from "node:url";
import cloudflare from "@astrojs/cloudflare";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";
import icon from "astro-icon";

export default defineConfig({
  output: "server",
  // Astro sessions are unused (see apps/cms/astro.config.mjs).
  session: false,
  adapter: cloudflare({
    // A deployment can build against real ids via a gitignored
    // wrangler.local.jsonc (SITE_WRANGLER_CONFIG), while the template file
    // keeps placeholders.
    configPath: process.env.SITE_WRANGLER_CONFIG ?? "wrangler.jsonc",
  }),
  trailingSlash: "ignore",
  integrations: [icon()],
  vite: {
    plugins: [tailwindcss()],
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
  },
});
