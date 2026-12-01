import italia from "@/data/registro-italia.json";

export interface PharmacyPoint {
  dominio: string;
  nome: string;
  comune: string;
  provincia: string;
  indirizzo: string | null;
  tipologia: string;
  lat: number;
  lon: number;
  /** "esatta" = from the Ministry pharmacy dataset; "approssimata" = centre of the town */
  posizione: "esatta" | "approssimata";
}

type Raw = Partial<PharmacyPoint> & { dominio: string; nome: string; comune: string; provincia: string };

export const PHARMACIES: PharmacyPoint[] = (italia as Raw[])
  .filter((p) => typeof p.lat === "number" && typeof p.lon === "number")
  .map((p) => ({
    dominio: p.dominio,
    nome: p.nome,
    comune: p.comune,
    provincia: p.provincia,
    indirizzo: p.indirizzo ?? null,
    tipologia: p.tipologia ?? "farmacia",
    lat: p.lat!,
    lon: p.lon!,
    posizione: p.posizione === "approssimata" ? "approssimata" : "esatta",
  }));

/** Great-circle distance in kilometres. */
export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

/** Authorised online sellers nearest to a point. Not tied to any product (hackathon rule 5). */
export function nearestPharmacies(lat: number, lon: number, n = 5): (PharmacyPoint & { km: number })[] {
  // Only exact positions: an "approssimata" point sits at the town centre, so its distance would be made up.
  return PHARMACIES.filter((p) => p.posizione === "esatta")
    .map((p) => ({ ...p, km: distanceKm(lat, lon, p.lat, p.lon) }))
    .sort((a, b) => a.km - b.km)
    .slice(0, n);
}
