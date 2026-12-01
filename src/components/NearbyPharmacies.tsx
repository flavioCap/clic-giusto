"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import type { PharmacyPoint } from "@/lib/engine/pharmacies";
import { IconArrow, IconPharmacy } from "./icons";

const PharmacyMap = dynamic(() => import("./PharmacyMap"), {
  ssr: false,
  loading: () => <div className="size-full animate-pulse bg-paper" />,
});

type Near = PharmacyPoint & { km: number };

const it = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

function km(d: number) {
  return d < 1 ? `${Math.round(d * 1000)} m` : `${d.toFixed(d < 10 ? 1 : 0).replace(".", ",")} km`;
}

export function NearbyPharmacies() {
  const [points, setPoints] = useState<PharmacyPoint[]>([]);
  const [me, setMe] = useState<[number, number] | null>(null);
  const [focus, setFocus] = useState<[number, number] | null>(null);
  const [near, setNear] = useState<Near[]>([]);
  const [query, setQuery] = useState("");
  const [place, setPlace] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/farmacie")
      .then((r) => r.json())
      .then((j) => setPoints(j.farmacie ?? []))
      .catch(() => setError("Non riusciamo a caricare l'elenco delle farmacie."));
  }, []);

  const exact = useMemo(() => points.filter((p) => p.posizione === "esatta").length, [points]);

  async function locate(lat: number, lon: number, label: string) {
    const pos: [number, number] = [lat, lon];
    setMe(pos);
    setFocus(pos);
    setPlace(label);
    const r = await fetch(`/api/farmacie?lat=${lat}&lon=${lon}&n=5`);
    const j = await r.json();
    setNear(j.farmacie ?? []);
  }

  async function search(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    setBusy(true);
    setError("");
    try {
      const r = await fetch(`/api/geocode?q=${encodeURIComponent(query)}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      await locate(j.lat, j.lon, j.label);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "Indirizzo non trovato");
    } finally {
      setBusy(false);
    }
  }

  function useMyPosition() {
    locateMe();
  }

  function locateMe() {
    if (!navigator.geolocation) return setError("Il tuo browser non condivide la posizione: scrivi un indirizzo.");
    setBusy(true);
    setError("");
    navigator.geolocation.getCurrentPosition(
      (p) => locate(p.coords.latitude, p.coords.longitude, "te").finally(() => setBusy(false)),
      () => {
        setBusy(false);
        setError("Posizione non disponibile: scrivi un indirizzo, un CAP o una città.");
      },
      { enableHighAccuracy: false, timeout: 8000 },
    );
  }

  // A result card's "Farmacie autorizzate vicino a te" button asks the map to locate the person.
  useEffect(() => {
    const onLocate = () => {
      document.getElementById("mappa")?.scrollIntoView({ behavior: "smooth", block: "start" });
      locateMe();
    };
    window.addEventListener("clicgiusto:locate", onLocate);
    return () => window.removeEventListener("clicgiusto:locate", onLocate);
  });

  return (
    <section id="mappa" className="mx-auto max-w-6xl scroll-mt-24 px-5 pt-24">
      <div className="mx-auto max-w-2xl text-center">
        <h2 className="text-[2.1rem] leading-[1.05] font-medium tracking-[-0.03em] sm:text-[2.8rem]">
          Farmacie autorizzate <span className="text-ink-mute">vicino a te.</span>
        </h2>
        <p className="mx-auto mt-4 max-w-lg text-[1.05rem] leading-relaxed text-ink-soft">
          {points.length ? it(points.length) : "1.468"} siti autorizzati dal Ministero della Salute alla vendita online
          di farmaci senza ricetta. Sono anche farmacie dove chiedere consiglio di persona.
        </p>
      </div>

      <form onSubmit={search} className="card-shadow mx-auto mt-8 flex max-w-2xl flex-col gap-2 rounded-[24px] bg-card p-2 sm:flex-row">
        <label htmlFor="where" className="sr-only">
          Indirizzo, CAP o città
        </label>
        <input
          id="where"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Indirizzo, CAP o città"
          className="min-h-12 flex-1 rounded-[18px] bg-transparent px-4 text-[1rem] outline-none placeholder:text-ink-mute"
        />
        <div className="flex gap-2">
          <button
            type="submit"
            disabled={busy}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-ink px-5 text-[0.95rem] font-semibold text-white disabled:opacity-50 sm:flex-none"
          >
            Cerca <IconArrow width={16} height={16} />
          </button>
          <button
            type="button"
            onClick={useMyPosition}
            disabled={busy}
            className="inline-flex min-h-12 flex-1 items-center justify-center rounded-full px-4 text-[0.95rem] font-semibold text-accent ring-1 ring-line transition hover:bg-accent/8 disabled:opacity-50 sm:flex-none"
          >
            Usa la mia posizione
          </button>
        </div>
      </form>
      {error && (
        <p role="alert" className="mt-3 text-center text-[0.95rem] font-medium text-stop">
          {error}
        </p>
      )}

      <div className="mt-8 grid gap-4 lg:grid-cols-[1fr_22rem]">
        <div className="card-shadow relative isolate z-0 h-[420px] overflow-hidden rounded-[28px] bg-card sm:h-[500px]">
          <PharmacyMap points={points} me={me} focus={focus} />
          <div className="glass pointer-events-none absolute bottom-3 left-3 z-[500] flex items-center gap-3 rounded-full px-3 py-1.5 text-[0.75rem] font-medium text-ink-soft">
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-go ring-2 ring-white" /> posizione esatta ({it(exact)})
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-ink-mute ring-2 ring-white" /> indicativa
            </span>
          </div>
        </div>

        <aside aria-live="polite" className="glass flex flex-col rounded-[28px] p-5">
          {near.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 py-10 text-center">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-ink text-white">
                <IconPharmacy width={24} height={24} />
              </span>
              <p className="max-w-[16rem] text-[0.95rem] text-ink-soft">
                Cerca un indirizzo o usa la tua posizione per vedere le 5 farmacie autorizzate più vicine.
              </p>
            </div>
          ) : (
            <>
              <p className="text-[0.8rem] font-semibold tracking-[0.08em] text-ink-mute uppercase">Più vicine a {place}</p>
              <ol className="mt-3 flex flex-col gap-2">
                {near.map((p) => (
                  <li key={p.dominio}>
                    <button
                      type="button"
                      onClick={() => setFocus([p.lat, p.lon])}
                      className="w-full rounded-2xl bg-white/80 p-3.5 text-left ring-1 ring-line transition hover:bg-white"
                    >
                      <span className="flex items-start justify-between gap-3">
                        <span className="text-[0.92rem] leading-snug font-semibold">{p.nome}</span>
                        <span className="shrink-0 rounded-full bg-go/12 px-2 py-0.5 text-[0.75rem] font-semibold text-go">{km(p.km)}</span>
                      </span>
                      <span className="mt-1 block text-[0.82rem] text-ink-soft">
                        {p.indirizzo ? `${p.indirizzo}, ` : ""}
                        {p.comune}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </>
          )}
          <p className="mt-4 text-[0.6rem] leading-relaxed text-ink-mute">
            Fonte: Ministero della Salute, elenco dei soggetti autorizzati al commercio online di medicinali (1/12/2026); coordinate dagli
            open data del Ministero. La ricerca dell&apos;indirizzo usa OpenStreetMap; la tua posizione non viene salvata.
          </p>
        </aside>
      </div>
    </section>
  );
}
