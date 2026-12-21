/**
 * Motor tarifario del delivery (Fase 3). Funciones PURAS: no consultan
 * proveedores de rutas, la base ni el reloj, y no modifican sus argumentos. La distancia
 * por carretera llega desde fuera (Fase 4); aquí nunca se estima.
 *
 * Reglas:
 * - Zona gratuita: siempre 0 USD. No depende de la distancia, del importe
 *   del pedido ni de recargos, y no necesita ruta.
 * - Zona por distancia:
 *     bruto = base + round(metros × precio_por_km / 1000) + recargos
 *   luego mínimo y máximo de la zona, luego redondeo HACIA ARRIBA al paso
 *   configurado sin pasar nunca del máximo. Exige distancia por carretera
 *   y respeta la distancia máxima (la más estricta entre zona y global).
 * - Zona fija: su tarifa fija en USD, sin recargos ni distancia.
 * - Configuración incompleta o inconsistente: no se inventa nada; el
 *   resultado es "invalid_config" y el pedido queda "costo por confirmar".
 * Importes en centavos enteros de USD (la conversión a Bs. la hace
 * create_order() con la tasa BCV vigente).
 */
import { isValidLatLng, type LatLng } from "@/lib/geo";
import { resolveZone, type SkippedZone } from "./zones";
import type { DeliverySurcharge, DeliveryZone, LocalTime, PricingMode, TariffConfig, ZoneIssue } from "./types";

export type EngineStatus = "free" | "priced" | "out_of_coverage" | "rejected" | "needs_route" | "invalid_config" | "ambiguous_zone";
/** Estados de delivery_quotes */
export type QuoteStatus = "free" | "verified" | "out_of_coverage" | "unverified" | "rejected";

export type EngineReason =
  | "free_zone"
  | "distance_rate"
  | "fixed_rate"
  | "invalid_coordinates"
  | "no_zone"
  | "equal_priority"
  | "over_max_distance"
  | "missing_distance"
  | "invalid_distance"
  | "invalid_zone_config"
  | "invalid_tariff_config";

export type AppliedSurcharge = { id: string | null; name: string; amountUsdCents: number };

export type DeliveryCalculation = {
  status: EngineStatus;
  quoteStatus: QuoteStatus;
  reason: EngineReason;
  /** Detalle del motivo cuando hay un problema de configuración */
  issues: ZoneIssue[];
  zone: { id: string; name: string; pricingMode: PricingMode; priority: number } | null;
  /** Zonas empatadas (solo si status = "ambiguous_zone") */
  conflictingZoneIds: string[];
  distanceMeters: number | null;
  baseUsdCents: number | null;
  perKmUsdCents: number | null;
  distanceUsdCents: number | null;
  surcharges: AppliedSurcharge[];
  surchargesUsdCents: number;
  rawUsdCents: number | null;
  minFeeUsdCents: number | null;
  maxFeeUsdCents: number | null;
  maxDistanceKm: number | null;
  feeUsdCents: number | null;
  /** Copia en snake_case lista para delivery_quotes.breakdown */
  breakdown: Record<string, unknown>;
};

export const QUOTE_STATUS: Record<EngineStatus, QuoteStatus> = {
  free: "free",
  priced: "verified",
  out_of_coverage: "out_of_coverage",
  rejected: "rejected",
  needs_route: "unverified",
  invalid_config: "unverified",
  ambiguous_zone: "unverified",
};

/** Máximo de metros que acepta delivery_quotes.distance_m */
export const MAX_DISTANCE_METERS = 500_000;

// ---------------------------------------------------------------------------
// Validación de la configuración tarifaria de una zona
// ---------------------------------------------------------------------------

const isCents = (v: number | null) => v === null || (Number.isSafeInteger(v) && v >= 0);

