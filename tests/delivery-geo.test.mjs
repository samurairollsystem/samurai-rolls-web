// Motor geográfico del delivery: validación de coordenadas y polígonos,
// punto en polígono, prioridades y cobertura. Coordenadas reales de Caracas.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bboxOf, haversineMeters, isValidLatLng, pointInArea, validateZoneArea, MAX_ZONE_VERTICES } from "@/lib/geo";
import { resolveZone } from "@/services/delivery/zones";

// Origen aprobado: Samurai Rolls, Chacao
export const ORIGIN = { lat: 10.4922, lng: -66.8521 };
const ring = (minLng, minLat, maxLng, maxLat) => [[minLng, minLat], [maxLng, minLat], [maxLng, maxLat], [minLng, maxLat], [minLng, minLat]];
// Rectángulo alrededor del local (Chacao)
const CHACAO = { type: "Polygon", coordinates: [ring(-66.86, 10.485, -66.843, 10.5)] };
// Área amplia del este de Caracas
const CARACAS = { type: "Polygon", coordinates: [ring(-67.1, 10.4, -66.75, 10.55)] };
const zone = (id, over = {}) => ({
  id, name: id, isActive: true, pricingMode: "distance", priority: 0, sortOrder: 0, area: CARACAS,
  feeUsdCents: null, baseUsdCents: 150, perKmUsdCents: 40, surchargeUsdCents: null, minFeeUsdCents: null, maxFeeUsdCents: null, maxDistanceKm: null,
  ...over,
});
const FREE = zone("chacao-gratis", { pricingMode: "free", priority: 10, area: CHACAO, baseUsdCents: null, perKmUsdCents: null });
const PAID = zone("caracas-pago");
const LAS_MERCEDES = { lat: 10.48, lng: -66.858 }; // fuera de Chacao, dentro de Caracas
const MARACAY = { lat: 10.2469, lng: -67.5958 }; // fuera de toda zona

test("coordenadas: acepta las reales y rechaza las inválidas", () => {
  assert.equal(isValidLatLng(ORIGIN), true);
  for (const bad of [null, {}, { lat: 91, lng: 0 }, { lat: 0, lng: -181 }, { lat: NaN, lng: 0 }, { lat: "10.49", lng: -66.85 }, { lat: 10, lng: Infinity }]) {
    assert.equal(isValidLatLng(bad), false, JSON.stringify(bad));
  }
});

test("polígonos: válidos y su rectángulo", () => {
  const v = validateZoneArea(CHACAO);
  assert.equal(v.ok, true);
  assert.deepEqual(bboxOf(v.value), { minLat: 10.485, maxLat: 10.5, minLng: -66.86, maxLng: -66.843 });
  const multi = validateZoneArea({ type: "MultiPolygon", coordinates: [CHACAO.coordinates, [ring(-66.9, 10.45, -66.88, 10.47)]] });
  assert.equal(multi.ok, true);
});

test("polígonos inválidos se rechazan con su motivo", () => {
  const cases = [
    [null, "not_object"],
    [{ type: "Point", coordinates: [-66.85, 10.49] }, "unsupported_type"],
    [{ type: "Polygon", coordinates: [] }, "empty"],
    [{ type: "Polygon", coordinates: [[[-66.86, 10.48], [-66.84, 10.48], [-66.86, 10.48]]] }, "ring_too_short"],
    [{ type: "Polygon", coordinates: [[[-66.86, 10.48], [-66.84, 10.48], [-66.84, 10.5], [-66.86, 10.5]]] }, "ring_not_closed"],
    [{ type: "Polygon", coordinates: [[[-66.86, 10.48], [-66.84, 91], [-66.84, 10.5], [-66.86, 10.48]]] }, "bad_position"],
    // "Corbatín": dos lados que se cruzan
    [{ type: "Polygon", coordinates: [[[-66.86, 10.48], [-66.84, 10.5], [-66.84, 10.48], [-66.86, 10.5], [-66.86, 10.48]]] }, "self_intersection"],
    // Todos los vértices alineados
    [{ type: "Polygon", coordinates: [[[-66.86, 10.48], [-66.85, 10.48], [-66.84, 10.48], [-66.86, 10.48]]] }, "zero_area"],
    [{ type: "Polygon", coordinates: [[[179.9, 10], [-179.9, 10], [-179.9, 11], [179.9, 11], [179.9, 10]]] }, "crosses_antimeridian"],
  ];
  for (const [area, issue] of cases) {
    const v = validateZoneArea(area);
    assert.equal(v.ok, false, JSON.stringify(area));
    assert.equal(v.issue, issue, JSON.stringify(area));
  }
  // Más vértices de los permitidos (círculo de 600 lados)
  const many = Array.from({ length: MAX_ZONE_VERTICES + 100 }, (_, i) => {
    const a = (2 * Math.PI * i) / (MAX_ZONE_VERTICES + 100);
    return [-66.85 + 0.01 * Math.cos(a), 10.49 + 0.01 * Math.sin(a)];
  });
  assert.equal(validateZoneArea({ type: "Polygon", coordinates: [[...many, many[0]]] }).issue, "too_many_vertices");
});

