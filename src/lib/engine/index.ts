import { aiAvailable, readInput } from "./ai";
import { checkEuLogo, fetchPublicPage, logoInHtml, type LogoStatus } from "./logo";
import { demoProduct, isProductUrl, productRegime, readProductPage, regimeFromUrl, type ProductCheck } from "./product";
import { findAicInText, lookupMedicine } from "./medicine";
import { lookupDomain, normalizeDomain } from "./registry";
import { resolveShortLink } from "./resolve";
import { classifyHost, detectSignals, extractDomains, mergeSignals } from "./signals";
import type { Check, CheckInput, CheckResult, Signals, Verdict } from "./types";

export type { CheckInput, CheckResult } from "./types";

const AIFA_URL = "https://www.aifa.gov.it/contrasto-al-crimine-farmaceutico";

export async function runCheck(input: CheckInput): Promise<CheckResult> {
  const rawText = (input.text ?? "").slice(0, 8000);

  // Just a medicine's name typed in the bar ("Tachipirina 1000", "paracetamolo"):
  // answer "does it need a prescription?" straight from AIFA, no AI needed.
  const short = rawText.trim();
  if (!input.image && short && short.length <= 60 && short.split(/\s+/).length <= 5) {
    const links = extractDomains(short);
    if (!links.sellers.length && !links.social.length && !links.shortened.length && !findAicInText(short)) {
      const found = lookupMedicine({ name: short, principle: short });
      if (found) return medicineResult(found, false, false);
    }
  }

  // 1. Read: Claude when available (needed for screenshots), rules always.
  const ai = rawText || input.image ? await readInput(input) : null;
  const fullText = [rawText, ai?.text ?? "", ...(ai?.links ?? [])].join("\n");
  // A photo of a medicine box (or a typed AIC code): answer "does it need a prescription?"
  const typedAic = findAicInText(rawText);
  if (ai?.kind === "confezione_farmaco" || (typedAic && !extractDomains(rawText).sellers.length)) {
    return checkMedicine(
      { aic: ai?.medicine.aic || typedAic, name: ai?.medicine.name, principle: ai?.medicine.principle, category: ai?.medicine.category },
      Boolean(ai),
    );
  }

  const ruleSignals = detectSignals(fullText);
  const aiSignals = { ...(ai?.signals ?? {}) };
  // A bare social link is never judged as a sale: we cannot open the post.
  if (ruleSignals.socialLinkOnly && !input.image) delete aiSignals.socialSale;
  const signals = mergeSignals(ruleSignals, aiSignals);
  const { sellers, social, shortUrls, sellerUrls } = extractDomains(fullText);

  // 2. Follow shortened links (bit.ly…) to the real destination.
  const resolved: { from: string; to: string }[] = [];
  for (const u of shortUrls.slice(0, 3)) {
    const to = await resolveShortLink(u);
    if (!to) continue;
    resolved.push({ from: normalizeDomain(u), to });
    const kind = classifyHost(to);
    if (kind === "seller" && !sellers.includes(to)) sellers.push(to);
    if (kind === "social") social.push(to);
  }
  if (resolved.length === shortUrls.length) signals.shortenedLink = false;
  if (resolved.some((r) => classifyHost(r.to) === "social")) {
    signals.socialLinkOnly = !signals.socialSale && sellers.length === 0;
  }

  // 3. Seller: first website that is not a social network.
  const domain = sellers[0];
  const entry = domain ? lookupDomain(domain) : undefined;

  let logo: LogoStatus | null = null;
  if (domain && entry?.simulato) logo = entry.logoDemo === "ok" ? "ok" : "missing";

  // 3b. A link to a product page: which medicine is it, and can it be sold online?
  let product: ProductCheck | null = null;
  let pageText = ""; // what the seller's own page says, read only for sites that are not in the register
  const productUrl = sellerUrls.find((u) => normalizeDomain(u) === domain);
  if (domain && productUrl && isProductUrl(productUrl)) {
    const demo = demoProduct(productUrl);
    if (demo) {
      product = { url: productUrl, name: demo.name, ...productRegime(demo) };
    } else if (!domain.endsWith(".demo")) {
      const html = await fetchPublicPage(productUrl);
      if (html) {
        const page = readProductPage(html);
        product = { url: productUrl, name: page.name, ...productRegime(page) };
        pageText = page.text;
        // the EU logo must be on every page that sells medicines (simulated demo sites keep their set value)
        if (!entry?.simulato) logo = logoInHtml(html);
      } else {
        // page blocked or offline: try the product name written in the URL
        product = { url: productUrl, name: null, ...regimeFromUrl(productUrl) };
      }
    } else {
      product = { url: productUrl, name: null, regime: null, via: null };
    }
  }
  if (domain && !logo && !domain.endsWith(".demo")) logo = await checkEuLogo(domain);

  // An unlisted seller: its own page counts as evidence too ("senza ricetta", "scrivici su WhatsApp",
  // "paga con ricarica"). Never for listed pharmacies, so their normal wording cannot raise false alarms.
  if (domain && !entry && !domain.endsWith(".demo")) {
    if (!pageText) {
      const home = await fetchPublicPage(`https://${domain}/`);
      if (home) pageText = readProductPage(home).text;
    }
    if (pageText) {
      const fromPage = detectSignals(pageText.slice(0, 8000));
      delete (fromPage as Partial<Signals>).socialLinkOnly; // a link on the page is not a sale by itself
      Object.assign(signals, mergeSignals(signals, fromPage));
    }
  }

  // 3. Checks shown to the user.
  const checks: Check[] = [
    {
      id: "registry",
      label: "Elenco ufficiale del Ministero della Salute",
      status: !domain ? "skip" : entry ? "pass" : "fail",
      detail: !domain
        ? "Non c'è un sito da verificare: chi vende non è identificabile."
        : entry
          ? `${domain} risulta autorizzato alla vendita online di farmaci senza ricetta.`
          : `${domain} non risulta nell'elenco delle farmacie autorizzate alla vendita online.`,
    },
    {
      id: "logo",
      label: "Logo comune europeo",
      status: !domain ? "skip" : logo === "ok" ? "pass" : logo === "missing" ? "warn" : "skip",
      detail: !domain
        ? "Senza un sito non c'è nessun logo da controllare."
        : logo === "ok"
          ? "Il sito mostra il logo che rimanda alla pagina del Ministero della Salute."
          : logo === "missing"
            ? "Non lo abbiamo trovato nella pagina iniziale. Controlla tu: cliccandolo deve aprirsi il sito del Ministero della Salute."
            : "Non è stato possibile aprire il sito per controllare il logo.",
    },
    ...(product
      ? [
          {
            id: "product" as const,
            label: "Il farmaco nella pagina (AIFA)",
            status: (product.regime === "ricetta"
              ? "fail"
              : product.regime === "senza-ricetta" || product.regime === "non-medicinale"
                ? "pass"
                : product.regime === "dipende"
                  ? "warn"
                  : "skip") as Check["status"],
            detail:
              product.regime === "ricetta"
                ? "Richiede la ricetta medica: in Italia non si può vendere online, nemmeno da una farmacia autorizzata."
                : product.regime === "senza-ricetta"
                  ? "Senza obbligo di ricetta: si può vendere online, solo da farmacie autorizzate."
                  : product.regime === "non-medicinale"
                    ? "Non risulta un medicinale nell'anagrafica AIFA (per esempio integratore, cosmetico o dispositivo medico)."
                    : product.regime === "dipende"
                      ? "Esiste in confezioni con e senza ricetta: controlla il codice Minsan/AIC nella pagina."
                      : "Non siamo riusciti a leggere la pagina del prodotto.",
          },
        ]
      : []),
    {
      id: "prescription",
      label: "Farmaci che richiedono la ricetta",
      status: signals.prescriptionOffered || signals.noPrescriptionClaim ? "fail" : "pass",
      detail:
        signals.prescriptionOffered || signals.noPrescriptionClaim
          ? "Viene offerto un farmaco che richiede la ricetta, o si dice che la ricetta non serve. Online in Italia è vietato."
          : "Non abbiamo trovato offerte di farmaci con obbligo di ricetta.",
    },
    {
      id: "channel",
      label: "Canale di vendita",
      status: signals.socialSale ? "fail" : signals.socialLinkOnly || signals.shortenedLink ? "warn" : "pass",
      detail: signals.socialSale
        ? "La vendita passa da social, chat o messaggi privati. Le farmacie autorizzate vendono solo dal proprio sito."
        : signals.socialLinkOnly
          ? "È un link a un social: non possiamo aprire il post. Mandaci uno screenshot o il testo dell'annuncio."
          : signals.shortenedLink
            ? "Il link è accorciato e non siamo riusciti a vedere dove porta."
            : resolved.length
              ? `Il link accorciato ${resolved[0].from} porta a ${resolved[0].to}.`
              : "Nessuna vendita tramite chat o social.",
    },
    {
      id: "promises",
      label: "Promesse e pagamenti",
      status: signals.miraclePromises || signals.oddPayment || signals.urgency ? "warn" : "pass",
      detail:
        [
          signals.miraclePromises && "promette risultati miracolosi o garantiti",
          signals.oddPayment && "chiede pagamenti insoliti (cripto, ricariche, gift card)",
          signals.urgency && "mette fretta o promette spedizioni anonime",
        ]
          .filter(Boolean)
          .join("; ")
          .replace(/^./, (c) => c.toUpperCase())
          .concat(signals.miraclePromises || signals.oddPayment || signals.urgency ? "." : "") ||
        "Nessuna promessa sospetta o pagamento insolito.",
    },
  ];

  // With a product page, its own row already says whether a prescription is needed.
  if (product && !signals.noPrescriptionClaim) checks.splice(checks.findIndex((c) => c.id === "prescription"), 1);

  // 4. Verdict: fixed rules, not the AI.
  const productNeedsRx = product?.regime === "ricetta";
  const hardFail =
    productNeedsRx || signals.prescriptionOffered || signals.noPrescriptionClaim || signals.socialSale || (domain && !entry);
  // The register is the authority (rule 6): a missing logo is shown as a warning but never changes the verdict.
  const softFlags = signals.miraclePromises || signals.oddPayment || signals.urgency || signals.shortenedLink;

  const needsScreenshot = signals.socialLinkOnly && !hardFail && !domain;

  let verdict: Verdict;
  if (hardFail) verdict = "red";
  else if (entry && !softFlags && product?.regime !== "dipende") verdict = "green";
  else verdict = "yellow";

  const nothingToRead = !rawText.trim() && Boolean(input.image) && !ai;

  const copy = {
    red: {
      title: "Non comprare qui",
      summary: domain && !entry
        ? "Questo venditore non risulta tra quelli autorizzati dal Ministero della Salute. Un farmaco comprato fuori dai canali autorizzati può essere falso o pericoloso."
        : "Questa offerta non rispetta le regole italiane sulla vendita di farmaci online. Un farmaco comprato così può essere falso o pericoloso.",
      nextSteps: [
        "Non pagare e non condividere i tuoi dati.",
        "Chiedi al tuo farmacista o al tuo medico: è gratis.",
        "Puoi segnalarlo ad AIFA o ai Carabinieri NAS.",
      ],
    },
    yellow: {
      title: nothingToRead
        ? "Non riusciamo a leggere l'immagine"
        : needsScreenshot
          ? "Mandaci lo screenshot"
          : "Non possiamo confermarlo",
      summary: nothingToRead
        ? "Per leggere gli screenshot serve il modulo di lettura. Incolla il link o il testo del messaggio."
        : needsScreenshot
          ? "I post dei social non si possono aprire senza accesso. Fai uno screenshot dell'annuncio, oppure copia il testo, e incollalo qui."
          : entry
          ? "Il sito risulta nell'elenco ufficiale, ma il messaggio contiene segnali da controllare meglio."
          : "Non abbiamo abbastanza informazioni per dire se il venditore è autorizzato.",
      nextSteps: [
        "Cerca il logo comune europeo sul sito e cliccalo: deve portare al sito del Ministero della Salute.",
        "Online si possono comprare solo farmaci senza ricetta.",
        "Nel dubbio, chiedi al tuo farmacista.",
      ],
    },
    green: {
      title: "Risulta autorizzata",
      summary:
        "Questo sito è nell'elenco delle farmacie autorizzate dal Ministero della Salute alla vendita online di farmaci senza ricetta.",
      nextSteps: [
        "Online si possono comprare solo farmaci senza ricetta.",
        "Per dubbi su un farmaco, chiedi al tuo farmacista o al tuo medico.",
      ],
    },
  }[verdict];

  if (product && entry) {
    if (productNeedsRx) {
      copy.title = "Questo farmaco non si può comprare online";
      copy.summary =
        "Il sito è autorizzato, ma il farmaco in pagina richiede la ricetta: in Italia i farmaci con ricetta non si possono vendere online, nemmeno dalle farmacie autorizzate.";
      copy.nextSteps = ["Parlane con il tuo medico.", "Con la ricetta, lo trovi in farmacia.", "Chiedi al farmacista per ogni dubbio."];
    } else if (verdict === "green" && product.regime === "senza-ricetta") {
      copy.title = "Sito autorizzato, farmaco vendibile online";
      copy.summary =
        "Il sito è nell'elenco del Ministero della Salute e il farmaco in pagina è senza obbligo di ricetta, quindi può essere venduto online.";
    } else if (product.regime === "dipende") {
      copy.title = "Sito autorizzato: controlla la confezione";
      copy.summary =
        "Il sito è nell'elenco del Ministero della Salute, ma questo farmaco esiste sia con sia senza ricetta. Controlla il codice Minsan/AIC nella pagina o chiedi al farmacista.";
    }
  } else if (product && productNeedsRx) {
    copy.title = "Non comprare qui";
    copy.summary =
      "Il sito non risulta tra quelli autorizzati dal Ministero della Salute e il farmaco in pagina richiede la ricetta: in Italia non si può vendere online.";
  }

  return {
    kind: "venditore",
    product: product ? { url: product.url, regime: product.regime } : undefined,
    shareText: buildShareText({ domain, listed: Boolean(entry), product, signals }),
    verdict,
    title: copy.title,
    summary: copy.summary,
    checks,
    seller: domain
      ? {
          domain,
          listed: Boolean(entry),
          entry: entry && { nome: entry.nome, comune: entry.comune, provincia: entry.provincia, fonte: entry.fonte, simulato: entry.simulato },
        }
      : null,
    nextSteps: copy.nextSteps,
    readText: input.image && ai?.text ? ai.text.slice(0, 600) : undefined,
    aiUsed: Boolean(ai),
    notice: !aiAvailable() ? "Modalità senza AI: analisi basata solo su regole." : undefined,
  };
}