export function validateZoneTariff(zone: DeliveryZone): ZoneIssue[] {
  const issues: ZoneIssue[] = [];
  const amounts = [zone.feeUsdCents, zone.baseUsdCents, zone.perKmUsdCents, zone.surchargeUsdCents, zone.minFeeUsdCents, zone.maxFeeUsdCents];
  if (!amounts.every(isCents)) issues.push("negative_amount");
  if (zone.maxDistanceKm !== null && !(Number.isFinite(zone.maxDistanceKm) && zone.maxDistanceKm > 0)) issues.push("bad_max_distance");
  if (zone.minFeeUsdCents !== null && zone.maxFeeUsdCents !== null && zone.minFeeUsdCents > zone.maxFeeUsdCents) issues.push("min_above_max");
  if (zone.pricingMode === "free") {
    const hasRates = [zone.baseUsdCents, zone.perKmUsdCents, zone.surchargeUsdCents, zone.minFeeUsdCents, zone.maxFeeUsdCents].some((v) => v !== null);
    if (hasRates || (zone.feeUsdCents ?? 0) !== 0) issues.push("free_with_rates");
  }
  if (zone.pricingMode === "distance" && (zone.baseUsdCents === null || zone.perKmUsdCents === null)) issues.push("missing_rates");
  if (zone.pricingMode === "fixed" && zone.feeUsdCents === null) issues.push("fixed_without_fee");
  return issues;
}

function validateTariffConfig(config: TariffConfig): boolean {
  return (
    Number.isSafeInteger(config.roundingStepUsdCents) && config.roundingStepUsdCents >= 1 &&
    (config.maxDistanceKm === null || (Number.isFinite(config.maxDistanceKm) && config.maxDistanceKm > 0))
  );
}

/** ¿Hace falta pedir la distancia por carretera para esta zona? Solo las de distancia. */
export const requiresRoute = (zone: Pick<DeliveryZone, "pricingMode">) => zone.pricingMode === "distance";

// ---------------------------------------------------------------------------
// Recargos
// ---------------------------------------------------------------------------

