import type { OrderStatus } from "@/types/ordering";

/** Siguiente estado del pedido y el texto de su botón (detalle del pedido y Caja). */
export function nextStep(status: OrderStatus, fulfillment: "delivery" | "pickup"): { next: OrderStatus; label: string } | null {
  switch (status) {
    case "confirmed":
      return { next: "preparing", label: "Empezar a preparar" };
    case "preparing":
      return { next: "ready", label: "Marcar como listo" };
    case "ready":
      return fulfillment === "delivery" ? { next: "out_for_delivery", label: "Despachar delivery" } : { next: "delivered", label: "Entregado al cliente" };
    case "out_for_delivery":
      return { next: "delivered", label: "Marcar como entregado" };
    default:
      return null;
  }
}
