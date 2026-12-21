/**
 * Reglas del panel de Entregas (Fase 5). Módulo PURO: lo usan el formulario
 * (validación inmediata) y las acciones del servidor (validación definitiva),
 * así las reglas están en un solo lugar.
 *
 * No contiene fórmulas de precio: la vista previa y la calculadora llaman al
 * motor de la Fase 3 (pricing.ts). Tampoco llama a ningún proveedor de rutas.
 */
import {
  areasIntersect,
  bboxOf,
  MAX_ZONE_VERTICES,
  roundCoordinate,
  validateZoneArea,
  type GeoIssue,
  type LatLng,
  type ZoneArea,
} from "@/lib/geo";
import { formatCents, parseMoneyInput } from "@/lib/money";
import { calculateDelivery, priceForZone, validateZoneTariff, type DeliveryCalculation } from "./pricing";
import type { DeliverySurcharge, DeliveryZone, LocalTime, PricingMode, TariffConfig, ZoneIssue } from "./types";

type Fields = Record<string, string | undefined>;
export type RuleErrors = Record<string, string>;
export type RuleResult<T> = { ok: true; value: T } | { ok: false; errors: RuleErrors };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const text = (f: Fields, k: string) => (f[k] ?? "").trim();

// ---------------------------------------------------------------------------
// Lectura de números
// ---------------------------------------------------------------------------

/** Monto opcional en centavos: "" → null; inválido → error. */
function money(f: Fields, key: string, errors: RuleErrors, { max = 100000, label = "Monto" } = {}): number | null {
  const raw = text(f, key);
  if (raw === "") return null;
  const cents = parseMoneyInput(raw);
  if (cents === null) return null;
  if (Number.isNaN(cents)) {
    errors[key] = `${label} no válido.`;
    return null;
  }
  if (cents > max) errors[key] = `${label}: máximo ${max / 100} USD.`;
  return cents;
}

function decimal(raw: string): number | null {
  if (raw === "") return null;
  const n = Number(raw.replace(",", "."));
  return /^-?\d+([.,]\d+)?$/.test(raw) && Number.isFinite(n) ? n : Number.NaN;
}

function integer(f: Fields, key: string, errors: RuleErrors, min: number, max: number, label: string): number {
  const raw = text(f, key);
  const n = Number(raw);
  if (raw === "" || !Number.isInteger(n) || n < min || n > max) {
    errors[key] = `${label}: número entero entre ${min} y ${max}.`;
    return 0;
  }
  return n;
}

/** Kilómetros opcionales: (0, 200] con 2 decimales como la base. */
function km(f: Fields, key: string, errors: RuleErrors): number | null {
  const n = decimal(text(f, key));
  if (n === null) return null;
  if (Number.isNaN(n) || n <= 0 || n > 200) {
    errors[key] = "Distancia entre 0,01 y 200 km.";
    return null;
  }
  return Math.round(n * 100) / 100;
}

// ---------------------------------------------------------------------------
// GeoJSON
// ---------------------------------------------------------------------------

export const GEO_ISSUE_TEXT: Record<GeoIssue | "invalid_json", string> = {
  invalid_json: "No es JSON válido.",
  not_object: "Debe ser un objeto GeoJSON.",
  unsupported_type: "Solo se aceptan geometrías Polygon o MultiPolygon.",
  bad_coordinates: "Las coordenadas no tienen la forma de un polígono.",
  empty: "El polígono no tiene anillos.",
  bad_position: "Hay un punto fuera de rango. Recuerda: GeoJSON usa [longitud, latitud].",
  ring_too_short: "Cada anillo necesita al menos 4 puntos (el último repite el primero).",
  ring_not_closed: "El anillo no está cerrado: el último punto debe repetir el primero.",
  too_many_vertices: `Demasiados vértices (máximo ${MAX_ZONE_VERTICES} por anillo).`,
  zero_area: "El polígono no tiene área (puntos alineados o repetidos).",
  self_intersection: "Los bordes del polígono se cruzan entre sí.",
  crosses_antimeridian: "El polígono cruza el antimeridiano.",
};

