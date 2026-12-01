import { runCheck } from "@/lib/engine";
import { nearestPharmacies } from "@/lib/engine/pharmacies";
import type { CheckResult } from "@/lib/engine/types";
import { readTwilio, twiml, xml } from "@/lib/channels/twilio";

/**
 * WhatsApp bot (Twilio). People forward a message, send a screenshot / photo of a box,
 * or share their location. Same engine as the web app; nothing is stored.
 */
const LIGHT = { red: "🔴", yellow: "🟡", green: "🟢" } as const;
const MARK = { pass: "✅", fail: "❌", warn: "⚠️", skip: "➖" } as const;

const WELCOME = [
  "Ciao! Sono *Clic Giusto* 👋",
  "Ti aiuto a capire se puoi fidarti di chi ti vende un farmaco, con le fonti ufficiali del Ministero della Salute e di AIFA.",
  "",
  "Mandami:",
  "• un *link* di una farmacia o di un prodotto",
  "• un *messaggio* o un *annuncio* che hai ricevuto (anche inoltrato)",
  "• uno *screenshot* o la *foto della scatola* di un farmaco",
  "• il *nome di un farmaco*, per sapere se serve la ricetta",
  "• la tua *posizione* 📍 per le farmacie autorizzate vicino a te",
].join("\n");

function format(r: CheckResult): string {
  const lines = [`${LIGHT[r.verdict]} *${r.title}*`, "", r.summary, ""];
  for (const c of r.checks) if (c.status !== "skip") lines.push(`${MARK[c.status]} ${c.detail}`);
  lines.push("", "*Cosa fare adesso*", ...r.nextSteps.map((s) => `• ${s}`));
  lines.push("", "📍 Mandami la tua posizione per vedere le farmacie autorizzate vicino a te.");
  lines.push("_Non è un servizio diagnostico. In caso di malessere chiama il 112._");
  return lines.join("\n");
}

function km(d: number) {
  return d < 1 ? `${Math.round(d * 1000)} m` : `${d.toFixed(1).replace(".", ",")} km`;
}

const reply = (text: string) => twiml(`<Message>${xml(text.slice(0, 1550))}</Message>`);

async function downloadMedia(url: string, type: string) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  // Twilio media URLs require the account's credentials
  if (!/^https:\/\/api\.twilio\.com\//.test(url) || !sid || !token) return null;
  const res = await fetch(url, {
    headers: { authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}` },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > 4_500_000) return null;
  const mediaType = ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(type) ? type : "image/jpeg";
  return { data: buf.toString("base64"), mediaType: mediaType as "image/jpeg" };
}

export async function POST(req: Request) {
  const p = await readTwilio(req);
  if (!p) return new Response("Forbidden", { status: 403 });
  const body = (p.Body ?? "").trim();

  // 📍 shared location → nearest authorised pharmacies (channels, not products: rule 5)
  if (p.Latitude && p.Longitude) {
    const near = nearestPharmacies(Number(p.Latitude), Number(p.Longitude), 5);
    return reply(
      [
        "📍 *Farmacie autorizzate vicino a te*",
        "_Autorizzate dal Ministero della Salute alla vendita online di farmaci senza ricetta._",
        "",
        ...near.map((f, i) => `${i + 1}. *${f.nome}* · ${km(f.km)}\n   ${f.indirizzo ? `${f.indirizzo}, ` : ""}${f.comune}`),
        "",
        "Per ogni dubbio, chiedi al farmacista.",
      ].join("\n"),
    );
  }

  // 🖼️ screenshot or photo of a box
  if (Number(p.NumMedia ?? 0) > 0 && p.MediaContentType0?.startsWith("image/")) {
    const image = await downloadMedia(p.MediaUrl0 ?? "", p.MediaContentType0);
    if (!image) return reply("Non sono riuscito ad aprire l'immagine. Riprova con uno screenshot, oppure scrivimi il link o il testo.");
    return reply(format(await runCheck({ image, text: body, channel: "whatsapp" })));
  }

  if (!body || /^(ciao|salve|buongiorno|buonasera|aiuto|help|info|start|menu|\?)\W*$/i.test(body)) return reply(WELCOME);

  return reply(format(await runCheck({ text: body, channel: "whatsapp" })));
}
