/**
 * POST /api/call { to } → Twilio calls that phone and plays the Clic Giusto line.
 * "Ti chiamiamo noi": free for the person (incoming call), useful for older people.
 * With a Twilio trial only verified numbers can be called; CALL_ALLOWED (comma separated)
 * restricts it further. Numbers are not stored.
 */
const recent = new Map<string, number>();
// Calls placed by this instance in the last hour: a cap so the button can never burn the credit.
let hour: number[] = [];
const MAX_PER_HOUR = 30;

function normalize(raw: string): string | null {
  let n = raw.replace(/[\s().-]/g, "");
  if (n.startsWith("00")) n = `+${n.slice(2)}`;
  if (/^3\d{8,9}$/.test(n)) n = `+39${n}`; // Italian mobile typed without prefix
  // Italian mobiles only: no premium, satellite or international numbers (toll fraud)
  return /^\+393\d{8,9}$/.test(n) ? n : null;
}

export async function POST(req: Request) {
  const { TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: token, TWILIO_FROM_NUMBER: from } = process.env;
  if (!sid || !token || !from) return Response.json({ error: "La linea telefonica non è configurata." }, { status: 503 });

  // Only our own page may ask for a call: JSON from the same site (no cross-site form posts).
  const origin = req.headers.get("origin");
  const sameSite = !origin || origin === new URL(req.url).origin || origin === process.env.SITE_URL || /^http:\/\/localhost:\d+$/.test(origin);
  if (!sameSite || !req.headers.get("content-type")?.startsWith("application/json")) {
    return Response.json({ error: "Richiesta non valida." }, { status: 403 });
  }

  let to: string | null = null;
  try {
    const body = await req.json();
    to = typeof body.to === "string" ? normalize(body.to) : null;
  } catch {
    /* handled below */
  }
  if (!to) return Response.json({ error: "Scrivi un numero di cellulare italiano, per esempio 333 123 4567." }, { status: 400 });

  const allowed = process.env.CALL_ALLOWED?.split(",").map((s) => normalize(s.trim())).filter(Boolean);
  if (allowed?.length && !allowed.includes(to)) {
    return Response.json({ error: "Nella versione di prova possiamo chiamare solo i numeri registrati." }, { status: 403 });
  }
  const now = Date.now();
  hour = hour.filter((t) => now - t < 3_600_000);
  if (hour.length >= MAX_PER_HOUR) return Response.json({ error: "Troppe chiamate in questo momento: riprova più tardi." }, { status: 429 });
  for (const [n, t] of recent) if (now - t > 60_000) recent.delete(n); // keep numbers only as long as needed
  const last = recent.get(to) ?? 0;
  if (Date.now() - last < 60_000) return Response.json({ error: "Ti stiamo già chiamando: attendi un minuto." }, { status: 429 });
  recent.set(to, now);
  hour.push(now);

  const site = process.env.SITE_URL ?? new URL(req.url).origin;
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Calls.json`, {
    method: "POST",
    headers: {
      authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    // No Method param: trial accounts reject it, and Twilio already defaults to POST.
    body: new URLSearchParams({ To: to, From: from, Url: `${site}/api/voice` }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { code?: number; message?: string };
    console.error(`Twilio call error ${err.code}`); // the message can contain the phone number
    recent.delete(to);
    const unverified = err.code === 21219 || err.code === 21608 || err.code === 573002 || /verified/i.test(err.message ?? "");
    const msg = unverified
      ? "Nella versione di prova possiamo chiamare solo i numeri registrati come destinatari verificati su Twilio."
      : "Non riusciamo a chiamarti in questo momento.";
    return Response.json({ error: msg, code: err.code }, { status: 502 });
  }
  return Response.json({ ok: true });
}
