import { createHmac, timingSafeEqual } from "node:crypto";

export const xml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

export function twiml(body: string): Response {
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><Response>${body}</Response>`, {
    headers: { "content-type": "text/xml; charset=utf-8" },
  });
}

/** The URL Twilio called, as Twilio saw it (behind Vercel's proxy the request URL is internal). */
export function publicUrl(req: Request): string {
  const u = new URL(req.url);
  const proto = req.headers.get("x-forwarded-proto") ?? u.protocol.replace(":", "");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? u.host;
  return `${proto}://${host}${u.pathname}${u.search}`;
}

/**
 * Reads Twilio's form post and checks its signature (HMAC-SHA1 of URL + sorted params),
 * so nobody else can drive the bot. Without TWILIO_AUTH_TOKEN it is skipped only in local dev.
 */
export async function readTwilio(req: Request): Promise<Record<string, string> | null> {
  const form = await req.formData();
  const params: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (typeof v === "string") params[k] = v;
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!token) return process.env.NODE_ENV === "development" ? params : null;
  const signature = req.headers.get("x-twilio-signature") ?? "";
  const data = Object.keys(params)
    .sort()
    .reduce((acc, k) => acc + k + params[k], publicUrl(req));
  const expected = createHmac("sha1", token).update(Buffer.from(data, "utf-8")).digest("base64");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b) ? params : null;
}
