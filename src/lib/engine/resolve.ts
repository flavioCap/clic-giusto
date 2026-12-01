import { isPublicHost } from "./logo";
import { classifyHost } from "./signals";
import { normalizeDomain } from "./registry";

/**
 * Follows a shortened link (bit.ly, tinyurl…) to where it really goes,
 * without downloading the destination page. Max 5 hops, public hosts only.
 */
export async function resolveShortLink(start: string): Promise<string | null> {
  let url = start;
  for (let hop = 0; hop < 5; hop++) {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return null;
    }
    if (!/^https?:$/.test(parsed.protocol)) return null;
    const host = normalizeDomain(parsed.hostname);
    if (hop > 0 && classifyHost(host) !== "short") return host;
    if (!(await isPublicHost(parsed.hostname))) return null;
    let res: Response;
    try {
      res = await fetch(url, {
        method: "GET",
        redirect: "manual",
        signal: AbortSignal.timeout(4000),
        headers: { "user-agent": "Mozilla/5.0 (compatible; verifica-farmacia/0.1)" },
      });
      res.body?.cancel().catch(() => {});
    } catch {
      return null;
    }
    const loc = res.headers.get("location");
    if (res.status < 300 || res.status >= 400 || !loc) return hop > 0 ? host : null;
    url = new URL(loc, url).toString();
  }
  return null;
}
