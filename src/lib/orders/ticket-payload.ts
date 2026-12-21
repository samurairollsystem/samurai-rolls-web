import type { TicketPayload } from "@/components/admin/print/ticket";
import type { AdminOrder } from "@/services/admin/ordering.admin";

/** Datos de la comanda o del comprobante a partir de un pedido (detalle y Caja). */
export function ticketPayload(order: AdminOrder): Omit<TicketPayload, "type"> {
  return {
    order_number: order.orderNumber,
    created_at: order.createdAt,
    customer_name: order.customerName,
    customer_phone: order.customerPhone,
    fulfillment: order.fulfillment,
    delivery_address: order.deliveryAddress,
    delivery_reference: order.deliveryReference,
    delivery_zone: order.deliveryZoneName,
    customer_notes: order.customerNotes,
    currency: order.currency,
    subtotal_cents: order.subtotalCents,
    discount_cents: order.discountCents,
    delivery_fee_cents: order.deliveryFeeCents,
    total_cents: order.totalCents,
    items: order.items.map((i) => ({ name: i.name, quantity: i.quantity, options: i.options, notes: i.notes, line_total_cents: i.lineTotalCents })),
  };
}
