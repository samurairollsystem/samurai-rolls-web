import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { formatCents } from "@/lib/money";
import type { AdminOrderSummary } from "@/services/admin/ordering.admin";
import { ORDER_STATUS_LABELS, type OrderStatus } from "@/types/ordering";

const TONE: Record<OrderStatus, "neutral" | "gold" | "success" | "warning" | "danger" | "primary"> = {
  pending_payment: "warning",
  confirmed: "gold",
  preparing: "gold",
  ready: "success",
  out_for_delivery: "success",
  delivered: "neutral",
  cancelled: "danger",
};

const time = new Intl.DateTimeFormat("es-VE", { timeZone: "America/Caracas", day: "2-digit", month: "short", hour: "numeric", minute: "2-digit" });

export function OrderList({ orders, empty }: { orders: AdminOrderSummary[]; empty: string }) {
  if (orders.length === 0) return <p className="rounded-panel bg-surface p-6 text-fg-muted ring-1 ring-line">{empty}</p>;
  return (
    <ul className="flex flex-col divide-y divide-line rounded-panel bg-surface ring-1 ring-line">
      {orders.map((o) => {
        const reported = o.status === "pending_payment" && o.payment?.reportedAt && (o.payment.status === "pending" || o.payment.status === "under_review");
        return (
          <li key={o.id}>
            {/*
              Teléfono: n.º + estado / cliente / fecha y modalidad / monto + «Ver».
              Escritorio ancho: una sola fila con columnas alineadas.
            */}
            <Link
              href={`/admin/pedidos/${o.id}`}
              className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 p-4 [grid-template-areas:'num_badges'_'name_name'_'meta_meta'_'amount_ver'] hover:bg-surface-2 xl:grid-cols-[7rem_minmax(0,1.3fr)_minmax(0,1fr)_minmax(8rem,auto)_minmax(0,1.2fr)] xl:items-center xl:gap-x-6 xl:py-3 xl:[grid-template-areas:'num_name_meta_amount_badges']"
            >
              <span className="font-bold tabular-nums [grid-area:num]">{o.orderNumber}</span>
              <span className="flex flex-wrap justify-end gap-1 [grid-area:badges]">
                <Badge tone={TONE[o.status]}>{ORDER_STATUS_LABELS[o.status]}</Badge>
                {reported && <Badge tone="primary">Pago reportado</Badge>}
                {o.payment?.status === "rejected" && o.status === "pending_payment" && <Badge tone="danger">Pago rechazado</Badge>}
                {o.deliveryFeePending && o.status === "pending_payment" && <Badge tone="warning">Falta costo delivery</Badge>}
              </span>
              <span className="min-w-0 truncate font-semibold [grid-area:name]">{o.customerName}</span>
              <span className="text-sm text-fg-subtle [grid-area:meta]">
                {time.format(new Date(o.createdAt))} · {o.fulfillment === "delivery" ? "Delivery" : "Retiro"}
              </span>
              <span className="mt-1 whitespace-nowrap font-bold tabular-nums [grid-area:amount] xl:mt-0 xl:text-right">{formatCents(o.totalCents, o.currency)}</span>
              <span aria-hidden className="mt-1 self-center justify-self-end text-sm font-bold text-gold [grid-area:ver] xl:hidden">
                Ver ›
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
