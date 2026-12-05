import { describe, expect, it } from "vitest";
import {
  configIssues,
  configString,
  deployScopeIssues,
  hasPendingMigrations,
  identityIssues,
  r2BucketNames,
} from "../../scripts/lib/deploy-guard";

describe("deploy guards", () => {
  it("rejects placeholder configs", () => {
    const issues = configIssues(
      '{"d1_databases":[{"binding":"DB","database_id":"00000000-0000-0000-0000-000000000000"}],"r2_buckets":[{"binding":"MEDIA"}],"name":"pzz-cms-site"}',
      "apps/site/wrangler.jsonc",
    );
    expect(issues.join(" ")).toContain("placeholder D1 id");
    expect(issues.join(" ")).toContain("template Worker name");
  });

  it("accepts a real config", () => {
    expect(
      configIssues(
        '{"d1_databases":[{"binding":"DB","database_id":"8876df59-7bbc-4b56-811b-0a9404ea9184"}],"r2_buckets":[{"binding":"MEDIA"}],"name":"my-blog"}',
        "apps/site/wrangler.local.jsonc",
      ),
    ).toEqual([]);
  });

  it("parses the migration output", () => {
    expect(hasPendingMigrations("✅ No migrations to apply!")).toBe(false);
    expect(hasPendingMigrations("Migrations to be applied:\n0013_x.sql")).toBe(true);
    expect(hasPendingMigrations("something else")).toBeNull();
  });

  it("rejects example.com and paths in the identity URL", () => {
    expect(identityIssues("https://example.com")).toHaveLength(1);
    expect(identityIssues("https://blog.example/blog")).toHaveLength(1);
    expect(identityIssues("https://blog.example")).toEqual([]);
  });

  it("reads a string field from a jsonc config", () => {
    expect(
      configString('{ "name": "mon-blog", // comment\n "bucket_name": "media" }', "name"),
    ).toBe("mon-blog");
    expect(configString('{ "bucket_name": "media" }', "missing")).toBeNull();
  });

  it("keeps the deploy scoped to apps/site", () => {
    expect(deployScopeIssues('{ "name": "mon-blog" }', '{ "name": "mon-blog-local" }')).toEqual([]);
    expect(
      deployScopeIssues('{ "name": "mon-blog" }', '{ "name": "mon-blog" }').join(" "),
    ).toContain("share the Worker name");
    expect(deployScopeIssues('{ "name": "mon-blog", "main": "apps/cms/x" }').join(" ")).toContain(
      "references the CMS",
    );
  });

  it("parses the R2 bucket list", () => {
    expect(
      r2BucketNames("Listing buckets...\nname:           pzz-cms-media\nname: other\n"),
    ).toEqual(["pzz-cms-media", "other"]);
    expect(r2BucketNames("no buckets")).toEqual([]);
  });
});
