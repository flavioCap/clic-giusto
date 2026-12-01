import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/**
 * Optional ElevenLabs voice for the phone line. Twilio plays our MP3 with <Play>.
 * Without ELEVENLABS_API_KEY + ELEVENLABS_VOICE_ID, or if ElevenLabs fails,
 * the line keeps Twilio's own Italian voice: a call never goes silent.
 */
const cache = new Map<string, ArrayBuffer>();
const secret = () => {
  const s = process.env.AUDIO_SECRET ?? process.env.TWILIO_AUTH_TOKEN;
  if (!s && process.env.NODE_ENV !== "development") throw new Error("AUDIO_SECRET or TWILIO_AUTH_TOKEN is required");
  return s ?? "dev";
};

export const ttsEnabled = () => Boolean(process.env.ELEVENLABS_API_KEY && process.env.ELEVENLABS_VOICE_ID);

const key = (text: string) => createHash("sha256").update(text).digest("hex");

/** Signed so nobody can use our ElevenLabs credits through the audio URL. */
export function signText(text: string): string {
  return createHmac("sha256", secret()).update(text).digest("base64url").slice(0, 22);
}

export function verifyText(text: string, sig: string): boolean {
  const a = Buffer.from(signText(text));
  const b = Buffer.from(sig);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function synthesize(text: string, timeoutMs = 6000): Promise<ArrayBuffer | null> {
  const k = key(text);
  const hit = cache.get(k);
  if (hit) return hit;
  if (!ttsEnabled()) return null;
  try {
    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${process.env.ELEVENLABS_VOICE_ID}?output_format=mp3_22050_32`,
      {
        method: "POST",
        headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY!, "content-type": "application/json", accept: "audio/mpeg" },
        body: JSON.stringify({
          text,
          model_id: process.env.ELEVENLABS_MODEL ?? "eleven_flash_v2_5",
          language_code: "it",
          voice_settings: { stability: 0.55, similarity_boost: 0.75, speed: 0.92 },
        }),
        signal: AbortSignal.timeout(timeoutMs),
      },
    );
    if (!res.ok) {
      console.error(`ElevenLabs error ${res.status}`);
      return null;
    }
    const audio = await res.arrayBuffer();
    if (cache.size > 300) cache.delete(cache.keys().next().value!);
    cache.set(k, audio);
    return audio;
  } catch {
    console.error("ElevenLabs unavailable");
    return null;
  }
}

const unxml = (s: string) =>
  s.replace(/&apos;/g, "'").replace(/&quot;/g, '"').replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&amp;/g, "&");

/**
 * Turns every <Say> of a TwiML document into <Play> of an ElevenLabs MP3 when possible.
 * Audio is generated here (in parallel) so we only emit <Play> for audio that exists.
 */
export async function withElevenLabs(twimlBody: string, origin: string): Promise<string> {
  if (!ttsEnabled()) return twimlBody;
  const says = [...twimlBody.matchAll(/<Say[^>]*>([\s\S]*?)<\/Say>/g)];
  const audios = await Promise.all(says.map((m) => synthesize(unxml(m[1]))));
  let out = twimlBody;
  says.forEach((m, i) => {
    if (!audios[i]) return;
    const text = unxml(m[1]);
    const t = Buffer.from(text, "utf-8").toString("base64url");
    const src = `${origin}/api/voice/audio?t=${t}&amp;s=${signText(text)}`;
    out = out.replace(m[0], `<Play>${src}</Play>`);
  });
  return out;
}