test("punto dentro, fuera, en el borde y en un vértice", () => {
  const area = validateZoneArea(CHACAO).value;
  assert.equal(pointInArea(ORIGIN, area), true, "el local está dentro");
  assert.equal(pointInArea(LAS_MERCEDES, area), false, "Las Mercedes queda fuera");
  assert.equal(pointInArea({ lat: 10.485, lng: -66.85 }, area), true, "sobre el borde sur cuenta como dentro");
  assert.equal(pointInArea({ lat: 10.5, lng: -66.86 }, area), true, "sobre un vértice cuenta como dentro");
  assert.equal(pointInArea({ lat: 10.4849, lng: -66.85 }, area), false, "a ~11 m por fuera del borde");
});

test("polígono con hueco y multipolígono", () => {
  const withHole = validateZoneArea({ type: "Polygon", coordinates: [ring(-66.9, 10.45, -66.8, 10.55), ring(-66.86, 10.485, -66.843, 10.5)] }).value;
  assert.equal(pointInArea(ORIGIN, withHole), false, "dentro del hueco = fuera de la zona");
  assert.equal(pointInArea(LAS_MERCEDES, withHole), true);
  assert.equal(pointInArea({ lat: 10.485, lng: -66.85 }, withHole), true, "el borde del hueco es borde de la zona");
  const multi = validateZoneArea({ type: "MultiPolygon", coordinates: [CHACAO.coordinates, [ring(-66.9, 10.45, -66.88, 10.47)]] }).value;
  assert.equal(pointInArea({ lat: 10.46, lng: -66.89 }, multi), true);
  assert.equal(pointInArea(LAS_MERCEDES, multi), false);
});

test("zona gratuita: punto dentro y punto fuera", () => {
  const r = resolveZone(ORIGIN, [FREE]);
  assert.equal(r.status, "matched");
  assert.equal(r.zone.id, "chacao-gratis");
  assert.equal(resolveZone(LAS_MERCEDES, [FREE]).status, "out_of_coverage");
});

test("zonas superpuestas: gana la de mayor prioridad", () => {
  const r = resolveZone(ORIGIN, [PAID, FREE]);
  assert.equal(r.status, "matched");
  assert.equal(r.zone.id, "chacao-gratis");
  assert.deepEqual(r.candidates.map((z) => z.id), ["chacao-gratis", "caracas-pago"]);
  assert.equal(resolveZone(LAS_MERCEDES, [PAID, FREE]).zone.id, "caracas-pago");
});

test("prioridades iguales: el motor no elige y lo informa", () => {
  const r = resolveZone(ORIGIN, [PAID, { ...FREE, priority: 0 }]);
  assert.equal(r.status, "ambiguous");
  assert.deepEqual(r.candidates.map((z) => z.id).sort(), ["caracas-pago", "chacao-gratis"]);
  // Si el empate es por debajo de la ganadora, no importa
  const third = zone("otra", { priority: 0 });
  assert.equal(resolveZone(ORIGIN, [PAID, third, FREE]).zone.id, "chacao-gratis");
});

test("zona inactiva, sin polígono o con polígono inválido: se ignora y se informa", () => {
  const r = resolveZone(ORIGIN, [{ ...FREE, isActive: false }, PAID]);
  assert.equal(r.zone.id, "caracas-pago");
  assert.deepEqual(r.skipped, [{ zoneId: "chacao-gratis", reason: "inactive" }]);
  const legacy = zone("vieja-fija", { pricingMode: "fixed", area: null, feeUsdCents: 200 });
  const broken = zone("rota", { area: { type: "Polygon", coordinates: [[[-66.86, 10.48], [-66.84, 10.48]]] }, priority: 99 });
  const r2 = resolveZone(ORIGIN, [legacy, broken, PAID]);
  assert.equal(r2.zone.id, "caracas-pago");
  assert.deepEqual(r2.skipped.map((s) => [s.zoneId, s.reason]), [["vieja-fija", "no_area"], ["rota", "invalid_area"]]);
});

test("destino fuera de cobertura y coordenadas inválidas", () => {
  assert.equal(resolveZone(MARACAY, [FREE, PAID]).status, "out_of_coverage");
  assert.equal(resolveZone({ lat: 120, lng: -66.85 }, [FREE, PAID]).status, "invalid_destination");
  assert.equal(resolveZone(ORIGIN, []).status, "out_of_coverage");
});

test("línea recta (haversine): solo referencia, con valores conocidos", () => {
  const oneDegree = haversineMeters({ lat: 10, lng: -66.85 }, { lat: 11, lng: -66.85 });
  assert.ok(Math.abs(oneDegree - 111_195) < 50, String(oneDegree));
  assert.equal(haversineMeters(ORIGIN, ORIGIN), 0);
  const toMercedes = haversineMeters(ORIGIN, LAS_MERCEDES);
  assert.ok(toMercedes > 1_450 && toMercedes < 1_550, String(toMercedes));
});