/**
 * A neutral message people can forward (WhatsApp, chat, email). It states what the official
 * lists say, with sources and date, and never calls a site a scam (hackathon rule 6).
 */
function buildShareText(r: {
  domain?: string;
  listed: boolean;
  product: ProductCheck | null;
  signals: { socialSale: boolean; noPrescriptionClaim: boolean; prescriptionOffered: boolean };
}): string | undefined {
  if (!r.domain && !r.product && !r.signals.socialSale && !r.signals.noPrescriptionClaim) return undefined;
  const date = new Date().toLocaleDateString("it-IT", { timeZone: "Europe/Rome" });
  const lines = [`Ho controllato questa offerta con Clic Giusto (fonti ufficiali: Ministero della Salute e AIFA, ${date}).`, ""];
  if (r.domain) {
    lines.push(
      r.listed
        ? `✅ Il sito ${r.domain} risulta nell'elenco ufficiale delle farmacie autorizzate alla vendita online.`
        : `⚠️ Il sito ${r.domain} non risulta nell'elenco ufficiale delle farmacie autorizzate alla vendita online.`,
    );
  }
  const reg = r.product?.regime;
  if (reg === "ricetta") lines.push("⚠️ Il farmaco di questa pagina richiede la ricetta medica: in Italia non si può vendere online.");
  if (reg === "senza-ricetta") lines.push("✅ Il farmaco di questa pagina è senza obbligo di ricetta: si può vendere online, ma solo da farmacie autorizzate.");
  if (reg === "dipende") lines.push("ℹ️ Questo farmaco esiste in confezioni con e senza ricetta: va controllato il codice sulla confezione.");
  if (reg === "non-medicinale") lines.push("ℹ️ Il prodotto non risulta un medicinale nell'anagrafica AIFA.");
  if (!r.product && (r.signals.prescriptionOffered || r.signals.noPrescriptionClaim))
    lines.push("⚠️ L'offerta riguarda un farmaco con ricetta o dice che la ricetta non serve: online in Italia non è consentito.");
  if (r.signals.socialSale) lines.push("⚠️ La vendita passa da chat o social: le farmacie autorizzate vendono solo dal proprio sito.");
  lines.push("");
  if (r.product) lines.push(`Prodotto: ${r.product.url}`);
  if (r.domain) lines.push(`Sito: https://${r.domain}`);
  lines.push("Nel dubbio, chiedi al farmacista.");
  if (process.env.SITE_URL) lines.push(`Verifica anche tu: ${process.env.SITE_URL}`);
  return lines.join("\n");
}

