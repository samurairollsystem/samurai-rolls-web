/**
 * Adaptador de Google Routes API (Compute Routes, SKU Essentials).
 *
 * - Solo pide `routes.distanceMeters` (FieldMask): sin polilíneas, pasos,
 *   duración ni rutas alternativas.
 * - DRIVE + TRAFFIC_UNAWARE, sin hora de salida ni waypoints: no usa
 *   funciones que pasen la solicitud a los SKU Pro/Enterprise.
 * - Plazo total de 4 s (reintento incluido) y UN reintento solo ante errores
 *   temporales (5xx o fallo de red). Nunca ante 400/401/403/429.
 * - La clave va en la cabecera X-Goog-Api-Key, nunca en la URL, y no aparece
 *   en ningún resultado, error ni registro.
 *
 * No calcula precios: devuelve metros y un código normalizado. La tarifa la
 * pone el motor de la Fase 3 (src/services/delivery/pricing.ts).
 *
 * Módulo sin `server-only` para poder probarlo con un `fetch` simulado; la
 * clave real solo se lee en ./index.ts, que sí es exclusivo del servidor.
 */
import {
  checkRouteDistance,
  RETRYABLE_CODES,
  validRouteRequest,
  skippedRoute,
  type RouteAttempt,
  type RouteCode,
  type RouteProvider,
  type RouteRequest,
  type RouteResult,
} from "./types";

export const GOOGLE_ROUTES_ENDPOINT = "https://routes.googleapis.com/directions/v2:computeRoutes";
export const GOOGLE_FIELD_MASK = "routes.distanceMeters";

export type GoogleRoutesOptions = {
  apiKey: string | undefined;
  fetch?: typeof fetch;
  /** Plazo total de la operación. Máximo 4000 ms. */
  timeoutMs?: number;
  /** Espera antes del reintento */
  retryDelayMs?: number;
  /** No se reintenta si queda menos de este tiempo del plazo */
  minRetryBudgetMs?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
};

export const MAX_TIMEOUT_MS = 4000;

/** Cuerpo de la solicitud. Exportado para probarlo. */
export function buildGoogleRequestBody({ origin, destination }: RouteRequest) {
  const point = (p: RouteRequest["origin"]) => ({ location: { latLng: { latitude: p.lat, longitude: p.lng } } });
  return {
    origin: point(origin),
    destination: point(destination),
    travelMode: "DRIVE",
    routingPreference: "TRAFFIC_UNAWARE",
    computeAlternativeRoutes: false,
    units: "METRIC",
  };
}

/** HTTP no exitoso → código normalizado. */
export function codeForHttpStatus(status: number): RouteCode {
  if (status === 400 || status === 404) return "invalid_request";
  if (status === 401) return "auth_error";
  if (status === 403) return "permission_denied"; // clave inválida, API no habilitada o sin facturación
  if (status === 429) return "quota_exceeded";
  if (status >= 500 && status <= 599) return "server_error";
  return "unexpected_status";
}

/**
 * Interpreta el cuerpo de una respuesta 200. Google responde `{}` cuando no
 * hay ruta entre los puntos.
 */
export function parseGoogleRoutesBody(text: string, request: RouteRequest): { code: RouteCode; distanceMeters: number | null } {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { code: "invalid_response", distanceMeters: null };
  }
  if (json === null || typeof json !== "object" || Array.isArray(json)) return { code: "invalid_response", distanceMeters: null };
  const routes = (json as { routes?: unknown }).routes;
  if (routes === undefined) return { code: "no_route", distanceMeters: null };
  if (!Array.isArray(routes)) return { code: "invalid_response", distanceMeters: null };
  if (routes.length === 0) return { code: "no_route", distanceMeters: null };
  const first = routes[0] as { distanceMeters?: unknown } | null;
  if (first === null || typeof first !== "object") return { code: "invalid_response", distanceMeters: null };
  if (first.distanceMeters === undefined || first.distanceMeters === null) return { code: "no_distance", distanceMeters: null };
  const code = checkRouteDistance(request, first.distanceMeters);
  return code === "ok" ? { code, distanceMeters: first.distanceMeters as number } : { code, distanceMeters: null };
}

export function createGoogleRoutesProvider(options: GoogleRoutesOptions): RouteProvider {
  const doFetch = options.fetch ?? globalThis.fetch;
  const timeoutMs = Math.min(options.timeoutMs ?? MAX_TIMEOUT_MS, MAX_TIMEOUT_MS);
  const retryDelayMs = options.retryDelayMs ?? 250;
  const minRetryBudgetMs = options.minRetryBudgetMs ?? 1000;
  const now = options.now ?? (() => Date.now());
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const apiKey = options.apiKey?.trim() || undefined;

  async function attempt(request: RouteRequest, budgetMs: number): Promise<RouteAttempt & { distanceMeters: number | null }> {
    const started = now();
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, Math.max(0, budgetMs));
    const elapsed = () => Math.max(0, Math.round(now() - started));
    try {
      const res = await doFetch(GOOGLE_ROUTES_ENDPOINT, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": apiKey!,
          "x-goog-fieldmask": GOOGLE_FIELD_MASK,
        },
        body: JSON.stringify(buildGoogleRequestBody(request)),
        signal: controller.signal,
        cache: "no-store",
      });
      if (!res.ok) {
        // El cuerpo de error no se lee ni se guarda: el código HTTP basta
        return { code: codeForHttpStatus(res.status), httpStatus: res.status, latencyMs: elapsed(), distanceMeters: null };
      }
      const text = await res.text();
      const parsed = parseGoogleRoutesBody(text, request);
      return { ...parsed, httpStatus: res.status, latencyMs: elapsed() };
    } catch {
      // El error original puede contener detalles de la solicitud: no se propaga
      return { code: timedOut ? "timeout" : "network_error", httpStatus: null, latencyMs: elapsed(), distanceMeters: null };
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    name: "google",
    async getDrivingDistance(request: RouteRequest): Promise<RouteResult> {
      const startedAt = now();
      const requestedAt = new Date(startedAt).toISOString();
      if (!apiKey) return skippedRoute("google", "not_configured", new Date(startedAt));
      if (!validRouteRequest(request)) return skippedRoute("google", "invalid_coordinates", new Date(startedAt));

      const attempts: RouteAttempt[] = [];
      let last = await attempt(request, timeoutMs);
      attempts.push({ code: last.code, httpStatus: last.httpStatus, latencyMs: last.latencyMs });

      const remaining = () => timeoutMs - (now() - startedAt) - retryDelayMs;
      if (RETRYABLE_CODES.has(last.code) && remaining() >= minRetryBudgetMs) {
        await sleep(retryDelayMs);
        last = await attempt(request, timeoutMs - (now() - startedAt));
        attempts.push({ code: last.code, httpStatus: last.httpStatus, latencyMs: last.latencyMs });
      }

      return {
        provider: "google",
        status: last.code === "ok" ? "ok" : "failed",
        code: last.code,
        distanceMeters: last.code === "ok" ? last.distanceMeters : null,
        durationMs: Math.max(0, Math.round(now() - startedAt)),
        requestedAt,
        attempts,
      };
    },
  };
}