/**
 * Texto del editor → área validada. Acepta la geometría sola o un Feature
 * con ella (lo que exportan herramientas como geojson.io).
 */
export function parseAreaText(raw: string): { ok: true; value: ZoneArea | null } | { ok: false; error: string } {
  const t = raw.trim();
  if (t === "") return { ok: true, value: null };
  let json: unknown;
  try {
    json = JSON.parse(t);
  } catch {
    return { ok: false, error: GEO_ISSUE_TEXT.invalid_json };
  }
  if (json && typeof json === "object" && (json as { type?: unknown }).type === "Feature") json = (json as { geometry?: unknown }).geometry;
  if (json && typeof json === "object" && (json as { type?: unknown }).type === "FeatureCollection") {
    const features = (json as { features?: unknown }).features;
    if (!Array.isArray(features) || features.length !== 1) return { ok: false, error: "Pega un solo polígono (o un FeatureCollection con uno solo)." };
    json = (features[0] as { geometry?: unknown })?.geometry;
  }
  const v = validateZoneArea(json);
  return v.ok ? { ok: true, value: v.value } : { ok: false, error: GEO_ISSUE_TEXT[v.issue] };
}

// ---------------------------------------------------------------------------
// Zonas
// ---------------------------------------------------------------------------

export const PRICING_MODE_LABELS: Record<PricingMode, string> = {
  free: "Gratuita",
  fixed: "Fija",
  distance: "Por distancia",
};

export const ZONE_ISSUE_TEXT: Record<ZoneIssue, string> = {
  invalid_area: "Polígono inválido.",
  missing_rates: "Falta la tarifa base o el precio por km.",
  free_with_rates: "Una zona gratuita no admite tarifas.",
  min_above_max: "El precio mínimo supera al máximo.",
  fixed_without_fee: "Zona fija sin tarifa en USD: el envío quedará «por confirmar».",
  negative_amount: "Hay un importe no válido.",
  bad_max_distance: "La distancia máxima no es válida.",
};

/** Columnas de delivery_zones que escribe el panel. */
export type ZoneRow = {
  name: string;
  description: string;
  is_active: boolean;
  pricing_mode: PricingMode;
  priority: number;
  sort_order: number;
  area: ZoneArea | null;
  min_lat: number | null;
  max_lat: number | null;
  min_lng: number | null;
  max_lng: number | null;
  fee_usd_cents: number | null;
  fee_ves_cents: number | null;
  base_usd_cents: number | null;
  per_km_usd_cents: number | null;
  surcharge_usd_cents: number | null;
  min_fee_usd_cents: number | null;
  max_fee_usd_cents: number | null;
  max_distance_km: number | null;
};

const DISTANCE_ONLY = ["base", "perKm", "zoneSurcharge", "minFee", "maxFee", "maxDistanceKm"] as const;

