"use server";

import { placeOrder, type CheckoutInput } from "@/services/orders.service";

export type SubmitOrderResult = { ok: true; orderNumber: string; token: string } | { ok: false; error: string };

/**
 * Crea el pedido. El navegador manda solo platos, cantidades y datos de
 * entrega; los precios y el total los calcula create_order() en la base.
 * Repetir el envío con el mismo clientRequestId devuelve el mismo pedido.
 */
export async function submitOrder(input: CheckoutInput & { website?: string }): Promise<SubmitOrderResult> {
  // Campo trampa: los bots lo rellenan, las personas no lo ven.
  if (input.website) return { ok: false, error: "No se pudo registrar el pedido." };
  const result = await placeOrder(input);
  if (!result.ok) return { ok: false, error: result.error };
  return { ok: true, orderNumber: result.data.orderNumber, token: result.data.publicToken };
}