export interface MedicineQuery {
  aic?: string | null;
  name?: string | null;
  principle?: string | null;
  category?: string | null;
}

/** Second step of the photo flow: the person confirmed (or corrected) the name we read. */
export function checkMedicine(q: MedicineQuery, aiUsed = false): CheckResult {
  const found = lookupMedicine(q);
  if (!found && (q.category === "dispositivo_medico" || q.category === "integratore" || q.category === "cosmetico")) {
    const what = q.category === "dispositivo_medico" ? "un dispositivo medico" : q.category === "integratore" ? "un integratore" : "un cosmetico";
    return {
      kind: "farmaco",
      seller: null,
      aiUsed,
      verdict: "green",
      title: "Non è un medicinale",
      summary: `Sulla confezione risulta ${what}, non un farmaco: non è nell'anagrafica AIFA e non richiede la ricetta. Anche così, online va comprato solo da venditori affidabili.`,
      checks: [
        { id: "medicine", label: "Tipo di prodotto", status: "pass", detail: `Indicato sulla confezione come ${what}.` },
      ],
      nextSteps: ["Prima di comprare online, incolla qui il link del sito per verificarlo.", "Per dubbi sull'uso, chiedi al farmacista o al medico."],
    };
  }
  return medicineResult(found, aiUsed, !q.name?.trim());
}

