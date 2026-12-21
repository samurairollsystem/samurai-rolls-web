import "server-only";

/**
 * Punto único donde se elige y arma el proveedor de rutas con su clave.
 * Solo servidor: importar esto desde un componente de cliente rompe el build.
 */
import { getRouteCallPolicy, readMapsServerKey } from "./call-policy";
import { createGoogleRoutesProvider } from "./google";
import { guardRouteProvider } from "./guards";
import { skippedRoute, type RouteProvider, type RouteProviderName } from "./types";

const notAvailable = (name: RouteProviderName, code: "blocked" | "not_implemented"): RouteProvider => ({
  name,
  getDrivingDistance: async () => skippedRoute(name, code),
});

// Una instancia por proceso: así la deduplicación y el límite de paralelo
// funcionan entre peticiones distintas.
let google: RouteProvider | null = null;

/**
 * @param dailyUsage función ESTABLE (definida a nivel de módulo) que cuenta
 *   las llamadas de hoy y devuelve el tope de delivery_config.
 */
export function getRouteProvider(name: RouteProviderName, dailyUsage: () => Promise<{ used: number; cap: number }>): RouteProvider {
  if (getRouteCallPolicy().mode === "blocked") return notAvailable(name, "blocked");
  if (name === "mapbox") return notAvailable(name, "not_implemented"); // alternativa futura, sin implementar
  google ??= guardRouteProvider(createGoogleRoutesProvider({ apiKey: readMapsServerKey() }), { maxConcurrent: 4, dailyUsage });
  return google;
}

export type { RouteProvider, RouteResult } from "./types";
