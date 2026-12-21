/**
 * Conversión entre el área de una zona (GeoJSON Polygon/MultiPolygon, como
 * se guarda en delivery_zones.area) y los polígonos sueltos que edita
 * Terra Draw en el mapa. Puro: se prueba sin navegador.
 *
 * Terra Draw edita polígonos simples (un anillo exterior). Un área con
 * huecos no se puede editar en el mapa sin perderlos: en ese caso el mapa
 * la muestra y la edición se hace en GeoJSON.
 */
import { roundCoordinate, type Position, type ZoneArea } from "@/lib/geo";

export type EditablePolygon = { type: "Feature"; id: string; geometry: { type: "Polygon"; coordinates: Position[][] }; properties: { mode: "polygon" } };

export function areaToPolygons(area: ZoneArea | null, newId: () => string): { ok: true; features: EditablePolygon[] } | { ok: false; reason: "holes" } {
  if (!area) return { ok: true, features: [] };
  const parts = area.type === "Polygon" ? [area.coordinates] : area.coordinates;
  if (parts.some((rings) => rings.length > 1)) return { ok: false, reason: "holes" };
  return {
    ok: true,
    features: parts.map((rings) => ({
      type: "Feature",
      id: newId(),
      geometry: { type: "Polygon", coordinates: [rings[0]!.map(([lng, lat]) => [lng, lat] as Position)] },
      properties: { mode: "polygon" },
    })),
  };
}

/**
 * Polígonos del mapa → área. Uno → Polygon; varios → MultiPolygon. Redondea
 * a 6 decimales (~0,1 m, la precisión de la base) y cierra los anillos.
 * No valida: eso lo hace parseAreaText/validateZoneArea, igual que al guardar.
 */
export function polygonsToArea(features: readonly { geometry: { type: string; coordinates: unknown }; properties?: Record<string, unknown> }[]): ZoneArea | null {
  const rings: Position[][] = [];
  for (const f of features) {
    if (f.geometry.type !== "Polygon" || f.properties?.currentlyDrawing) continue;
    const outer = (f.geometry.coordinates as number[][][])[0];
    if (!outer || outer.length < 3) continue;
    const ring = outer.map(([lng, lat]) => [roundCoordinate(lng!), roundCoordinate(lat!)] as Position);
    const [first, last] = [ring[0]!, ring[ring.length - 1]!];
    if (first[0] !== last[0] || first[1] !== last[1]) ring.push([first[0], first[1]]);
    rings.push(ring);
  }
  if (rings.length === 0) return null;
  if (rings.length === 1) return { type: "Polygon", coordinates: [rings[0]!] };
  return { type: "MultiPolygon", coordinates: rings.map((r) => [r]) };
}
