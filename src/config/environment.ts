/**
 * Entorno en el que corre la app.
 *
 *   production   rama `main` en Vercel: la tienda real.
 *   staging      rama `staging` (cualquier Preview de Vercel): pruebas.
 *   development  tu PC con `npm run dev`.
 *
 * Vercel define VERCEL_ENV solo ("production" | "preview" | "development").
 * APP_ENV permite forzarlo, por ejemplo para probar el aviso en local.
 */
export type AppEnvironment = "production" | "staging" | "development";

export function getAppEnvironment(): AppEnvironment {
  const forced = process.env.APP_ENV?.trim().toLowerCase();
  if (forced === "production" || forced === "staging" || forced === "development") return forced;

  switch (process.env.VERCEL_ENV) {
    case "production":
      return "production";
    case "preview":
      return "staging";
    case "development":
      return "development";
  }
  // Fuera de Vercel: `next dev` es desarrollo; `next build && next start`, producción.
  return process.env.NODE_ENV === "production" ? "production" : "development";
}

export const isProduction = () => getAppEnvironment() === "production";
export const isStaging = () => getAppEnvironment() === "staging";
