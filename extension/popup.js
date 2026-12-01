import { API } from "./config.js";

const $ = (id) => document.getElementById(id);
const out = $("out");
const ICON = { pass: "✅", fail: "❌", warn: "⚠️", skip: "➖" };
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function loading(msg = "Verifico con le fonti ufficiali…") {
  out.innerHTML = `<div class="card loading"><span class="spin"></span>${esc(msg)}</div>`;
}

function render(r, med) {
  const lamp = (c) => `<i class="${c}${r.verdict === c ? " on" : ""}"></i>`;
  const checks = (r.checks ?? [])
    .filter((c) => c.status !== "skip")
    .map((c) => `<li><span class="ic">${ICON[c.status]}</span><span>${esc(c.detail)}</span></li>`)
    .join("");
  const steps = (r.nextSteps ?? []).map((s) => `<li>${esc(s)}</li>`).join("");
  const share = r.shareText
    ? `<div class="actions">
         <a target="_blank" href="https://wa.me/?text=${encodeURIComponent(r.shareText)}">Condividi</a>
         <button type="button" id="copy">Copia</button>
       </div>`
    : "";
  out.innerHTML = `
    <article class="card">
      <div class="head">
        <div class="light" aria-hidden="true">${lamp("red")}${lamp("yellow")}${lamp("green")}</div>
        <div><h2>${esc(r.title)}</h2><p class="sum">${esc(r.summary)}</p></div>
      </div>
      ${med ? `<p class="med"><span class="dot ${med.verdict}"></span>${esc(med.title)}</p>` : ""}
      ${checks || steps ? `<details><summary>Dettagli</summary><ul class="checks">${checks}</ul><ul class="steps">${steps}</ul>
        <div class="actions"><a target="_blank" href="${API}/#mappa">Farmacie autorizzate vicino a te</a></div></details>` : ""}
      ${share}
    </article>`;
  $("copy")?.addEventListener("click", async (e) => {
    await navigator.clipboard.writeText(r.shareText);
    e.target.textContent = "Copiato ✓";
  });
}

async function post(path, payload) {
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error);
  return json;
}

const fail = (e) => {
  out.innerHTML = `<p class="err">${esc(e.message || "Servizio non raggiungibile, riprova tra poco.")}</p>`;
};

/** Screenshot, step 1: read it. If a medicine name is there, ask "is this right?" before checking. */
let pageUrl = ""; // the page you are on (no query string): sent with screenshots, the address bar is not in them

async function shot(image, page = pageUrl) {
  const withPage = (p) => (page ? { ...p, text: page } : p);
  loading("Leggo lo screenshot…");
  let read = null;
  try {
    read = (await post("/api/read", { image })).read;
  } catch {
    /* fall back to the full check */
  }
  if (!read?.name?.trim()) return check(withPage({ image }));
  out.innerHTML = `
    <form class="card confirm" id="confirm">
      <p class="label">Ho letto</p>
      <input id="med" value="${esc(read.name)}" aria-label="Nome del farmaco" />
      <p class="hint">È il nome giusto? Correggilo se serve.</p>
      <div class="actions">
        <button type="submit" class="primary">Sì, verifica</button>
        <button type="button" id="skip">Verifica senza nome</button>
      </div>
    </form>`;
  $("med").focus();
  $("skip").addEventListener("click", () => check(withPage({ image })));
  $("confirm").addEventListener("submit", (e) => {
    e.preventDefault();
    confirmed(withPage({ image }), { ...read, name: $("med").value.trim() });
  });
}

/** Screenshot, step 2: a box → AIFA only; an ad or a page → seller check + AIFA for the confirmed name. */
async function confirmed(shotPayload, med) {
  const medicine = { name: med.name, aic: med.aic ?? "", principle: med.principle ?? "", category: med.category ?? "" };
  loading();
  try {
    if (med.kind === "confezione_farmaco" || !med.name) return render(await post("/api/check", med.name || med.aic ? { medicine } : shotPayload));
    const [main, regime] = await Promise.all([post("/api/check", shotPayload), post("/api/check", { medicine }).catch(() => null)]);
    render(main, regime);
  } catch (e) {
    fail(e);
  }
}

async function check(payload) {
  loading(payload.image ? "Leggo lo screenshot…" : undefined);
  try {
    render(await post("/api/check", payload));
  } catch (e) {
    fail(e);
  }
}

$("form").addEventListener("submit", (e) => {
  e.preventDefault();
  const text = $("q").value.trim();
  if (text) check({ text });
});

let activeTab = null;
$("shot").addEventListener("click", async () => {
  const dataUrl = await chrome.tabs.captureVisibleTab(activeTab?.windowId, { format: "jpeg", quality: 80 });
  shot({ data: dataUrl.split(",")[1], mediaType: "image/jpeg" });
});

// Opened from the right-click menu: run that job. Otherwise check the page you are on.
(async () => {
  if (new URLSearchParams(location.search).has("job")) {
    const { job } = await chrome.storage.session.get("job");
    await chrome.storage.session.remove("job");
    $("shot").hidden = true;
    if (job?.image) return shot({ data: job.image, mediaType: "image/jpeg" }, job.page ?? "");
    if (job?.text) {
      $("q").value = job.text;
      return check({ text: job.text });
    }
    return;
  }
  [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = activeTab?.url ?? "";
  if (/^https?:\/\//.test(url)) {
    const domain = new URL(url).hostname.toLowerCase().replace(/^www\d?\./, "");
    $("page-domain").textContent = domain;
    const list = new Set(await (await fetch(chrome.runtime.getURL("domains.json"))).json());
    const parts = domain.split(".");
    const isListed = parts.some((_, i) => i < parts.length - 1 && list.has(parts.slice(i).join(".")));
    const pharmaLike = /(farma|pharma|medic|pillol|ricett|drug|apotek|apothek|viagra|cialis|dimagr|slim)/i.test(domain);
    const clean = new URL(url);
    pageUrl = clean.origin + clean.pathname; // never send query strings or fragments
    if (isListed || pharmaLike) return check({ text: pageUrl });
    // an ordinary site: do not label it, just offer the check
    out.innerHTML = `<p class="quiet">Non sembra una farmacia online. <button type="button" id="anyway">Verifica comunque</button></p>`;
    $("anyway").addEventListener("click", () => check({ text: pageUrl }));
  } else {
    out.innerHTML = `<p class="quiet">Apri il sito di una farmacia, o scrivi qui sotto cosa vuoi controllare.</p>`;
  }
})();
