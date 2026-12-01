/**
 * Instant badge, computed locally: the list of authorised domains ships with the extension,
 * so the pages you visit are never sent anywhere.
 *   ✓ green  = in the Ministry of Health register
 *   ! red    = looks like a pharmacy/medicine shop but is not in the register
 */
let authorised = null;
async function register() {
  if (!authorised) authorised = new Set(await (await fetch(chrome.runtime.getURL("domains.json"))).json());
  return authorised;
}

const PHARMA_LIKE = /(farma|pharma|medic|pillol|ricett|drug|apotek|apothek|viagra|cialis|dimagr|slim)/i;

function domainOf(url) {
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) return null;
    return u.hostname.toLowerCase().replace(/^www\d?\./, "");
  } catch {
    return null;
  }
}

async function listed(domain) {
  const set = await register();
  if (set.has(domain)) return true;
  const parts = domain.split(".");
  for (let i = 1; i < parts.length - 1; i++) if (set.has(parts.slice(i).join("."))) return true;
  return false;
}

async function updateBadge(tabId, url) {
  const d = domainOf(url);
  if (!d) return chrome.action.setBadgeText({ tabId, text: "" });
  if (await listed(d)) {
    await chrome.action.setBadgeBackgroundColor({ tabId, color: "#0f9d58" });
    await chrome.action.setBadgeText({ tabId, text: "✓" });
    await chrome.action.setTitle({ tabId, title: `${d}: risulta nell'elenco del Ministero della Salute` });
  } else if (PHARMA_LIKE.test(d)) {
    await chrome.action.setBadgeBackgroundColor({ tabId, color: "#e0352b" });
    await chrome.action.setBadgeText({ tabId, text: "!" });
    await chrome.action.setTitle({ tabId, title: `${d}: non risulta nell'elenco delle farmacie autorizzate` });
  } else {
    await chrome.action.setBadgeText({ tabId, text: "" });
    await chrome.action.setTitle({ tabId, title: "Verifica con Clic Giusto" });
  }
}

chrome.tabs.onUpdated.addListener((tabId, info, tab) => {
  if (info.status === "complete" || info.url) updateBadge(tabId, tab.url ?? "");
});
chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  const tab = await chrome.tabs.get(tabId);
  updateBadge(tabId, tab.url ?? "");
});

// Right-click: check a link, a selected text, or what is on screen (e.g. a social post)
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: "link", title: "Verifica questo link con Clic Giusto", contexts: ["link"] });
  chrome.contextMenus.create({ id: "text", title: "Verifica il testo selezionato", contexts: ["selection"] });
  chrome.contextMenus.create({ id: "shot", title: "Verifica quello che vedo (screenshot)", contexts: ["page", "image"] });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  let job;
  if (info.menuItemId === "link") job = { text: info.linkUrl };
  else if (info.menuItemId === "text") job = { text: info.selectionText };
  else {
    const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: "jpeg", quality: 80 });
    const u = tab?.url && /^https?:/.test(tab.url) ? new URL(tab.url) : null;
    job = { image: dataUrl.split(",")[1], page: u ? u.origin + u.pathname : "" };
  }
  await chrome.storage.session.set({ job });
  chrome.windows.create({ url: chrome.runtime.getURL("popup.html?job=1"), type: "popup", width: 420, height: 640 });
});

