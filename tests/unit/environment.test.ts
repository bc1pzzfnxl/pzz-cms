import { describe, expect, it } from "vitest";
import { isRemoteRequest } from "../../apps/cms/src/lib/environment";

describe("isRemoteRequest", () => {
  it("accepts every loopback form", () => {
    expect(isRemoteRequest(new URL("http://127.0.0.1:8788/admin/"))).toBe(false);
    expect(isRemoteRequest(new URL("http://localhost:8788/admin/"))).toBe(false);
    expect(isRemoteRequest(new URL("http://[::1]:8788/admin/"))).toBe(false);
  });

  it("flags a remote Wrangler preview host", () => {
    expect(isRemoteRequest(new URL("https://pzz-cms-local-abc.username.workers.dev/admin/"))).toBe(
      true,
    );
  });
});