function medicineResult(found: ReturnType<typeof lookupMedicine>, aiUsed: boolean, aicOnly = true): CheckResult {
  const via =
    (found?.via === "aic" ? "dal codice AIC" : found?.via === "nome" ? "dal nome" : "dal principio attivo") +
    (found?.demo ? "; farmaco inventato per la demo" : "");
  const base = { kind: "farmaco" as const, seller: null, aiUsed };
  // The medicine's name is never repeated back (hackathon rule 2).
  if (!found && !aicOnly) {
    return {
      ...base,
      verdict: "yellow",
      title: "Non è tra i medicinali autorizzati",
      summary:
        "Questo nome non compare nell'anagrafica AIFA dei medicinali. Può essere un dispositivo medico, un integratore o un cosmetico: lo trovi scritto sulla scatola. Se invece è un farmaco, controlla il nome o scrivi il codice A.I.C.",
      checks: [{ id: "medicine", label: "Anagrafica AIFA dei medicinali", status: "skip", detail: "Nessun medicinale autorizzato in Italia con questo nome." }],
      nextSteps: [
        "Se sulla scatola c'è il codice A.I.C. (9 cifre), scrivilo qui per la risposta esatta.",
        "Nel dubbio, chiedi al farmacista.",
      ],
    };
  }
  if (!found) {
    return {
      ...base,
      verdict: "yellow",
      title: "Non riusciamo a riconoscere il farmaco",
      summary: "Cerca sulla scatola il codice A.I.C. (9 cifre, vicino al codice a barre) e scrivilo qui, oppure chiedi al farmacista.",
      checks: [{ id: "medicine", label: "Regime di fornitura (AIFA)", status: "skip", detail: "Il farmaco non è stato trovato nell'anagrafica AIFA." }],
      nextSteps: ["Scrivi qui \"AIC\" seguito dalle 9 cifre stampate sulla scatola.", "Nel dubbio, chiedi al farmacista."],
    };
  }
  if (found.regime === "ricetta") {
    return {
      ...base,
      verdict: "red",
      title: "Serve la ricetta del medico",
      summary: "Secondo l'anagrafica AIFA questo farmaco si ha solo con la ricetta. In Italia non si può vendere online: chi te lo offre senza ricetta non è un canale autorizzato.",
      checks: [{ id: "medicine", label: "Regime di fornitura (AIFA)", status: "fail", detail: `Medicinale soggetto a prescrizione medica (riconosciuto ${via}).` }],
      nextSteps: ["Parlane con il tuo medico.", "Con la ricetta, lo trovi in farmacia.", "Non comprarlo da siti, social o chat."],
    };
  }
  if (found.regime === "senza-ricetta") {
    return {
      ...base,
      verdict: "green",
      title: "Non serve la ricetta",
      summary: "Secondo l'anagrafica AIFA questo farmaco è senza obbligo di ricetta. Si può comprare anche online, ma solo da farmacie e parafarmacie autorizzate.",
      checks: [{ id: "medicine", label: "Regime di fornitura (AIFA)", status: "pass", detail: `Medicinale senza obbligo di prescrizione (riconosciuto ${via}).` }],
      nextSteps: ["Prima di comprare online, incolla qui il link del sito per verificarlo.", "Per dubbi su uso e dosi, chiedi al farmacista."],
    };
  }
  return {
    ...base,
    verdict: "yellow",
    title: "Dipende dalla confezione",
    summary: "Lo stesso farmaco esiste in confezioni con e senza ricetta. Cerca il codice A.I.C. sulla scatola (9 cifre) e scrivilo qui per la risposta esatta.",
    checks: [{ id: "medicine", label: "Regime di fornitura (AIFA)", status: "warn", detail: `Alcune confezioni richiedono la ricetta, altre no (riconosciuto ${via}).` }],
    nextSteps: ["Scrivi qui \"AIC\" seguito dalle 9 cifre stampate sulla scatola.", "Oppure chiedi al farmacista."],
  };
}

export { AIFA_URL };