function parseClock(value: string | null): number | null {
  if (value === null) return null;
  const m = /^(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(value);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : null;
}

/**
 * Recargos activos que aplican a la zona en ese momento (hora de Caracas).
 * Sin horario = todo el día de los días marcados. Si el inicio es mayor que
 * el fin (22:00–02:00), la franja cruza la medianoche y la madrugada cuenta
 * como parte del día en que empezó.
 */
export function applicableSurcharges(surcharges: readonly DeliverySurcharge[], zoneId: string, at: LocalTime): DeliverySurcharge[] {
  return surcharges.filter((s) => {
    if (!s.isActive || (s.zoneId !== null && s.zoneId !== zoneId)) return false;
    const start = parseClock(s.startsAt);
    const end = parseClock(s.endsAt);
    if (s.startsAt === null && s.endsAt === null) return s.days.includes(at.day);
    if (start === null || end === null || start === end) return false; // franja mal configurada: no se cobra
    if (start < end) return s.days.includes(at.day) && at.minutes >= start && at.minutes < end;
    const previousDay = (at.day + 6) % 7;
    return (s.days.includes(at.day) && at.minutes >= start) || (s.days.includes(previousDay) && at.minutes < end);
  });
}

const WEEKDAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
const caracasClock = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Caracas",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Día y minuto en Caracas de un instante (para applicableSurcharges). */
export function caracasLocalTime(date: Date): LocalTime {
  const parts = Object.fromEntries(caracasClock.formatToParts(date).map((p) => [p.type, p.value]));
  return { day: WEEKDAYS[parts.weekday ?? "Sun"] ?? 0, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

// ---------------------------------------------------------------------------
// Cálculo
// ---------------------------------------------------------------------------

export type PriceInput = {
  zone: DeliveryZone;
  /** Distancia por carretera en metros (de un proveedor de rutas; hoy ninguno). Nunca línea recta. */
  distanceMeters?: number | null;
  config: TariffConfig;
  surcharges: readonly DeliverySurcharge[];
  at: LocalTime;
};

type Draft = Omit<DeliveryCalculation, "quoteStatus" | "breakdown">;

const empty = (status: EngineStatus, reason: EngineReason): Draft => ({
  status,
  reason,
  issues: [],
  zone: null,
  conflictingZoneIds: [],
  distanceMeters: null,
  baseUsdCents: null,
  perKmUsdCents: null,
  distanceUsdCents: null,
  surcharges: [],
  surchargesUsdCents: 0,
  rawUsdCents: null,
  minFeeUsdCents: null,
  maxFeeUsdCents: null,
  maxDistanceKm: null,
  feeUsdCents: null,
});

function finish(d: Draft, config: TariffConfig | null, extra: Record<string, unknown> = {}): DeliveryCalculation {
  const breakdown: Record<string, unknown> = {
    rule: d.zone?.pricingMode ?? null,
    status: d.status,
    reason: d.reason,
    issues: [...d.issues],
    zone: d.zone ? { id: d.zone.id, name: d.zone.name, pricing_mode: d.zone.pricingMode, priority: d.zone.priority } : null,
    conflicting_zone_ids: [...d.conflictingZoneIds],
    distance_m: d.distanceMeters,
    distance_km: d.distanceMeters === null ? null : d.distanceMeters / 1000,
    base_usd_cents: d.baseUsdCents,
    per_km_usd_cents: d.perKmUsdCents,
    distance_usd_cents: d.distanceUsdCents,
    surcharges: d.surcharges.map((s) => ({ id: s.id, name: s.name, amount_usd_cents: s.amountUsdCents })),
    surcharges_usd_cents: d.surchargesUsdCents,
    raw_usd_cents: d.rawUsdCents,
    min_usd_cents: d.minFeeUsdCents,
    max_usd_cents: d.maxFeeUsdCents,
    max_distance_km: d.maxDistanceKm,
    rounding_step_usd_cents: config?.roundingStepUsdCents ?? null,
    tariff_version: config?.tariffVersion ?? null,
    fee_usd_cents: d.feeUsdCents,
    ...extra,
  };
  return { ...d, issues: [...d.issues], conflictingZoneIds: [...d.conflictingZoneIds], surcharges: d.surcharges.map((s) => ({ ...s })), quoteStatus: QUOTE_STATUS[d.status], breakdown };
}

const zoneRef = (z: DeliveryZone) => ({ id: z.id, name: z.name, pricingMode: z.pricingMode, priority: z.priority });

/** Precio para una zona ya identificada. */
export function priceForZone(input: PriceInput): DeliveryCalculation {
  const { zone, config, at } = input;
  const base = { ...empty("priced", "distance_rate"), zone: zoneRef(zone) };

  if (!validateTariffConfig(config)) return finish({ ...base, status: "invalid_config", reason: "invalid_tariff_config" }, config);
  const issues = validateZoneTariff(zone);
  if (issues.length > 0) return finish({ ...base, status: "invalid_config", reason: "invalid_zone_config", issues }, config);

  // Zona gratuita: siempre 0, sin mirar distancia, importe ni recargos
  if (zone.pricingMode === "free") {
    return finish({ ...base, status: "free", reason: "free_zone", feeUsdCents: 0, rawUsdCents: 0 }, config);
  }

  // Zona fija: su tarifa actual, tal cual
  if (zone.pricingMode === "fixed") {
    const fee = zone.feeUsdCents!;
    return finish({ ...base, status: "priced", reason: "fixed_rate", rawUsdCents: fee, feeUsdCents: fee }, config);
  }

  // Zona por distancia
  const distance = input.distanceMeters;
  if (distance === undefined || distance === null) return finish({ ...base, status: "needs_route", reason: "missing_distance" }, config);
  if (!Number.isSafeInteger(distance) || distance < 0 || distance > MAX_DISTANCE_METERS) {
    return finish({ ...base, status: "invalid_config", reason: "invalid_distance", distanceMeters: Number.isFinite(distance) ? distance : null }, config);
  }

  const limits = [zone.maxDistanceKm, config.maxDistanceKm].filter((v): v is number => v !== null);
  const maxDistanceKm = limits.length ? Math.min(...limits) : null;
  const withDistance = { ...base, distanceMeters: distance, maxDistanceKm };
  if (maxDistanceKm !== null && distance > Math.round(maxDistanceKm * 1000)) {
    return finish({ ...withDistance, status: "out_of_coverage", reason: "over_max_distance" }, config);
  }

  const baseCents = zone.baseUsdCents!;
  const perKm = zone.perKmUsdCents!;
  const distanceCents = Math.round((distance * perKm) / 1000);
  const applied: AppliedSurcharge[] = [];
  if (zone.surchargeUsdCents) applied.push({ id: null, name: "Recargo de la zona", amountUsdCents: zone.surchargeUsdCents });
  for (const s of applicableSurcharges(input.surcharges, zone.id, at)) {
    if (Number.isSafeInteger(s.amountUsdCents) && s.amountUsdCents > 0) applied.push({ id: s.id, name: s.name, amountUsdCents: s.amountUsdCents });
  }
  const surchargesCents = applied.reduce((sum, s) => sum + s.amountUsdCents, 0);
  const raw = baseCents + distanceCents + surchargesCents;

  let fee = raw;
  if (zone.minFeeUsdCents !== null) fee = Math.max(fee, zone.minFeeUsdCents);
  if (zone.maxFeeUsdCents !== null) fee = Math.min(fee, zone.maxFeeUsdCents);
  const afterLimits = fee;
  const step = config.roundingStepUsdCents;
  fee = Math.ceil(fee / step) * step;
  if (zone.maxFeeUsdCents !== null && fee > zone.maxFeeUsdCents) fee = zone.maxFeeUsdCents;

  return finish(
    {
      ...withDistance,
      status: "priced",
      reason: "distance_rate",
      baseUsdCents: baseCents,
      perKmUsdCents: perKm,
      distanceUsdCents: distanceCents,
      surcharges: applied,
      surchargesUsdCents: surchargesCents,
      rawUsdCents: raw,
      minFeeUsdCents: zone.minFeeUsdCents,
      maxFeeUsdCents: zone.maxFeeUsdCents,
      feeUsdCents: fee,
    },
    config,
    { after_limits_usd_cents: afterLimits },
  );
}

export type CalculateInput = {
  point: LatLng;
  zones: readonly DeliveryZone[];
  distanceMeters?: number | null;
  config: TariffConfig;
  surcharges: readonly DeliverySurcharge[];
  at: LocalTime;
};

/**
 * Cálculo completo: valida el destino, identifica la zona y aplica la tarifa.
 * Pensado para llamarse dos veces en la Fase 4: primero sin distancia (si
 * devuelve "needs_route", se pide la ruta al proveedor, si hay uno) y después con ella.
 */
export function calculateDelivery(input: CalculateInput): DeliveryCalculation & { skipped: SkippedZone[] } {
  if (!isValidLatLng(input.point)) {
    return { ...finish(empty("rejected", "invalid_coordinates"), input.config), skipped: [] };
  }
  const resolution = resolveZone(input.point, input.zones);
  const skipped = resolution.skipped.map((s) => ({ ...s }));
  switch (resolution.status) {
    case "invalid_destination":
      return { ...finish(empty("rejected", "invalid_coordinates"), input.config), skipped };
    case "out_of_coverage":
      return { ...finish(empty("out_of_coverage", "no_zone"), input.config), skipped };
    case "ambiguous":
      return {
        ...finish({ ...empty("ambiguous_zone", "equal_priority"), conflictingZoneIds: resolution.candidates.map((z) => z.id) }, input.config),
        skipped,
      };
    case "matched":
      return {
        ...priceForZone({ zone: resolution.zone, distanceMeters: input.distanceMeters, config: input.config, surcharges: input.surcharges, at: input.at }),
        skipped,
      };
  }
}
