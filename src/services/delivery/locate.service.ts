import "server-only";

import { isValidLatLng } from "@/lib/geo";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { zoneFromRow } from "./types";
import { resolveZone } from "./zones";

/**
 * Zona de delivery de una ubicación GPS (checkout): busca el polígono activo
 * que contiene el punto, con la misma regla del motor (gana la mayor
 * prioridad; un empate no elige). Gratis: no llama a ningún proveedor.
 * Las zonas sin polígono no participan: en ese caso el cliente elige la zona
 * en la lista, como antes.
 */
export type ZoneLookup =
  | { status: "matched"; zoneId: string; zoneName: string }
  | { status: "no_zone" | "ambiguous" | "invalid" | "unavailable" };

export async function locateZone(lat: number, lng: number): Promise<ZoneLookup> {
  const point = { lat, lng };
  if (!isValidLatLng(point)) return { status: "invalid" };
  const supabase = createSupabasePublicClient();
  if (!supabase) return { status: "unavailable" };
  // RLS: el público solo ve las zonas activas
  const { data, error } = await supabase.from("delivery_zones").select("*").eq("is_active", true);
  if (error || !data) return { status: "unavailable" };
  const result = resolveZone(point, data.map(zoneFromRow));
  if (result.status === "matched") return { status: "matched", zoneId: result.zone.id, zoneName: result.zone.name };
  if (result.status === "ambiguous") return { status: "ambiguous" };
  return { status: result.status === "invalid_destination" ? "invalid" : "no_zone" };
}
