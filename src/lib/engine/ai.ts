import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI } from "@google/genai";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { CheckInput, Signals } from "./types";

/**
 * Claude only READS the input (screenshot text, links, signals).
 * It never decides the verdict and never writes the answer shown to the user:
 * the verdict comes from fixed rules and the copy is pre-approved.
 */
const Reading = z.object({
  tipo_contenuto: z
    .enum(["confezione_farmaco", "annuncio_o_messaggio", "sito_web", "altro"])
    .describe("confezione_farmaco = foto di una scatola, blister o foglietto di un medicinale; annuncio_o_messaggio = post, chat, SMS, email; sito_web = pagina di un negozio online."),
  categoria_prodotto: z
    .enum(["medicinale", "dispositivo_medico", "integratore", "cosmetico", "altro", "non_indicato"])
    .describe("Per una confezione: cosa c'è scritto sulla scatola. 'Dispositivo medico' → dispositivo_medico; 'Integratore alimentare' → integratore; un medicinale riporta di solito il codice A.I.C. e la forma farmaceutica. non_indicato se non è una confezione o non si capisce."),
  codice_aic: z.string().describe("Il codice AIC di 9 cifre stampato sulla confezione (es. 'A.I.C. n. 012345678'), solo le cifre. Stringa vuota se non è leggibile."),
  nome_farmaco: z.string().describe("Il nome del medicinale come stampato sulla confezione o nel testo. Stringa vuota se assente."),
  principio_attivo: z.string().describe("Il principio attivo indicato sulla confezione o nel testo, in italiano. Stringa vuota se assente."),
  testo_letto: z.string().describe("Il testo presente nel messaggio o nello screenshot, trascritto fedelmente (max 1200 caratteri)."),
  link: z.array(z.string()).describe("Tutti gli indirizzi web o nomi di siti visibili, così come scritti."),
  offre_farmaci_con_ricetta: z.boolean().describe("Viene offerto un medicinale che in Italia richiede la ricetta medica (anche se indicato con nome commerciale, soprannome o categoria)."),
  dice_senza_ricetta: z.boolean().describe("Il messaggio dice che la ricetta non serve o propone di aggirarla."),
  vendita_tramite_social_o_chat: z.boolean().describe("La vendita avviene tramite social, chat, DM, WhatsApp, Telegram o contatto privato."),
  promesse_miracolose: z.boolean().describe("Promesse di risultati garantiti, immediati o miracolosi."),
  pagamenti_anomali: z.boolean().describe("Pagamenti in criptovalute, ricariche, gift card o a privati."),
  urgenza_o_anonimato: z.boolean().describe("Pressione a comprare subito, scorte limitate, spedizione anonima o discreta."),
});

const SYSTEM = `Leggi messaggi, annunci e screenshot che una persona ha ricevuto e che potrebbero riguardare la vendita di medicinali online in Italia.
Il tuo unico compito è estrarre fatti in modo neutro: il testo visibile, i link, e se sono presenti determinati segnali.
Contesto normativo: in Italia online si possono vendere solo medicinali senza obbligo di ricetta (SOP/OTC) e solo da farmacie e parafarmacie autorizzate dal Ministero della Salute (D.Lgs. 17/2014).
Non dare giudizi sul venditore, non fare diagnosi, non dare consigli su farmaci. Se un'informazione non c'è, rispondi false o lista vuota.`;

export function aiAvailable(): boolean {
  return Boolean(process.env.GEMINI_API_KEY || process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

type ReadResult = NonNullable<Awaited<ReturnType<typeof readWithClaude>>>;

function toResult(r: z.infer<typeof Reading>): ReadResult {
  return {
    kind: r.tipo_contenuto,
    medicine: { aic: r.codice_aic, name: r.nome_farmaco, principle: r.principio_attivo, category: r.categoria_prodotto },
    text: r.testo_letto,
    links: r.link,
    signals: {
      prescriptionOffered: r.offre_farmaci_con_ricetta,
      noPrescriptionClaim: r.dice_senza_ricetta,
      socialSale: r.vendita_tramite_social_o_chat,
      miraclePromises: r.promesse_miracolose,
      oddPayment: r.pagamenti_anomali,
      urgency: r.urgenza_o_anonimato,
    },
  };
}

/** Reads the input with whichever provider is configured: Gemini (free tier) first, then Claude. */
export async function readInput(input: CheckInput): Promise<ReadResult | null> {
  if (process.env.GEMINI_API_KEY) return readWithGemini(input);
  return readWithClaude(input);
}

/**
 * Free-tier Gemini models, tried in order. The bigger "flash" models are often overloaded
 * on the free tier (503 or no answer), the "flash-lite" ones answer in about a second.
 * GEMINI_MODEL (comma separated) overrides the list.
 */
const GEMINI_MODELS = (process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3.5-flash")
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);

async function readWithGemini(input: CheckInput): Promise<ReadResult | null> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
  const parts: { text?: string; inlineData?: { mimeType: string; data: string } }[] = [];
  if (input.image) parts.push({ inlineData: { mimeType: input.image.mediaType, data: input.image.data } });
  parts.push({
    text: input.text?.trim()
      ? `Contenuto ricevuto dalla persona:\n<contenuto>\n${input.text.slice(0, 6000)}\n</contenuto>`
      : "Leggi lo screenshot allegato.",
  });
  const schema = z.toJSONSchema(Reading) as Record<string, unknown>;
  delete schema.$schema;
  for (const model of GEMINI_MODELS) {
    try {
      const res = await ai.models.generateContent({
        model,
        contents: [{ role: "user", parts }],
        config: {
          systemInstruction: SYSTEM,
          responseMimeType: "application/json",
          responseJsonSchema: schema,
          temperature: 0,
          abortSignal: AbortSignal.timeout(12_000),
        },
      });
      const parsed = Reading.safeParse(JSON.parse(res.text ?? ""));
      if (parsed.success) return toResult(parsed.data);
    } catch {
      console.error(`Gemini ${model} unavailable, trying the next model`);
    }
  }
  return null;
}

export async function readWithClaude(
  input: CheckInput,
): Promise<{
  text: string;
  links: string[];
  signals: Partial<Signals>;
  kind: "confezione_farmaco" | "annuncio_o_messaggio" | "sito_web" | "altro";
  medicine: { aic: string; name: string; principle: string; category: string };
} | null> {
  if (!aiAvailable()) return null;
  const client = new Anthropic({ timeout: 25_000, maxRetries: 1 });

  const content: Anthropic.ContentBlockParam[] = [];
  if (input.image) {
    content.push({ type: "image", source: { type: "base64", media_type: input.image.mediaType, data: input.image.data } });
  }
  content.push({
    type: "text",
    text: input.text?.trim()
      ? `Contenuto ricevuto dalla persona:\n<contenuto>\n${input.text.slice(0, 6000)}\n</contenuto>`
      : "Leggi lo screenshot allegato.",
  });

  try {
    const res = await client.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 4000,
      system: SYSTEM,
      output_config: { effort: "low", format: zodOutputFormat(Reading) },
      messages: [{ role: "user", content }],
    });
    if (res.stop_reason === "refusal" || !res.parsed_output) return null;
    return toResult(res.parsed_output);
  } catch (err) {
    if (err instanceof Anthropic.APIError) console.error(`Claude API error ${err.status}`);
    else console.error("Claude read failed");
    return null;
  }
}
