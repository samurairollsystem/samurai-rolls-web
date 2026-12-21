import "server-only";

import type { CurrencyCode } from "@/config/currency";
import { getPublicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { OrderStatus, PaymentMethodKind, PaymentStatus } from "@/types/ordering";

/** Lecturas del panel con la sesión del personal (RLS decide qué ve cada rol). */

export type AdminStoreOrdering = {
  ordersEnabled: boolean;
  currencies: CurrencyCode[];
  defaultCurrency: CurrencyCode;
  deliveryEnabled: boolean;
  pickupEnabled: boolean;
  pickupAddress: string;
  pickupInstructions: string;
  vesPolicy: "manual_only" | "convert_from_usd";
};

export type AdminRate = { vesPerUsd: number; effectiveAt: string; source: string; createdAt: string };

export type AdminPaymentMethod = {
  id: string;
  kind: PaymentMethodKind;
  name: string;
  instructions: string;
  currencies: CurrencyCode[];
  isActive: boolean;
  sortOrder: number;
  details: Record<string, string>;
};

export type AdminZone = {
  id: string;
  name: string;
  description: string;
  feeUsdCents: number | null;
  feeVesCents: number | null;
  isActive: boolean;
  sortOrder: number;
};

export async function getAdminOrderingSettings(): Promise<{ store: AdminStoreOrdering; methods: AdminPaymentMethod[]; zones: AdminZone[]; rates: AdminRate[] } | null> {
  if (!getPublicEnv()) return null;
  const supabase = await createSupabaseServerClient();
  const [s, m, z, r] = await Promise.all([
    supabase
      .from("store_settings")
      .select("orders_enabled, enabled_currencies, default_currency, delivery_enabled, pickup_enabled, pickup_address, pickup_instructions, ves_price_policy")
      .maybeSingle(),
    supabase
      .from("payment_methods")
      .select("id, kind, display_name, customer_instructions, accepted_currencies, is_active, sort_order, payment_method_details(details)")
      .order("sort_order")
      .order("created_at"),
    supabase.from("delivery_zones").select("id, name, description, fee_usd_cents, fee_ves_cents, is_active, sort_order").order("sort_order").order("name"),
    supabase.from("exchange_rates").select("ves_per_usd, effective_at, source, created_at").order("effective_at", { ascending: false }).order("id", { ascending: false }).limit(8),
  ]);
  if (s.error || !s.data) throw new Error(`No se pudieron leer los ajustes de venta: ${s.error?.message ?? "sin fila"}`);
  if (m.error) throw new Error(`No se pudieron leer los métodos de pago: ${m.error.message}`);
  if (z.error) throw new Error(`No se pudieron leer las zonas: ${z.error.message}`);

  return {
    store: {
      ordersEnabled: s.data.orders_enabled,
      currencies: s.data.enabled_currencies as CurrencyCode[],
      defaultCurrency: s.data.default_currency as CurrencyCode,
      deliveryEnabled: s.data.delivery_enabled,
      pickupEnabled: s.data.pickup_enabled,
      pickupAddress: s.data.pickup_address,
      pickupInstructions: s.data.pickup_instructions,
      vesPolicy: s.data.ves_price_policy === "convert_from_usd" ? "convert_from_usd" : "manual_only",
    },
    rates: (r.data ?? []).map((x) => ({ vesPerUsd: Number(x.ves_per_usd), effectiveAt: x.effective_at, source: x.source, createdAt: x.created_at })),
    methods: m.data.map((r) => {
      const rel = r.payment_method_details as unknown as { details: unknown } | { details: unknown }[] | null;
      const raw = (Array.isArray(rel) ? rel[0]?.details : rel?.details) ?? {};
      const details: Record<string, string> = {};
      if (raw && typeof raw === "object" && !Array.isArray(raw)) {
        for (const [k, v] of Object.entries(raw)) if (typeof v === "string") details[k] = v;
      }
      return {
        id: r.id,
        kind: r.kind as PaymentMethodKind,
        name: r.display_name,
        instructions: r.customer_instructions,
        currencies: r.accepted_currencies as CurrencyCode[],
        isActive: r.is_active,
        sortOrder: r.sort_order,
        details,
      };
    }),
    zones: z.data.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      feeUsdCents: r.fee_usd_cents,
      feeVesCents: r.fee_ves_cents === null ? null : Number(r.fee_ves_cents),
      isActive: r.is_active,
      sortOrder: r.sort_order,
    })),
  };
}

