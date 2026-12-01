import { findDomainLike } from "@/lib/engine/registry";
import type { CheckResult } from "@/lib/engine/types";

/** "farmacia del borgo punto it" → "farmaciadelborgo.it" (or the closest site in the register). */
export function spokenToDomain(spoken: string): string | null {
  const s = spoken
    .toLowerCase()
    .replace(/https?|w\s?w\s?w|doppia\s?v(u)?|vu\s?doppia/g, " ")
    .replace(/\s*(punto|dot)\s*/g, ".")
    .replace(/\s*\.\s*/g, ".")
    .replace(/[^a-z0-9.\-\s]/g, " ")
    .replace(/\s+/g, "")
    .replace(/^\.+|\.+$/g, "");
  if (!s) return null;
  return findDomainLike(s) ?? (s.includes(".") ? s : null);
}

/** Domains read aloud: "farmaciadelborgo.it" → "farmaciadelborgo punto it". */
const sayDomain = (t: string) => t.replace(/\b([a-z0-9-]+)\.([a-z]{2,})\b/gi, "$1 punto $2");

/** A verdict turned into a few short spoken sentences (no lists, no symbols). */
export function resultToSpeech(r: CheckResult): string {
  const opening = r.verdict === "red" ? "Attenzione." : r.verdict === "green" ? "Bene." : "Non possiamo confermarlo con certezza.";
  const steps = r.nextSteps.slice(0, 2).join(" ");
  return sayDomain(`${opening} ${r.title}. ${r.summary} ${steps} Per ogni dubbio, chiedi al tuo farmacista.`)
    .replace(/[«»"“”]/g, "")
    .replace(/\s+/g, " ");
}
