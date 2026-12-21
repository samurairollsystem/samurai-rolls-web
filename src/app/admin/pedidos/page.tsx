import type { Metadata } from "next";
import Link from "next/link";
import { OrderList } from "@/components/admin/orders/order-list";
import { AutoRefresh } from "@/components/admin/orders/auto-refresh";
import { tabCounts } from "@/components/admin/orders/tab-counts";
import { SoundToggle } from "@/components/admin/orders/new-order-alerts";
import { after } from "next/server";
import { Suspense } from "react";
import { RememberListUrl } from "@/components/admin/back-link";
import { hasAnyRole, requireStaff } from "@/lib/auth";
import { isWhatsAppApiEnabled } from "@/integrations/whatsapp/cloud-api";
import { listFeedbackDue, sendDueFeedback } from "@/services/notifications.service";
import { SectionTabs } from "@/components/admin/section-tabs";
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
  const staff = await requireStaff(["admin", "cashier", "kitchen"]);
  const { vista } = await searchParams;
  const filter = TABS.find((t) => t.id === vista)?.id ?? "activos";
  const canCash = hasAnyRole(staff, ["admin", "cashier"]);
  const [orders, active, feedbackDue] = await Promise.all([
    listAdminOrders(filter),
    // Para los contadores de las pestañas (si la vista ya son los activos, no se repite la consulta)
    filter === "activos" ? null : listAdminOrders("activos"),
    canCash && !isWhatsAppApiEnabled() ? listFeedbackDue() : Promise.resolve([]),
  ]);
  const counts = tabCounts(active ?? orders);
  // Con la API configurada, las encuestas pendientes se envían solas
  if (canCash) after(() => sendDueFeedback());

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6 xl:max-w-none">
      <Suspense fallback={null}>
        <RememberListUrl />
      </Suspense>
      <AutoRefresh />
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <h1 className="display page-title xl:text-5xl">Pedidos</h1>
          <p className="text-fg-muted">Se actualiza sola cada pocos segundos. Los más antiguos primero.</p>
        </div>
        {canCash && <SoundToggle />}
      </header>
      <SectionTabs section="pedidos" roles={staff.roles} counts={counts} />
      {/* Los filtros se desplazan de lado; el degradado avisa que hay más a la derecha */}
      <div className="relative">
      <nav aria-label="Filtrar pedidos" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 pr-8 overflow-y-hidden [scrollbar-width:none] sm:pr-1 [&::-webkit-scrollbar]:hidden">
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
        <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-bg to-transparent sm:hidden" />
      </div>
      {feedbackDue.length > 0 && (
        <section className="flex flex-col gap-2 rounded-panel bg-gold-soft p-4 ring-1 ring-gold">
          <p className="text-sm font-bold">Encuesta pendiente: entregados hace más de una hora</p>
          <ul className="flex flex-wrap gap-2">
            {feedbackDue.map((o) => (
              <li key={o.id}>
                <Link href={`/admin/pedidos/${o.id}`} className="inline-flex h-9 items-center rounded-control bg-bg px-3 text-sm font-bold ring-1 ring-line hover:ring-gold">
                  {o.orderNumber} · {o.customerName.split(" ")[0]}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <OrderList orders={orders} empty="No hay pedidos en esta vista." />
    </div>
  );
}
