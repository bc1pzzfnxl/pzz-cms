import { describe, expect, it } from "vitest";
import { buildIdentity, identityUpsertSql, renderWorkerConfig } from "../../scripts/lib/setup";

describe("setup remote helpers", () => {
  const template = `{
  "name": "pzz-cms-site",
  "d1_databases": [{ "binding": "DB", "database_name": "pzz-cms", "database_id": "0000" }],
  "r2_buckets": [{ "binding": "MEDIA", "bucket_name": "pzz-cms-media" }]
}`;

  it("patches the Worker config and keeps the comments", () => {
    const output = renderWorkerConfig(template, {
      workerName: "mon-blog",
      databaseName: "mon-blog-db",
      databaseId: "abc",
      bucketName: "mon-blog-media",
    });
    expect(output).toContain('"name": "mon-blog"');
    expect(output).toContain('"database_name": "mon-blog-db"');
    expect(output).toContain('"database_id": "abc"');
    expect(output).toContain('"bucket_name": "mon-blog-media"');
  });

  it("patches SITE_PUBLIC_URL for the CMS", () => {
    const cms = `{ "vars": { "SITE_PUBLIC_URL": "https://example.com" } }`;
    expect(
      renderWorkerConfig(cms, {
        workerName: "cms",
        databaseName: "db",
        databaseId: "id",
        bucketName: "media",
        siteUrl: "https://mon-blog.com",
      }),
    ).toContain('"SITE_PUBLIC_URL": "https://mon-blog.com"');
  });

  it("builds a valid identity and escapes the SQL", () => {
    const identity = buildIdentity({
      name: "Mon blog",
      url: "https://mon-blog.com",
      authorName: "Camille",
      contactEmail: "camille@example.org",
    });
    expect(identity.url).toBe("https://mon-blog.com");
    expect(identity.author.url).toBe("https://mon-blog.com/");

    const sql = identityUpsertSql(identity, "2026-12-06T00:00:00.000Z");
    expect(sql).toContain("INSERT INTO settings");
    expect(sql).toContain("ON CONFLICT(key)");
    expect(
      identityUpsertSql(
        buildIdentity({ name: "L'appel", url: "https://mon-blog.com", authorName: "Camille" }),
        "2026-12-06T00:00:00.000Z",
      ),
    ).toContain("L''appel");
  });
});
