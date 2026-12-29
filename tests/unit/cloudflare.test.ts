import { describe, expect, it } from "vitest";
import { renderCloudflareWorkerConfig } from "../../scripts/lib/cloudflare";

const template = `{
  // Site Worker configuration.
  "name": "pzz-cms-site",
  "d1_databases": [
    { "binding": "DB", "database_name": "pzz-cms", "database_id": "00000000-0000-0000-0000-000000000000" }
  ],
  "r2_buckets": [{ "binding": "MEDIA", "bucket_name": "pzz-cms-media" }]
}`;
const databaseId = "123e4567-e89b-12d3-a456-426614174000";

describe("Cloudflare Workers Builds config", () => {
  it("renders the Worker config from build variables and keeps template defaults", () => {
    const { config, workerName } = renderCloudflareWorkerConfig(template, {
      CLOUDFLARE_WORKER_NAME: "my-blog",
      CLOUDFLARE_D1_DATABASE_ID: databaseId,
    });
    expect(workerName).toBe("my-blog");
    expect(config).toContain('"name": "my-blog"');
    expect(config).toContain(`"database_id": "${databaseId}"`);
    expect(config).toContain('"database_name": "pzz-cms"');
    expect(config).toContain('"bucket_name": "pzz-cms-media"');
  });

  it("accepts optional database name and bucket overrides", () => {
    const { config } = renderCloudflareWorkerConfig(template, {
      CLOUDFLARE_WORKER_NAME: "my-blog",
      CLOUDFLARE_D1_DATABASE_ID: databaseId,
      CLOUDFLARE_D1_DATABASE_NAME: "my-blog-db",
      CLOUDFLARE_R2_BUCKET: "my-blog-media",
    });
    expect(config).toContain('"database_name": "my-blog-db"');
    expect(config).toContain('"bucket_name": "my-blog-media"');
  });

  it("rejects missing or invalid build variables", () => {
    expect(() => renderCloudflareWorkerConfig(template, {})).toThrow(
      /CLOUDFLARE_WORKER_NAME, CLOUDFLARE_D1_DATABASE_ID/,
    );
    expect(() =>
      renderCloudflareWorkerConfig(template, {
        CLOUDFLARE_WORKER_NAME: "My Blog",
        CLOUDFLARE_D1_DATABASE_ID: databaseId,
      }),
    ).toThrow(/lowercase letters/);
    expect(() =>
      renderCloudflareWorkerConfig(template, {
        CLOUDFLARE_WORKER_NAME: "my-blog",
        CLOUDFLARE_D1_DATABASE_ID: "not-a-uuid",
      }),
    ).toThrow(/D1 database UUID/);
  });

  it("rejects placeholder deployment values", () => {
    expect(() =>
      renderCloudflareWorkerConfig(template, {
        CLOUDFLARE_WORKER_NAME: "my-blog",
        CLOUDFLARE_D1_DATABASE_ID: "00000000-0000-0000-0000-000000000000",
      }),
    ).toThrow(/placeholder D1 id/);
    expect(() =>
      renderCloudflareWorkerConfig(template, {
        CLOUDFLARE_WORKER_NAME: "pzz-cms-site",
        CLOUDFLARE_D1_DATABASE_ID: databaseId,
      }),
    ).toThrow(/template Worker name/);
  });
});
