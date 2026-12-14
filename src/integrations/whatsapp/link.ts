/**
 * Construye un enlace wa.me con mensaje prellenado.
 * El número viene siempre de la configuración del sitio (store_settings),
 * nunca escrito en un componente. En la etapa de Checkout se agregará
 * `buildOrderSummaryMessage()` para el botón «Ya pagué».
 */
export function buildWhatsAppLink(phone: string, message: string): string | null {
  const digits = phone.replace(/\D/g, "");
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function buildInstagramLink(handle: string): string | null {
  const clean = handle.replace(/^@/, "").trim();
  return clean ? `https://www.instagram.com/${encodeURIComponent(clean)}/` : null;
}
