import "server-only";
/**
 * Pedidos del lado del cliente (checkout de invitados).
 * ---------------------------------------------------------------
 * El navegador NUNCA envía precios: solo productos, cantidades y opciones.
 * create_order() recalcula todo con los precios del catálogo, en una
 * transacción, y es idempotente por client_request_id.
 */
import { z } from "zod";
import { locateZone } from "@/services/delivery/locate.service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import type { Json } from "@/types/database";
import type { OrderStatus, PaymentMethodKind, PaymentStatus } from "@/types/ordering";

export const checkoutSchema = z.object({
  clientRequestId: z.uuid(),
  currency: z.enum(["USD", "VES"]),
  fulfillment: z.enum(["delivery", "pickup"]),
  customer: z.object({
    name: z.string().trim().min(2).max(120),
    phone: z.string().trim().min(10).max(20),
    email: z.union([z.literal(""), z.email()]).default(""),
  }),
  address: z
    .object({
      line: z.string().trim().min(3).max(300),
      reference: z.string().trim().max(300).default(""),
      zoneId: z.uuid().optional(),
      /** Ubicación del navegador (botón «Detectar mi ubicación»); las dos o ninguna */
      lat: z.number().min(-90).max(90).optional(),
      lng: z.number().min(-180).max(180).optional(),
    })
    .refine((a) => (a.lat === undefined) === (a.lng === undefined), { message: "Ubicación incompleta" })
    .optional(),
  paymentMethodId: z.uuid(),
  notes: z.string().trim().max(500).default(""),
  items: z
    .array(
      z.object({
        productId: z.uuid(),
        quantity: z.number().int().min(1).max(99),
        optionIds: z.array(z.uuid()).max(20).default([]),
        notes: z.string().trim().max(200).default(""),
      }),
    )
    .min(1)
    .max(50),
});

export type CheckoutInput = z.input<typeof checkoutSchema>;

export type PlacedOrder = {
  orderId: string;
  orderNumber: string;
  publicToken: string;
  totalCents: number;
  currency: "USD" | "VES";
  deliveryFeePending: boolean;
  duplicate: boolean;
};

export type ServiceResult<T> = { ok: true; data: T } | { ok: false; error: string };

/** Mensaje legible: las funciones SQL ya devuelven errores en español. */
function dbError(error: { message?: string; code?: string } | null, fallback: string): string {
  if (!error) return fallback;
  // P0001/22023 = validaciones escritas para el cliente; el resto, mensaje genérico
  return ["P0001", "P0002", "22023"].includes(error.code ?? "") ? (error.message ?? fallback) : fallback;
}

export async function placeOrder(input: CheckoutInput): Promise<ServiceResult<PlacedOrder>> {
  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Revisa los datos del pedido." };
  const d = parsed.data;
  if (d.fulfillment === "delivery" && !d.address) return { ok: false, error: "Escribe la dirección de entrega." };

  // Con GPS, la zona la decide el servidor por polígono (no la que mande el
  // navegador). Si no cae en ningún polígono, vale la que eligió el cliente.
  let zoneId = d.address?.zoneId ?? null;
  let zoneSource: "polygon" | "list" = "list";
  if (d.fulfillment === "delivery" && d.address?.lat !== undefined && d.address.lng !== undefined) {
    const found = await locateZone(d.address.lat, d.address.lng);
    if (found.status === "matched") {
      zoneId = found.zoneId;
      zoneSource = "polygon";
    }
  }

  const payload = {
    client_request_id: d.clientRequestId,
    currency: d.currency,
    fulfillment: d.fulfillment,
    customer: { name: d.customer.name, phone: d.customer.phone, email: d.customer.email },
    address: d.address
      ? {
          line: d.address.line,
          reference: d.address.reference,
          zone_id: zoneId,
          zone_source: zoneSource,
          ...(d.address.lat !== undefined && d.address.lng !== undefined ? { lat: d.address.lat, lng: d.address.lng } : {}),
        }
      : null,
    payment_method_id: d.paymentMethodId,
    notes: d.notes,
    items: d.items.map((i) => ({ product_id: i.productId, quantity: i.quantity, option_ids: i.optionIds, notes: i.notes })),
  } satisfies Json;

  let client;
  try {
    client = createSupabaseAdminClient();
  } catch (e) {
    console.error("[pedidos]", e instanceof Error ? e.message : e);
    return { ok: false, error: "La tienda no puede registrar pedidos en este momento. Escríbenos por WhatsApp." };
  }
  const { data, error } = await client.rpc("create_order", { p_order: payload });
  if (error) console.error("[pedidos] create_order:", error.code, error.message);
  if (error || !data) return { ok: false, error: dbError(error, "No se pudo registrar el pedido. Inténtalo de nuevo.") };

  const r = data as Record<string, unknown>;
  return {
    ok: true,
    data: {
      orderId: String(r.order_id),
      orderNumber: String(r.order_number),
      publicToken: String(r.public_token),
      totalCents: Number(r.total_cents),
      currency: r.currency as "USD" | "VES",
      deliveryFeePending: Boolean(r.delivery_fee_pending),
      duplicate: Boolean(r.duplicate),
    },
  };
}

