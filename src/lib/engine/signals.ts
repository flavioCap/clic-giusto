import aifa from "@/data/principi-attivi-con-ricetta.json";
import { normalizeDomain } from "./registry";
import type { Signals } from "./types";

/** Social and messaging hosts: a link here is a sales channel, never a pharmacy. */
const SOCIAL_HOSTS = [
  "instagram.com", "facebook.com", "fb.com", "tiktok.com", "wa.me", "whatsapp.com",
  "t.me", "telegram.me", "telegram.org", "x.com", "twitter.com", "youtube.com",
  "snapchat.com", "threads.net", "m.me",
];
const SHORTENERS = ["bit.ly", "tinyurl.com", "cutt.ly", "t.co", "goo.gl", "is.gd", "rb.gy", "shorturl.at"];

/**
 * Active ingredients and categories that need a prescription in Italy.
 * Generic names and categories only: no commercial names (hackathon rule 2).
 * They are only matched, never shown back to the user.
 */
const PRESCRIPTION_TERMS = [
  "sildenafil", "tadalafil", "vardenafil", "avanafil",
  "semaglutide", "liraglutide", "tirzepatide", "dulaglutide",
  "finasteride", "dutasteride", "isotretinoin",
  "alprazolam", "lorazepam", "diazepam", "clonazepam", "bromazepam", "zolpidem", "benzodiazepin",
  "tramadol", "ossicodon", "oxycodon", "codein", "morfin", "fentanil", "fentanyl",
  "modafinil", "metilfenidat", "amoxicillin", "azitromicin", "ciprofloxacin", "doxiciclin",
  "claritromicin", "metformin", "prednison", "desametason", "cortison",
  "testosteron", "nandrolon", "oxandrolon", "stanozolol", "clenbuterol", "trenbolon",
  "ivermectin", "sibutramin", "levotiroxin",
  "antibiotic", "ansiolitic", "antidepressiv", "sonnifer", "anabolizzant", "steroid",
  "iniezion\\w* dimagrant", "penn\\w* dimagrant", "punturin\\w* dimagrant", "farmac\\w* dimagrant",
  "pillol\\w* (per|dell') ?erezion", "disfunzione erettile", "ormon",
];
const PRESCRIPTION_RE = new RegExp(`(${PRESCRIPTION_TERMS.join("|")})`, "i");

/**
 * Official list: active ingredients that AIFA authorises only in prescription
 * packs (see src/data/principi-attivi-con-ricetta.json for source and method).
 * Matched as whole words; never shown back to the user.
 */
const AIFA_RX_RE = new RegExp(
  `(?<![a-zà-ù])(${[...(aifa.principi_attivi as string[])].sort((a, b) => b.length - a.length).join("|")})(?![a-zà-ù])`,
  "i",
);

const NO_PRESCRIPTION_RE =
  /(senza\s+(la\s+)?ricetta|no\s+ricetta|ricetta\s+non\s+(serve|necessaria|richiesta)|non\s+serve\s+(la\s+)?ricetta|niente\s+ricetta|without\s+(a\s+)?prescription|no\s+prescription)/i;
const SOCIAL_SALE_RE =
  /(whats\s?app|wa\.me|telegram|t\.me\/|scrivimi|scrivici|in\s+privato|\bdm\b|in\s+direct|messaggio\s+privato|contattami|contattaci\s+(in|su)|link\s+in\s+bio|ordina\s+in\s+chat|vocale|te\s+l[io]\s+(mando|spedisco|porto|vendo)|(spedisco|consegno|vendo)\s+io|consegna\s+a\s+mano)/i;
const PAYMENT_RE =
  /(crypto|cripto|bitcoin|\bbtc\b|usdt|ethereum|ricarica\s+(postepay|paysafe)|paysafecard|gift\s*card|buon[oi]\s+regalo|western\s+union|moneygram|bonifico\s+istantaneo\s+a\s+privato)/i;
