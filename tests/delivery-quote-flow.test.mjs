// Flujo de cotización con proveedor SIMULADO: qué zonas llaman a la ruta,
// qué se guarda (sin contenido de Google) y el "costo por confirmar".
import { test } from "node:test";
import assert from "node:assert/strict";
import { runQuoteFlow, PENDING_LABEL } from "@/services/delivery/quote-flow";
import { buildQuoteRecord, providerCallRecords, publicQuote, storableBreakdown } from "@/services/delivery/quote-record";
import { createGoogleRoutesProvider } from "@/integrations/routes/google";
import { skippedRoute } from "@/integrations/routes/types";

const FAKE_KEY = "TEST-ONLY-not-a-real-key-7f3a9c";
const ORIGIN = { lat: 10.4922, lng: -66.8521 };
const CHACAO_POINT = { lat: 10.4925, lng: -66.851 };
const LAS_MERCEDES = { lat: 10.48, lng: -66.858 };
const MARACAY = { lat: 10.2469, lng: -67.5958 };
const ring = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d], [a, b]];
const CHACAO = { type: "Polygon", coordinates: [ring(-66.86, 10.485, -66.843, 10.5)] };
const CARACAS = { type: "Polygon", coordinates: [ring(-67.1, 10.4, -66.75, 10.55)] };
const zone = (over) => ({
  id: "caracas", name: "Caracas", isActive: true, pricingMode: "distance", priority: 0, sortOrder: 0, area: CARACAS,
  feeUsdCents: null, baseUsdCents: 150, perKmUsdCents: 40, surchargeUsdCents: null, minFeeUsdCents: null, maxFeeUsdCents: null, maxDistanceKm: null,
  ...over,
});
const FREE = zone({ id: "chacao", name: "Chacao", pricingMode: "free", priority: 10, area: CHACAO, baseUsdCents: null, perKmUsdCents: null });
const FIXED = zone({ id: "fija", name: "Fija", pricingMode: "fixed", priority: 10, area: CHACAO, feeUsdCents: 200, baseUsdCents: null, perKmUsdCents: null });
const PAID = zone({});
const SETTINGS = { tariff: { maxDistanceKm: null, roundingStepUsdCents: 1, tariffVersion: 4 }, origin: ORIGIN };
const AT = { day: 2, minutes: 12 * 60 };

/** Proveedor simulado que cuenta llamadas. */
function mockProvider(result) {
  const p = {
    name: "google",
    calls: 0,
    async getDrivingDistance(req) {
      p.calls++;
      p.last = req;
      return typeof result === "function" ? result(req) : result;
    },
  };
  return p;
}
const okRoute = (m) => ({ provider: "google", status: "ok", code: "ok", distanceMeters: m, durationMs: 120, requestedAt: "2026-12-20T16:00:00.000Z", attempts: [{ code: "ok", httpStatus: 200, latencyMs: 120 }] });
const flow = (destination, zones, provider, settings = SETTINGS) => runQuoteFlow({ destination, zones, surcharges: [], settings, at: AT, provider });

test("zona gratuita: USD 0 sin llamar al proveedor", async () => {
  const p = mockProvider(okRoute(1000));
  const r = await flow(CHACAO_POINT, [PAID, FREE], p);
  assert.equal(r.outcome, "free");
  assert.equal(r.calculation.feeUsdCents, 0);
  assert.equal(r.route, null);
  assert.equal(p.calls, 0);
});

test("zona fija: su tarifa sin llamar al proveedor", async () => {
  const p = mockProvider(okRoute(1000));
  const r = await flow(CHACAO_POINT, [PAID, FIXED], p);
  assert.equal(r.outcome, "priced");
  assert.equal(r.calculation.feeUsdCents, 200);
  assert.equal(p.calls, 0);
});

test("fuera de cobertura y coordenadas inválidas: rechazo sin llamar", async () => {
  const p = mockProvider(okRoute(1000));
  assert.equal((await flow(MARACAY, [PAID, FREE], p)).outcome, "out_of_coverage");
  assert.equal((await flow({ lat: 200, lng: 0 }, [PAID, FREE], p)).outcome, "rejected");
  assert.equal(p.calls, 0);
});