export type GuestOrder = {
  orderNumber: string;
  status: OrderStatus;
  fulfillment: "delivery" | "pickup";
  currency: "USD" | "VES";
  subtotalCents: number;
  discountCents: number;
  deliveryFeeCents: number;
  deliveryFeePending: boolean;
  totalCents: number;
  createdAt: string;
  items: { name: string; quantity: number; lineTotalCents: number }[];
  paymentStatus: PaymentStatus | null;
};

export type PaymentInstructions = {
  methodName: string;
  kind: PaymentMethodKind;
  instructions: string;
  details: Record<string, unknown>;
  totalCents: number;
  currency: "USD" | "VES";
  deliveryFeePending: boolean;
};

const isToken = (t: string) => z.uuid().safeParse(t).success;
const isOrderNumber = (n: string) => /^SR-\d{6,}$/.test(n);

/** Estado del pedido para el cliente invitado (número + token secreto). */
export async function getGuestOrder(orderNumber: string, token: string): Promise<GuestOrder | null> {
  const supabase = createSupabasePublicClient();
  if (!supabase || !isToken(token) || !isOrderNumber(orderNumber)) return null;
  const { data, error } = await supabase.rpc("get_order_status", { p_order_number: orderNumber, p_token: token });
  if (error || !data || typeof data !== "object" || Array.isArray(data)) return null;
  const r = data as Record<string, unknown>;
  const items = Array.isArray(r.items) ? (r.items as Record<string, unknown>[]) : [];
  return {
    orderNumber: String(r.order_number),
    status: r.status as OrderStatus,
    fulfillment: r.fulfillment as "delivery" | "pickup",
    currency: r.currency as "USD" | "VES",
    subtotalCents: Number(r.subtotal_cents),
    discountCents: Number(r.discount_cents),
    deliveryFeeCents: Number(r.delivery_fee_cents),
    deliveryFeePending: Boolean(r.delivery_fee_pending),
    totalCents: Number(r.total_cents),
    createdAt: String(r.created_at),
    items: items.map((i) => ({ name: String(i.name), quantity: Number(i.quantity), lineTotalCents: Number(i.line_total_cents) })),
    paymentStatus: (r.payment_status as PaymentStatus | null) ?? null,
  };
}

/** Datos para pagar SU pedido (solo mientras está pendiente de pago). */
export async function getPaymentInstructions(orderNumber: string, token: string): Promise<PaymentInstructions | null> {
  const supabase = createSupabasePublicClient();
  if (!supabase || !isToken(token) || !isOrderNumber(orderNumber)) return null;
  const { data, error } = await supabase.rpc("get_order_payment_instructions", { p_order_number: orderNumber, p_token: token });
  if (error || !data || typeof data !== "object" || Array.isArray(data)) return null;
  const r = data as Record<string, unknown>;
  return {
    methodName: String(r.method ?? ""),
    kind: r.kind as PaymentMethodKind,
    instructions: String(r.instructions ?? ""),
    details: r.details && typeof r.details === "object" && !Array.isArray(r.details) ? (r.details as Record<string, unknown>) : {},
    totalCents: Number(r.total_cents),
    currency: r.currency as "USD" | "VES",
    deliveryFeePending: Boolean(r.delivery_fee_pending),
  };
}

/** Botón «Ya pagué»: registra la referencia. NO aprueba nada. */
export async function reportPayment(orderNumber: string, token: string, reference: string): Promise<ServiceResult<null>> {
  const supabase = createSupabasePublicClient();
  if (!supabase) return { ok: false, error: "Supabase no está configurado." };
  if (!isToken(token) || !isOrderNumber(orderNumber)) return { ok: false, error: "Pedido no válido." };
  const { error } = await supabase.rpc("report_payment", {
    p_order_number: orderNumber,
    p_token: token,
    p_reference: reference.slice(0, 120),
  });
  return error ? { ok: false, error: dbError(error, "No se pudo registrar el aviso de pago.") } : { ok: true, data: null };
}
