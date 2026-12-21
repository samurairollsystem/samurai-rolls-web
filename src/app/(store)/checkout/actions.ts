"use server";

import { after } from "next/server";
import { refreshRateIfStale } from "@/services/exchange-rate.service";
import { sendAutomaticNotification } from "@/services/notifications.service";
import { locateZone } from "@/services/delivery/locate.service";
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
  // Respaldo del servicio diario: si la tasa tiene más de 12 h, se renueva
  // después de responder (no retrasa al cliente).
  after(() => refreshRateIfStale(12));
  // Resumen del pedido al cliente por WhatsApp (solo si la API está configurada)
  if (result.ok && !result.data.duplicate) after(() => sendAutomaticNotification(result.data.orderId, "order_received"));
  if (!result.ok) return { ok: false, error: result.error };
  return { ok: true, orderNumber: result.data.orderNumber, token: result.data.publicToken };
}

export type DetectZoneResult = { status: "matched"; zoneId: string; zoneName: string } | { status: "no_zone" | "ambiguous" | "invalid" | "unavailable" };

/**
 * Zona de delivery para la ubicación GPS del cliente, para mostrar el costo
 * antes de confirmar. Al crear el pedido el servidor la vuelve a calcular.
 */
export async function detectZone(lat: number, lng: number): Promise<DetectZoneResult> {
  if (typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng)) return { status: "invalid" };
  try {
    return await locateZone(lat, lng);
  } catch {
    return { status: "unavailable" };
  }
}
