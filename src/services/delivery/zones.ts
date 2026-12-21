/**
 * Identificación de la zona de un destino (Fase 3). Función pura.
 *
 * Reglas:
 * - Solo cuentan zonas ACTIVAS con un polígono VÁLIDO. Las inactivas, las
 *   que no tienen polígono (zonas viejas de tarifa fija) y las de polígono
 *   inválido se ignoran y se informan en `skipped`.
 * - Si varias zonas contienen el punto, gana la de MAYOR prioridad.
 * - Si dos o más empatan en la prioridad más alta, el motor NO elige: es un
 *   error de configuración y el resultado es "ambiguous" (el pedido quedará
 *   "costo por confirmar" hasta que el admin corrija las prioridades).
 * - El borde del polígono cuenta como dentro.
 */
import { bboxContains, bboxOf, isValidLatLng, pointInArea, validateZoneArea, type GeoIssue, type LatLng, type ZoneArea } from "@/lib/geo";
import type { DeliveryZone } from "./types";

export type SkippedZone = { zoneId: string; reason: "inactive" | "no_area" | "invalid_area"; issue?: GeoIssue };

export type ZoneResolution =
  | { status: "invalid_destination"; reason: "invalid_coordinates"; skipped: SkippedZone[] }
  | { status: "out_of_coverage"; reason: "no_zone"; skipped: SkippedZone[] }
  | { status: "ambiguous"; reason: "equal_priority"; candidates: DeliveryZone[]; skipped: SkippedZone[] }
  | { status: "matched"; zone: DeliveryZone; candidates: DeliveryZone[]; skipped: SkippedZone[] };

/** Zonas utilizables para ubicar puntos, con su área ya validada. */
export function usableZones(zones: readonly DeliveryZone[]): { usable: { zone: DeliveryZone; area: ZoneArea }[]; skipped: SkippedZone[] } {
  const usable: { zone: DeliveryZone; area: ZoneArea }[] = [];
  const skipped: SkippedZone[] = [];
  for (const zone of zones) {
    if (!zone.isActive) {
      skipped.push({ zoneId: zone.id, reason: "inactive" });
      continue;
    }
    if (zone.area === null || zone.area === undefined) {
      skipped.push({ zoneId: zone.id, reason: "no_area" });
      continue;
    }
    const area = validateZoneArea(zone.area);
    if (!area.ok) {
      skipped.push({ zoneId: zone.id, reason: "invalid_area", issue: area.issue });
      continue;
    }
    usable.push({ zone, area: area.value });
  }
  return { usable, skipped };
}

export function resolveZone(point: LatLng, zones: readonly DeliveryZone[]): ZoneResolution {
  const { usable, skipped } = usableZones(zones);
  if (!isValidLatLng(point)) return { status: "invalid_destination", reason: "invalid_coordinates", skipped };

  const candidates = usable
    .filter(({ area }) => bboxContains(bboxOf(area), point) && pointInArea(point, area))
    .map(({ zone }) => zone)
    // Orden estable para informar: prioridad descendente, luego orden y nombre
    .sort((a, b) => b.priority - a.priority || a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "es"));

  if (candidates.length === 0) return { status: "out_of_coverage", reason: "no_zone", skipped };
  const top = candidates[0]!;
  const tied = candidates.filter((z) => z.priority === top.priority);
  if (tied.length > 1) return { status: "ambiguous", reason: "equal_priority", candidates: tied, skipped };
  return { status: "matched", zone: top, candidates, skipped };
}
