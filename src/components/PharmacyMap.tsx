"use client";

import "leaflet/dist/leaflet.css";
import { useEffect } from "react";
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from "react-leaflet";
import type { PharmacyPoint } from "@/lib/engine/pharmacies";

const ITALY: [number, number] = [42.3, 12.6];

function FlyTo({ center, zoom }: { center: [number, number] | null; zoom: number }) {
  const map = useMap();
  useEffect(() => {
    if (center) map.flyTo(center, zoom, { duration: 1.1 });
  }, [center, zoom, map]);
  return null;
}

export default function PharmacyMap({
  points,
  me,
  focus,
}: {
  points: PharmacyPoint[];
  me: [number, number] | null;
  focus: [number, number] | null;
}) {
  return (
    <MapContainer
      center={ITALY}
      zoom={6}
      minZoom={5}
      scrollWheelZoom={false}
      className="size-full"
      attributionControl
    >
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        maxZoom={19}
        className="map-tiles"
      />
      {points.map((p) => (
        <CircleMarker
          key={p.dominio}
          center={[p.lat, p.lon]}
          radius={p.posizione === "esatta" ? 5 : 4}
          pathOptions={{
            color: "#ffffff",
            weight: 1.5,
            fillColor: p.posizione === "esatta" ? "#0f9d58" : "#7a8396",
            fillOpacity: 0.95,
          }}
        >
          <Popup>
            <div className="font-sans">
              <p className="m-0 text-[0.9rem] font-semibold text-ink">{p.nome}</p>
              <p className="m-0 mt-0.5 text-[0.8rem] text-ink-soft">
                {p.indirizzo ? `${p.indirizzo}, ` : ""}
                {p.comune}
                {p.posizione === "approssimata" ? " (posizione indicativa)" : ""}
              </p>
              <a href={`https://${p.dominio}`} target="_blank" rel="noreferrer" className="mt-1.5 inline-block text-[0.82rem] font-semibold">
                {p.dominio} ↗
              </a>
            </div>
          </Popup>
        </CircleMarker>
      ))}
      {me && (
        <CircleMarker
          center={me}
          radius={9}
          pathOptions={{ color: "#ffffff", weight: 3, fillColor: "#1f56f5", fillOpacity: 1 }}
        >
          <Popup>Sei qui</Popup>
        </CircleMarker>
      )}
      <FlyTo center={focus} zoom={me && focus === me ? 13 : 15} />
    </MapContainer>
  );
}
