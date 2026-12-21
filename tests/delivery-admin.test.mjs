// Panel de Entregas (Fase 5): reglas de validación, superposiciones,
// calculadora y barreras de seguridad del código. Sin base ni red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { adminModules, visibleAdminModules, adminSections } from "@/config/navigation";
import {
  findOverlaps,
  parseAreaText,
  parseOriginForm,
  parseProviderSettingsForm,
  parseSurchargeForm,
  parseTariffSettingsForm,
  parseZoneForm,
  previewDistancePrices,
  sensitiveZoneChanges,
  simulateDelivery,
  zoneFromForm,
} from "@/services/delivery/admin-rules";
import { priceForZone } from "@/services/delivery/pricing";

const ROOT = new URL("..", import.meta.url).pathname;
const ring = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d], [a, b]];
const SQUARE = { type: "Polygon", coordinates: [ring(-66.86, 10.485, -66.843, 10.5)] };
const AREA = JSON.stringify(SQUARE);
const CONFIG = { maxDistanceKm: null, roundingStepUsdCents: 1, tariffVersion: 3 };
const ID = "5b4f7c1e-0c1a-4a52-9d8e-111111111111";

const base = (over = {}) => ({ name: "Zona de prueba", description: "", pricingMode: "distance", priority: "0", sortOrder: "0", isActive: "on", area: AREA, base: "1,50", perKm: "0,40", ...over });

// ---------------------------------------------------------------------------
// Acceso
// ---------------------------------------------------------------------------

test("menú: Entregas solo para administradores", () => {
  const m = adminModules.find((x) => x.slug === "entregas");
  assert.deepEqual(m.roles, ["admin"]);
  assert.equal(m.status, "ready");
  assert.ok(visibleAdminModules(["admin"]).some((x) => x.slug === "entregas"));
  for (const role of ["cashier", "kitchen", "driver"]) assert.ok(!visibleAdminModules([role]).some((x) => x.slug === "entregas"), role);
  assert.ok(adminSections.entregas.every((t) => t.roles.length === 1 && t.roles[0] === "admin"));
  assert.equal(adminSections.entregas[0].exact, true, "el resumen no queda marcado en las subpáginas");
});

const files = (dir) =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
const ENTREGAS = join(ROOT, "src/app/admin/entregas");
const COMPONENTS = join(ROOT, "src/components/admin/delivery");

test("acceso denegado en servidor: cada página exige rol admin (no solo el menú)", () => {
  const pages = files(ENTREGAS).filter((f) => f.endsWith("page.tsx"));
  assert.equal(pages.length, 9);
  for (const p of pages) assert.match(readFileSync(p, "utf8"), /await requireStaff\(\["admin"\]\)/, p);
});

