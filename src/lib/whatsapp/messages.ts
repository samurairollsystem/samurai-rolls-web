import type { CurrencyCode } from "@/config/currency";
import { formatCents } from "@/lib/money";

/**
 * Textos de los avisos al cliente. Los mismos datos alimentan el botón de
 * WhatsApp (texto libre) y las plantillas de la API oficial (parámetros).
 */
export type NotificationKind = "order_received" | "preparing" | "out_for_delivery" | "ready_for_pickup" | "feedback";

export const NOTIFICATION_LABELS: Record<NotificationKind, string> = {
  order_received: "Pedido recibido (resumen)",
  preparing: "Pago verificado · en preparación",
  out_for_delivery: "Salió el delivery",
  ready_for_pickup: "Listo para retirar",
  feedback: "Encuesta de opinión",
};

export type MessageOrder = {
  orderNumber: string;
  customerName: string;
  fulfillment: "delivery" | "pickup";
  currency: CurrencyCode;
  totalCents: number;
  deliveryFeePending: boolean;
  deliveryAddress: string;
  items: { name: string; quantity: number }[];
  trackingUrl: string;
};

export type MessageContext = { businessName: string; instagram: string; pickupAddress: string };

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "";

export function buildMessage(kind: NotificationKind, o: MessageOrder, ctx: MessageContext): string {
  const hola = `Hola ${firstName(o.customerName)}`;
  const ig = ctx.instagram ? `https://instagram.com/${ctx.instagram.replace(/^@/, "")}` : "";
  switch (kind) {
    case "order_received": {
      const lines = o.items.map((i) => `• ${i.quantity} x ${i.name}`).join("\n");
      const entrega = o.fulfillment === "delivery" ? `Delivery a: ${o.deliveryAddress}` : `Retiro en el local${ctx.pickupAddress ? `: ${ctx.pickupAddress}` : ""}`;
      const total = o.deliveryFeePending ? `${formatCents(o.totalCents, o.currency)} + delivery (te confirmamos el costo)` : formatCents(o.totalCents, o.currency);
      return `${hola}, recibimos tu pedido ${o.orderNumber} en ${ctx.businessName} 🍣\n\n${lines}\n\n${entrega}\nTotal: ${total}\n\nAquí ves los datos para pagar y el estado de tu pedido:\n${o.trackingUrl}`;
    }
    case "preparing":
      return `${hola}, ¡verificamos tu pago! 🙌 Tu pedido ${o.orderNumber} ya está en preparación.\n\nSigue su estado aquí: ${o.trackingUrl}`;
    case "out_for_delivery":
      return `${hola}, tu pedido ${o.orderNumber} salió a entregarse 🛵 Llega pronto a: ${o.deliveryAddress}.\n\nEstado: ${o.trackingUrl}`;
    case "ready_for_pickup":
      return `${hola}, tu pedido ${o.orderNumber} está listo para retirar 🥢${ctx.pickupAddress ? `\nTe esperamos en: ${ctx.pickupAddress}` : ""}`;
    case "feedback":
      return `${hola}, ¡gracias por pedir en ${ctx.businessName}! 🍣 ¿Qué te pareció tu pedido ${o.orderNumber}? Tu opinión nos ayuda mucho: respóndenos por aquí.${ig ? `\n\nSíguenos y etiquétanos en Instagram: ${ig}` : ""}`;
  }
}

/** Qué aviso corresponde al estado actual del pedido (o null). */
export function kindForStatus(status: string, fulfillment: "delivery" | "pickup"): NotificationKind | null {
  switch (status) {
    case "pending_payment":
      return "order_received";
    case "confirmed":
    case "preparing":
      return "preparing";
    case "ready":
      return fulfillment === "pickup" ? "ready_for_pickup" : null;
    case "out_for_delivery":
      return "out_for_delivery";
    default:
      return null;
  }
}

/**
 * Teléfono venezolano a formato internacional sin «+»: 0414-1234567 →
 * 584141234567. Si ya trae código de país (58…), se respeta.
 */
export function toWhatsAppNumber(phone: string): string | null {
  const d = phone.replace(/\D/g, "");
  if (/^58\d{10}$/.test(d)) return d;
  if (/^0\d{10}$/.test(d)) return `58${d.slice(1)}`;
  if (/^4\d{9}$/.test(d)) return `58${d}`;
  return d.length >= 10 && d.length <= 15 ? d : null;
}

export function waLink(phone: string, text: string): string | null {
  const n = toWhatsAppNumber(phone);
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(text)}` : null;
}

// --- Pedido por WhatsApp desde el carrito (cuando no hay pedidos en línea) ---

export type CartMessageLine = { name: string; quantity: number; notes?: string; lineCents: number | null };

/**
 * Mensaje prellenado con lo que hay en el carrito: platos, cantidades,
 * notas para cocina y subtotal ESTIMADO. No incluye datos personales: el
 * cliente los da en el chat. El restaurante confirma precio final y delivery.
 */
export function buildCartMessage(businessName: string, lines: CartMessageLine[], currency: CurrencyCode): string {
  const items = lines
    .filter((l) => l.quantity > 0)
    .map((l) => {
      const note = l.notes?.trim().replace(/\s+/g, " ").slice(0, 200);
      return `• ${l.quantity} x ${l.name}${note ? `\n   Nota: ${note}` : ""}`;
    });
  if (items.length === 0) return `Hola ${businessName}, quisiera hacer un pedido.`;
  const priced = lines.every((l) => l.lineCents !== null);
  const subtotal = lines.reduce((sum, l) => sum + (l.lineCents ?? 0), 0);
  return [
    `Hola ${businessName}, quisiera hacer este pedido:`,
    "",
    ...items,
    "",
    priced ? `Subtotal estimado: ${formatCents(subtotal, currency)} (sin delivery)` : "Por favor, confírmenme el total.",
    "¿Me confirman disponibilidad y total? ¡Gracias!",
  ].join("\n");
}
