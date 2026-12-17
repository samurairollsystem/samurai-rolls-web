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
            <Link href={`/admin/pedidos/${o.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4 hover:bg-surface-2 xl:grid xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(8rem,auto)_minmax(0,1.2fr)] xl:gap-x-6 xl:py-3">
              <span className="flex min-w-0 flex-1 flex-col xl:contents">
                <span className="font-bold xl:truncate">
                  {o.orderNumber} · {o.customerName}
                </span>
                <span className="text-sm text-fg-subtle">
                  {time.format(new Date(o.createdAt))} · {o.fulfillment === "delivery" ? "Delivery" : "Retiro"}
                </span>
              </span>
              <span className="font-bold tabular-nums xl:text-right">{formatCents(o.totalCents, o.currency)}</span>
              <span className="flex flex-wrap gap-1 xl:justify-end">
                <Badge tone={TONE[o.status]}>{ORDER_STATUS_LABELS[o.status]}</Badge>
                {reported && <Badge tone="primary">Dice que pagó</Badge>}
                {o.payment?.status === "rejected" && o.status === "pending_payment" && <Badge tone="danger">Pago rechazado</Badge>}
                {o.deliveryFeePending && o.status === "pending_payment" && <Badge tone="warning">Falta costo delivery</Badge>}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
