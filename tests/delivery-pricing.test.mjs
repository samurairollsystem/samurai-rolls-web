// Motor tarifario del delivery. Los valores de tarifa son de PRUEBA: el
// propietario todavía no definió las tarifas reales.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applicableSurcharges,
  calculateDelivery,
  caracasLocalTime,
  priceForZone,
  QUOTE_STATUS,
  requiresRoute,
  validateZoneTariff,
} from "@/services/delivery/pricing";
import { surchargeFromRow, tariffConfigFromRow, zoneFromRow } from "@/services/delivery/types";

const ORIGIN = { lat: 10.4922, lng: -66.8521 };
const LAS_MERCEDES = { lat: 10.48, lng: -66.858 };
const ring = (minLng, minLat, maxLng, maxLat) => [[minLng, minLat], [maxLng, minLat], [maxLng, maxLat], [minLng, maxLat], [minLng, minLat]];
const CHACAO = { type: "Polygon", coordinates: [ring(-66.86, 10.485, -66.843, 10.5)] };
const CARACAS = { type: "Polygon", coordinates: [ring(-67.1, 10.4, -66.75, 10.55)] };

const zone = (over = {}) => ({
  id: "caracas", name: "Caracas", isActive: true, pricingMode: "distance", priority: 0, sortOrder: 0, area: CARACAS,
  feeUsdCents: null, baseUsdCents: 150, perKmUsdCents: 40, surchargeUsdCents: null, minFeeUsdCents: null, maxFeeUsdCents: null, maxDistanceKm: null,
  ...over,
});
const FREE = zone({ id: "chacao", name: "Chacao", pricingMode: "free", priority: 10, area: CHACAO, baseUsdCents: null, perKmUsdCents: null });
const CONFIG = { maxDistanceKm: null, roundingStepUsdCents: 1, tariffVersion: 7 };
const FRIDAY_NIGHT = { day: 5, minutes: 22 * 60 }; // viernes 22:00
const TUESDAY_NOON = { day: 2, minutes: 12 * 60 };
const price = (z, distanceMeters, over = {}) =>
  priceForZone({ zone: z, distanceMeters, config: { ...CONFIG, ...over.config }, surcharges: over.surcharges ?? [], at: over.at ?? TUESDAY_NOON });

const deepFreeze = (o) => {
  if (o && typeof o === "object" && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o)) deepFreeze(v);
  }
  return o;
};

test("zona gratuita: siempre 0, sin ruta, sin recargos, sin importar la distancia", () => {
  const night = [{ id: "s1", name: "Nocturno", amountUsdCents: 75, days: [0, 1, 2, 3, 4, 5, 6], startsAt: null, endsAt: null, zoneId: null, isActive: true }];
  for (const d of [undefined, 0, 4200, 999_999, -5]) {
    const r = price(FREE, d, { surcharges: night, at: FRIDAY_NIGHT });
    assert.equal(r.status, "free");
    assert.equal(r.quoteStatus, "free");
    assert.equal(r.feeUsdCents, 0);
    assert.deepEqual(r.surcharges, []);
  }
  assert.equal(requiresRoute(FREE), false);
  const full = calculateDelivery({ point: ORIGIN, zones: [zone(), FREE], config: CONFIG, surcharges: night, at: FRIDAY_NIGHT });
  assert.equal(full.status, "free");
  assert.equal(full.zone.id, "chacao");
  assert.equal(full.breakdown.fee_usd_cents, 0);
});

test("una zona gratuita con tarifas cargadas es configuración inválida (no se cobra)", () => {
  const r = price({ ...FREE, surchargeUsdCents: 50 }, 4200);
  assert.equal(r.status, "invalid_config");
  assert.equal(r.quoteStatus, "unverified");
  assert.deepEqual(r.issues, ["free_with_rates"]);
  assert.equal(r.feeUsdCents, null);
});

test("punto fuera de la zona gratuita cae en la zona de pago", () => {
  const r = calculateDelivery({ point: LAS_MERCEDES, zones: [zone(), FREE], config: CONFIG, surcharges: [], at: TUESDAY_NOON, distanceMeters: 4200 });
  assert.equal(r.status, "priced");
  assert.equal(r.zone.id, "caracas");
});

test("zona por distancia: base + km × precio por km", () => {
  const r = price(zone(), 4200);
  assert.equal(r.status, "priced");
  assert.equal(r.quoteStatus, "verified");
  assert.equal(r.reason, "distance_rate");
  assert.equal(r.baseUsdCents, 150);
  assert.equal(r.distanceUsdCents, 168); // 4,2 km × 40
  assert.equal(r.rawUsdCents, 318);
  assert.equal(r.feeUsdCents, 318);
  assert.equal(r.breakdown.distance_km, 4.2);
  assert.equal(r.breakdown.tariff_version, 7);
  assert.equal(requiresRoute(zone()), true);
});

