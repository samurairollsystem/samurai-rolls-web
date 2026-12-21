/**
 * Qué se guarda y qué ve el cliente de una cotización (Fase 4). Puro.
 *
 * Condiciones de Google Maps Platform (Service Specific Terms, §19 Routes
 * API, revisadas el 20-12-2026): de Routes API solo se pueden cachear
 * latitud/longitud hasta 30 días. La DISTANCIA es contenido de Google sin
 * permiso de caché ni almacenamiento, así que:
 *  - distance_m se guarda SIEMPRE en null;
 *  - el desglose guardado (que create_order() copia al pedido para siempre)
 *    no lleva distance_m ni distance_km;
 *  - se conservan los importes (base, por distancia, recargos, final): son
 *    el precio de Samurai Rolls, no contenido de Google.
 *  - el cliente no recibe la distancia, solo el precio o "costo por confirmar".
 * Detalle y propuesta de migración: docs/DATABASE.md §8.1.
 */
import type { TablesInsert } from "@/types/database";
import type { RouteResult } from "@/integrations/routes/types";
import { PENDING_LABEL, type QuoteFlowResult, type QuoteOutcome } from "./quote-flow";

/** Claves del desglose que contienen contenido de Google: nunca se guardan. */
export const GOOGLE_CONTENT_KEYS = ["distance_m", "distance_km"] as const;

export function storableBreakdown(flow: QuoteFlowResult): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(flow.calculation.breakdown)) {
    if (!(GOOGLE_CONTENT_KEYS as readonly string[]).includes(k)) out[k] = v;
  }
  out.outcome = flow.outcome;
  out.route_requested = flow.route !== null;
  if (flow.route) {
    out.route_provider = flow.route.provider;
    out.route_code = flow.route.code;
  }
  if (flow.pendingReason) out.pending_reason = flow.pendingReason;
  return out;
}

export type QuoteRecordInput = {
  flow: QuoteFlowResult;
  addressText: string;
  visitorHash: string | null;
  tariffVersion: number;
  ttlMinutes: number;
  now: Date;
};

export function buildQuoteRecord({ flow, addressText, visitorHash, tariffVersion, ttlMinutes, now }: QuoteRecordInput): TablesInsert<"delivery_quotes"> {
  return {
    status: flow.calculation.quoteStatus,
    dest_lat: flow.destination.lat,
    dest_lng: flow.destination.lng,
    address_text: addressText.trim().slice(0, 300),
    zone_id: flow.calculation.zone?.id ?? null,
    distance_m: null,
    provider: flow.route?.status === "ok" ? flow.route.provider : null,
    fee_usd_cents: flow.calculation.feeUsdCents,
    breakdown: storableBreakdown(flow) as TablesInsert<"delivery_quotes">["breakdown"],
    visitor_hash: visitorHash,
    tariff_version: tariffVersion,
    created_at: now.toISOString(),
    expires_at: new Date(now.getTime() + ttlMinutes * 60_000).toISOString(),
  };
}

/** Registro técnico: una fila por solicitud HTTP enviada. Sin claves, direcciones ni respuestas. */
export function providerCallRecords(route: RouteResult | null, quoteId: string | null): TablesInsert<"delivery_provider_calls">[] {
  if (!route) return [];
  return route.attempts.map((a) => ({ provider: route.provider, kind: "route" as const, status: a.code, latency_ms: a.latencyMs, quote_id: quoteId }));
}

/** Lo único que viaja al navegador. */
export type PublicQuote = {
  quoteId: string | null;
  outcome: QuoteOutcome;
  feeUsdCents: number | null;
  label: string | null;
  zoneName: string | null;
  expiresAt: string | null;
};

export function publicQuote(flow: QuoteFlowResult, quoteId: string | null, expiresAt: string | null): PublicQuote {
  return {
    quoteId,
    outcome: flow.outcome,
    feeUsdCents: flow.outcome === "free" || flow.outcome === "priced" ? flow.calculation.feeUsdCents : null,
    label: flow.outcome === "pending_confirmation" ? PENDING_LABEL : null,
    zoneName: flow.calculation.zone?.name ?? null,
    expiresAt,
  };
}
