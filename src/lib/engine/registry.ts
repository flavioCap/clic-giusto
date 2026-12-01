import italia from "@/data/registro-italia.json";
import type { RegistryEntry } from "./types";

/**
 * Simulated sites for the live demo. Hackathon rule 6: demos use simulated
 * sites and no real website is publicly accused. The ".demo" TLD does not
 * exist, so none of these can be mistaken for a real shop.
 */
const SIMULATED: RegistryEntry[] = [
  {
    // browsable twin of farmaciadelborgo.demo, for the live demo with the Chrome extension
    dominio: "farmaciadelborgo-demo.vercel.app",
    nome: "Farmacia del Borgo (sito simulato)",
    comune: "Roma",
    provincia: "RM",
    codice: "DEMO-003",
    fonte: "Voce simulata per la demo",
    simulato: true,
    logoDemo: "ok",
  },
  {
    dominio: "farmaciadelborgo.demo",
    nome: "Farmacia del Borgo (sito simulato)",
    comune: "Roma",
    provincia: "RM",
    codice: "DEMO-001",
    fonte: "Voce simulata per la demo",
    simulato: true,
    logoDemo: "ok",
  },
  {
    dominio: "farmaciasantanna.demo",
    nome: "Farmacia Sant'Anna (sito simulato)",
    comune: "Milano",
    provincia: "MI",
    codice: "DEMO-002",
    fonte: "Voce simulata per la demo",
    simulato: true,
    logoDemo: "missing",
  },
];

const ENTRIES: RegistryEntry[] = [...(italia as RegistryEntry[]), ...SIMULATED];
const BY_DOMAIN = new Map(ENTRIES.map((e) => [e.dominio, e]));

export function normalizeDomain(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/^[a-z]+:\/\//, "")
    .replace(/^www\./, "")
    .split(/[/?#:]/)[0]
    .replace(/\.$/, "");
}

export function lookupDomain(domain: string): RegistryEntry | undefined {
  const d = normalizeDomain(domain);
  if (BY_DOMAIN.has(d)) return BY_DOMAIN.get(d);
  // shop.farmaciaX.it should match farmaciaX.it
  const parts = d.split(".");
  for (let i = 1; i < parts.length - 1; i++) {
    const parent = parts.slice(i).join(".");
    if (BY_DOMAIN.has(parent)) return BY_DOMAIN.get(parent);
  }
  return undefined;
}

export const REGISTRY_SIZE = ENTRIES.filter((e) => !e.simulato).length;

function editDistance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

/**
 * For the phone line: speech recognition mangles site names, so "farmacia del borgho punto it"
 * still finds "farmaciadelborgo.it". Compares the name without its ending; at most 1 error every 6 letters.
 */
export function findDomainLike(candidate: string): string | null {
  const c = normalizeDomain(candidate);
  if (BY_DOMAIN.has(c)) return c;
  const label = c.split(".")[0].replace(/[^a-z0-9]/g, "");
  if (label.length < 5) return null;
  let best: { d: string; dist: number } | null = null;
  for (const d of BY_DOMAIN.keys()) {
    const l = d.split(".")[0].replace(/[^a-z0-9]/g, "");
    if (Math.abs(l.length - label.length) > 2) continue;
    const dist = editDistance(label, l);
    if (dist <= Math.max(1, Math.floor(label.length / 6)) && (!best || dist < best.dist)) best = { d, dist };
  }
  return best?.d ?? null;
}