test("redondeo del importe por distancia al centavo más cercano", () => {
  assert.equal(price(zone({ perKmUsdCents: 33 }), 1234).distanceUsdCents, 41); // 40,722 → 41
  assert.equal(price(zone({ perKmUsdCents: 33 }), 1515).distanceUsdCents, 50); // 49,995 → 50
});

test("precio mínimo", () => {
  const r = price(zone({ minFeeUsdCents: 200 }), 500); // 150 + 20 = 170
  assert.equal(r.rawUsdCents, 170);
  assert.equal(r.feeUsdCents, 200);
});

test("precio máximo", () => {
  const r = price(zone({ maxFeeUsdCents: 800 }), 30_000); // 150 + 1200 = 1350
  assert.equal(r.rawUsdCents, 1350);
  assert.equal(r.feeUsdCents, 800);
});

test("redondeo hacia arriba al paso configurado, sin pasar del máximo", () => {
  assert.equal(price(zone(), 4200, { config: { roundingStepUsdCents: 25 } }).feeUsdCents, 325); // 318 → 325
  assert.equal(price(zone(), 4375, { config: { roundingStepUsdCents: 25 } }).feeUsdCents, 325); // 325 exacto
  assert.equal(price(zone(), 4200, { config: { roundingStepUsdCents: 1 } }).feeUsdCents, 318); // paso 1 = sin redondeo
  // máximo 790 y paso 25: el redondeo no puede subirlo a 800
  assert.equal(price(zone({ maxFeeUsdCents: 790 }), 30_000, { config: { roundingStepUsdCents: 25 } }).feeUsdCents, 790);
});

test("recargos: de la zona, por horario y por zona específica", () => {
  const surcharges = [
    { id: "noche", name: "Nocturno", amountUsdCents: 50, days: [5, 6], startsAt: "21:00", endsAt: "23:59", zoneId: null, isActive: true },
    { id: "lluvia", name: "Lluvia", amountUsdCents: 100, days: [0, 1, 2, 3, 4, 5, 6], startsAt: null, endsAt: null, zoneId: null, isActive: false },
    { id: "otra", name: "Solo otra zona", amountUsdCents: 999, days: [5], startsAt: null, endsAt: null, zoneId: "otra-zona", isActive: true },
    { id: "este", name: "Solo esta zona", amountUsdCents: 20, days: [5], startsAt: null, endsAt: null, zoneId: "caracas", isActive: true },
  ];
  const r = price(zone({ surchargeUsdCents: 30 }), 4200, { surcharges, at: FRIDAY_NIGHT });
  assert.deepEqual(r.surcharges.map((s) => [s.id, s.amountUsdCents]), [[null, 30], ["noche", 50], ["este", 20]]);
  assert.equal(r.surchargesUsdCents, 100);
  assert.equal(r.feeUsdCents, 318 + 100);
  const day = price(zone({ surchargeUsdCents: 30 }), 4200, { surcharges, at: TUESDAY_NOON });
  assert.equal(day.surchargesUsdCents, 30, "a mediodía del martes solo aplica el recargo de la zona");
});

test("recargo que cruza la medianoche cuenta para el día en que empezó", () => {
  const overnight = [{ id: "madrugada", name: "Madrugada", amountUsdCents: 60, days: [5], startsAt: "22:00", endsAt: "02:00", zoneId: null, isActive: true }];
  assert.equal(applicableSurcharges(overnight, "caracas", { day: 5, minutes: 23 * 60 }).length, 1, "viernes 23:00");
  assert.equal(applicableSurcharges(overnight, "caracas", { day: 6, minutes: 60 }).length, 1, "sábado 01:00 (viene del viernes)");
  assert.equal(applicableSurcharges(overnight, "caracas", { day: 6, minutes: 23 * 60 }).length, 0, "sábado 23:00 no");
  assert.equal(applicableSurcharges(overnight, "caracas", { day: 5, minutes: 60 }).length, 0, "viernes 01:00 no (venía del jueves)");
  const broken = [{ ...overnight[0], startsAt: "25:00" }];
  assert.equal(applicableSurcharges(broken, "caracas", { day: 5, minutes: 23 * 60 }).length, 0, "franja mal escrita: no se cobra");
});

test("hora de Caracas para los recargos", () => {
  assert.deepEqual(caracasLocalTime(new Date("2026-12-19T02:30:00Z")), { day: 5, minutes: 22 * 60 + 30 }); // viernes 22:30
  assert.deepEqual(caracasLocalTime(new Date("2026-12-16T16:05:00Z")), { day: 3, minutes: 12 * 60 + 5 }); // miércoles 12:05
});

