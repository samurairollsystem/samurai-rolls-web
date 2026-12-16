import { getAppEnvironment } from "@/config/environment";

/**
 * URL pública de la tienda para enlaces que salen de la app (seguimiento
 * del pedido en los mensajes de WhatsApp).
 *
 *   production   NEXT_PUBLIC_SITE_URL → dominio productivo de Vercel → localhost
 *   staging      NEXT_PUBLIC_SITE_URL (si NO es el dominio de producción)
 *                → URL de la rama (VERCEL_BRANCH_URL) → URL del despliegue (VERCEL_URL)
 *   development  NEXT_PUBLIC_SITE_URL → http://localhost:PORT
 *
 * Regla clave: un despliegue de pruebas NUNCA genera enlaces al dominio de
 * producción, aunque NEXT_PUBLIC_SITE_URL esté mal configurada para Preview.
 */
export function siteUrl(env: NodeJS.ProcessEnv = process.env): string {
  const clean = (v: string | undefined) => v?.trim().replace(/^(["'])(.*)\1$/, "$2").replace(/\/+$/, "") || undefined;
  const https = (host: string | undefined) => (host ? (/^https?:\/\//.test(host) ? host : `https://${host}`) : undefined);
  const hostOf = (url: string | undefined) => {
    try {
      return url ? new URL(url).host.toLowerCase() : undefined;
    } catch {
      return undefined;
    }
  };

  const explicit = clean(env.NEXT_PUBLIC_SITE_URL);
  const production = https(clean(env.VERCEL_PROJECT_PRODUCTION_URL));
  const local = `http://localhost:${clean(env.PORT) ?? "3000"}`;

  switch (getAppEnvironment()) {
    case "production":
      return explicit ?? production ?? local;
    case "staging": {
      const productionHost = hostOf(production);
      const explicitIsProduction = explicit && productionHost && hostOf(explicit) === productionHost;
      return (!explicitIsProduction ? explicit : undefined) ?? https(clean(env.VERCEL_BRANCH_URL)) ?? https(clean(env.VERCEL_URL)) ?? local;
    }
    case "development":
      return explicit ?? local;
  }
}
