import "server-only";

/**
 * Lectura del panel de Entregas (Fase 5). Usa la sesión del administrador:
 * la base aplica RLS (solo admin ve todas las zonas y recargos; la
 * configuración la leen admin y caja). Nunca usa la clave secreta.
 */
import { browserKeyStatus, readMapsBrowserKey, type BrowserKeyStatus } from "@/integrations/maps/browser-key";
import { getRouteCallPolicy, readMapsServerKey } from "@/integrations/routes/call-policy";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { surchargeFromRow, zoneFromRow, type DeliverySurcharge, type DeliveryZone } from "@/services/delivery/types";

export type AdminDeliveryZone = DeliveryZone & { description: string; feeVesCents: number | null; createdAt: string; updatedAt: string };
export type AdminSurcharge = DeliverySurcharge & { updatedAt: string };

export type AdminDeliveryConfig = {
  originName: string;
  originAddress: string;
  originLat: number;
  originLng: number;
  originPlaceId: string | null;
  originActive: boolean;
  provider: "google" | "mapbox";
  maxDistanceKm: number | null;
  quoteTtlMinutes: number;
  routeCacheHours: number;
  fallbackPolicy: "manual" | "block";
  roundingStepUsdCents: number;
  dailyRouteCap: number;
  tariffVersion: number;
  engineEnabled: boolean;
  updatedAt: string;
};

/** Estado de la clave del servidor: nunca su valor. */
export type MapsKeyStatus = { configured: boolean; callsAllowed: boolean; reason: string | null };

export type DeliveryAdminData = {
  config: AdminDeliveryConfig;
  zones: AdminDeliveryZone[];
  surcharges: AdminSurcharge[];
  keyStatus: MapsKeyStatus;
};

export function getMapsKeyStatus(): MapsKeyStatus {
  const policy = getRouteCallPolicy();
  return { configured: readMapsServerKey() !== undefined, callsAllowed: policy.mode === "live", reason: policy.mode === "blocked" ? policy.reason : null };
}

/**
 * Mapa del panel: estado de la clave de navegador. La clave (pública) solo se
 * entrega si es utilizable y distinta de la del servidor.
 */
export type MapsBrowserAccess = { status: BrowserKeyStatus; key: string | null };
export function getMapsBrowserAccess(): MapsBrowserAccess {
  const key = readMapsBrowserKey();
  const status = browserKeyStatus(key, readMapsServerKey());
  return { status, key: status.state === "ready" ? key! : null };
}

/** null si la base no responde o la migración del motor no está aplicada. */
export async function getDeliveryAdminData(): Promise<DeliveryAdminData | null> {
  const db = await createSupabaseServerClient();
  const [cfg, zones, surcharges] = await Promise.all([
    db.from("delivery_config").select("*").eq("id", 1).maybeSingle(),
    db.from("delivery_zones").select("*").order("priority", { ascending: false }).order("sort_order").order("name"),
    db.from("delivery_surcharges").select("*").order("name"),
  ]);
  if (cfg.error || !cfg.data || zones.error || surcharges.error) return null;
  const c = cfg.data;
  return {
    config: {
      originName: c.origin_name,
      originAddress: c.origin_address,
      originLat: Number(c.origin_lat),
      originLng: Number(c.origin_lng),
      originPlaceId: c.origin_place_id,
      originActive: c.origin_active,
      provider: c.provider,
      maxDistanceKm: c.max_distance_km === null ? null : Number(c.max_distance_km),
      quoteTtlMinutes: c.quote_ttl_minutes,
      routeCacheHours: c.route_cache_hours,
      fallbackPolicy: c.fallback_policy,
      roundingStepUsdCents: c.rounding_step_usd_cents,
      dailyRouteCap: c.daily_route_cap,
      tariffVersion: c.tariff_version,
      engineEnabled: c.engine_enabled,
      updatedAt: c.updated_at,
    },
    zones: zones.data.map((r) => ({ ...zoneFromRow(r), description: r.description, feeVesCents: r.fee_ves_cents, createdAt: r.created_at, updatedAt: r.updated_at })),
    surcharges: surcharges.data.map((r) => ({ ...surchargeFromRow(r), updatedAt: r.updated_at })),
    keyStatus: getMapsKeyStatus(),
  };
}

export type ZoneReferences = { addresses: number; orders: number; deliveries: number; quotes: number; surcharges: number };

/**
 * Qué datos apuntan a una zona. Borrarla pondría esas referencias en null
 * (ON DELETE SET NULL) o borraría sus recargos (CASCADE): solo se permite
 * borrar si todo es 0. null = no se pudo comprobar (no se borra).
 */
export async function countZoneReferences(zoneId: string): Promise<ZoneReferences | null> {
  const db = await createSupabaseServerClient();
  const count = (table: "customer_addresses" | "orders" | "deliveries" | "delivery_quotes" | "delivery_surcharges", column: string) =>
    db.from(table).select("id", { count: "exact", head: true }).eq(column, zoneId);
  const [a, o, d, q, s] = await Promise.all([
    count("customer_addresses", "zone_id"),
    count("orders", "delivery_zone_id"),
    count("deliveries", "zone_id"),
    count("delivery_quotes", "zone_id"),
    count("delivery_surcharges", "zone_id"),
  ]);
  if ([a, o, d, q, s].some((r) => r.error || r.count === null)) return null;
  return { addresses: a.count!, orders: o.count!, deliveries: d.count!, quotes: q.count!, surcharges: s.count! };
}
