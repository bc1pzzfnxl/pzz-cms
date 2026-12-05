/**
 * Webhook signing, shared by the dispatcher and its tests.
 *
 * The receiver verifies `X-Pzz-Signature: sha256=<hex>` against the raw body
 * and the secret it was given, so a replayed or forged payload is rejected
 * before it is parsed.
 */
export async function signWebhook(secret: string, body: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(body));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