test("zona por distancia: llama con el origen de la configuración y cotiza con el motor", async () => {
  const p = mockProvider(okRoute(4200));
  const r = await flow(LAS_MERCEDES, [PAID, FREE], p);
  assert.equal(p.calls, 1);
  assert.deepEqual(p.last, { origin: ORIGIN, destination: LAS_MERCEDES });
  assert.equal(r.outcome, "priced");
  assert.equal(r.calculation.feeUsdCents, 318); // 150 + 4,2 × 40: fórmula de la Fase 3
  assert.equal(r.route.code, "ok");
});

test("zona por distancia con el adaptador de Google y fetch simulado", async () => {
  let calls = 0;
  const fetch = async () => {
    calls++;
    return new Response(JSON.stringify({ routes: [{ distanceMeters: 4200 }] }), { status: 200 });
  };
  const google = createGoogleRoutesProvider({ apiKey: FAKE_KEY, fetch });
  const r = await flow(LAS_MERCEDES, [PAID, FREE], google);
  assert.equal(calls, 1);
  assert.equal(r.calculation.feeUsdCents, 318);
});

test("fallback: si el proveedor falla, costo por confirmar (sin distancia ni tarifa estimada)", async () => {
  for (const failure of [
    { provider: "google", status: "failed", code: "timeout", distanceMeters: null, durationMs: 4000, requestedAt: "x", attempts: [{ code: "timeout", httpStatus: null, latencyMs: 4000 }] },
    { provider: "google", status: "failed", code: "quota_exceeded", distanceMeters: null, durationMs: 80, requestedAt: "x", attempts: [{ code: "quota_exceeded", httpStatus: 429, latencyMs: 80 }] },
    { provider: "google", status: "failed", code: "no_route", distanceMeters: null, durationMs: 80, requestedAt: "x", attempts: [{ code: "no_route", httpStatus: 200, latencyMs: 80 }] },
    skippedRoute("google", "not_configured"),
    skippedRoute("google", "blocked"),
    skippedRoute("google", "daily_cap_reached"),
    skippedRoute("mapbox", "not_implemented"),
  ]) {
    const r = await flow(LAS_MERCEDES, [PAID, FREE], mockProvider(failure));
    assert.equal(r.outcome, "pending_confirmation", failure.code);
    assert.equal(r.calculation.quoteStatus, "unverified");
    assert.equal(r.calculation.feeUsdCents, null, "no se cobra una tarifa estimada");
    assert.equal(r.calculation.distanceMeters, null, "no se inventa distancia");
    assert.equal(r.pendingReason, failure.code);
    const pub = publicQuote(r, "q1", null);
    assert.equal(pub.label, PENDING_LABEL);
    assert.equal(pub.label, "Costo por confirmar");
    assert.equal(pub.feeUsdCents, null);
  }
});

test("sin origen activo: costo por confirmar sin llamar", async () => {
  const p = mockProvider(okRoute(4200));
  const r = await flow(LAS_MERCEDES, [PAID], p, { ...SETTINGS, origin: null });
  assert.equal(r.outcome, "pending_confirmation");
  assert.equal(r.pendingReason, "origin_unavailable");
  assert.equal(p.calls, 0);
});

test("si en línea recta ya supera el máximo, fuera de cobertura sin gastar una llamada", async () => {
  const p = mockProvider(okRoute(999));
  const far = { lat: 10.43, lng: -66.98 }; // ~15 km en línea recta, dentro del polígono
  const r = await flow(far, [zone({ maxDistanceKm: 8 })], p);
  assert.equal(r.outcome, "out_of_coverage");
  assert.equal(r.calculation.reason, "over_max_distance");
  assert.equal(p.calls, 0);
  // Por debajo de la cota sí se consulta, y decide la distancia real
  const near = await flow(LAS_MERCEDES, [zone({ maxDistanceKm: 3 })], mockProvider(okRoute(3500)));
  assert.equal(near.outcome, "out_of_coverage", "la distancia REAL por carretera supera 3 km");
});