// --- Pedidos -----------------------------------------------------------

export type AdminOrderSummary = {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  fulfillment: "delivery" | "pickup";
  customerName: string;
  customerPhone: string;
  currency: CurrencyCode;
  totalCents: number;
  deliveryFeePending: boolean;
  createdAt: string;
  payment: { id: string; status: PaymentStatus; reportedAt: string | null; customerReference: string } | null;
};

export type AdminOrder = AdminOrderSummary & {
  customerEmail: string;
  deliveryZoneName: string;
  deliveryAddress: string;
  deliveryReference: string;
  subtotalCents: number;
  discountCents: number;
  deliveryFeeCents: number;
  customerNotes: string;
  cancelReason: string | null;
  paymentMethodName: string;
  paymentMethodId: string | null;
  /** Ubicación GPS del cliente (null si no la compartió) */
  deliveryLat: number | null;
  deliveryLng: number | null;
  items: { id: number; name: string; quantity: number; lineTotalCents: number; notes: string; options: { group?: string; name?: string }[] }[];
  payments: { id: string; status: PaymentStatus; amountCents: number; currency: CurrencyCode; reportedAt: string | null; customerReference: string; rejectionReason: string | null; createdAt: string }[];
  events: { id: number; type: string; toStatus: OrderStatus | null; createdAt: string; details: Record<string, unknown> }[];
};

type PaymentRow = {
  id: string; status: PaymentStatus; amount_cents: number; currency: CurrencyCode; customer_reported_at: string | null;
  customer_reference: string; rejection_reason: string | null; created_at: string;
};

const SUMMARY_COLS = `id, order_number, status, fulfillment, customer_name, customer_phone, currency, total_cents, delivery_fee_pending, created_at,
  payments(id, status, amount_cents, currency, customer_reported_at, customer_reference, rejection_reason, created_at)`;

type SummaryRow = {
  id: string; order_number: string; status: OrderStatus; fulfillment: "delivery" | "pickup"; customer_name: string; customer_phone: string;
  currency: CurrencyCode; total_cents: number; delivery_fee_pending: boolean; created_at: string; payments: PaymentRow[];
};

function latestPayment(rows: PaymentRow[]) {
  return [...rows].sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null;
}

function toSummary(r: SummaryRow): AdminOrderSummary {
  const p = latestPayment(r.payments);
  return {
    id: r.id,
    orderNumber: r.order_number,
    status: r.status,
    fulfillment: r.fulfillment,
    customerName: r.customer_name,
    customerPhone: r.customer_phone,
    currency: r.currency,
    totalCents: Number(r.total_cents),
    deliveryFeePending: r.delivery_fee_pending,
    createdAt: r.created_at,
    payment: p ? { id: p.id, status: p.status, reportedAt: p.customer_reported_at, customerReference: p.customer_reference } : null,
  };
}

export type OrderListFilter = "activos" | "pago" | "cocina" | "cerrados";

export async function listAdminOrders(filter: OrderListFilter): Promise<AdminOrderSummary[]> {
  if (!getPublicEnv()) return [];
  const supabase = await createSupabaseServerClient();
  const statuses: Record<OrderListFilter, OrderStatus[]> = {
    pago: ["pending_payment"],
    cocina: ["confirmed", "preparing", "ready", "out_for_delivery"],
    activos: ["pending_payment", "confirmed", "preparing", "ready", "out_for_delivery"],
    cerrados: ["delivered", "cancelled"],
  };
  const { data, error } = await supabase
    .from("orders")
    .select(SUMMARY_COLS)
    .in("status", statuses[filter])
    .order("created_at", { ascending: filter === "cerrados" ? false : true })
    .limit(filter === "cerrados" ? 100 : 200)
    .returns<SummaryRow[]>();
  if (error) throw new Error(`No se pudieron leer los pedidos: ${error.message}`);
  return (data ?? []).map(toSummary);
}

