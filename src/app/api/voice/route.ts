import { checkMedicine, runCheck } from "@/lib/engine";
import { resultToSpeech, spokenToDomain } from "@/lib/channels/speech";
import { publicUrl, readTwilio, twiml, xml } from "@/lib/channels/twilio";
import { withElevenLabs } from "@/lib/channels/tts";

/**
 * Phone line (Twilio Voice). One route, several steps:
 *   (no step) welcome + menu → step=menu → step=answer&mode=sito|farmaco|offerta → step=after
 * Keys for choices (reliable for older callers), voice only for the content.
 * Nothing is stored; the caller's number is never read.
 */
const VOICE = process.env.TWILIO_VOICE ?? "Polly.Bianca-Neural";
const say = (t: string) => `<Say voice="${VOICE}" language="it-IT">${xml(t)}</Say>`;
const pause = (s = 1) => `<Pause length="${s}"/>`;
const url = (q: string) => xml(`/api/voice?${q}`);

const MENU =
  "Premi 1 per controllare un sito internet. Premi 2 per sapere se un farmaco ha bisogno della ricetta. Premi 3 per raccontarmi un'offerta che hai ricevuto.";

function menu(intro = "") {
  return twiml(
    // Keys only: with speech on, a caller's "ok" or background noise cut the menu off mid-sentence.
    `<Gather input="dtmf" numDigits="1" timeout="6" action="${url("step=menu")}" method="POST">` +
      say(`${intro} ${MENU}`) +
      `</Gather>` +
      say("Non ho sentito nessuna scelta.") +
      `<Redirect method="POST">${url("step=start&again=1")}</Redirect>`,
  );
}

const ASK: Record<string, { prompt: string; hints: string }> = {
  sito: {
    prompt: "Dimmi il nome del sito, per esempio: farmacia rossi punto it. Parla dopo il bip.",
    hints: "punto it, punto com, punto net, punto demo, farmacia, parafarmacia",
  },
  farmaco: {
    prompt: "Dimmi il nome del farmaco, come è scritto sulla scatola. Parla dopo il bip.",
    hints: "compresse, bustine, sciroppo, milligrammi",
  },
  offerta: {
    prompt: "Raccontami cosa ti hanno offerto e come: per esempio, una telefonata, un messaggio o un annuncio. Parla dopo il bip.",
    hints: "senza ricetta, whatsapp, dimagrire, pillole, sconto, pagamento",
  },
};

const BEEP = "<Play>/beep.wav</Play>"; // made absolute in POST

/** Words people say while waiting ("sì?", "pronto", "eh"): not an answer. */
const FILLER = /^(s[iì]|no|ok(ay)?|pronto|eh+|ehm+|allora|aspett[ao]|state|un attimo|va bene|bene)[\s.,!?]*$/i;

function ask(mode: string, retry = false) {
  const a = ASK[mode];
  // The question and the beep come first, then we listen: words said over the question no longer
  // end the turn. speechTimeout="3" waits for a real pause instead of the first breath.
  return twiml(
    say(retry ? `Non ho capito bene. ${a.prompt}` : a.prompt) +
      BEEP +
      `<Gather input="speech" language="it-IT" speechTimeout="3" timeout="10" hints="${xml(a.hints)}" action="${url(`step=answer&mode=${mode}`)}" method="POST"></Gather>` +
      say("Non ho sentito nulla.") +
      `<Redirect method="POST">${url("step=start&again=1")}</Redirect>`,
  );
}

function after(spoken: string) {
  // the answer travels in the URL so "press 9 to listen again" needs no server memory
  const r = Buffer.from(spoken.slice(0, 1400), "utf-8").toString("base64url");
  return twiml(
    say(spoken) +
      pause() +
      `<Gather input="dtmf" numDigits="1" timeout="6" action="${url(`step=after&r=${r}`)}" method="POST">` +
      say("Premi 9 per riascoltare. Premi 1 per un altro controllo. Oppure riaggancia.") +
      `</Gather>` +
      say("Grazie per aver chiamato Clic Giusto. Ciao!") +
      `<Hangup/>`,
  );
}

export async function POST(req: Request) {
  const res = await handle(req);
  if (res.status !== 200) return res;
  // ElevenLabs voice when configured; otherwise Twilio's Italian voice
  const origin = new URL(publicUrl(req)).origin;
  const body = (await withElevenLabs(await res.text(), origin)).replaceAll(BEEP, `<Play>${origin}/beep.wav</Play>`);
  return new Response(body, { headers: res.headers });
}

async function handle(req: Request): Promise<Response> {
  const params = await readTwilio(req);
  if (!params) return new Response("Forbidden", { status: 403 });
  const q = new URL(req.url).searchParams;
  const step = q.get("step") ?? "start";

  if (step === "start") {
    return menu(
      q.get("again")
        ? ""
        : "Ciao, sono Clic Giusto. Ti aiuto a capire se puoi fidarti di chi ti vende un farmaco, usando solo le fonti ufficiali del Ministero della Salute e di AIFA.",
    );
  }

  if (step === "menu") {
    const choice = `${params.Digits ?? ""} ${params.SpeechResult ?? ""}`.toLowerCase();
    if (/1|sito|internet|uno/.test(choice)) return ask("sito");
    if (/2|farmac|medicin|ricetta|due/.test(choice)) return ask("farmaco");
    if (/3|offert|messaggi|telefonat|tre/.test(choice)) return ask("offerta");
    return menu("Non ho capito la scelta.");
  }

  if (step === "answer") {
    const mode = q.get("mode") ?? "";
    const speech = (params.SpeechResult ?? "").trim();
    if (!ASK[mode]) return menu();
    if (!speech || FILLER.test(speech)) return ask(mode, true);

    if (mode === "sito") {
      const domain = spokenToDomain(speech);
      if (!domain) return ask("sito", true);
      const result = await runCheck({ text: domain, channel: "phone" });
      return after(`Ho controllato il sito ${domain.replace(/\./g, " punto ")}. ${resultToSpeech(result)}`);
    }
    if (mode === "farmaco") {
      // the medicine's name is never repeated back (hackathon rule 2)
      const result = checkMedicine({ name: speech });
      return after(`Ho cercato il farmaco che mi hai detto. ${resultToSpeech(result)}`);
    }
    const result = await runCheck({ text: speech, channel: "phone" });
    return after(resultToSpeech(result));
  }

  if (step === "after") {
    if (params.Digits === "1") return menu();
    if (params.Digits === "9") {
      try {
        return after(Buffer.from(q.get("r") ?? "", "base64url").toString("utf-8"));
      } catch {
        return menu();
      }
    }
    return twiml(say("Grazie per aver chiamato Clic Giusto. Ciao!") + "<Hangup/>");
  }

  return menu();
}

/** Twilio can also be configured with GET; treat it as a new call. */
export async function GET() {
  return menu(
    "Ciao, sono Clic Giusto. Ti aiuto a capire se puoi fidarti di chi ti vende un farmaco, usando solo le fonti ufficiali del Ministero della Salute e di AIFA.",
  );
}
