/**
 * Protecciones de cuota alrededor de cualquier proveedor de rutas:
 *  - Una sola solicitud por par origen-destino en curso: las peticiones
 *    iguales y simultáneas (doble clic, recargas) comparten el resultado.
 *  - Un máximo de solicitudes distintas en paralelo; el exceso no espera:
 *    queda "costo por confirmar" (código busy).
 *  - Tope diario (delivery_config.daily_route_cap): al alcanzarlo ya no se
 *    llama al proveedor ese día. 0 = ninguna llamada.
 * Módulo puro: el conteo diario lo aporta quien lo usa.
 */
import { roundCoordinate } from "@/lib/geo";
import { skippedRoute, type RouteProvider, type RouteRequest, type RouteResult } from "./types";

export type GuardOptions = {
  /** Solicitudes distintas en paralelo (por instancia del servidor) */
  maxConcurrent?: number;
  /** Llamadas ya enviadas hoy y tope configurado. Sin esto no hay tope. */
  dailyUsage?: () => Promise<{ used: number; cap: number }>;
};

export const routeKey = (provider: string, r: RouteRequest) =>
  [provider, roundCoordinate(r.origin.lat), roundCoordinate(r.origin.lng), roundCoordinate(r.destination.lat), roundCoordinate(r.destination.lng)].join(":");

export function guardRouteProvider(inner: RouteProvider, options: GuardOptions = {}): RouteProvider {
  const maxConcurrent = Math.max(1, options.maxConcurrent ?? 4);
  const inFlight = new Map<string, Promise<RouteResult>>();

  async function run(request: RouteRequest): Promise<RouteResult> {
    if (options.dailyUsage) {
      let usage: { used: number; cap: number };
      try {
        usage = await options.dailyUsage();
      } catch {
        // Sin poder contar el consumo, no se gasta cuota a ciegas
        return skippedRoute(inner.name, "daily_cap_reached");
      }
      if (usage.used >= usage.cap) return skippedRoute(inner.name, "daily_cap_reached");
    }
    return inner.getDrivingDistance(request);
  }

  return {
    name: inner.name,
    getDrivingDistance(request: RouteRequest): Promise<RouteResult> {
      const key = routeKey(inner.name, request);
      const shared = inFlight.get(key);
      if (shared) return shared;
      if (inFlight.size >= maxConcurrent) return Promise.resolve(skippedRoute(inner.name, "busy"));
      const promise = run(request).finally(() => inFlight.delete(key));
      inFlight.set(key, promise);
      return promise;
    },
  };
}