test("acceso denegado en servidor: cada acción comprueba el rol admin antes de nada", () => {
  const src = readFileSync(join(ENTREGAS, "actions.ts"), "utf8");
  assert.match(src, /^"use server";/);
  assert.match(src, /authorizeAction\(\["admin"\]\)/);
  const actions = [...src.matchAll(/export async function (\w+)\([^)]*\)[^{]*\{\n([^\n]*)\n([^\n]*)/g)];
  assert.equal(actions.length, 9);
  for (const [, name, first, second] of actions) {
    assert.match(first, /const denied = await adminOnly\(\);/, name);
    assert.match(second, /if \(denied\) return denied;/, name);
  }
  assert.ok(!src.includes("createSupabaseAdminClient"), "nunca con la clave secreta: RLS y auditoría aplican");
});

test("motor desactivado y sin llamadas reales: el panel no toca engine_enabled ni al proveedor", () => {
  const all = [...files(ENTREGAS), ...files(COMPONENTS), join(ROOT, "src/services/delivery/admin-rules.ts"), join(ROOT, "src/services/admin/delivery.admin.ts")];
  for (const f of all) {
    const src = readFileSync(f, "utf8");
    assert.ok(!/engine_enabled\s*:/.test(src), `${f} escribe engine_enabled`);
    assert.ok(!/tariff_version\s*:/.test(src), `${f} escribe tariff_version`);
    assert.ok(!/integrations\/routes["/](google|guards|index)|integrations\/routes"/.test(src), `${f} importa un proveedor de rutas`);
    assert.ok(!src.includes("quote.service"), `${f} usa el servicio de cotización`);
    assert.ok(!/\bfetch\(/.test(src), `${f} hace solicitudes de red`);
  }
  // Las filas que escribe el panel no tienen engine_enabled
  const provider = parseProviderSettingsForm({ provider: "google", quoteTtlMinutes: "15", dailyRouteCap: "500", fallbackPolicy: "manual", engine_enabled: "true", engineEnabled: "on" });
  assert.ok(provider.ok);
  assert.deepEqual(Object.keys(provider.value).sort(), ["daily_route_cap", "fallback_policy", "provider", "quote_ttl_minutes"]);
});

// ---------------------------------------------------------------------------
// Zonas
// ---------------------------------------------------------------------------

test("zona por distancia: crea la fila con tarifas en centavos y el rectángulo del polígono", () => {
  const r = parseZoneForm(base({ minFee: "2", maxFee: "8", maxDistanceKm: "7,5", zoneSurcharge: "0,30" }));
  assert.ok(r.ok, JSON.stringify(r.errors));
  const row = r.value.row;
  assert.equal(r.value.id, null);
  assert.equal(row.pricing_mode, "distance");
  assert.equal(row.base_usd_cents, 150);
  assert.equal(row.per_km_usd_cents, 40);
  assert.equal(row.min_fee_usd_cents, 200);
  assert.equal(row.max_fee_usd_cents, 800);
  assert.equal(row.surcharge_usd_cents, 30);
  assert.equal(row.max_distance_km, 7.5);
  assert.deepEqual([row.min_lat, row.max_lat, row.min_lng, row.max_lng], [10.485, 10.5, -66.86, -66.843]);
  assert.equal(row.is_active, true);
});

test("zona por distancia: tarifas obligatorias y coherentes", () => {
  const r = parseZoneForm(base({ base: "", perKm: "" }));
  assert.ok(!r.ok);
  assert.ok(r.errors.base && r.errors.perKm);
  assert.ok(parseZoneForm(base({ minFee: "9", maxFee: "3" })).errors.minFee);
  assert.ok(parseZoneForm(base({ maxDistanceKm: "0" })).errors.maxDistanceKm);
  assert.ok(parseZoneForm(base({ maxDistanceKm: "250" })).errors.maxDistanceKm);
  assert.ok(parseZoneForm(base({ base: "abc" })).errors.base);
  assert.ok(parseZoneForm(base({ perKm: "2000" })).errors.perKm, "máximo 1000 USD por km");
  assert.ok(parseZoneForm(base({ area: "" })).errors.area, "necesita polígono");
});

test("zona gratuita: siempre 0 y sin tarifas", () => {
  const ok = parseZoneForm(base({ pricingMode: "free", base: "", perKm: "" }));
  assert.ok(ok.ok);
  assert.equal(ok.value.row.fee_usd_cents, 0, "0 también para el checkout actual");
  assert.equal(ok.value.row.fee_ves_cents, 0);
  assert.equal(ok.value.row.base_usd_cents, null);
  const bad = parseZoneForm(base({ pricingMode: "free", base: "1", perKm: "", zoneSurcharge: "1", feeUsd: "2" }));
  assert.ok(!bad.ok);
  assert.ok(bad.errors.base && bad.errors.zoneSurcharge && bad.errors.feeUsd);
  assert.ok(parseZoneForm(base({ pricingMode: "free", base: "", perKm: "", area: "" })).errors.area);
});

test("zona fija: conserva la tarifa fija y es compatible sin polígono", () => {
  const r = parseZoneForm(base({ pricingMode: "fixed", base: "", perKm: "", feeUsd: "3", feeVes: "150,50", area: "" }));
  assert.ok(r.ok, JSON.stringify(r.errors));
  assert.equal(r.value.row.fee_usd_cents, 300);
  assert.equal(r.value.row.fee_ves_cents, 15050);
  assert.equal(r.value.row.area, null);
  assert.equal(r.value.row.min_lat, null);
  const pending = parseZoneForm(base({ pricingMode: "fixed", base: "", perKm: "", area: "" }));
  assert.ok(pending.ok, "sin tarifa = por confirmar, como hoy");
  assert.equal(pending.value.row.fee_usd_cents, null);
  assert.ok(parseZoneForm(base({ pricingMode: "fixed", feeUsd: "3" })).errors.base, "las tarifas por distancia no aplican");
});

test("datos generales: nombre, prioridad, orden, modalidad e id", () => {
  assert.ok(parseZoneForm(base({ name: "" })).errors.name);
  assert.ok(parseZoneForm(base({ name: "x".repeat(81) })).errors.name);
  assert.ok(parseZoneForm(base({ priority: "1001" })).errors.priority);
  assert.ok(parseZoneForm(base({ priority: "1.5" })).errors.priority);
  assert.ok(parseZoneForm(base({ sortOrder: "" })).errors.sortOrder);
  assert.ok(parseZoneForm(base({ pricingMode: "otra" })).errors.pricingMode);
  assert.ok(parseZoneForm(base({ id: "no-es-uuid" })).errors.id);
  const edit = parseZoneForm(base({ id: ID, priority: "-5", isActive: undefined }));
  assert.equal(edit.value.id, ID);
  assert.equal(edit.value.row.priority, -5);
  assert.equal(edit.value.row.is_active, false);
});

test("GeoJSON: se valida antes de guardar con mensajes claros", () => {
  const cases = [
    ["{no json", "No es JSON válido."],
    [JSON.stringify({ type: "Point", coordinates: [-66.85, 10.49] }), "Solo se aceptan"],
    [JSON.stringify({ type: "Polygon", coordinates: [[[-66.86, 10.48], [-66.84, 10.48], [-66.84, 10.5], [-66.86, 10.5]]] }), "no está cerrado"],
    [JSON.stringify({ type: "Polygon", coordinates: [[[-66.86, 10.48], [-66.84, 10.5], [-66.84, 10.48], [-66.86, 10.5], [-66.86, 10.48]]] }), "se cruzan"],
    [JSON.stringify({ type: "Polygon", coordinates: [[[10.48, -66.86], [10.5, -66.86], [10.5, -66.84], [10.48, -66.84], [10.48, -66.86]]] }), null],
    [JSON.stringify({ type: "Polygon", coordinates: [[[-66.86, 95], [-66.84, 95], [-66.84, 96], [-66.86, 95]]] }), "[longitud, latitud]"],
  ];
  for (const [text, msg] of cases) {
    const r = parseAreaText(text);
    if (msg === null) continue; // lat/lng invertidos pero en rango: válido geométricamente (se ve en el esquema)
    assert.equal(r.ok, false, text);
    assert.ok(r.error.includes(msg), `${r.error} ⊄ ${msg}`);
    assert.ok(parseZoneForm(base({ area: text })).errors.area);
  }
  // Feature y FeatureCollection con un solo polígono
  assert.ok(parseAreaText(JSON.stringify({ type: "Feature", properties: {}, geometry: SQUARE })).ok);
  assert.ok(parseAreaText(JSON.stringify({ type: "FeatureCollection", features: [{ type: "Feature", geometry: SQUARE }] })).ok);
  assert.equal(parseAreaText(JSON.stringify({ type: "FeatureCollection", features: [{ geometry: SQUARE }, { geometry: SQUARE }] })).ok, false);
  assert.deepEqual(parseAreaText("   "), { ok: true, value: null });
});

test("cambios que piden confirmación: tarifas, prioridad, estado, cobertura", () => {
  const saved = parseZoneForm(base()).value.row;
  const zone = zoneFromForm(ID, saved);
  assert.deepEqual(sensitiveZoneChanges(zone, saved), [], "sin cambios, no hay nada que confirmar");
  const next = parseZoneForm(base({ priority: "5", perKm: "0,50", isActive: "" , area: JSON.stringify({ type: "Polygon", coordinates: [ring(-66.87, 10.485, -66.843, 10.5)] }) })).value.row;
  const changes = sensitiveZoneChanges(zone, next);
  assert.deepEqual(changes.map((c) => c.field).sort(), ["area", "is_active", "per_km_usd_cents", "priority"]);
  assert.deepEqual(changes.find((c) => c.field === "priority"), { field: "priority", label: "Prioridad", before: "0", after: "5" });
  assert.deepEqual(changes.find((c) => c.field === "per_km_usd_cents").after, "0,50\u00a0USD", "formato único: cifra y luego la moneda");
});

// ---------------------------------------------------------------------------
// Superposiciones y prioridades
// ---------------------------------------------------------------------------

test("superposiciones: cruce, borde compartido, contenida, separadas e inactivas", () => {
  const z = (id, area, priority = 0, isActive = true) => ({ ...zoneFromForm(id, parseZoneForm(base({ area: JSON.stringify(area) })).value.row), priority, isActive });
  const poly = (a, b, c, d) => ({ type: "Polygon", coordinates: [ring(a, b, c, d)] });
  const A = z("A", poly(-66.9, 10.4, -66.8, 10.5), 1);
  const cross = z("cross", poly(-66.85, 10.45, -66.7, 10.6), 1);
  const touch = z("touch", poly(-66.8, 10.4, -66.7, 10.5), 2);
  const inside = z("inside", poly(-66.88, 10.42, -66.86, 10.44), 5);
  const far = z("far", poly(-67.5, 10.0, -67.4, 10.1), 1);
  const off = z("off", poly(-66.89, 10.41, -66.81, 10.49), 1, false);
  const pairs = findOverlaps([A, cross, touch, inside, far, off]).map((o) => `${o.a.id}-${o.b.id}:${o.samePriority}`).sort();
  assert.deepEqual(pairs, ["A-cross:true", "A-inside:false", "A-touch:false", "cross-touch:false"]);
});

// ---------------------------------------------------------------------------
// Recargos
// ---------------------------------------------------------------------------

test("recargos: importe, días, horario y zona compatibles", () => {
  const zones = [{ id: ID, pricingMode: "distance" }, { id: "5b4f7c1e-0c1a-4a52-9d8e-222222222222", pricingMode: "free" }];
  const s = (over = {}, days = ["5", "6"]) => parseSurchargeForm({ name: "Nocturno", amount: "0,75", startsAt: "22:00", endsAt: "02:00", isActive: "on", ...over }, days, zones);
  const ok = s();
  assert.ok(ok.ok, JSON.stringify(ok.errors));
  assert.deepEqual(ok.value.row, { name: "Nocturno", amount_usd_cents: 75, days: [5, 6], starts_at: "22:00", ends_at: "02:00", zone_id: null, is_active: true });
  assert.ok(s({ zoneId: ID }).ok);
  assert.ok(s({ zoneId: "5b4f7c1e-0c1a-4a52-9d8e-222222222222" }).errors.zoneId.includes("gratuita"));
  assert.ok(s({ zoneId: "5b4f7c1e-0c1a-4a52-9d8e-333333333333" }).errors.zoneId.includes("no existe"));
  assert.ok(s({ amount: "" }).errors.amount);
  assert.ok(s({ amount: "0" }).errors.amount);
  assert.ok(s({ amount: "-1" }).errors.amount);
  assert.ok(s({}, []).errors.days);
  assert.ok(s({}, ["7"]).errors.days);
  assert.ok(s({ endsAt: "" }).errors.startsAt);
  assert.ok(s({ startsAt: "25:00", endsAt: "02:00" }).errors.startsAt);
  assert.ok(s({ startsAt: "10:00", endsAt: "10:00" }).errors.startsAt);
  const allDay = s({ startsAt: "", endsAt: "" }, ["0", "1", "2", "3", "4", "5", "6"]);
  assert.equal(allDay.value.row.starts_at, null);
  assert.equal(allDay.value.row.days.length, 7);
});

// ---------------------------------------------------------------------------
// Punto de despacho y configuración
// ---------------------------------------------------------------------------

test("punto de despacho: coordenadas validadas y redondeadas a 6 decimales", () => {
  const r = parseOriginForm({ originName: "Samurai Rolls", originAddress: "", originLat: "10.492200", originLng: "-66.852100" });
  assert.ok(r.ok);
  assert.deepEqual(r.value, { origin_name: "Samurai Rolls", origin_address: "", origin_lat: 10.4922, origin_lng: -66.8521 });
  assert.equal(parseOriginForm({ originName: "x", originLat: "10.49220049", originLng: "-66.8521" }).value.origin_lat, 10.4922);
  assert.ok(parseOriginForm({ originName: "x", originLat: "91", originLng: "0" }).errors.originLat);
  assert.ok(parseOriginForm({ originName: "x", originLat: "10", originLng: "-181" }).errors.originLng);
  assert.ok(parseOriginForm({ originName: "x", originLat: "diez", originLng: "0" }).errors.originLat);
  assert.ok(parseOriginForm({ originName: "", originLat: "10", originLng: "0" }).errors.originName);
  assert.ok(!("origin_place_id" in r.value), "el Place ID no se edita ni se inventa");
});

test("configuración: redondeo, distancia global y proveedor", () => {
  assert.deepEqual(parseTariffSettingsForm({ roundingStep: "0,25", maxDistanceKm: "" }).value, { max_distance_km: null, rounding_step_usd_cents: 25 });
  assert.deepEqual(parseTariffSettingsForm({ roundingStep: "0,01", maxDistanceKm: "15" }).value, { max_distance_km: 15, rounding_step_usd_cents: 1 });
  assert.ok(parseTariffSettingsForm({ roundingStep: "0", maxDistanceKm: "" }).errors.roundingStep);
  assert.ok(parseTariffSettingsForm({ roundingStep: "", maxDistanceKm: "" }).errors.roundingStep);
  assert.ok(parseTariffSettingsForm({ roundingStep: "11", maxDistanceKm: "" }).errors.roundingStep);
  const p = (over) => parseProviderSettingsForm({ provider: "google", quoteTtlMinutes: "15", dailyRouteCap: "500", fallbackPolicy: "manual", ...over });
  assert.ok(p({}).ok);
  assert.ok(p({ provider: "mapbox" }).errors.provider.includes("no está implementado"));
  assert.ok(p({ quoteTtlMinutes: "0" }).errors.quoteTtlMinutes);
  assert.ok(p({ dailyRouteCap: "-1" }).errors.dailyRouteCap);
  assert.ok(p({ fallbackPolicy: "otra" }).errors.fallbackPolicy);
});

// ---------------------------------------------------------------------------
// Vista previa y calculadora (motor de la Fase 3, sin red)
// ---------------------------------------------------------------------------

test("vista previa: usa el motor de tarifas, no una fórmula propia", () => {
  const zone = zoneFromForm(ID, parseZoneForm(base({ minFee: "2", maxDistanceKm: "10" })).value.row);
  const preview = previewDistancePrices(zone, { ...CONFIG, roundingStepUsdCents: 25 }, [1, 4.2, 12]);
  for (const p of preview) {
    const engine = priceForZone({ zone, distanceMeters: Math.round(p.km * 1000), config: { ...CONFIG, roundingStepUsdCents: 25 }, surcharges: [], at: { day: 0, minutes: 0 } });
    assert.equal(p.feeUsdCents, engine.feeUsdCents);
  }
  assert.deepEqual(preview.map((p) => [p.status, p.feeUsdCents]), [["priced", 200], ["priced", 325], ["out_of_coverage", null]]);
});

test("calculadora: gratuita sin distancia, distancia manual etiquetada, nunca llama a la red", async () => {
  const realFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    throw new Error("la calculadora no debe usar la red");
  };
  try {
    const free = zoneFromForm("free", parseZoneForm(base({ pricingMode: "free", base: "", perKm: "", priority: "10" })).value.row);
    const paid = zoneFromForm("paid", parseZoneForm(base({ area: JSON.stringify({ type: "Polygon", coordinates: [ring(-67.1, 10.4, -66.75, 10.55)] }) })).value.row);
    const night = [{ id: "s1", name: "Nocturno", amountUsdCents: 50, days: [5], startsAt: null, endsAt: null, zoneId: null, isActive: true }];
    const sim = (point, manualDistanceMeters, at = { day: 2, minutes: 720 }) => simulateDelivery({ point, manualDistanceMeters, zones: [paid, free], surcharges: night, config: CONFIG, at });

    const f = sim({ lat: 10.4922, lng: -66.8521 }, null);
    assert.equal(f.kind, "simulation");
    assert.equal(f.status, "free");
    assert.equal(f.feeUsdCents, 0);
    assert.equal(f.distanceSource, "not_needed");
    assert.equal(sim({ lat: 10.4922, lng: -66.8521 }, 9999).distanceMeters, null, "la gratuita ignora la distancia");

    const missing = sim({ lat: 10.48, lng: -66.858 }, null);
    assert.equal(missing.status, "needs_route");
    assert.equal(missing.distanceSource, "missing");
    assert.equal(missing.feeUsdCents, null);

    const manual = sim({ lat: 10.48, lng: -66.858 }, 4200, { day: 5, minutes: 600 });
    assert.equal(manual.distanceSource, "manual");
    assert.equal(manual.status, "priced");
    assert.equal(manual.feeUsdCents, 150 + 168 + 50);
    assert.equal(manual.distanceMeters, 4200);
    assert.equal(manual.breakdown.surcharges_usd_cents, 50);

    assert.equal(sim({ lat: 10.2469, lng: -67.5958 }, 1000).status, "out_of_coverage");
    assert.equal(sim({ lat: 99, lng: 0 }, null).status, "rejected");
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = realFetch;
  }
});
