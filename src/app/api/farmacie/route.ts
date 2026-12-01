import { nearestPharmacies, PHARMACIES } from "@/lib/engine/pharmacies";

/**
 * GET /api/farmacie              → every authorised online seller with coordinates (for the map)
 * GET /api/farmacie?lat=..&lon=.. → the 5 nearest ones
 */
export function GET(req: Request) {
  const url = new URL(req.url);
  const lat = Number(url.searchParams.get("lat"));
  const lon = Number(url.searchParams.get("lon"));
  if (url.searchParams.has("lat") && url.searchParams.has("lon")) {
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      return Response.json({ error: "Coordinate non valide" }, { status: 400 });
    }
    const n = Math.min(10, Math.max(1, Number(url.searchParams.get("n")) || 5));
    return Response.json({ farmacie: nearestPharmacies(lat, lon, n) });
  }
  return Response.json(
    { farmacie: PHARMACIES, fonte: "Ministero della Salute – elenco dei soggetti autorizzati al commercio online di medicinali; coordinate dagli open data del Ministero" },
    { headers: { "cache-control": "public, max-age=3600" } },
  );
}
