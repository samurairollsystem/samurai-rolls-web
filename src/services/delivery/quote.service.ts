import "server-only";

/**
 * Servicio de cotización de delivery (Fase 4). AISLADO Y DESACTIVADO:
 *  - Ninguna página, acción ni ruta lo llama todavía (el checkout no cambia).
 *  - Si delivery_config.engine_enabled = false responde "disabled" sin leer
 *    zonas, sin llamar a Google y sin escribir nada.
 *  - Fuera de producción, Google queda bloqueado salvo MAPS_ALLOW_NON_PRODUCTION=1.
 *
 * ⚠ Antes de activarlo hay que aplicar la migración propuesta en
 * docs/DATABASE.md §8.1: con el esquema actual, una cotización "verified"
 * sin distance_m no pasa el check delivery_quotes_verified_has_route y el
 * servicio la degrada a "costo por confirmar".
 */
import { isValidLatLng } from "@/lib/geo";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getRouteProvider } from "@/integrations/routes";
import { caracasLocalTime } from "./pricing";
import { runQuoteFlow } from "./quote-flow";
import { buildQuoteRecord, providerCallRecords, publicQuote, type PublicQuote } from "./quote-record";
import { surchargeFromRow, tariffConfigFromRow, zoneFromRow } from "./types";

export type QuoteRequest = { lat: number; lng: number; addressText: string; visitorHash?: string | null };
export type QuoteResponse = { status: "disabled" } | { status: "quoted"; quote: PublicQuote };

const CARACAS_OFFSET_MS = 4 * 60 * 60 * 1000; // UTC-4 todo el año

/** Inicio del día de hoy en Caracas, en UTC. */
export function startOfCaracasDay(now: Date): Date {
  const local = now.getTime() - CARACAS_OFFSET_MS;
  return new Date(local - (local % 86_400_000) + CARACAS_OFFSET_MS);
}

// Estable a nivel de módulo: el proveedor se crea una sola vez con ella
async function dailyRouteUsage(): Promise<{ used: number; cap: number }> {
  const db = createSupabaseAdminClient();
  const [{ data: cfg, error: cfgError }, { count, error }] = await Promise.all([
    db.from("delivery_config").select("daily_route_cap").eq("id", 1).single(),
    db
      .from("delivery_provider_calls")
      .select("id", { count: "exact", head: true })
      .eq("kind", "route")
      .gte("created_at", startOfCaracasDay(new Date()).toISOString()),
  ]);
  if (cfgError || error || !cfg || count === null) throw new Error("no se pudo leer el consumo diario");
  return { used: count, cap: cfg.daily_route_cap };
}

export async function requestDeliveryQuote(input: QuoteRequest): Promise<QuoteResponse> {
  const db = createSupabaseAdminClient();
  const { data: cfg, error: cfgError } = await db.from("delivery_config").select("*").eq("id", 1).single();
  if (cfgError || !cfg || !cfg.engine_enabled) return { status: "disabled" };

  const now = new Date();
  const destination = { lat: Number(input.lat), lng: Number(input.lng) };
  const [{ data: zoneRows }, { data: surchargeRows }] = isValidLatLng(destination)
    ? await Promise.all([db.from("delivery_zones").select("*"), db.from("delivery_surcharges").select("*").eq("is_active", true)])
    : [{ data: [] }, { data: [] }];

  const origin = cfg.origin_active ? { lat: Number(cfg.origin_lat), lng: Number(cfg.origin_lng) } : null;
  const flow = await runQuoteFlow({
    destination,
    zones: (zoneRows ?? []).map(zoneFromRow),
    surcharges: (surchargeRows ?? []).map(surchargeFromRow),
    settings: { tariff: tariffConfigFromRow(cfg), origin },
    at: caracasLocalTime(now),
    provider: getRouteProvider(cfg.provider, dailyRouteUsage),
  });

  // Coordenadas inválidas: no se guarda nada (la tabla exige coordenadas válidas)
  if (!isValidLatLng(flow.destination)) return { status: "quoted", quote: publicQuote(flow, null, null) };

  const record = buildQuoteRecord({
    flow,
    addressText: input.addressText,
    visitorHash: input.visitorHash ?? null,
    tariffVersion: cfg.tariff_version,
    ttlMinutes: cfg.quote_ttl_minutes,
    now,
  });
  const { data: saved, error } = await db.from("delivery_quotes").insert(record).select("id, expires_at").single();

  const calls = providerCallRecords(flow.route, saved?.id ?? null);
  if (calls.length) await db.from("delivery_provider_calls").insert(calls);

  if (error || !saved) {
    // Sin cotización guardada, create_order() deja el delivery pendiente: el pedido no se bloquea
    const degraded = flow.outcome === "free" || flow.outcome === "priced" ? { ...flow, outcome: "pending_confirmation" as const } : flow;
    return { status: "quoted", quote: publicQuote(degraded, null, null) };
  }
  return { status: "quoted", quote: publicQuote(flow, saved.id, saved.expires_at) };
}
