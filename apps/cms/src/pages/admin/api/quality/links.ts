import type { APIRoute } from "astro";
import { apiOk, validationError } from "../../../../lib/api";

/** Local/private hosts: the admin is local, but it should never probe a LAN. */
function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return true;
  if (
    host === "::1" ||
    host.startsWith("fe80:") ||
    host.startsWith("fc") ||
    host.startsWith("fd")
  ) {
    return true;
  }
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!ipv4) return false;
  const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

interface CheckResult {
  url: string;
  status: number | null;
  error: string | null;
}

async function probe(url: string): Promise<CheckResult> {
  const attempt = async (method: "HEAD" | "GET"): Promise<Response> =>
    fetch(url, {
      method,
      redirect: "follow",
      signal: AbortSignal.timeout(5000),
      headers: { "user-agent": "pzz-cms-link-checker/1.0" },
    });

  try {
    let response = await attempt("HEAD");
    // Plenty of servers answer 405/501 to HEAD but serve the page on GET.
    if (response.status === 405 || response.status === 501) response = await attempt("GET");
    return { url, status: response.status, error: null };
  } catch (cause) {
    return { url, status: null, error: cause instanceof Error ? cause.message : String(cause) };
  }
}

export const POST: APIRoute = async ({ request }) => {
  const body = (await request.json().catch(() => ({}))) as { urls?: unknown };
  if (!Array.isArray(body.urls)) {
    return validationError([{ path: "urls", message: "urls must be an array of links." }]);
  }
  const urls = [...new Set(body.urls.filter((item): item is string => typeof item === "string"))];
  if (urls.length === 0 || urls.length > 50) {
    return validationError([{ path: "urls", message: "Send between 1 and 50 links." }]);
  }

  const problems = [];
  for (const url of urls) {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      problems.push({ path: "urls", message: `${url} is not a valid URL.` });
      continue;
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      problems.push({ path: "urls", message: `${url} is not an http(s) URL.` });
      continue;
    }
    if (isPrivateHost(parsed.hostname)) {
      problems.push({ path: "urls", message: `${url} points at a private host.` });
    }
  }
  if (problems.length > 0) return validationError(problems);

  return apiOk(await Promise.all(urls.map(probe)));
};
