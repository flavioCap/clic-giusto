export type Verdict = "green" | "yellow" | "red";
export type CheckStatus = "pass" | "fail" | "warn" | "skip";

export interface CheckInput {
  text?: string;
  image?: { data: string; mediaType: "image/jpeg" | "image/png" | "image/webp" | "image/gif" };
  channel?: "web" | "whatsapp" | "telegram" | "phone";
}

export interface RegistryEntry {
  dominio: string;
  nome: string;
  comune: string;
  provincia: string;
  regione?: string;
  tipologia?: string;
  codice: string;
  fonte: string;
  simulato?: boolean;
  /** Only for simulated demo sites: whether the page shows a working EU common logo. */
  logoDemo?: "ok" | "missing";
}

export interface Check {
  id: "registry" | "logo" | "product" | "prescription" | "channel" | "promises" | "medicine";
  label: string;
  status: CheckStatus;
  detail: string;
}

export interface Signals {
  prescriptionOffered: boolean;
  noPrescriptionClaim: boolean;
  socialSale: boolean;
  socialLinkOnly: boolean;
  miraclePromises: boolean;
  oddPayment: boolean;
  urgency: boolean;
  shortenedLink: boolean;
}

export interface CheckResult {
  /** "venditore" = we checked who sells; "farmaco" = we checked whether a medicine needs a prescription */
  kind: "venditore" | "farmaco";
  verdict: Verdict;
  title: string;
  summary: string;
  checks: Check[];
  seller: {
    domain: string;
    listed: boolean;
    entry?: Pick<RegistryEntry, "nome" | "comune" | "provincia" | "fonte" | "simulato">;
  } | null;
  nextSteps: string[];
  readText?: string;
  aiUsed: boolean;
  notice?: string;
  /** the product page that was checked, when the link pointed to one */
  product?: { url: string; regime: "ricetta" | "senza-ricetta" | "dipende" | "non-medicinale" | null };
  /** neutral, ready-to-share explanation (sources and date included) */
  shareText?: string;
}
