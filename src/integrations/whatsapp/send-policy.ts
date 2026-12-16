import { getStrictAppEnvironment } from "@/config/environment";

/**
 * Política de envío según el entorno (ver docs/ENTORNOS.md):
 *  - production: envía normalmente si está configurada.
 *  - staging / development: BLOQUEADO por defecto. Solo se permite con
 *    WHATSAPP_ALLOW_NON_PRODUCTION=1 Y una lista WHATSAPP_TEST_RECIPIENTS
 *    de números autorizados; cualquier otro destinatario se bloquea.
 *  - configuración ambigua (APP_ENV/VERCEL_ENV raros o contradictorios): bloqueado.
 */
export type WhatsAppSendPolicy =
  | { mode: "live" }
  | { mode: "test"; recipients: ReadonlySet<string> }
  | { mode: "blocked"; reason: string };

/** Solo dígitos, con código de país: 58414… */
export function normalizeNumber(n: string): string {
  return n.replace(/\D/g, "");
}

export function getWhatsAppSendPolicy(): WhatsAppSendPolicy {
  const env = getStrictAppEnvironment();
  if (env === null) return { mode: "blocked", reason: "configuración de entorno ambigua" };
  if (env === "production") return { mode: "live" };
  if (process.env.WHATSAPP_ALLOW_NON_PRODUCTION?.trim() !== "1") {
    return { mode: "blocked", reason: `envío real desactivado en ${env === "staging" ? "pruebas" : "desarrollo"}` };
  }
  const recipients = new Set(
    (process.env.WHATSAPP_TEST_RECIPIENTS ?? "")
      .split(",")
      .map(normalizeNumber)
      .filter((n) => n.length >= 8),
  );
  if (recipients.size === 0) return { mode: "blocked", reason: "faltan destinatarios autorizados (WHATSAPP_TEST_RECIPIENTS)" };
  return { mode: "test", recipients };
}