export function parseZoneForm(f: Fields): RuleResult<{ id: string | null; row: ZoneRow }> {
  const errors: RuleErrors = {};
  const id = text(f, "id") || null;
  if (id && !UUID.test(id)) errors.id = "Identificador no válido.";
  const name = text(f, "name");
  if (name.length < 1 || name.length > 80) errors.name = "Escribe un nombre de 1 a 80 caracteres.";
  const description = text(f, "description");
  if (description.length > 300) errors.description = "Máximo 300 caracteres.";
  const mode = text(f, "pricingMode") as PricingMode;
  if (!["free", "fixed", "distance"].includes(mode)) errors.pricingMode = "Elige una modalidad.";
  const priority = integer(f, "priority", errors, -1000, 1000, "Prioridad");
  const sortOrder = integer(f, "sortOrder", errors, -9999, 9999, "Orden");

  const area = parseAreaText(f.area ?? "");
  if (!area.ok) errors.area = area.error;
  const areaValue = area.ok ? area.value : null;
  if (area.ok && !areaValue && (mode === "free" || mode === "distance")) {
    errors.area = "Las zonas gratuitas y por distancia necesitan su polígono de cobertura.";
  }

  const feeUsd = money(f, "feeUsd", errors, { max: 1000000, label: "Tarifa en USD" });
  const feeVes = money(f, "feeVes", errors, { max: 100000000000, label: "Tarifa en Bs." });
  const base = money(f, "base", errors, { label: "Tarifa base" });
  const perKm = money(f, "perKm", errors, { label: "Precio por km" });
  const zoneSurcharge = money(f, "zoneSurcharge", errors, { label: "Recargo de la zona" });
  const minFee = money(f, "minFee", errors, { max: 1000000, label: "Precio mínimo" });
  const maxFee = money(f, "maxFee", errors, { max: 1000000, label: "Precio máximo" });
  const maxDistanceKm = km(f, "maxDistanceKm", errors);

  if (mode !== "distance") {
    for (const k of DISTANCE_ONLY) {
      if (text(f, k) !== "") errors[k] = mode === "free" ? "Una zona gratuita no admite tarifas." : "Solo aplica a zonas por distancia.";
    }
  }
  if (mode === "free") {
    if ((feeUsd ?? 0) !== 0) errors.feeUsd = "Una zona gratuita cuesta 0.";
    if ((feeVes ?? 0) !== 0) errors.feeVes = "Una zona gratuita cuesta 0.";
  }
  if (mode === "distance") {
    if (base === null && !errors.base) errors.base = "Obligatoria en zonas por distancia.";
    if (perKm === null && !errors.perKm) errors.perKm = "Obligatorio en zonas por distancia.";
    if (minFee !== null && maxFee !== null && minFee > maxFee) errors.minFee = "El mínimo no puede superar al máximo.";
  }

  if (Object.keys(errors).length) return { ok: false, errors };
  const box = areaValue ? bboxOf(areaValue) : null;
  const isDistance = mode === "distance";
  const row: ZoneRow = {
    name,
    description,
    is_active: f.isActive === "on" || f.isActive === "true",
    pricing_mode: mode,
    priority,
    sort_order: sortOrder,
    area: areaValue,
    min_lat: box?.minLat ?? null,
    max_lat: box?.maxLat ?? null,
    min_lng: box?.minLng ?? null,
    max_lng: box?.maxLng ?? null,
    // Gratuita: 0 también para el checkout actual (motor apagado), nunca "por confirmar"
    fee_usd_cents: mode === "free" ? 0 : feeUsd,
    fee_ves_cents: mode === "free" ? 0 : feeVes,
    base_usd_cents: isDistance ? base : null,
    per_km_usd_cents: isDistance ? perKm : null,
    surcharge_usd_cents: isDistance ? zoneSurcharge : null,
    min_fee_usd_cents: isDistance ? minFee : null,
    max_fee_usd_cents: isDistance ? maxFee : null,
    max_distance_km: isDistance ? maxDistanceKm : null,
  };
  // Doble control con las reglas del motor (Fase 3): lo guardado debe ser cotizable
  const issues = validateZoneTariff(zoneFromForm("x", row)).filter((i) => i !== "fixed_without_fee");
  if (issues.length) return { ok: false, errors: { form: issues.map((i) => ZONE_ISSUE_TEXT[i]).join(" ") } };
  return { ok: true, value: { id, row } };
}

