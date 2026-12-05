import { defineMiddleware } from "astro:middleware";
import { env } from "cloudflare:workers";
import { createContent } from "@pzz-cms/core";

/**
 * Canonicalize page URLs to the trailing-slash form (`trailingSlash` is
 * "ignore"). Files and assets are left alone.
 *
 * The site identity lives in D1 (ADR 0017), so it is loaded once per page
 * request and exposed as `locals.site` to layouts, pages and feeds.
 */
export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;

  const isAsset = pathname.startsWith("/_") || pathname.startsWith("/media/");
  const lastSegment = pathname.split("/").pop() ?? "";
  const looksLikeFile = lastSegment.includes(".");
  const isRead = context.request.method === "GET" || context.request.method === "HEAD";
  if (isRead && !isAsset && !looksLikeFile && !pathname.endsWith("/")) {
    const url = new URL(context.request.url);
    return context.redirect(`${pathname}/${url.search}`, 301);
  }

  if (!isStaticAsset(pathname)) {
    const content = createContent(env.DB);
    context.locals.site = await content.getSite();
  }

  return next();
});

/** Binary assets never need the identity; feeds (.xml/.json/.txt/.md) do. */
function isStaticAsset(pathname: string): boolean {
  if (pathname.startsWith("/_astro/") || pathname.startsWith("/fonts/")) return true;
  return /\.(css|js|mjs|map|png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf)$/i.test(pathname);
}
