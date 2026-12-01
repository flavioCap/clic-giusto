import { timingSafeEqual } from "node:crypto";
import { runCheck } from "@/lib/engine";
import { nearestPharmacies } from "@/lib/engine/pharmacies";
import type { CheckResult } from "@/lib/engine/types";

/**
 * Telegram bot. Same engine as the web app and WhatsApp; nothing is stored.
 * Telegram calls this webhook with the secret set in setWebhook (see README),
 * and we answer by returning the sendMessage call in the response body.
 */
const LIGHT = { red: "🔴", yellow: "🟡", green: "🟢" } as const;
const MARK = { pass: "✅", fail: "❌", warn: "⚠️", skip: "➖" } as const;

// Telegram HTML accepts only these named entities
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const LOCATION_KEYBOARD = {
  keyboard: [[{ text: "📍 Farmacie autorizzate vicino a me", request_location: true }]],
  resize_keyboard: true,
  is_persistent: true,
};

const WELCOME = [
  "Ciao! Sono <b>Clic Giusto</b> 👋",
  "Ti aiuto a capire se puoi fidarti di chi ti vende un farmaco, con le fonti ufficiali del Ministero della Salute e di AIFA.",
  "",
  "Mandami:",
  "• un <b>link</b> di una farmacia o di un prodotto",
  "• un <b>messaggio</b> o un <b>annuncio</b> che hai ricevuto (anche inoltrato)",
  "• uno <b>screenshot</b> o la <b>foto della scatola</b> di un farmaco",
  "• il <b>nome di un farmaco</b>, per sapere se serve la ricetta",
  "• la tua <b>posizione</b> 📍 (pulsante qui sotto) per le farmacie autorizzate vicino a te",
].join("\n");

function format(r: CheckResult): string {
  const lines = [`${LIGHT[r.verdict]} <b>${esc(r.title)}</b>`, "", esc(r.summary), ""];
  for (const c of r.checks) if (c.status !== "skip") lines.push(`${MARK[c.status]} ${esc(c.detail)}`);
  lines.push("", "<b>Cosa fare adesso</b>", ...r.nextSteps.map((s) => `• ${esc(s)}`));
  lines.push("", "<i>Non è un servizio diagnostico. In caso di malessere chiama il 112.</i>");
  return lines.join("\n");
}

function km(d: number) {
  return d < 1 ? `${Math.round(d * 1000)} m` : `${d.toFixed(1).replace(".", ",")} km`;
}

function reply(chatId: number, text: string, keyboard = false) {
  return Response.json({
    method: "sendMessage",
    chat_id: chatId,
    text: text.slice(0, 4000),
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
    ...(keyboard ? { reply_markup: LOCATION_KEYBOARD } : {}),
  });
}

const api = (method: string, body: unknown) =>
  fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });

async function downloadPhoto(fileId: string) {
  const res = await api("getFile", { file_id: fileId });
  const path = ((await res.json()) as { result?: { file_path?: string } }).result?.file_path;
  if (!path) return null;
  const file = await fetch(`https://api.telegram.org/file/bot${process.env.TELEGRAM_BOT_TOKEN}/${path}`, {
    signal: AbortSignal.timeout(8000),
  });
  if (!file.ok) return null;
  const buf = Buffer.from(await file.arrayBuffer());
  if (buf.length > 4_500_000) return null;
  const mediaType = path.endsWith(".png") ? "image/png" : path.endsWith(".webp") ? "image/webp" : "image/jpeg";
  return { data: buf.toString("base64"), mediaType: mediaType as "image/jpeg" };
}

function authorized(req: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret || !process.env.TELEGRAM_BOT_TOKEN) return false;
  const a = Buffer.from(req.headers.get("x-telegram-bot-api-secret-token") ?? "");
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

interface TgMessage {
  chat: { id: number };
  text?: string;
  caption?: string;
  location?: { latitude: number; longitude: number };
  photo?: { file_id: string; file_size?: number }[];
  document?: { file_id: string; mime_type?: string };
}

export async function POST(req: Request) {
  if (!authorized(req)) return new Response("Forbidden", { status: 403 });
  const update = (await req.json().catch(() => null)) as { message?: TgMessage } | null;
  const m = update?.message;
  if (!m) return new Response(null, { status: 200 }); // edits, joins, etc.: nothing to do

  const chatId = m.chat.id;
  const body = (m.text ?? m.caption ?? "").trim();

  try {
    // 📍 shared location → nearest authorised pharmacies (channels, not products)
    if (m.location) {
      const near = nearestPharmacies(m.location.latitude, m.location.longitude, 5);
      return reply(
        chatId,
        [
          "📍 <b>Farmacie autorizzate vicino a te</b>",
          "<i>Autorizzate dal Ministero della Salute alla vendita online di farmaci senza ricetta.</i>",
          "",
          ...near.map(
            (f, i) => `${i + 1}. <b>${esc(f.nome)}</b> · ${km(f.km)}\n   ${esc(f.indirizzo ? `${f.indirizzo}, ` : "")}${esc(f.comune)}`,
          ),
          "",
          "Per ogni dubbio, chiedi al farmacista.",
        ].join("\n"),
      );
    }

    // 🖼️ screenshot or photo of a box (as photo, or as an image file)
    const photoId = m.photo?.at(-1)?.file_id ?? (m.document?.mime_type?.startsWith("image/") ? m.document.file_id : undefined);
    if (photoId) {
      await api("sendChatAction", { chat_id: chatId, action: "typing" }).catch(() => {});
      const image = await downloadPhoto(photoId);
      if (!image) return reply(chatId, "Non sono riuscito ad aprire l'immagine. Riprova con uno screenshot, oppure scrivimi il link o il testo.");
      return reply(chatId, format(await runCheck({ image, text: body, channel: "telegram" })));
    }

    if (!body || /^(\/start|\/help|\/aiuto|ciao|salve|buongiorno|buonasera|aiuto|help|info|menu|\?)\W*$/i.test(body)) {
      return reply(chatId, WELCOME, true);
    }

    await api("sendChatAction", { chat_id: chatId, action: "typing" }).catch(() => {});
    return reply(chatId, format(await runCheck({ text: body, channel: "telegram" })));
  } catch (e) {
    console.error("Telegram bot error", e);
    // always 200, otherwise Telegram keeps retrying the same update
    return reply(chatId, "Qualcosa non ha funzionato. Riprova tra poco, oppure scrivimi il link o il testo.");
  }
}
