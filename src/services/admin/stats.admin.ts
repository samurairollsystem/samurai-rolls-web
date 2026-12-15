import "server-only";

import { getPublicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { OrderStatus } from "@/types/ordering";

/**
 * Estadísticas del dashboard, calculadas con los pedidos de los últimos
 * 30 días (con la sesión del personal: RLS decide qué ve cada rol).
 * Las ventas en USD y en Bs. se reportan por separado: no se suman monedas.
 * «Venta» = pedido con pago aprobado (confirmado en adelante, no cancelado).
 * Días según la hora de Caracas.
 */

const TZ = "America/Caracas";
const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const SOLD: OrderStatus[] = ["confirmed", "preparing", "ready", "out_for_delivery", "delivered"];

type Money = { USD: number; VES: number };
const zero = (): Money => ({ USD: 0, VES: 0 });

export type DashboardStats = {
  today: { orders: number; sold: number; revenue: Money; avgTicket: Money };
  month: { orders: number; sold: number; cancelled: number; revenue: Money; avgTicket: Money; customers: number; delivery: number; pickup: number };
  live: { awaitingPayment: number; reportedPaid: number; inKitchen: number; onTheWay: number };
  daily: { day: string; label: string; sold: number; revenue: Money }[];
  topProducts: { name: string; quantity: number }[];
  paymentMethods: { name: string; count: number }[];
  catalog: { products: number; available: number; categories: number };
};

type Row = {
  status: OrderStatus;
  fulfillment: "delivery" | "pickup";
  currency: "USD" | "VES";
  total_cents: number;
  customer_phone: string;
  created_at: string;
  method: { display_name: string } | null;
  order_items: { product_name: string; quantity: number }[];
  payments: { status: string; customer_reported_at: string | null }[];
};

export async function getDashboardStats(): Promise<DashboardStats | null> {
  if (!getPublicEnv()) return null;
  const supabase = await createSupabaseServerClient();
  const since = new Date(Date.now() - 30 * 86400_000);

  const [orders, products, categories] = await Promise.all([
    supabase
      .from("orders")
      .select(
        "status, fulfillment, currency, total_cents, customer_phone, created_at, method:payment_methods(display_name), order_items(product_name, quantity), payments(status, customer_reported_at)",
      )
      .gte("created_at", since.toISOString())
      .order("created_at")
      .limit(5000)
      .returns<Row[]>(),
    supabase.from("products").select("is_active, is_available"),
    supabase.from("categories").select("id", { count: "exact", head: true }).eq("is_active", true),
  ]);
  if (orders.error) throw new Error(`No se pudieron leer las estadísticas: ${orders.error.message}`);
  const rows = orders.data ?? [];

  const todayKey = dayKey.format(new Date());
  const isSold = (r: Row) => SOLD.includes(r.status);
  const add = (m: Money, r: Row) => {
    m[r.currency] += Number(r.total_cents);
  };
  const avg = (rev: Money, list: Row[]): Money => {
    const n = { USD: list.filter((r) => r.currency === "USD").length, VES: list.filter((r) => r.currency === "VES").length };
    return { USD: n.USD ? Math.round(rev.USD / n.USD) : 0, VES: n.VES ? Math.round(rev.VES / n.VES) : 0 };
  };

  // Hoy
  const todayRows = rows.filter((r) => dayKey.format(new Date(r.created_at)) === todayKey);
  const todaySold = todayRows.filter(isSold);
  const todayRevenue = zero();
  todaySold.forEach((r) => add(todayRevenue, r));

  // 30 días
  const sold = rows.filter(isSold);
  const revenue = zero();
  sold.forEach((r) => add(revenue, r));

  // Serie diaria: últimos 14 días, incluidos los días sin ventas
  const daily: DashboardStats["daily"] = [];
  const labelFmt = new Intl.DateTimeFormat("es-VE", { timeZone: TZ, weekday: "short", day: "numeric" });
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400_000);
    daily.push({ day: dayKey.format(d), label: labelFmt.format(d), sold: 0, revenue: zero() });
  }
  const byDay = new Map(daily.map((d) => [d.day, d]));
  for (const r of sold) {
    const d = byDay.get(dayKey.format(new Date(r.created_at)));
    if (d) {
      d.sold += 1;
      add(d.revenue, r);
    }
  }

  // Platos más vendidos (por unidades)
  const qty = new Map<string, number>();
  for (const r of sold) for (const i of r.order_items) qty.set(i.product_name, (qty.get(i.product_name) ?? 0) + i.quantity);
  const topProducts = [...qty].map(([name, quantity]) => ({ name, quantity })).sort((a, b) => b.quantity - a.quantity).slice(0, 6);

  const methods = new Map<string, number>();
  for (const r of sold) {
    const name = r.method?.display_name ?? "Sin método";
    methods.set(name, (methods.get(name) ?? 0) + 1);
  }

  const pending = rows.filter((r) => r.status === "pending_payment");
  const prods = products.data ?? [];

  return {
    today: { orders: todayRows.length, sold: todaySold.length, revenue: todayRevenue, avgTicket: avg(todayRevenue, todaySold) },
    month: {
      orders: rows.length,
      sold: sold.length,
      cancelled: rows.filter((r) => r.status === "cancelled").length,
      revenue,
      avgTicket: avg(revenue, sold),
      customers: new Set(sold.map((r) => r.customer_phone)).size,
      delivery: sold.filter((r) => r.fulfillment === "delivery").length,
      pickup: sold.filter((r) => r.fulfillment === "pickup").length,
    },
    live: {
      awaitingPayment: pending.length,
      reportedPaid: pending.filter((r) => r.payments.some((p) => (p.status === "pending" || p.status === "under_review") && p.customer_reported_at)).length,
      inKitchen: rows.filter((r) => r.status === "confirmed" || r.status === "preparing").length,
      onTheWay: rows.filter((r) => r.status === "ready" || r.status === "out_for_delivery").length,
    },
    daily,
    topProducts,
    paymentMethods: [...methods].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    catalog: { products: prods.filter((p) => p.is_active).length, available: prods.filter((p) => p.is_active && p.is_available).length, categories: categories.count ?? 0 },
  };
}
