/**
 * Flujo de cotización (Fase 4). Puro salvo la llamada al proveedor, que se
 * recibe como dependencia: se prueba con proveedores simulados.
 *
 * Orden obligatorio:
 *  1. Destino verificado → zona (motor geográfico de la Fase 3).
 *  2. Gratuita → USD 0, sin llamar al proveedor.
 *  3. Fuera de cobertura / coordenadas inválidas → rechazo, sin llamar.
 *  4. Fija → su tarifa, sin llamar.
 *  5. Por distancia → distancia por carretera del proveedor → motor tarifario.
 *  6. Si el proveedor falla: NADA de distancias aproximadas ni tarifas
 *     estimadas → "costo por confirmar" (pending_confirmation).
 * Las fórmulas viven solo en pricing.ts; aquí no se calcula ningún precio.
 */
import { haversineMeters, isValidLatLng, roundCoordinate, type LatLng } from "@/lib/geo";
import type { RouteProvider, RouteResult } from "@/integrations/routes/types";
import { calculateDelivery, type DeliveryCalculation } from "./pricing";
import type { SkippedZone } from "./zones";
import type { DeliverySurcharge, DeliveryZone, LocalTime, TariffConfig } from "./types";

export type QuoteOutcome = "free" | "priced" | "pending_confirmation" | "out_of_coverage" | "rejected";

export const PENDING_LABEL = "Costo por confirmar";

/** Lo que el flujo necesita de delivery_config. */
export type EngineSettings = {
  tariff: TariffConfig;
  /** Origen único (delivery_config); null si no está activo */
  origin: LatLng | null;
};

export type QuoteFlowInput = {
  destination: LatLng;
  zones: readonly DeliveryZone[];
  surcharges: readonly DeliverySurcharge[];
  settings: EngineSettings;
  at: LocalTime;
  provider: RouteProvider;
};

export type QuoteFlowResult = {
  outcome: QuoteOutcome;
  calculation: DeliveryCalculation & { skipped: SkippedZone[] };
  /** null si no hizo falta consultar la ruta */
  route: RouteResult | null;
  /** Motivo de "costo por confirmar" cuando falla el proveedor o falta el origen */
  pendingReason: string | null;
  destination: LatLng;
};

const OUTCOME: Record<DeliveryCalculation["quoteStatus"], QuoteOutcome> = {
  free: "free",
  verified: "priced",
  out_of_coverage: "out_of_coverage",
  rejected: "rejected",
  unverified: "pending_confirmation",
};

const strictestMaxKm = (zone: DeliveryZone | undefined, tariff: TariffConfig) => {
  const limits = [zone?.maxDistanceKm ?? null, tariff.maxDistanceKm].filter((v): v is number => v !== null && v > 0);
  return limits.length ? Math.min(...limits) : null;
};

export async function runQuoteFlow(input: QuoteFlowInput): Promise<QuoteFlowResult> {
  const { zones, surcharges, settings, at, provider } = input;
  // Coordenadas normalizadas a 6 decimales (~0,1 m): la misma precisión que guarda la base
  const destination = isValidLatLng(input.destination)
    ? { lat: roundCoordinate(input.destination.lat), lng: roundCoordinate(input.destination.lng) }
    : input.destination;
  const base = { destination, zones, config: settings.tariff, surcharges, at };

  // 1–4: sin proveedor
  const first = calculateDelivery({ ...base, point: destination });
  if (first.status !== "needs_route") {
    return { outcome: OUTCOME[first.quoteStatus], calculation: first, route: null, pendingReason: null, destination };
  }

  // 5: zona por distancia
  const zone = zones.find((z) => z.id === first.zone?.id);
  if (!settings.origin || !isValidLatLng(settings.origin)) {
    return { outcome: "pending_confirmation", calculation: first, route: null, pendingReason: "origin_unavailable", destination };
  }
  // Cota inferior: si en línea recta ya supera el máximo, por carretera también.
  // Ahorra una llamada; nunca sustituye la distancia real.
  const maxKm = strictestMaxKm(zone, settings.tariff);
  if (maxKm !== null && haversineMeters(settings.origin, destination) > maxKm * 1000) {
    const calculation = {
      ...first,
      status: "out_of_coverage" as const,
      quoteStatus: "out_of_coverage" as const,
      reason: "over_max_distance" as const,
      maxDistanceKm: maxKm,
      breakdown: { ...first.breakdown, status: "out_of_coverage", reason: "over_max_distance", max_distance_km: maxKm, prefilter: "straight_line_over_max" },
    };
    return { outcome: "out_of_coverage", calculation, route: null, pendingReason: null, destination };
  }

  const route = await provider.getDrivingDistance({ origin: settings.origin, destination });
  if (route.status !== "ok" || route.distanceMeters === null) {
    return { outcome: "pending_confirmation", calculation: first, route, pendingReason: route.code, destination };
  }

  const priced = calculateDelivery({ ...base, point: destination, distanceMeters: route.distanceMeters });
  const outcome = OUTCOME[priced.quoteStatus];
  return { outcome, calculation: priced, route, pendingReason: outcome === "pending_confirmation" ? priced.reason : null, destination };
}
