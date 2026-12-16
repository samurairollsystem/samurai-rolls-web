/**
 * Entorno en el que corre la app.
 *
 *   production   rama `main` en Vercel: la tienda real.
 *   staging      rama `staging` (cualquier Preview de Vercel): pruebas.
 *   development  tu PC con `npm run dev`.
 *
 * Vercel define VERCEL_ENV solo ("production" | "preview" | "development").
 * APP_ENV permite forzarlo, por ejemplo para ver el aviso de pruebas en local.
 */
export type AppEnvironment = "production" | "staging" | "development";

const VALID: readonly AppEnvironment[] = ["production", "staging", "development"];

function fromVercel(v: string | undefined): AppEnvironment | null | undefined {
  switch (v) {
    case undefined:
    case "":
      return undefined; // fuera de Vercel
    case "production":
      return "production";
    case "preview":
      return "staging";
    case "development":
      return "development";
    default:
      return null; // valor desconocido
  }
}

/**
 * Entorno «para mostrar»: nunca falla. Si algo es ambiguo, se comporta
 * como entorno de pruebas (aviso visible y sin indexar), nunca como
 * producción. Para decisiones de seguridad usa `getStrictAppEnvironment`.
 */
export function getAppEnvironment(): AppEnvironment {
  return getStrictAppEnvironment() ?? "staging";
}

/**
 * Entorno estricto, para decisiones que pueden afectar a clientes reales
 * (p. ej. enviar WhatsApp). Devuelve null si la configuración es ambigua:
 *  - APP_ENV tiene un valor desconocido;
 *  - VERCEL_ENV tiene un valor desconocido;
 *  - APP_ENV=production en un despliegue que Vercel marca como Preview
 *    (forzar «producción» en pruebas es justo el error que hay que evitar).
 */
export function getStrictAppEnvironment(): AppEnvironment | null {
  const rawForced = process.env.APP_ENV?.trim().toLowerCase();
  const forced = rawForced ? (VALID.includes(rawForced as AppEnvironment) ? (rawForced as AppEnvironment) : null) : undefined;
  const vercel = fromVercel(process.env.VERCEL_ENV?.trim());

  if (forced === null || vercel === null) return null;
  if (forced === "production" && vercel !== undefined && vercel !== "production") return null;
  if (forced) return forced;
  if (vercel) return vercel;
  // Fuera de Vercel: `next dev` es desarrollo; `next build && next start`, producción.
  return process.env.NODE_ENV === "production" ? "production" : "development";
}

export const isProduction = () => getStrictAppEnvironment() === "production";
export const isStaging = () => getAppEnvironment() === "staging";

/** Prefijo para el título de la pestaña: deja claro que no es la tienda real. */
export function environmentTitlePrefix(): string {
  switch (getAppEnvironment()) {
    case "staging":
      return "[PRUEBAS] ";
    case "development":
      return "[DEV] ";
    default:
      return "";
  }
}

/** Solo producción se indexa en buscadores. */
export const shouldIndex = () => getStrictAppEnvironment() === "production";
