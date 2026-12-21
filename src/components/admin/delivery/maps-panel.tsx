"use client";

import dynamic from "next/dynamic";
import type { BrowserKeyStatus } from "@/integrations/maps/browser-key";

/**
 * Google Maps + Terra Draw solo se cargan en el navegador y solo si hay una
 * clave de navegador válida: sin clave no se descarga nada ni se llama a Google.
 */
export const GoogleZoneEditor = dynamic(() => import("./google-zone-editor").then((m) => m.GoogleZoneEditor), {
  ssr: false,
  loading: () => <div className="flex h-[420px] items-center justify-center rounded-card bg-bg text-sm text-fg-muted ring-1 ring-line">Cargando el editor…</div>,
});

const TEXT: Record<Exclude<BrowserKeyStatus["state"], "ready">, string> = {
  missing:
    "El mapa interactivo necesita una clave de navegador de Google Maps (NEXT_PUBLIC_MAPS_BROWSER_KEY), restringida por dominio y solo a Maps JavaScript API. Mientras tanto, la cobertura se administra con el GeoJSON y el esquema.",
  same_as_server:
    "La clave del navegador es la misma que MAPS_SERVER_KEY. No se carga el mapa para no exponer la clave del servidor: crea una clave distinta para el navegador.",
  malformed: "NEXT_PUBLIC_MAPS_BROWSER_KEY no tiene el formato de una clave de Google (AIza…). Revisa el valor en Vercel o en .env.local.",
};

export function MapsUnavailable({ status }: { status: BrowserKeyStatus }) {
  if (status.state === "ready") return null;
  return (
    <p role="status" className="rounded-card bg-bg p-3 text-sm text-fg-muted ring-1 ring-line">
      <span className="font-semibold text-gold">Mapa no disponible. </span>
      {TEXT[status.state]}
    </p>
  );
}
