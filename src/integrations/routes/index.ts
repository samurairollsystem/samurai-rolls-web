import "server-only";

/**
 * Proveedor de distancia por carretera.
 *
 * El proyecto NO usa servicios de pago (Google Maps / Routes se eliminó):
 * hoy no hay proveedor, así que las zonas por distancia quedan siempre
 * «Costo por confirmar» y caja fija el monto. Las zonas fijas y gratuitas
 * (por ejemplo, anillos dibujados en el mapa) no necesitan proveedor.
 * Un proveedor libre (OSRM en un servidor propio) se agregaría aquí,
 * envuelto con guardRouteProvider (deduplicación, paralelo y tope diario).
 */
import { skippedRoute, type RouteProvider, type RouteProviderName } from "./types";

export function getRouteProvider(name: RouteProviderName): RouteProvider {
  return { name, getDrivingDistance: async () => skippedRoute(name, "not_configured") };
}

export type { RouteProvider, RouteResult } from "./types";
