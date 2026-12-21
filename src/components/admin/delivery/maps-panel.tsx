"use client";

import dynamic from "next/dynamic";

/**
 * El mapa (MapLibre + OpenFreeMap + Terra Draw) solo se carga en el
 * navegador: necesita WebGL y la ventana. Es libre y no usa claves.
 */
export const ZoneMapEditor = dynamic(() => import("./zone-map-editor").then((m) => m.ZoneMapEditor), {
  ssr: false,
  loading: () => <div className="flex h-[420px] items-center justify-center rounded-card bg-bg text-sm text-fg-muted ring-1 ring-line">Cargando el mapa…</div>,
});
