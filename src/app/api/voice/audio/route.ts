import { synthesize, verifyText } from "@/lib/channels/tts";

/** GET /api/voice/audio?t=<text>&s=<signature> → MP3 of the sentence, for Twilio's <Play>. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  let text = "";
  try {
    text = Buffer.from(q.get("t") ?? "", "base64url").toString("utf-8");
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  if (!text || !verifyText(text, q.get("s") ?? "")) return new Response("Forbidden", { status: 403 });
  const audio = await synthesize(text, 9000);
  if (!audio) return new Response("Audio unavailable", { status: 503 });
  return new Response(audio, { headers: { "content-type": "audio/mpeg", "cache-control": "private, max-age=3600" } });
}
