import aifa from "@/data/aifa-farmaci.json";

/**
 * "Does this medicine need a prescription?" from AIFA's register (field FORNITURA).
 * r = with prescription, s = without (SOP), o = over the counter (OTC).
 * A name can map to several packs with different regimes ("rs"): then it depends on the pack.
 */
export type Regime = "ricetta" | "senza-ricetta" | "dipende";

const AIC = aifa.aic as Record<string, string>;
const NAMES = aifa.nomi as Record<string, string>;
const PRINCIPLES = aifa.principi as Record<string, string>;

function toRegime(code: string | undefined): Regime | null {
  if (!code) return null;
  if (code === "r") return "ricetta";
  if (!code.includes("r")) return "senza-ricetta";
  return "dipende";
}

const nameKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * "Fluvenol": a medicine invented for the live demo (hackathon rule 6). It is not in AIFA's register
 * and every answer about it says so. 200 mg is without prescription, Forte 400 mg needs one.
 */
const DEMO_AIC: Record<string, string> = { "099000011": "s", "099000023": "r" };
const DEMO_NAMES: Record<string, string> = { fluvenol: "rs", fluvenolforte: "r" };

/** AIC codes are 9 digits, printed on every box as "A.I.C. n. 012345678". */
export function findAicInText(text: string): string | null {
  const m = text.match(/A\.?\s?I\.?\s?C\.?[^0-9]{0,12}(\d{9})\b/i);
  return m ? m[1] : null;
}

/** Edit distance, capped: we only care whether two names differ by one or two letters. */
function close(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      rowMin = Math.min(rowMin, cur[j]);
    }
    if (rowMin > max) return false;
    prev = cur;
  }
  return prev[b.length] <= max;
}

/** A typed name with a typo ("tachipirna") → the AIFA name it most likely means. */
function fuzzyName(word: string): string | null {
  if (word.length < 6) return null;
  const max = word.length >= 9 ? 2 : 1;
  for (const k of Object.keys(NAMES)) if (k[0] === word[0] && close(word, k, max)) return k;
  return null;
}

export function lookupMedicine(q: { aic?: string | null; name?: string | null; principle?: string | null }): {
  regime: Regime;
  via: "aic" | "nome" | "principio";
  demo?: true;
} | null {
  const aic = q.aic?.replace(/\D/g, "");
  if (aic && aic.length === 9 && AIC[aic]) return { regime: toRegime(AIC[aic])!, via: "aic" };
  if (aic && DEMO_AIC[aic]) return { regime: toRegime(DEMO_AIC[aic])!, via: "aic", demo: true };

  if (q.name) {
    const words = q.name.split(/\s+/);
    const demo = DEMO_NAMES[nameKey(words.slice(0, 2).join(""))] ?? DEMO_NAMES[nameKey(words[0] ?? "")];
    if (demo) return { regime: toRegime(demo)!, via: "nome", demo: true };
    const k = nameKey(q.name);
    if (NAMES[k]) return { regime: toRegime(NAMES[k])!, via: "nome" };
    // "Brand 500 mg compresse" → try the first word
    const first = nameKey(q.name.split(/\s+/)[0] ?? "");
    if (first.length >= 4 && NAMES[first]) return { regime: toRegime(NAMES[first])!, via: "nome" };
    const guess = fuzzyName(first);
    if (guess) return { regime: toRegime(NAMES[guess])!, via: "nome" };
  }

  if (q.principle) {
    const k = q.principle
      .toLowerCase()
      .replace(/[^a-zà-ù ]/g, " ")
      .split(/\s+/)
      .filter(Boolean)
      .join(" ");
    if (PRINCIPLES[k]) return { regime: toRegime(PRINCIPLES[k])!, via: "principio" };
  }
  return null;
}

const LABELS = aifa.etichette as Record<string, string>;
const PRINCIPLE_KEYS = Object.keys(PRINCIPLES).filter((k) => k.length >= 4 && !k.includes(" "));

export interface Suggestion {
  label: string;
  type: "farmaco" | "principio attivo";
}

/** Type-ahead: medicine names and active ingredients that start with (then contain) what is typed. */
export function suggestMedicines(q: string, limit = 6): Suggestion[] {
  const k = nameKey(q);
  if (k.length < 2) return [];
  const starts: Suggestion[] = [];
  const contains: Suggestion[] = [];
  for (const [key, label] of Object.entries(LABELS)) {
    if (key.startsWith(k)) starts.push({ label, type: "farmaco" });
    else if (k.length >= 4 && key.includes(k)) contains.push({ label, type: "farmaco" });
  }
  for (const p of PRINCIPLE_KEYS) {
    const pk = nameKey(p);
    if (pk.startsWith(k)) starts.push({ label: p.charAt(0).toUpperCase() + p.slice(1), type: "principio attivo" });
  }
  const byLength = (a: Suggestion, b: Suggestion) => a.label.length - b.label.length;
  const seen = new Set<string>();
  return [...starts.sort(byLength), ...contains.sort(byLength)]
    .filter((s) => (seen.has(s.label.toLowerCase()) ? false : (seen.add(s.label.toLowerCase()), true)))
    .slice(0, limit);
}
