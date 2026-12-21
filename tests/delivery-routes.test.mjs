// Adaptador de Google Routes con respuestas SIMULADAS: ninguna prueba sale a
// la red ni usa una clave real (la clave de prueba es un texto inventado).
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  createGoogleRoutesProvider,
  buildGoogleRequestBody,
  GOOGLE_ROUTES_ENDPOINT,
  GOOGLE_FIELD_MASK,
} from "@/integrations/routes/google";
import { guardRouteProvider, routeKey } from "@/integrations/routes/guards";
import { getRouteCallPolicy, readMapsServerKey } from "@/integrations/routes/call-policy";
import { checkRouteDistance } from "@/integrations/routes/types";

const FAKE_KEY = "TEST-ONLY-not-a-real-key-7f3a9c";
const ORIGIN = { lat: 10.4922, lng: -66.8521 }; // Samurai Rolls (delivery_config)
const LAS_MERCEDES = { lat: 10.48, lng: -66.858 }; // ~1,5 km en línea recta
const REQ = { origin: ORIGIN, destination: LAS_MERCEDES };

/** fetch simulado: responde en orden y anota cada llamada. */
function fakeFetch(...responses) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init });
    const next = responses[Math.min(calls.length - 1, responses.length - 1)];
    if (typeof next === "function") return next(init);
    if (next instanceof Error) throw next;
    const [status, body] = next;
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
  };
  fn.calls = calls;
  return fn;
}
/** Nunca responde: solo termina cuando el adaptador cancela. */
const hang = (init) =>
  new Promise((_, reject) => init.signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))));

const provider = (fetch, extra = {}) =>
  createGoogleRoutesProvider({ apiKey: FAKE_KEY, fetch, retryDelayMs: 0, minRetryBudgetMs: 0, ...extra });

test("solicitud: endpoint, método, cabeceras y cuerpo exactos", async () => {
  const fetch = fakeFetch([200, { routes: [{ distanceMeters: 2350 }] }]);
  await provider(fetch).getDrivingDistance(REQ);
  const { url, init } = fetch.calls[0];
  assert.equal(url, GOOGLE_ROUTES_ENDPOINT);
  assert.equal(url, "https://routes.googleapis.com/directions/v2:computeRoutes");
  assert.equal(init.method, "POST");
  assert.equal(init.headers["x-goog-fieldmask"], "routes.distanceMeters");
  assert.equal(GOOGLE_FIELD_MASK, "routes.distanceMeters");
  assert.equal(init.headers["x-goog-api-key"], FAKE_KEY);
  assert.ok(!url.includes(FAKE_KEY), "la clave nunca va en la URL");
  assert.deepEqual(JSON.parse(init.body), {
    origin: { location: { latLng: { latitude: 10.4922, longitude: -66.8521 } } },
    destination: { location: { latLng: { latitude: 10.48, longitude: -66.858 } } },
    travelMode: "DRIVE",
    routingPreference: "TRAFFIC_UNAWARE",
    computeAlternativeRoutes: false,
    units: "METRIC",
  });
  assert.deepEqual(JSON.parse(init.body), buildGoogleRequestBody(REQ));
});

test("respuesta válida: distancia interpretada", async () => {
  const r = await provider(fakeFetch([200, { routes: [{ distanceMeters: 2350 }] }])).getDrivingDistance(REQ);
  assert.equal(r.status, "ok");
  assert.equal(r.code, "ok");
  assert.equal(r.provider, "google");
  assert.equal(r.distanceMeters, 2350);
  assert.equal(r.attempts.length, 1);
  assert.equal(r.attempts[0].httpStatus, 200);
  assert.ok(Number.isInteger(r.durationMs) && r.durationMs >= 0);
  assert.ok(!Number.isNaN(Date.parse(r.requestedAt)));
});

