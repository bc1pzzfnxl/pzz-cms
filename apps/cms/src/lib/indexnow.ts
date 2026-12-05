import type { Content } from "@pzz-cms/core";

/**
 * IndexNow: tell Bing/Yandex (and, through Bing, a large part of the AI search
 * surface) that a URL was published, changed or removed. The key lives in the
 * `settings` table and is served by the site at `/<key>.txt`; with no key,
 * nothing is sent.
 */
const ENDPOINT = "https://api.indexnow.org/indexnow";

export async function pingIndexNow(
  content: Content,
  urls: string[],
  siteUrl: string,
): Promise<void> {
  if (urls.length === 0) return;

  const key = await content.getSetting("indexnow_key");
  const base = siteUrl.replace(/\/+$/, "");
  if (!key || !base) return;

  try {
    const host = new URL(base).host;
    await fetch(ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        host,
        key,
        keyLocation: `${base}/${key}.txt`,
        urlList: urls,
      }),
      signal: AbortSignal.timeout(5000),
    });
  } catch (error) {
    // Indexing is best-effort: never fail a publish because a ping failed.
    console.error("IndexNow ping failed", error);
  }
}
