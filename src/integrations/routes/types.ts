/**
 * Contrato común de los proveedores de distancia por carretera (Fase 4).
 *
 * El motor geográfico, el tarifario, el checkout y los pedidos solo conocen
 * este contrato: agregar un proveedor (p. ej. OSRM libre) es escribir un
 * adaptador que cumpla `RouteProvider`, sin tocar nada más. Hoy no hay
 * ninguno conectado (ver integrations/routes/index.ts).
 *
 * Módulo puro: sin red, sin variables de entorno, sin `server-only`.
 */
import { haversineMeters, isValidLatLng, type LatLng } from "@/lib/geo";

/** Valores del enum delivery_provider de la base (heredados; ninguno está conectado). */
export type RouteProviderName = "google" | "mapbox";

/** Código normalizado del resultado (cabe en delivery_provider_calls.status: ^[a-z_]{2,40}$). */
export type RouteCode =
  | "ok"
  // Respuesta recibida pero inutilizable: no se cotiza
  | "no_route"
  | "no_distance"
  | "invalid_response"
  | "out_of_range"
  | "implausible_distance"
  // Errores de la solicitud o de la cuenta: no se reintentan
  | "invalid_coordinates"
  | "invalid_request"
  | "auth_error"
  | "permission_denied"
  | "quota_exceeded"
  | "unexpected_status"
  // Temporales: un reintento como máximo
  | "server_error"
  | "network_error"
  | "timeout"
  // No se llegó a llamar al proveedor
  | "not_configured"
  | "blocked"
  | "daily_cap_reached"
  | "busy"
  | "not_implemented";

export type RouteAttempt = {
  code: RouteCode;
  /** HTTP del proveedor, si hubo respuesta */
  httpStatus: number | null;
  latencyMs: number;
};

export type RouteResult = {
  provider: RouteProviderName;
  /** ok: hay distancia · failed: se llamó y falló · skipped: no se llamó */
  status: "ok" | "failed" | "skipped";
  code: RouteCode;
  /** Solo con status "ok". Contenido del proveedor: NO se guarda (ver docs/DATABASE.md §8.1). */
  distanceMeters: number | null;
  /** Duración total de la operación, reintentos incluidos */
  durationMs: number;
  /** Momento de la consulta (ISO 8601) */
  requestedAt: string;
  /** Una entrada por solicitud HTTP realmente enviada (las que cuentan para la cuota) */
  attempts: RouteAttempt[];
};

export type RouteRequest = { origin: LatLng; destination: LatLng };

export interface RouteProvider {
  readonly name: RouteProviderName;
  getDrivingDistance(request: RouteRequest): Promise<RouteResult>;
}

/** Errores que justifican el único reintento permitido. */
export const RETRYABLE_CODES: ReadonlySet<RouteCode> = new Set(["server_error", "network_error"]);

/** Límite absoluto (igual que delivery_quotes.distance_m). */
export const MAX_ROUTE_METERS = 500_000;

/**
 * ¿Es creíble una distancia por carretera? La línea recta se usa SOLO como
 * cota de control, nunca como sustituto:
 *  - por carretera no se puede recorrer menos que en línea recta (con 50 m
 *    de margen por el punto de acceso a la vía);
 *  - más de 10 veces la línea recta (+10 km) indica un punto mal ubicado o
 *    una ruta absurda: mejor que el personal lo confirme.
 */
export function checkRouteDistance(request: RouteRequest, meters: unknown): RouteCode {
  if (typeof meters !== "number" || !Number.isFinite(meters) || !Number.isInteger(meters)) return "invalid_response";
  if (meters <= 0 || meters > MAX_ROUTE_METERS) return "out_of_range";
  const straight = haversineMeters(request.origin, request.destination);
  if (meters < straight - 50) return "implausible_distance";
  if (meters > straight * 10 + 10_000) return "implausible_distance";
  return "ok";
}

export const validRouteRequest = (r: RouteRequest) => isValidLatLng(r.origin) && isValidLatLng(r.destination);

/** Resultado sin llamada (falta clave, bloqueado por entorno, tope diario…). */
export function skippedRoute(provider: RouteProviderName, code: RouteCode, now: Date = new Date()): RouteResult {
  return { provider, status: "skipped", code, distanceMeters: null, durationMs: 0, requestedAt: now.toISOString(), attempts: [] };
}