test("lo guardado no lleva contenido de Google; los importes sí", async () => {
  const r = await flow(LAS_MERCEDES, [PAID, FREE], mockProvider(okRoute(4200)));
  const now = new Date("2026-12-20T16:00:00Z");
  const rec = buildQuoteRecord({ flow: r, addressText: "  Calle Madrid, Las Mercedes  ", visitorHash: "a".repeat(32), tariffVersion: 4, ttlMinutes: 15, now });
  assert.equal(rec.distance_m, null);
  assert.equal(rec.status, "verified");
  assert.equal(rec.provider, "google");
  assert.equal(rec.fee_usd_cents, 318);
  assert.equal(rec.address_text, "Calle Madrid, Las Mercedes");
  assert.equal(rec.expires_at, "2026-12-20T16:15:00.000Z");
  assert.equal(rec.tariff_version, 4);
  assert.ok(!("distance_m" in rec.breakdown) && !("distance_km" in rec.breakdown));
  assert.ok(!JSON.stringify(rec).includes("4200") && !JSON.stringify(rec).includes("4.2"), JSON.stringify(rec.breakdown));
  assert.equal(rec.breakdown.base_usd_cents, 150);
  assert.equal(rec.breakdown.distance_usd_cents, 168);
  assert.equal(rec.breakdown.route_code, "ok");
  // El navegador tampoco recibe la distancia
  const pub = publicQuote(r, "q1", rec.expires_at);
  assert.deepEqual(Object.keys(pub).sort(), ["expiresAt", "feeUsdCents", "label", "outcome", "quoteId", "zoneName"]);
  assert.equal(pub.feeUsdCents, 318);
});

test("registro de llamadas: solo datos técnicos", async () => {
  const route = { provider: "google", status: "ok", code: "ok", distanceMeters: 4200, durationMs: 900, requestedAt: "x", attempts: [{ code: "server_error", httpStatus: 503, latencyMs: 300 }, { code: "ok", httpStatus: 200, latencyMs: 400 }] };
  const rows = providerCallRecords(route, "q1");
  assert.deepEqual(rows, [
    { provider: "google", kind: "route", status: "server_error", latency_ms: 300, quote_id: "q1" },
    { provider: "google", kind: "route", status: "ok", latency_ms: 400, quote_id: "q1" },
  ]);
  for (const row of rows) assert.match(row.status, /^[a-z_]{2,40}$/);
  assert.deepEqual(providerCallRecords(skippedRoute("google", "not_configured"), null), [], "lo que no se envió no cuenta como llamada");
  assert.deepEqual(providerCallRecords(null, null), []);
});

test("pendiente guardable con el esquema actual; zona gratuita también", async () => {
  const pending = await flow(LAS_MERCEDES, [PAID], mockProvider(skippedRoute("google", "timeout")));
  const rec = buildQuoteRecord({ flow: pending, addressText: "", visitorHash: null, tariffVersion: 1, ttlMinutes: 15, now: new Date() });
  assert.equal(rec.status, "unverified");
  assert.equal(rec.fee_usd_cents, null);
  assert.equal(rec.provider, null);
  assert.equal(storableBreakdown(pending).pending_reason, "timeout");
  const free = await flow(CHACAO_POINT, [FREE], mockProvider(okRoute(1)));
  const freeRec = buildQuoteRecord({ flow: free, addressText: "", visitorHash: null, tariffVersion: 1, ttlMinutes: 15, now: new Date() });
  assert.equal(freeRec.status, "free");
  assert.equal(freeRec.fee_usd_cents, 0);
  assert.equal(freeRec.breakdown.route_requested, false);
});

test("el flujo no modifica sus entradas", async () => {
  const freeze = (o) => {
    if (o && typeof o === "object") {
      Object.freeze(o);
      Object.values(o).forEach(freeze);
    }
    return o;
  };
  const zones = freeze([PAID, FREE].map((z) => structuredClone(z)));
  const settings = freeze(structuredClone(SETTINGS));
  const destination = freeze({ ...LAS_MERCEDES });
  const before = JSON.stringify({ zones, settings, destination });
  await runQuoteFlow({ destination, zones, surcharges: freeze([]), settings, at: freeze({ ...AT }), provider: mockProvider(okRoute(4200)) });
  assert.equal(JSON.stringify({ zones, settings, destination }), before);
});
