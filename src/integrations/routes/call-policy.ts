/**
 * Cuándo se permite llamar de verdad a un proveedor de rutas (y gastar cuota):
 *  - production: sí, si hay clave.
 *  - staging / development: BLOQUEADO por defecto. Solo con
 *    MAPS_ALLOW_NON_PRODUCTION=1 (autorización explícita para probar).
 *  - entorno ambiguo: bloqueado.
 * Mismo criterio que WhatsApp (docs/ENTORNOS.md).
 */
import { getStrictAppEnvironment } from "@/config/environment";
import { cleanEnv } from "@/lib/env";

export type RouteCallPolicy = { mode: "live" } | { mode: "blocked"; reason: string };

export function getRouteCallPolicy(): RouteCallPolicy {
  const env = getStrictAppEnvironment();
  if (env === null) return { mode: "blocked", reason: "configuración de entorno ambigua" };
  if (env === "production") return { mode: "live" };
  if (cleanEnv(process.env.MAPS_ALLOW_NON_PRODUCTION) !== "1") {
    return { mode: "blocked", reason: `consultas reales desactivadas en ${env === "staging" ? "pruebas" : "desarrollo"}` };
  }
  return { mode: "live" };
}

/** Clave del servidor. Nunca NEXT_PUBLIC_: así Next.js no la incluye en el navegador. */
export function readMapsServerKey(): string | undefined {
  if (typeof window !== "undefined") throw new Error("La clave de mapas solo se lee en el servidor.");
  return cleanEnv(process.env.MAPS_SERVER_KEY);
}