test("respuestas inutilizables: no hay distancia", async () => {
  const cases = [
    [[200, {}], "no_route"], // Google responde {} cuando no hay ruta
    [[200, { routes: [] }], "no_route"],
    [[200, { routes: [{}] }], "no_distance"],
    [[200, { routes: [{ distanceMeters: null }] }], "no_distance"],
    [[200, "esto no es JSON"], "invalid_response"],
    [[200, "[1,2]"], "invalid_response"],
    [[200, { routes: "x" }], "invalid_response"],
    [[200, { routes: [{ distanceMeters: "2350" }] }], "invalid_response"],
    [[200, { routes: [{ distanceMeters: 2350.7 }] }], "invalid_response"],
    [[200, { routes: [{ distanceMeters: -5 }] }], "out_of_range"],
    [[200, { routes: [{ distanceMeters: 0 }] }], "out_of_range"],
    [[200, { routes: [{ distanceMeters: 600_000 }] }], "out_of_range"],
    [[200, { routes: [{ distanceMeters: 500 }] }], "implausible_distance"], // menos que la línea recta
    [[200, { routes: [{ distanceMeters: 400_000 }] }], "implausible_distance"], // absurdo para 1,5 km
  ];
  for (const [response, code] of cases) {
    const r = await provider(fakeFetch(response)).getDrivingDistance(REQ);
    assert.equal(r.code, code, JSON.stringify(response));
    assert.equal(r.status, "failed");
    assert.equal(r.distanceMeters, null);
    assert.equal(r.attempts.length, 1, "no se reintenta una respuesta recibida");
  }
});

test("HTTP 400, 401, 403 y 429: error permanente, sin reintento", async () => {
  for (const [status, code] of [[400, "invalid_request"], [401, "auth_error"], [403, "permission_denied"], [429, "quota_exceeded"]]) {
    const fetch = fakeFetch([status, { error: { message: "detalle del proveedor" } }], [200, { routes: [{ distanceMeters: 2350 }] }]);
    const r = await provider(fetch).getDrivingDistance(REQ);
    assert.equal(r.code, code, String(status));
    assert.equal(r.status, "failed");
    assert.equal(fetch.calls.length, 1, `${status}: una sola llamada`);
    assert.ok(!JSON.stringify(r).includes("detalle del proveedor"), "no se guarda el cuerpo de error");
  }
});

test("HTTP 500: un reintento; si vuelve a fallar, falla", async () => {
  const ok = fakeFetch([500, {}], [200, { routes: [{ distanceMeters: 2350 }] }]);
  const r1 = await provider(ok).getDrivingDistance(REQ);
  assert.equal(r1.code, "ok");
  assert.equal(r1.distanceMeters, 2350);
  assert.deepEqual(r1.attempts.map((a) => a.code), ["server_error", "ok"]);

  const bad = fakeFetch([503, {}], [500, {}], [200, { routes: [{ distanceMeters: 2350 }] }]);
  const r2 = await provider(bad).getDrivingDistance(REQ);
  assert.equal(r2.code, "server_error");
  assert.equal(bad.calls.length, 2, "nunca más de un reintento");
});

test("error de red: un reintento", async () => {
  const fetch = fakeFetch(new TypeError("fetch failed: getaddrinfo ENOTFOUND"), [200, { routes: [{ distanceMeters: 2350 }] }]);
  const r = await provider(fetch).getDrivingDistance(REQ);
  assert.deepEqual(r.attempts.map((a) => a.code), ["network_error", "ok"]);
  const down = fakeFetch(new TypeError("fetch failed"));
  const r2 = await provider(down).getDrivingDistance(REQ);
  assert.equal(r2.code, "network_error");
  assert.equal(down.calls.length, 2);
});

test("timeout: cancela la solicitud y no reintenta sin plazo", async () => {
  const fetch = fakeFetch(hang, [200, { routes: [{ distanceMeters: 2350 }] }]);
  const p = createGoogleRoutesProvider({ apiKey: FAKE_KEY, fetch, timeoutMs: 60, retryDelayMs: 0, minRetryBudgetMs: 10 });
  const started = Date.now();
  const r = await p.getDrivingDistance(REQ);
  assert.equal(r.code, "timeout");
  assert.equal(r.status, "failed");
  assert.equal(fetch.calls[0].init.signal.aborted, true, "la solicitud quedó cancelada");
  assert.equal(fetch.calls.length, 1);
  assert.ok(Date.now() - started < 1000);
});

