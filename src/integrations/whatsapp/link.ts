import { brand } from "@/config/brand";

/**
 * Construye un enlace wa.me con mensaje prellenado.
 * En la fase de Checkout se agregará `buildOrderSummaryMessage()` para
 * enviar el resumen del pedido y el comprobante de pago.
 */
export function buildWhatsAppLink(message: string, phone: string = brand.contact.whatsapp): string {
  const digits = phone.replace(/\D/g, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
