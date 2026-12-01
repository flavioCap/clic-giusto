/**
 * GET /api/geocode?q=via Roma 1, Milano → { lat, lon, label }
 * Uses OpenStreetMap Nominatim (one request per search, Italy only). Nothing is stored.
 */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q")?.trim().slice(0, 200);
  if (!q) return Response.json({ error: "Scrivi un indirizzo, un CAP o una città" }, { status: 400 });
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", q);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("countrycodes", "it");
  url.searchParams.set("limit", "1");
  url.searchParams.set("accept-language", "it");
  try {
    const res = await fetch(url, {
      headers: { "user-agent": "ClicGiusto/0.1 (prototipo hackathon non commerciale)" },
      signal: AbortSignal.timeout(6000),
    });
    const [hit] = (await res.json()) as { lat: string; lon: string; display_name: string }[];
    if (!hit) return Response.json({ error: "Indirizzo non trovato" }, { status: 404 });
    return Response.json({ lat: Number(hit.lat), lon: Number(hit.lon), label: hit.display_name.split(",").slice(0, 3).join(",") });
  } catch {
    return Response.json({ error: "Ricerca dell'indirizzo non disponibile, usa la tua posizione" }, { status: 502 });
  }
}
