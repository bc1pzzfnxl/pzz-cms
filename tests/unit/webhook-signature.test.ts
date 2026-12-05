import { signWebhook } from "@pzz-cms/core";
import { describe, expect, it } from "vitest";

describe("signWebhook", () => {
  it("matches a known HMAC-SHA256 vector", async () => {
    expect(await signWebhook("secret", '{"event":"test"}')).toBe(
      "8419ab361b37d61b696d008ef7549a18325132dae5da84c7424e8e1c590d0498",
    );
  });

  it("changes with the secret and with the body", async () => {
    const base = await signWebhook("secret", "a");
    expect(base).toMatch(/^[0-9a-f]{64}$/);
    expect(await signWebhook("secret", "b")).not.toBe(base);
    expect(await signWebhook("other", "a")).not.toBe(base);
  });
});
