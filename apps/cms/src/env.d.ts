/**
 * Cloudflare bindings and environment used by the local CMS. Same bindings as
 * the site: local dev uses local D1/R2, while `bun run admin:prod` opts into
 * the production resources through `wrangler dev --remote`.
 */
declare module "cloudflare:workers" {
  export const env: {
    DB: import("@pzz-cms/core").Database;
    MEDIA: import("@pzz-cms/core").R2BucketLike;
    /** Set to `1` only by `bun run e2e:cms`, for the destructive CMS suite. */
    PZZ_E2E?: string;
  };
}