test("el plazo nunca supera 4 segundos", async () => {
  let budget = null;
  const realSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms) => {
    budget = ms;
    return realSetTimeout(fn, 0);
  };
  try {
    const fetch = fakeFetch(hang);
    const r = await createGoogleRoutesProvider({ apiKey: FAKE_KEY, fetch, timeoutMs: 60_000, minRetryBudgetMs: 999_999 }).getDrivingDistance(REQ);
    assert.equal(r.code, "timeout");
    assert.ok(budget <= 4000, String(budget));
  } finally {
    globalThis.setTimeout = realSetTimeout;
  }
});

test("sin clave: resultado controlado y ninguna llamada", async () => {
  for (const apiKey of [undefined, "", "   "]) {
    const fetch = fakeFetch([200, { routes: [{ distanceMeters: 2350 }] }]);
    const r = await createGoogleRoutesProvider({ apiKey, fetch }).getDrivingDistance(REQ);
    assert.equal(r.status, "skipped");
    assert.equal(r.code, "not_configured");
    assert.equal(fetch.calls.length, 0);
    assert.deepEqual(r.attempts, []);
  }
});

test("coordenadas inválidas: ninguna llamada", async () => {
  const fetch = fakeFetch([200, { routes: [{ distanceMeters: 2350 }] }]);
  for (const bad of [{ origin: ORIGIN, destination: { lat: 95, lng: 0 } }, { origin: { lat: NaN, lng: 0 }, destination: LAS_MERCEDES }, { origin: ORIGIN, destination: { lat: "10.4", lng: -66.8 } }]) {
    const r = await provider(fetch).getDrivingDistance(bad);
    assert.equal(r.code, "invalid_coordinates");
  }
  assert.equal(fetch.calls.length, 0);
});

test("la clave nunca aparece en resultados ni errores", async () => {
  const leak = new Error(`fallo con ${FAKE_KEY}`); // un error que la incluyera no debe propagarse
  for (const resp of [[200, { routes: [{ distanceMeters: 2350 }] }], [403, { error: FAKE_KEY }], leak, hang]) {
    const r = await provider(fakeFetch(resp), { timeoutMs: 30 }).getDrivingDistance(REQ);
    assert.ok(!JSON.stringify(r).includes(FAKE_KEY), JSON.stringify(r));
  }
});

test("validación de la distancia frente a la línea recta (solo como control)", () => {
  assert.equal(checkRouteDistance(REQ, 1500), "ok"); // ~ línea recta
  assert.equal(checkRouteDistance(REQ, 4200), "ok");
  assert.equal(checkRouteDistance(REQ, 1000), "implausible_distance");
  assert.equal(checkRouteDistance(REQ, 26_000), "implausible_distance");
});

test("solicitudes iguales y simultáneas comparten una sola llamada", async () => {
  let release;
  const gate = new Promise((r) => (release = r));
  const fetch = fakeFetch(async () => {
    await gate;
    return new Response(JSON.stringify({ routes: [{ distanceMeters: 2350 }] }), { status: 200 });
  });
  const guarded = guardRouteProvider(provider(fetch));
  const same = { origin: { ...ORIGIN }, destination: { lat: 10.4800001, lng: -66.858 } }; // igual a 6 decimales
  const both = Promise.all([guarded.getDrivingDistance(REQ), guarded.getDrivingDistance(same)]);
  release();
  const [a, b] = await both;
  assert.equal(fetch.calls.length, 1);
  assert.equal(a, b);
  assert.equal(routeKey("google", REQ), routeKey("google", same));
  // Terminada, una nueva solicitud sí llama
  await guarded.getDrivingDistance(REQ);
  assert.equal(fetch.calls.length, 2);
});

