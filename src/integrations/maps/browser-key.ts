/**
 * Clave de NAVEGADOR de Google Maps (solo para mostrar el mapa del panel).
 *
 *  - NEXT_PUBLIC_MAPS_BROWSER_KEY: pública por diseño (viaja al navegador).
 *    Debe estar restringida por HTTP referrer a los dominios del panel y
 *    solo a «Maps JavaScript API».
 *  - MAPS_SERVER_KEY: privada, solo servidor, para Routes API. Nunca se
 *    usa ni se muestra aquí.
 * Usar la misma clave para las dos expondría la del servidor: se detecta y
 * el mapa no se carga.
 */
import { cleanEnv } from "@/lib/env";

export type BrowserKeyStatus = { state: "ready" } | { state: "missing" } | { state: "same_as_server" } | { state: "malformed" };

/** Lectura literal: Next.js la sustituye al compilar el código del navegador. */
export function readMapsBrowserKey(): string | undefined {
  return cleanEnv(process.env.NEXT_PUBLIC_MAPS_BROWSER_KEY);
}

/** Las claves de API de Google tienen la forma AIza + 35 caracteres. */
const GOOGLE_KEY = /^AIza[0-9A-Za-z_-]{35}$/;

/** Solo en el servidor (recibe la clave del servidor para compararla, sin devolverla). */
export function browserKeyStatus(browserKey: string | undefined, serverKey: string | undefined): BrowserKeyStatus {
  if (!browserKey) return { state: "missing" };
  if (serverKey && browserKey === serverKey) return { state: "same_as_server" };
  if (!GOOGLE_KEY.test(browserKey)) return { state: "malformed" };
  return { state: "ready" };
}
