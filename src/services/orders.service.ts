import "server-only";

/**
 * Pedidos del lado del cliente (checkout de invitados).
 * ---------------------------------------------------------------
 * El navegador NUNCA envía precios: solo productos, cantidades y opciones.
 * create_order() recalcula todo con los precios del catálogo, en una
 * transacción, y es idempotente por client_request_id.
 */
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import type { Json } from "@/types/database";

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
    })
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
  return error.code === "P0001" || error.code === "22023" ? (error.message ?? fallback) : fallback;
}

export async function placeOrder(input: CheckoutInput): Promise<ServiceResult<PlacedOrder>> {
  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Revisa los datos del pedido." };
  const d = parsed.data;
  if (d.fulfillment === "delivery" && !d.address) return { ok: false, error: "Escribe la dirección de entrega." };

  const payload = {
    client_request_id: d.clientRequestId,
    currency: d.currency,
    fulfillment: d.fulfillment,
    customer: { name: d.customer.name, phone: d.customer.phone, email: d.customer.email },
    address: d.address ? { line: d.address.line, reference: d.address.reference, zone_id: d.address.zoneId ?? null } : null,
    payment_method_id: d.paymentMethodId,
    notes: d.notes,
    items: d.items.map((i) => ({ product_id: i.productId, quantity: i.quantity, option_ids: i.optionIds, notes: i.notes })),
  } satisfies Json;

  const { data, error } = await createSupabaseAdminClient().rpc("create_order", { p_order: payload });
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

/** Estado del pedido para el cliente invitado (número + token secreto). */
export async function getGuestOrder(orderNumber: string, token: string) {
  const supabase = createSupabasePublicClient();
  if (!supabase || !z.uuid().safeParse(token).success) return null;
  const { data } = await supabase.rpc("get_order_status", { p_order_number: orderNumber, p_token: token });
  return data ?? null;
}

/** Datos para pagar SU pedido (solo mientras está pendiente de pago). */
export async function getPaymentInstructions(orderNumber: string, token: string) {
  const supabase = createSupabasePublicClient();
  if (!supabase || !z.uuid().safeParse(token).success) return null;
  const { data } = await supabase.rpc("get_order_payment_instructions", { p_order_number: orderNumber, p_token: token });
  return data ?? null;
}

/** Botón «Ya pagué»: registra la referencia. NO aprueba nada. */
export async function reportPayment(orderNumber: string, token: string, reference: string): Promise<ServiceResult<null>> {
  const supabase = createSupabasePublicClient();
  if (!supabase) return { ok: false, error: "Supabase no está configurado." };
  const { error } = await supabase.rpc("report_payment", {
    p_order_number: orderNumber,
    p_token: token,
    p_reference: reference.slice(0, 120),
  });
  return error ? { ok: false, error: dbError(error, "No se pudo registrar el aviso de pago.") } : { ok: true, data: null };
}
