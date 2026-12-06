/**
 * True when the request reached the admin through Wrangler's remote proxy.
 *
 * `wrangler dev --remote` (`admin:prod`) forwards the request to the Worker with
 * the remote preview URL, while a local `wrangler dev` keeps `127.0.0.1` or
 * `localhost`. The admin uses this to warn, and the CMS test suite refuses to
 * run against it: the tests create and delete content.
 */
export function isRemoteRequest(url: URL): boolean {
  const hostname = url.hostname;
  return hostname !== "localhost" && hostname !== "127.0.0.1" && hostname !== "[::1]";
}
