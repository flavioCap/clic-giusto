import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export type LogoStatus = "ok" | "missing" | "unreachable";

function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    return v === "::1" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80") || v.startsWith("::ffff:127.") || v === "::";
  }
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)
  );
}

export async function isPublicHost(host: string): Promise<boolean> {
  try {
    const addrs = await lookup(host, { all: true });
    return addrs.length > 0 && addrs.every((a) => !isPrivateAddress(a.address));
  } catch {
    return false;
  }
}

/** Downloads a public web page (no internal addresses, max 3 redirects, 4.5 s). */
export async function fetchPublicPage(start: string): Promise<string | null> {
  let url = start;
  for (let hop = 0; hop < 3; hop++) {
    let host: string;
    try {
      host = new URL(url).hostname;
    } catch {
      return null;
    }
    if (!(await isPublicHost(host))) return null;
    let res: Response;
    try {
      res = await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(4500),
        headers: {
          "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
          "accept-language": "it-IT,it;q=0.9",
        },
      });
    } catch {
      return null;
    }
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      url = new URL(res.headers.get("location")!, url).toString();
      if (!/^https?:\/\//.test(url)) return null;
      continue;
    }
    if (!res.ok) return null;
    return (await res.text()).slice(0, 2_000_000);
  }
  return null;
}

/**
 * The EU common logo on an authorised Italian site must link to the seller's entry
 * on the Ministry of Health website, on every page that sells medicines.
 */
export function logoInHtml(html: string): LogoStatus {
  return /salute\.gov\.it[^"'\s>]*(logocommerce|ecommerce|e-commerce|vendita|farmaci)/i.test(html) ||
    /href=["'][^"']*salute\.gov\.it/i.test(html)
    ? "ok"
    : "missing";
}

export async function checkEuLogo(domain: string): Promise<LogoStatus> {
  const html = await fetchPublicPage(`https://${domain}/`);
  return html === null ? "unreachable" : logoInHtml(html);
}
