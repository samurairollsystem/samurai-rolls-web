import "server-only";

import { isWhatsAppApiEnabled, sendTemplate } from "@/integrations/whatsapp/cloud-api";
import { formatCents } from "@/lib/money";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { kindForStatus, toWhatsAppNumber, type MessageOrder, type NotificationKind } from "@/lib/whatsapp/messages";
import { getSiteSettings } from "@/services/site.service";

/** URL pública de la tienda (para el enlace de seguimiento del pedido). */
export function siteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "");
  if (explicit) return explicit;
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  return vercel ? `https://${vercel}` : "http://localhost:3000";
}

type OrderRow = {
  id: string;
  order_number: string;
  public_token: string;
  customer_name: string;
  customer_phone: string;
  fulfillment: "delivery" | "pickup";
  currency: "USD" | "VES";
  total_cents: number;
  delivery_fee_pending: boolean;
  delivery_address: string;
  order_items: { product_name: string; quantity: number; id: number }[];
};

const ORDER_COLS =
  "id, order_number, public_token, customer_name, customer_phone, fulfillment, currency, total_cents, delivery_fee_pending, delivery_address, order_items(id, product_name, quantity)";

export function toMessageOrder(r: OrderRow): MessageOrder & { phone: string } {
  return {
    orderNumber: r.order_number,
    customerName: r.customer_name,
    fulfillment: r.fulfillment,
    currency: r.currency,
    totalCents: Number(r.total_cents),
    deliveryFeePending: r.delivery_fee_pending,
    deliveryAddress: r.delivery_address,
    items: [...r.order_items].sort((a, b) => a.id - b.id).map((i) => ({ name: i.product_name, quantity: i.quantity })),
    trackingUrl: `${siteUrl()}/pedido/${r.order_number}?t=${r.public_token}`,
    phone: r.customer_phone,
  };
}

/** Datos del pedido para armar los mensajes (con la sesión del personal). */
export async function getMessageOrder(orderId: string) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("orders").select(ORDER_COLS).eq("id", orderId).maybeSingle<OrderRow>();
  return data ? toMessageOrder(data) : null;
}

export type SentNotification = { kind: NotificationKind; channel: string; status: string; createdAt: string };

export async function listOrderNotifications(orderId: string): Promise<SentNotification[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("order_notifications")
    .select("kind, channel, status, created_at")
    .eq("order_id", orderId)
    .order("created_at");
  return (data ?? []).map((n) => ({ kind: n.kind as NotificationKind, channel: n.channel, status: n.status, createdAt: n.created_at }));
}

// --- Envío automático (API oficial) -----------------------------------------

function templateParams(kind: NotificationKind, o: MessageOrder, instagram: string): string[] {
  const name = o.customerName.trim().split(/\s+/)[0] ?? "";
  switch (kind) {
    case "order_received":
      return [name, o.orderNumber, formatCents(o.totalCents, o.currency), o.trackingUrl];
    case "preparing":
    case "out_for_delivery":
      return [name, o.orderNumber, o.trackingUrl];
    case "ready_for_pickup":
      return [name, o.orderNumber];
    case "feedback":
      return [name, o.orderNumber, instagram ? `instagram.com/${instagram.replace(/^@/, "")}` : "Instagram"];
  }
}

/**
 * Envía un aviso por la API si está configurada. Reserva el aviso en la
 * base ANTES de enviarlo (índice único por pedido y tipo): aunque dos
 * procesos lo intenten a la vez, el cliente lo recibe una sola vez.
 * Nunca lanza: un fallo de WhatsApp no debe romper el flujo del pedido.
 */
export async function sendAutomaticNotification(orderId: string, kind: NotificationKind): Promise<void> {
  if (!isWhatsAppApiEnabled()) return;
  try {
    const admin = createSupabaseAdminClient();
    const { data: order } = await admin.from("orders").select(ORDER_COLS).eq("id", orderId).maybeSingle<OrderRow>();
    if (!order) return;
    const to = toWhatsAppNumber(order.customer_phone);
    if (!to) return;

    const reserve = await admin
      .from("order_notifications")
      .insert({ order_id: orderId, kind, channel: "whatsapp_api", status: "sending" })
      .select("id")
      .single();
    if (reserve.error) return; // ya enviado (o en curso)

    const settings = await getSiteSettings();
    const result = await sendTemplate(to, kind, templateParams(kind, toMessageOrder(order), settings.instagram));
    await admin
      .from("order_notifications")
      .update(result.ok ? { status: "sent", error: null } : { status: "failed", error: result.error.slice(0, 500) })
      .eq("id", reserve.data.id);
    if (!result.ok) console.error(`[whatsapp] ${kind} ${order.order_number}:`, result.error);
  } catch (e) {
    console.error("[whatsapp]", e instanceof Error ? e.message : e);
  }
}

/** Aviso automático que corresponde al nuevo estado del pedido, si hay. */
export async function sendForStatus(orderId: string, status: string): Promise<void> {
  if (!isWhatsAppApiEnabled()) return;
  try {
    const admin = createSupabaseAdminClient();
    const { data } = await admin.from("orders").select("fulfillment").eq("id", orderId).maybeSingle();
    const kind = data ? kindForStatus(status, data.fulfillment) : null;
    if (kind && kind !== "order_received") await sendAutomaticNotification(orderId, kind);
  } catch (e) {
    console.error("[whatsapp]", e instanceof Error ? e.message : e);
  }
}

// --- Encuesta una hora después de entregado -----------------------------------

const HOUR = 3600_000;

/** Pedidos entregados hace más de 1 h (y menos de 48 h) sin encuesta enviada. */
async function ordersDueForFeedback(client: Awaited<ReturnType<typeof createSupabaseServerClient>> | ReturnType<typeof createSupabaseAdminClient>) {
  const now = Date.now();
  const { data } = await client
    .from("order_events")
    .select("order_id, created_at")
    .eq("to_status", "delivered")
    .lte("created_at", new Date(now - HOUR).toISOString())
    .gte("created_at", new Date(now - 48 * HOUR).toISOString());
  const ids = [...new Set((data ?? []).map((e) => e.order_id))];
  if (ids.length === 0) return [];
  const { data: sent } = await client.from("order_notifications").select("order_id").eq("kind", "feedback").in("order_id", ids).neq("status", "failed");
  const done = new Set((sent ?? []).map((s) => s.order_id));
  return ids.filter((id) => !done.has(id));
}

/** Modo automático: envía las encuestas pendientes. */
export async function sendDueFeedback(): Promise<void> {
  if (!isWhatsAppApiEnabled()) return;
  try {
    const admin = createSupabaseAdminClient();
    for (const id of (await ordersDueForFeedback(admin)).slice(0, 20)) await sendAutomaticNotification(id, "feedback");
  } catch (e) {
    console.error("[whatsapp] encuestas:", e instanceof Error ? e.message : e);
  }
}

/** Modo botón: pedidos a los que hay que enviarles la encuesta a mano. */
export async function listFeedbackDue(): Promise<{ id: string; orderNumber: string; customerName: string }[]> {
  const supabase = await createSupabaseServerClient();
  const ids = await ordersDueForFeedback(supabase);
  if (ids.length === 0) return [];
  const { data } = await supabase.from("orders").select("id, order_number, customer_name").in("id", ids).order("created_at");
  return (data ?? []).map((o) => ({ id: o.id, orderNumber: o.order_number, customerName: o.customer_name }));
}