const MIRACLE_RE =
  /(miracol|garantit|100\s*%|risultati\s+(immediati|sicuri)|perdi\s+\d+\s*kg|-\s?\d+\s*kg|\d+\s*kg\s+in\s+\d+|cura\s+definitiva|guarisc\w*\s+(per\s+sempre|in)|effetto\s+immediato|zero\s+effetti\s+collaterali|naturale\s+al\s+100)/i;
const URGENCY_RE =
  /(spedizione\s+(discreta|anonima)|pacco\s+anonimo|solo\s+oggi|ultimi\s+pezzi|offerta\s+limitata|scorte\s+limitate|affrettati|a\s+met[àa]\s+prezzo|sconto\s+del\s+[5-9]\d\s*%)/i;

const URL_RE = /\b((?:https?:\/\/)?(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,24})(?:[/?#][^\s<>"')]*)?/gi;
const NOT_TLDS = new Set(["jpg", "png", "jpeg", "gif", "webp", "pdf", "mg", "ml", "kg"]);

export type HostKind = "social" | "short" | "seller";

export function classifyHost(domain: string): HostKind {
  if (SOCIAL_HOSTS.some((h) => domain === h || domain.endsWith(`.${h}`))) return "social";
  if (SHORTENERS.includes(domain)) return "short";
  return "seller";
}

export function extractDomains(text: string): {
  sellers: string[];
  social: string[];
  shortened: string[];
  shortUrls: string[];
  sellerUrls: string[];
} {
  const sellers = new Set<string>();
  const social = new Set<string>();
  const shortened = new Set<string>();
  const shortUrls = new Set<string>();
  const sellerUrls: string[] = [];
  for (const m of text.matchAll(URL_RE)) {
    const d = normalizeDomain(m[1]);
    const tld = d.split(".").pop() ?? "";
    if (NOT_TLDS.has(tld) || /^\d+(\.\d+)+$/.test(d)) continue;
    if (m.index && text[m.index - 1] === "@") continue; // e-mail address
    const kind = classifyHost(d);
    if (kind === "social") social.add(d);
    else if (kind === "short") {
      shortened.add(d);
      shortUrls.add(/^https?:\/\//i.test(m[0]) ? m[0] : `https://${m[0]}`);
    } else {
      sellers.add(d);
      sellerUrls.push(/^https?:\/\//i.test(m[0]) ? m[0] : `https://${m[0]}`);
    }
  }
  return { sellers: [...sellers], social: [...social], shortened: [...shortened], shortUrls: [...shortUrls], sellerUrls };
}

/** Text with every link removed: used to tell "just a link" from "a link plus a message". */
export function withoutLinks(text: string): string {
  return text.replace(URL_RE, " ").replace(/\s+/g, " ").trim();
}

export function detectSignals(text: string): Signals {
  const { social, shortened } = extractDomains(text);
  const prose = withoutLinks(text);
  const hasMessage = prose.split(" ").filter((w) => /[a-zà-ù]{2,}/i.test(w)).length >= 3;
  return {
    prescriptionOffered: PRESCRIPTION_RE.test(text) || AIFA_RX_RE.test(text),
    noPrescriptionClaim: NO_PRESCRIPTION_RE.test(text),
    // A message that sells through a social or chat link is a social sale;
    // a bare social link on its own is not judged (we cannot open the post).
    socialSale: SOCIAL_SALE_RE.test(prose) || (social.length > 0 && hasMessage),
    socialLinkOnly: social.length > 0 && !hasMessage,
    miraclePromises: MIRACLE_RE.test(text),
    oddPayment: PAYMENT_RE.test(text),
    urgency: URGENCY_RE.test(text),
    shortenedLink: shortened.length > 0,
  };
}

export function mergeSignals(a: Signals, b: Partial<Signals>): Signals {
  const out = { ...a };
  for (const k of Object.keys(out) as (keyof Signals)[]) out[k] = out[k] || Boolean(b[k]);
  return out;
}
