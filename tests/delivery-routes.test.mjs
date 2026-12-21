// Protecciones comunes a cualquier proveedor de rutas (deduplicación, límite
// en paralelo y tope diario) y el control de distancias. El proyecto no tiene
// proveedor de pago: estas piezas quedan listas para uno libre (OSRM propio).
// Se prueban con un proveedor SIMULADO: nada sale a la red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { guardRouteProvider, routeKey } from "@/integrations/routes/guards";
import { checkRouteDistance } from "@/integrations/routes/types";

const ORIGIN = { lat: 10.4922, lng: -66.8521 }; // Samurai Rolls (delivery_config)
const LAS_MERCEDES = { lat: 10.48, lng: -66.858 }; // ~1,5 km en línea recta
const REQ = { origin: ORIGIN, destination: LAS_MERCEDES };

/** Proveedor simulado: cuenta llamadas y, si se le da, espera a `gate`. */
function fakeProvider(meters = 2350, gate = null) {
  const p = {
    name: "prueba",
    calls: 0,
    async getDrivingDistance() {
      p.calls++;
      if (gate) await gate;
      return { provider: "prueba", status: "ok", code: "ok", distanceMeters: meters, durationMs: 1, requestedAt: new Date().toISOString(), attempts: [{ code: "ok", httpStatus: 200, latencyMs: 1 }] };
    },
  };
  return p;
}

test("validación de la distancia frente a la línea recta (solo como control)", () => {
  assert.equal(checkRouteDistance(REQ, 1500), "ok"); // ~ línea recta
  assert.equal(checkRouteDistance(REQ, 4200), "ok");
  assert.equal(checkRouteDistance(REQ, 1000), "implausible_distance");
  assert.equal(checkRouteDistance(REQ, 26_000), "implausible_distance");
});

test("solicitudes iguales y simultáneas comparten una sola llamada", async () => {
  let release;
  const gate = new Promise((r) => (release = r));
  const inner = fakeProvider(2350, gate);
  const guarded = guardRouteProvider(inner);
  const same = { origin: { ...ORIGIN }, destination: { lat: 10.4800001, lng: -66.858 } }; // igual a 6 decimales
  const both = Promise.all([guarded.getDrivingDistance(REQ), guarded.getDrivingDistance(same)]);
  release();
  const [a, b] = await both;
  assert.equal(inner.calls, 1);
  assert.equal(a, b);
  assert.equal(routeKey("prueba", REQ), routeKey("prueba", same));
  await guarded.getDrivingDistance(REQ);
  assert.equal(inner.calls, 2, "terminada, una nueva solicitud sí llama");
});

test("límite de solicitudes distintas en paralelo", async () => {
  let release;
  const gate = new Promise((r) => (release = r));
  const inner = fakeProvider(5000, gate);
  const guarded = guardRouteProvider(inner, { maxConcurrent: 2 });
  const dest = (i) => ({ origin: ORIGIN, destination: { lat: 10.47 + i / 1000, lng: -66.86 } });
  const pending = [guarded.getDrivingDistance(dest(1)), guarded.getDrivingDistance(dest(2))];
  const third = await guarded.getDrivingDistance(dest(3));
  assert.equal(third.code, "busy");
  assert.equal(third.status, "skipped");
  release();
  await Promise.all(pending);
  assert.equal(inner.calls, 2);
});

test("tope diario: al alcanzarlo no se llama; si no se puede contar, tampoco", async () => {
  const inner = fakeProvider();
  const atCap = guardRouteProvider(inner, { dailyUsage: async () => ({ used: 500, cap: 500 }) });
  assert.equal((await atCap.getDrivingDistance(REQ)).code, "daily_cap_reached");
  const zero = guardRouteProvider(inner, { dailyUsage: async () => ({ used: 0, cap: 0 }) });
  assert.equal((await zero.getDrivingDistance(REQ)).code, "daily_cap_reached");
  const unknown = guardRouteProvider(inner, { dailyUsage: async () => { throw new Error("db caída"); } });
  assert.equal((await unknown.getDrivingDistance(REQ)).code, "daily_cap_reached");
  assert.equal(inner.calls, 0);
  const under = guardRouteProvider(inner, { dailyUsage: async () => ({ used: 10, cap: 500 }) });
  assert.equal((await under.getDrivingDistance(REQ)).code, "ok");
});
