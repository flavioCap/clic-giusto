import { lookupMedicine, type Regime } from "./medicine";

/**
 * A product page on a pharmacy website: which medicine is it, and can it be sold online?
 * Italian pharmacy shops print the Minsan code, which for a medicine is its 9-digit AIC code.
 */
export interface ProductCheck {
  url: string;
  regime: Regime | "non-medicinale" | null;
  via: "aic" | "nome" | "principio" | null;
  /** only used internally to search AIFA, never shown (hackathon rule 2) */
  name: string | null;
}

/** Simulated product pages for the live demo (hackathon rule 6: demos use simulated sites). */
const DEMO_PRODUCTS: Record<string, { aic: string | null; name: string }> = {
  "farmaciadelborgo.demo/prodotto/paracetamolo-500": { aic: "000527034", name: "paracetamolo" },
  "farmaciadelborgo.demo/prodotto/antibiotico-amoxicillina": { aic: "002309033", name: "amoxicillina" },
  "superpillole24.demo/prodotto/sildenafil-100": { aic: null, name: "sildenafil" },
  "superpillole24.demo/prodotto/paracetamolo-500": { aic: "000527034", name: "paracetamolo" },
};

const decode = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ")
    .replace(/&[a-z]+;/g, " ");

export function isProductUrl(url: string): boolean {
  try {
    const u = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    return u.pathname.replace(/\/+$/, "").split("/").filter(Boolean).length >= 1;
  } catch {
    return false;
  }
}

export function demoProduct(url: string) {
  const key = url.replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/[?#].*$/, "").replace(/\/+$/, "").toLowerCase();
  return DEMO_PRODUCTS[key] ?? null;
}

/** Reads a product page's HTML: the Minsan/AIC code and the product title. */
export function readProductPage(html: string): { aic: string | null; name: string | null; text: string } {
  const text = decode(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .slice(0, 60_000);
  const code =
    text.match(/\b(?:minsan|min\.?\s?san|a\.?\s?i\.?\s?c\.?|codice\s+aic|cod\.?\s*aic)\b[^0-9]{0,20}(\d{9})\b/i)?.[1] ??
    html.match(/"(?:gtin9|mpn|sku|productID)"\s*:\s*"(\d{9})"/i)?.[1] ??
    null;
  const og = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)/i)?.[1];
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1]?.replace(/<[^>]+>/g, " ");
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  const name = decode((h1 || og || title || "").replace(/\s+/g, " ").trim()).split(/[|–-]\s/)[0]?.trim() || null;
  return { aic: code, name, text };
}

export function productRegime(q: { aic: string | null; name: string | null }): Pick<ProductCheck, "regime" | "via"> {
  const found = lookupMedicine({ aic: q.aic, name: q.name, principle: q.name });
  if (found) return { regime: found.regime, via: found.via };
  // A code that is not in AIFA's register, or no code at all on a shop page: most likely not a medicine.
  return { regime: q.aic || q.name ? "non-medicinale" : null, via: null };
}

/** Shop URLs usually end with the product's name: ".../tachipirina-bambini-500-mg" → "tachipirina bambini 500 mg". */
export function nameFromUrl(url: string): string | null {
  try {
    const last = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).pathname.split("/").filter(Boolean).pop() ?? "";
    const words = decodeURIComponent(last).replace(/\.(html?|php|aspx?)$/i, "").replace(/[-_+]+/g, " ").trim();
    return /[a-z]{4,}/i.test(words) ? words : null;
  } catch {
    return null;
  }
}

/** When the page cannot be read: only a positive match from the URL counts, never a guess of "not a medicine". */
export function regimeFromUrl(url: string): Pick<ProductCheck, "regime" | "via"> {
  const name = nameFromUrl(url);
  const found = name ? lookupMedicine({ name }) : null;
  return found ? { regime: found.regime, via: found.via } : { regime: null, via: null };
}
