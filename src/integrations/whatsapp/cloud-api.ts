import "server-only";

/**
 * API oficial de WhatsApp (Meta Cloud API) — envío automático.
 * Se activa solo si están las variables de entorno (y SOLO en producción,
 * salvo la excepción explícita de pruebas descrita en getWhatsAppSendPolicy):
 *   WHATSAPP_TOKEN            token permanente de un usuario del sistema
 *   WHATSAPP_PHONE_NUMBER_ID  id del número emisor
 *   WHATSAPP_TEMPLATE_LANG    idioma de las plantillas (p. ej. «es»)
 * Meta exige PLANTILLAS APROBADAS para escribirle primero a un cliente.
 * Nombres esperados (cada una con los parámetros indicados en el cuerpo):
 *   samurai_pedido_recibido   {{1}} nombre, {{2}} n.º pedido, {{3}} total, {{4}} enlace
 *   samurai_pago_verificado   {{1}} nombre, {{2}} n.º pedido, {{3}} enlace
 *   samurai_en_camino         {{1}} nombre, {{2}} n.º pedido, {{3}} enlace
 *   samurai_listo_retiro      {{1}} nombre, {{2}} n.º pedido
 *   samurai_encuesta          {{1}} nombre, {{2}} n.º pedido, {{3}} instagram
 */
import { getWhatsAppSendPolicy, normalizeNumber } from "@/integrations/whatsapp/send-policy";
import type { NotificationKind } from "@/lib/whatsapp/messages";

export { getWhatsAppSendPolicy };

export const TEMPLATE_NAMES: Record<NotificationKind, string> = {
  order_received: "samurai_pedido_recibido",
  preparing: "samurai_pago_verificado",
  out_for_delivery: "samurai_en_camino",
  ready_for_pickup: "samurai_listo_retiro",
  feedback: "samurai_encuesta",
};

const API_VERSION = "v21.0";

function config() {
  const token = process.env.WHATSAPP_TOKEN?.trim();
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const lang = process.env.WHATSAPP_TEMPLATE_LANG?.trim() || "es";
  return token && phoneId ? { token, phoneId, lang } : null;
}

/**
 * true si la app puede enviar avisos automáticos en este entorno. Si es
 * false, el panel ofrece el botón manual de WhatsApp (lo pulsa una persona).
 */
export function isWhatsAppApiEnabled(): boolean {
  return config() !== null && getWhatsAppSendPolicy().mode !== "blocked";
}

export async function sendTemplate(to: string, kind: NotificationKind, params: string[]): Promise<{ ok: true } | { ok: false; error: string }> {
  const cfg = config();
  if (!cfg) return { ok: false, error: "API de WhatsApp no configurada" };
  const policy = getWhatsAppSendPolicy();
  if (policy.mode === "blocked") return { ok: false, error: `Bloqueado: ${policy.reason}` };
  if (policy.mode === "test" && !policy.recipients.has(normalizeNumber(to))) {
    // No se registra el número: solo que se bloqueó.
    return { ok: false, error: "Bloqueado en pruebas: destinatario no autorizado" };
  }
  try {
    const res = await fetch(`https://graph.facebook.com/${API_VERSION}/${cfg.phoneId}/messages`, {
      method: "POST",
      signal: AbortSignal.timeout(10_000),
      headers: { authorization: `Bearer ${cfg.token}`, "content-type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to,
        type: "template",
        template: {
          name: TEMPLATE_NAMES[kind],
          language: { code: cfg.lang },
          components: [{ type: "body", parameters: params.map((text) => ({ type: "text", text: text.slice(0, 1000) })) }],
        },
      }),
    });
    if (res.ok) return { ok: true };
    const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    return { ok: false, error: body?.error?.message ?? `HTTP ${res.status}` };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "error de red" };
  }
}