/** Fila del formulario → zona del motor (para vista previa y validación). */
export function zoneFromForm(id: string, row: ZoneRow): DeliveryZone {
  return {
    id,
    name: row.name,
    isActive: row.is_active,
    pricingMode: row.pricing_mode,
    priority: row.priority,
    sortOrder: row.sort_order,
    area: row.area,
    feeUsdCents: row.fee_usd_cents,
    baseUsdCents: row.base_usd_cents,
    perKmUsdCents: row.per_km_usd_cents,
    surchargeUsdCents: row.surcharge_usd_cents,
    minFeeUsdCents: row.min_fee_usd_cents,
    maxFeeUsdCents: row.max_fee_usd_cents,
    maxDistanceKm: row.max_distance_km,
  };
}

export type Change = { field: string; label: string; before: string; after: string };

const cents = (v: number | null) => (v === null ? "—" : formatCents(v, "USD"));
const kmText = (v: number | null) => (v === null ? "—" : `${v} km`);

/**
 * Cambios que piden confirmación: tarifas, modalidad, prioridad, estado y
 * polígono. Vacío para una zona nueva.
 */
export function sensitiveZoneChanges(before: DeliveryZone & { feeVesCents?: number | null }, after: ZoneRow): Change[] {
  const out: Change[] = [];
  const push = (field: string, label: string, a: string, b: string) => {
    if (a !== b) out.push({ field, label, before: a, after: b });
  };
  push("is_active", "Estado", before.isActive ? "Activa" : "Inactiva", after.is_active ? "Activa" : "Inactiva");
  push("pricing_mode", "Modalidad", PRICING_MODE_LABELS[before.pricingMode], PRICING_MODE_LABELS[after.pricing_mode]);
  push("priority", "Prioridad", String(before.priority), String(after.priority));
  push("fee_usd_cents", "Tarifa fija USD", cents(before.feeUsdCents), cents(after.fee_usd_cents));
  if (before.feeVesCents !== undefined)
    push("fee_ves_cents", "Tarifa fija Bs.", before.feeVesCents === null ? "—" : String(before.feeVesCents / 100), after.fee_ves_cents === null ? "—" : String(after.fee_ves_cents / 100));
  push("base_usd_cents", "Tarifa base", cents(before.baseUsdCents), cents(after.base_usd_cents));
  push("per_km_usd_cents", "Precio por km", cents(before.perKmUsdCents), cents(after.per_km_usd_cents));
  push("surcharge_usd_cents", "Recargo de la zona", cents(before.surchargeUsdCents), cents(after.surcharge_usd_cents));
  push("min_fee_usd_cents", "Precio mínimo", cents(before.minFeeUsdCents), cents(after.min_fee_usd_cents));
  push("max_fee_usd_cents", "Precio máximo", cents(before.maxFeeUsdCents), cents(after.max_fee_usd_cents));
  push("max_distance_km", "Distancia máxima", kmText(before.maxDistanceKm), kmText(after.max_distance_km));
  const hadArea = before.area !== null && before.area !== undefined;
  if (JSON.stringify(before.area ?? null) !== JSON.stringify(after.area)) {
    out.push({ field: "area", label: "Cobertura", before: hadArea ? "Polígono actual" : "Sin polígono", after: after.area ? (hadArea ? "Polígono modificado" : "Polígono nuevo") : "Sin polígono" });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Superposiciones y prioridades
// ---------------------------------------------------------------------------

export type Overlap = { a: DeliveryZone; b: DeliveryZone; samePriority: boolean };

/** Pares de zonas ACTIVAS con polígono válido que comparten algún punto. */
export function findOverlaps(zones: readonly DeliveryZone[]): Overlap[] {
  const usable = zones
    .filter((z) => z.isActive)
    .map((z) => ({ z, v: validateZoneArea(z.area) }))
    .filter((x): x is { z: DeliveryZone; v: { ok: true; value: ZoneArea } } => x.v.ok);
  const out: Overlap[] = [];
  for (let i = 0; i < usable.length; i++) {
    for (let j = i + 1; j < usable.length; j++) {
      const a = usable[i]!;
      const b = usable[j]!;
      if (areasIntersect(a.v.value, b.v.value)) out.push({ a: a.z, b: b.z, samePriority: a.z.priority === b.z.priority });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Recargos
// ---------------------------------------------------------------------------

export const DAY_LABELS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"] as const;
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

export type SurchargeRow = {
  name: string;
  amount_usd_cents: number;
  days: number[];
  starts_at: string | null;
  ends_at: string | null;
  zone_id: string | null;
  is_active: boolean;
};

/**
 * @param zones zonas existentes: un recargo no puede asociarse a una zona
 *   inexistente ni a una gratuita (la convertiría en pagada).
 */
export function parseSurchargeForm(f: Fields, days: string[], zones: readonly Pick<DeliveryZone, "id" | "pricingMode">[]): RuleResult<{ id: string | null; row: SurchargeRow }> {
  const errors: RuleErrors = {};
  const id = text(f, "id") || null;
  if (id && !UUID.test(id)) errors.id = "Identificador no válido.";
  const name = text(f, "name");
  if (name.length < 1 || name.length > 80) errors.name = "Escribe un nombre de 1 a 80 caracteres.";
  const amount = money(f, "amount", errors, { label: "Importe" });
  if (amount === null && !errors.amount) errors.amount = "Escribe el importe.";
  else if (amount === 0) errors.amount = "El importe debe ser mayor que 0.";

  const dayNums = [...new Set(days.map(Number))].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort();
  if (dayNums.length === 0 || dayNums.length !== new Set(days).size) errors.days = "Elige al menos un día válido.";

  const startsAt = text(f, "startsAt");
  const endsAt = text(f, "endsAt");
  if ((startsAt === "") !== (endsAt === "")) errors.startsAt = "Indica inicio y fin, o deja ambos vacíos (todo el día).";
  else if (startsAt && (!CLOCK.test(startsAt) || !CLOCK.test(endsAt))) errors.startsAt = "Usa el formato HH:MM.";
  else if (startsAt && startsAt === endsAt) errors.startsAt = "El inicio y el fin no pueden ser iguales.";

  const zoneId = text(f, "zoneId") || null;
  if (zoneId) {
    const zone = zones.find((z) => z.id === zoneId);
    if (!zone) errors.zoneId = "La zona no existe.";
    else if (zone.pricingMode === "free") errors.zoneId = "Una zona gratuita no admite recargos.";
  }

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      id,
      row: {
        name,
        amount_usd_cents: amount!,
        days: dayNums,
        starts_at: startsAt || null,
        ends_at: endsAt || null,
        zone_id: zoneId,
        is_active: f.isActive === "on" || f.isActive === "true",
      },
    },
  };
}

/** "21:00:00" (Postgres) → "21:00". */
export const clockInput = (v: string | null) => (v ? v.slice(0, 5) : "");

// ---------------------------------------------------------------------------
// Punto de despacho y configuración
// ---------------------------------------------------------------------------

export type OriginRow = { origin_name: string; origin_address: string; origin_lat: number; origin_lng: number };

export function parseOriginForm(f: Fields): RuleResult<OriginRow> {
  const errors: RuleErrors = {};
  const name = text(f, "originName");
  if (name.length < 1 || name.length > 120) errors.originName = "Escribe un nombre de 1 a 120 caracteres.";
  const address = text(f, "originAddress");
  if (address.length > 300) errors.originAddress = "Máximo 300 caracteres.";
  const lat = decimal(text(f, "originLat"));
  const lng = decimal(text(f, "originLng"));
  if (lat === null || Number.isNaN(lat) || lat < -90 || lat > 90) errors.originLat = "Latitud entre -90 y 90 (ej. 10.492200).";
  if (lng === null || Number.isNaN(lng) || lng < -180 || lng > 180) errors.originLng = "Longitud entre -180 y 180 (ej. -66.852100).";
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { origin_name: name, origin_address: address, origin_lat: roundCoordinate(lat!), origin_lng: roundCoordinate(lng!) } };
}

export type TariffSettingsRow = { max_distance_km: number | null; rounding_step_usd_cents: number };

export function parseTariffSettingsForm(f: Fields): RuleResult<TariffSettingsRow> {
  const errors: RuleErrors = {};
  const maxDistance = km(f, "maxDistanceKm", errors);
  const step = money(f, "roundingStep", errors, { max: 1000, label: "Paso de redondeo" });
  if (step === null && !errors.roundingStep) errors.roundingStep = "Escribe el paso (0,01 = sin redondeo).";
  else if (step !== null && step < 1) errors.roundingStep = "El paso mínimo es 0,01 (sin redondeo).";
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { max_distance_km: maxDistance, rounding_step_usd_cents: step! } };
}

export type ProviderSettingsRow = {
  provider: "google";
  quote_ttl_minutes: number;
  fallback_policy: "manual" | "block";
  daily_route_cap: number;
};

export function parseProviderSettingsForm(f: Fields): RuleResult<ProviderSettingsRow> {
  const errors: RuleErrors = {};
  const provider = text(f, "provider");
  if (provider !== "google") errors.provider = provider === "mapbox" ? "Mapbox todavía no está implementado." : "Proveedor no válido.";
  const ttl = integer(f, "quoteTtlMinutes", errors, 1, 120, "Validez");
  const cap = integer(f, "dailyRouteCap", errors, 0, 100000, "Límite diario");
  const policy = text(f, "fallbackPolicy");
  if (policy !== "manual" && policy !== "block") errors.fallbackPolicy = "Elige una política.";
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { provider: "google", quote_ttl_minutes: ttl, fallback_policy: policy as "manual" | "block", daily_route_cap: cap } };
}