test("límite de solicitudes distintas en paralelo", async () => {
  let release;
  const gate = new Promise((r) => (release = r));
  const fetch = fakeFetch(async () => {
    await gate;
    return new Response(JSON.stringify({ routes: [{ distanceMeters: 5000 }] }), { status: 200 });
  });
  const guarded = guardRouteProvider(provider(fetch), { maxConcurrent: 2 });
  const dest = (i) => ({ origin: ORIGIN, destination: { lat: 10.47 + i / 1000, lng: -66.86 } });
  const pending = [guarded.getDrivingDistance(dest(1)), guarded.getDrivingDistance(dest(2))];
  const third = await guarded.getDrivingDistance(dest(3));
  assert.equal(third.code, "busy");
  assert.equal(third.status, "skipped");
  release();
  await Promise.all(pending);
  assert.equal(fetch.calls.length, 2);
});

test("tope diario: al alcanzarlo no se llama; si no se puede contar, tampoco", async () => {
  const fetch = fakeFetch([200, { routes: [{ distanceMeters: 2350 }] }]);
  const atCap = guardRouteProvider(provider(fetch), { dailyUsage: async () => ({ used: 500, cap: 500 }) });
  assert.equal((await atCap.getDrivingDistance(REQ)).code, "daily_cap_reached");
  const zero = guardRouteProvider(provider(fetch), { dailyUsage: async () => ({ used: 0, cap: 0 }) });
  assert.equal((await zero.getDrivingDistance(REQ)).code, "daily_cap_reached");
  const unknown = guardRouteProvider(provider(fetch), { dailyUsage: async () => { throw new Error("db caída"); } });
  assert.equal((await unknown.getDrivingDistance(REQ)).code, "daily_cap_reached");
  assert.equal(fetch.calls.length, 0);
  const under = guardRouteProvider(provider(fetch), { dailyUsage: async () => ({ used: 10, cap: 500 }) });
  assert.equal((await under.getDrivingDistance(REQ)).code, "ok");
});

// ---------------------------------------------------------------------------
// Política de entorno y lectura de la clave
// ---------------------------------------------------------------------------
const KEYS = ["APP_ENV", "VERCEL_ENV", "NODE_ENV", "MAPS_ALLOW_NON_PRODUCTION", "MAPS_SERVER_KEY"];
const ORIGINAL_NODE_ENV = process.env.NODE_ENV;
function setEnv(vars) {
  for (const k of KEYS) delete process.env[k];
  Object.assign(process.env, vars);
}
beforeEach(() => setEnv({ NODE_ENV: ORIGINAL_NODE_ENV ?? "test" }));

test("política: producción llama; pruebas y desarrollo bloqueados salvo autorización", () => {
  setEnv({ VERCEL_ENV: "production" });
  assert.equal(getRouteCallPolicy().mode, "live");
  setEnv({ VERCEL_ENV: "preview" });
  assert.equal(getRouteCallPolicy().mode, "blocked");
  setEnv({ NODE_ENV: "development" });
  assert.equal(getRouteCallPolicy().mode, "blocked");
  setEnv({ NODE_ENV: "development", MAPS_ALLOW_NON_PRODUCTION: "1" });
  assert.equal(getRouteCallPolicy().mode, "live");
  setEnv({ VERCEL_ENV: "preview", MAPS_ALLOW_NON_PRODUCTION: "true" });
  assert.equal(getRouteCallPolicy().mode, "blocked", "solo el valor exacto 1 autoriza");
  setEnv({ VERCEL_ENV: "rara" });
  assert.equal(getRouteCallPolicy().mode, "blocked", "entorno ambiguo");
});

test("clave: solo MAPS_SERVER_KEY, limpia de comillas y espacios", () => {
  setEnv({ MAPS_SERVER_KEY: `  "${FAKE_KEY}"  ` });
  assert.equal(readMapsServerKey(), FAKE_KEY);
  setEnv({ NEXT_PUBLIC_MAPS_SERVER_KEY: FAKE_KEY });
  assert.equal(readMapsServerKey(), undefined, "una variable pública no sirve como clave del servidor");
  delete process.env.NEXT_PUBLIC_MAPS_SERVER_KEY;
  setEnv({ MAPS_SERVER_KEY: "" });
  assert.equal(readMapsServerKey(), undefined);
});
