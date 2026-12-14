import type { Metadata } from "next";
import Link from "next/link";
import { OrderList } from "@/components/admin/orders/order-list";
import { AutoRefresh } from "@/components/admin/orders/auto-refresh";
import { requireStaff } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { listAdminOrders, type OrderListFilter } from "@/services/admin/ordering.admin";

export const metadata: Metadata = { title: "Pedidos" };

const TABS: { id: OrderListFilter; label: string }[] = [
  { id: "activos", label: "En curso" },
  { id: "pago", label: "Esperando pago" },
  { id: "cocina", label: "Cocina y entrega" },
  { id: "cerrados", label: "Cerrados" },
];

export default async function OrdersPage({ searchParams }: PageProps<"/admin/pedidos">) {
  await requireStaff(["admin", "cashier", "kitchen"]);
  const { vista } = await searchParams;
  const filter = TABS.find((t) => t.id === vista)?.id ?? "activos";
  const orders = await listAdminOrders(filter);

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <AutoRefresh />
      <header className="flex flex-col gap-2">
        <h1 className="display text-6xl">Pedidos</h1>
        <p className="text-fg-muted">Se actualiza sola cada 20 segundos. Los más antiguos primero.</p>
      </header>
      <nav aria-label="Filtrar pedidos" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={`/admin/pedidos?vista=${t.id}`}
            aria-current={filter === t.id ? "page" : undefined}
            className={cn("h-9 shrink-0 content-center rounded-full px-3 text-sm font-bold", filter === t.id ? "bg-gold text-on-gold" : "bg-surface text-fg-muted ring-1 ring-inset ring-line")}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      <OrderList orders={orders} empty="No hay pedidos en esta vista." />
    </div>
  );
}