// ---------------------------------------------------------------------------
// Vista previa y calculadora (siempre con el motor de la Fase 3)
// ---------------------------------------------------------------------------

/** Precios de ejemplo de una zona por distancia, sin recargos por horario. */
export function previewDistancePrices(zone: DeliveryZone, config: TariffConfig, distancesKm: readonly number[]) {
  return distancesKm.map((k) => {
    const r = priceForZone({ zone, distanceMeters: Math.round(k * 1000), config, surcharges: [], at: { day: 0, minutes: 0 } });
    return { km: k, status: r.status, feeUsdCents: r.feeUsdCents, rawUsdCents: r.rawUsdCents };
  });
}

export type SimulationInput = {
  point: LatLng;
  /** Solo para simular zonas por distancia: la escribe la persona, no viene de Google */
  manualDistanceMeters: number | null;
  zones: readonly DeliveryZone[];
  surcharges: readonly DeliverySurcharge[];
  config: TariffConfig;
  at: LocalTime;
};

export type Simulation = DeliveryCalculation & {
  /** Siempre "simulation": esta herramienta nunca produce una cotización real */
  kind: "simulation";
  distanceSource: "manual" | "not_needed" | "missing";
};

/**
 * Calculadora del panel. No consulta proveedores, no guarda cotizaciones y
 * no consume cuota: es el motor puro con la distancia que escribe la persona.
 */
export function simulateDelivery(input: SimulationInput): Simulation {
  const point = input.point;
  const withoutDistance = calculateDelivery({ point, zones: input.zones, surcharges: input.surcharges, config: input.config, at: input.at });
  if (withoutDistance.status !== "needs_route") return { ...withoutDistance, kind: "simulation", distanceSource: "not_needed" };
  if (input.manualDistanceMeters === null) return { ...withoutDistance, kind: "simulation", distanceSource: "missing" };
  const r = calculateDelivery({ point, zones: input.zones, surcharges: input.surcharges, config: input.config, at: input.at, distanceMeters: input.manualDistanceMeters });
  return { ...r, kind: "simulation", distanceSource: "manual" };
}