test("distancia máxima: de la zona, global y la más estricta", () => {
  assert.equal(price(zone({ maxDistanceKm: 5 }), 5000).status, "priced", "justo en el límite");
  const over = price(zone({ maxDistanceKm: 5 }), 5001);
  assert.equal(over.status, "out_of_coverage");
  assert.equal(over.reason, "over_max_distance");
  assert.equal(over.feeUsdCents, null);
  assert.equal(price(zone({ maxDistanceKm: 5 }), 3500, { config: { maxDistanceKm: 3 } }).status, "out_of_coverage", "la global es más estricta");
  assert.equal(price(zone(), 12_000, { config: { maxDistanceKm: 10 } }).breakdown.max_distance_km, 10);
});

test("zona fija: conserva su tarifa actual, sin distancia ni recargos", () => {
  const fixed = zone({ id: "fija", pricingMode: "fixed", feeUsdCents: 200, baseUsdCents: null, perKmUsdCents: null });
  const surcharges = [{ id: "noche", name: "Nocturno", amountUsdCents: 50, days: [5], startsAt: null, endsAt: null, zoneId: null, isActive: true }];
  const r = price(fixed, undefined, { surcharges, at: FRIDAY_NIGHT });
  assert.equal(r.status, "priced");
  assert.equal(r.reason, "fixed_rate");
  assert.equal(r.feeUsdCents, 200);
  assert.equal(r.distanceMeters, null);
  assert.equal(requiresRoute(fixed), false);
  const noFee = price({ ...fixed, feeUsdCents: null }, undefined);
  assert.equal(noFee.status, "invalid_config");
  assert.deepEqual(noFee.issues, ["fixed_without_fee"]);
});

test("sin distancia se pide la ruta; una distancia inválida no se usa", () => {
  const r = price(zone(), undefined);
  assert.equal(r.status, "needs_route");
  assert.equal(r.quoteStatus, "unverified");
  for (const d of [-1, 4200.5, NaN, 500_001]) {
    const bad = price(zone(), d);
    assert.equal(bad.status, "invalid_config", String(d));
    assert.equal(bad.reason, "invalid_distance");
    assert.equal(bad.feeUsdCents, null);
  }
});

test("configuración tarifaria inválida: no se inventa un precio", () => {
  assert.deepEqual(validateZoneTariff(zone({ perKmUsdCents: null })), ["missing_rates"]);
  assert.deepEqual(validateZoneTariff(zone({ minFeeUsdCents: 900, maxFeeUsdCents: 200 })), ["min_above_max"]);
  assert.deepEqual(validateZoneTariff(zone({ baseUsdCents: -1 })), ["negative_amount"]);
  assert.deepEqual(validateZoneTariff(zone({ baseUsdCents: 1.5 })), ["negative_amount"]);
  assert.deepEqual(validateZoneTariff(zone({ maxDistanceKm: 0 })), ["bad_max_distance"]);
  const r = price(zone({ perKmUsdCents: null }), 4200);
  assert.equal(r.status, "invalid_config");
  assert.equal(r.feeUsdCents, null);
  assert.equal(price(zone(), 4200, { config: { roundingStepUsdCents: 0 } }).reason, "invalid_tariff_config");
});

test("destino fuera de cobertura, coordenadas inválidas y zonas empatadas", () => {
  const base = { zones: [zone(), FREE], config: CONFIG, surcharges: [], at: TUESDAY_NOON };
  const out = calculateDelivery({ ...base, point: { lat: 10.2469, lng: -67.5958 } });
  assert.equal(out.status, "out_of_coverage");
  assert.equal(out.reason, "no_zone");
  assert.equal(out.zone, null);
  const bad = calculateDelivery({ ...base, point: { lat: "x", lng: 0 } });
  assert.equal(bad.status, "rejected");
  assert.equal(bad.quoteStatus, "rejected");
  const tie = calculateDelivery({ ...base, zones: [zone(), { ...FREE, priority: 0 }], point: ORIGIN });
  assert.equal(tie.status, "ambiguous_zone");
  assert.equal(tie.quoteStatus, "unverified");
  assert.deepEqual([...tie.conflictingZoneIds].sort(), ["caracas", "chacao"]);
});

test("los estados del motor se traducen a los de delivery_quotes", () => {
  assert.deepEqual(QUOTE_STATUS, {
    free: "free", priced: "verified", out_of_coverage: "out_of_coverage", rejected: "rejected",
    needs_route: "unverified", invalid_config: "unverified", ambiguous_zone: "unverified",
  });
});