export async function getAdminOrder(id: string): Promise<AdminOrder | null> {
  if (!getPublicEnv()) return null;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("orders")
    .select(
      `${SUMMARY_COLS}, customer_email, delivery_zone_name, delivery_address, delivery_reference, subtotal_cents, discount_cents,
       delivery_fee_cents, customer_notes, cancel_reason, payment_method_id, delivery_lat, delivery_lng, method:payment_methods(display_name),
       order_items(id, product_name, quantity, line_total_cents, notes, options),
       order_events(id, event_type, to_status, created_at, details)`,
    )
    .eq("id", id)
    .maybeSingle<
      SummaryRow & {
        customer_email: string; delivery_zone_name: string; delivery_address: string; delivery_reference: string;
        subtotal_cents: number; discount_cents: number; delivery_fee_cents: number; customer_notes: string; cancel_reason: string | null; payment_method_id: string | null;
        delivery_lat: number | string | null; delivery_lng: number | string | null;
        method: { display_name: string } | null;
        order_items: { id: number; product_name: string; quantity: number; line_total_cents: number; notes: string; options: unknown }[];
        order_events: { id: number; event_type: string; to_status: OrderStatus | null; created_at: string; details: unknown }[];
      }
    >();
  if (error) throw new Error(`No se pudo leer el pedido: ${error.message}`);
  if (!data) return null;
  return {
    ...toSummary(data),
    customerEmail: data.customer_email,
    deliveryZoneName: data.delivery_zone_name,
    deliveryAddress: data.delivery_address,
    deliveryReference: data.delivery_reference,
    subtotalCents: Number(data.subtotal_cents),
    discountCents: Number(data.discount_cents),
    deliveryFeeCents: Number(data.delivery_fee_cents),
    customerNotes: data.customer_notes,
    cancelReason: data.cancel_reason,
    paymentMethodName: data.method?.display_name ?? "",
    paymentMethodId: data.payment_method_id,
    deliveryLat: data.delivery_lat === null ? null : Number(data.delivery_lat),
    deliveryLng: data.delivery_lng === null ? null : Number(data.delivery_lng),
    items: [...data.order_items]
      .sort((a, b) => a.id - b.id)
      .map((i) => ({
        id: i.id,
        name: i.product_name,
        quantity: i.quantity,
        lineTotalCents: Number(i.line_total_cents),
        notes: i.notes,
        options: Array.isArray(i.options) ? (i.options as { group?: string; name?: string }[]) : [],
      })),
    payments: [...data.payments]
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((p) => ({
        id: p.id,
        status: p.status,
        amountCents: Number(p.amount_cents),
        currency: p.currency,
        reportedAt: p.customer_reported_at,
        customerReference: p.customer_reference,
        rejectionReason: p.rejection_reason,
        createdAt: p.created_at,
      })),
    events: [...data.order_events]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((e) => ({
        id: e.id,
        type: e.event_type,
        toStatus: e.to_status,
        createdAt: e.created_at,
        details: e.details && typeof e.details === "object" && !Array.isArray(e.details) ? (e.details as Record<string, unknown>) : {},
      })),
  };
}

export type NewOrderAlert = { id: string; orderNumber: string; totalCents: number; currency: CurrencyCode; createdAt: string; customerName: string };

/**
 * Pedidos creados después de `since` (para las alertas del panel). Sin `since`
 * solo devuelve el cursor: la fecha del pedido más reciente, sin alertas, así
 * al abrir el panel por primera vez no suenan los pedidos viejos. RLS limita
 * lo que cada rol puede ver. Como mucho 10 por consulta.
 */
export async function listOrdersCreatedAfter(since: string | null): Promise<{ cursor: string; orders: NewOrderAlert[] }> {
  const now = new Date().toISOString();
  if (!getPublicEnv()) return { cursor: since ?? now, orders: [] };
  const supabase = await createSupabaseServerClient();
  if (!since) {
    const { data } = await supabase.from("orders").select("created_at").order("created_at", { ascending: false }).limit(1).returns<{ created_at: string }[]>();
    return { cursor: data?.[0]?.created_at ?? now, orders: [] };
  }
  const { data, error } = await supabase
    .from("orders")
    .select("id, order_number, total_cents, currency, created_at, customer_name")
    .gt("created_at", since)
    .order("created_at", { ascending: true })
    .limit(10)
    .returns<{ id: string; order_number: string; total_cents: number; currency: CurrencyCode; created_at: string; customer_name: string }[]>();
  if (error) throw new Error(`No se pudieron leer los pedidos nuevos: ${error.message}`);
  const orders = (data ?? []).map((r) => ({
    id: r.id,
    orderNumber: r.order_number,
    totalCents: Number(r.total_cents),
    currency: r.currency,
    createdAt: r.created_at,
    customerName: r.customer_name,
  }));
  return { cursor: orders.at(-1)?.createdAt ?? since, orders };
}