test("estructura del resultado: importes en centavos enteros y desglose completo", () => {
  const surcharges = [{ id: "noche", name: "Nocturno", amountUsdCents: 50, days: [5], startsAt: null, endsAt: null, zoneId: null, isActive: true }];
  const r = calculateDelivery({ point: LAS_MERCEDES, zones: [zone({ surchargeUsdCents: 30, minFeeUsdCents: 200, maxFeeUsdCents: 900 })], config: { ...CONFIG, roundingStepUsdCents: 25 }, surcharges, at: FRIDAY_NIGHT, distanceMeters: 4321 });
  for (const k of ["baseUsdCents", "perKmUsdCents", "distanceUsdCents", "surchargesUsdCents", "rawUsdCents", "feeUsdCents"]) {
    assert.ok(Number.isSafeInteger(r[k]), `${k} = ${r[k]}`);
  }
  for (const k of ["rule", "status", "reason", "zone", "distance_m", "distance_km", "base_usd_cents", "per_km_usd_cents", "distance_usd_cents",
    "surcharges", "surcharges_usd_cents", "raw_usd_cents", "after_limits_usd_cents", "min_usd_cents", "max_usd_cents", "max_distance_km",
    "rounding_step_usd_cents", "tariff_version", "fee_usd_cents"]) {
    assert.ok(k in r.breakdown, `falta ${k} en el desglose`);
  }
  assert.deepEqual(r.breakdown.zone, { id: "caracas", name: "Caracas", pricing_mode: "distance", priority: 0 });
  assert.equal(r.breakdown.fee_usd_cents, r.feeUsdCents);
  // El desglose cabe en un JSON y vuelve igual
  assert.deepEqual(JSON.parse(JSON.stringify(r.breakdown)), r.breakdown);
});

test("las funciones no modifican sus entradas", () => {
  const zones = deepFreeze([zone({ surchargeUsdCents: 30, minFeeUsdCents: 200, maxFeeUsdCents: 900 }), FREE]);
  const surcharges = deepFreeze([{ id: "noche", name: "Nocturno", amountUsdCents: 50, days: [5], startsAt: "21:00", endsAt: "02:00", zoneId: null, isActive: true }]);
  const config = deepFreeze({ ...CONFIG, roundingStepUsdCents: 25, maxDistanceKm: 20 });
  const point = deepFreeze({ ...LAS_MERCEDES });
  const at = deepFreeze({ ...FRIDAY_NIGHT });
  const snapshot = JSON.stringify({ zones, surcharges, config, point, at });
  // Con objetos congelados, cualquier escritura lanzaría un error (módulos en modo estricto)
  const r1 = calculateDelivery({ point, zones, config, surcharges, at, distanceMeters: 4200 });
  const r2 = calculateDelivery({ point: deepFreeze({ ...ORIGIN }), zones, config, surcharges, at, distanceMeters: 4200 });
  priceForZone({ zone: zones[0], distanceMeters: 4200, config, surcharges, at });
  applicableSurcharges(surcharges, "caracas", at);
  validateZoneTariff(zones[0]);
  assert.equal(JSON.stringify({ zones, surcharges, config, point, at }), snapshot);
  // Resultados independientes: cambiar uno no altera el otro ni las entradas
  r1.surcharges.push({ id: "x", name: "x", amountUsdCents: 1 });
  assert.notEqual(r2.surcharges, r1.surcharges);
  assert.equal(JSON.stringify(surcharges), JSON.stringify(JSON.parse(snapshot).surcharges));
});

test("conversión desde las filas de la base (tipos regenerados)", () => {
  const z = zoneFromRow({
    id: "z1", name: "Altamira", description: "", fee_usd_cents: null, fee_ves_cents: null, is_active: true, sort_order: 2,
    created_at: "", updated_at: "", pricing_mode: "distance", priority: 5, area: CARACAS, min_lat: 10.4, max_lat: 10.55, min_lng: -67.1, max_lng: -66.75,
    base_usd_cents: 150, per_km_usd_cents: 40, surcharge_usd_cents: null, min_fee_usd_cents: 200, max_fee_usd_cents: 800, max_distance_km: "12.50",
  });
  assert.equal(z.maxDistanceKm, 12.5, "numeric llega como texto o número: se convierte");
  assert.equal(z.pricingMode, "distance");
  const s = surchargeFromRow({ id: "s", name: "N", amount_usd_cents: 50, days: [5, 6], starts_at: "21:00:00", ends_at: "23:59:00", zone_id: null, is_active: true, created_at: "", updated_at: "" });
  assert.deepEqual(applicableSurcharges([s], "z1", { day: 6, minutes: 22 * 60 }).map((x) => x.id), ["s"], "acepta HH:MM:SS de Postgres");
  const c = tariffConfigFromRow({ max_distance_km: null, rounding_step_usd_cents: 1, tariff_version: 3 });
  assert.deepEqual(c, { maxDistanceKm: null, roundingStepUsdCents: 1, tariffVersion: 3 });
});
