import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { ArrowLeft, MapPin, MessageCircle } from "lucide-react";
import { AutoRefresh } from "@/components/admin/orders/auto-refresh";
import { SoundToggle } from "@/components/admin/orders/new-order-alerts";
import { PrintButtons } from "@/components/admin/print/print-buttons";
import { Badge } from "@/components/ui/badge";
import { ExternalButtonLink } from "@/components/ui/button";
import { buildWhatsAppLink } from "@/integrations/whatsapp/link";
import { requireStaff } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { formatCents } from "@/lib/money";
import { nextStep } from "@/lib/orders/next-step";
import { ticketPayload } from "@/lib/orders/ticket-payload";
import { mapsLink } from "@/lib/orders/maps-link";
import { getAdminOrder, listAdminOrders, type AdminOrderSummary } from "@/services/admin/ordering.admin";
import { getSiteSettings } from "@/services/site.service";
import { ORDER_STATUS_LABELS, type OrderStatus } from "@/types/ordering";
import { AdvanceOrder, ApprovePayment, RejectPayment, ReopenPayment } from "../pedidos/[id]/order-actions";
import { MarkSeen } from "./mark-seen";

export const metadata: Metadata = { title: "Caja" };

/*
 * Modo caja: una sola pantalla para la hora pico, sin barra lateral.
 *  - PC y tablet (≥1024 px): lista a la izquierda, detalle con acciones a la derecha.
 *  - Teléfono: pestañas rápidas y lista; al tocar un pedido se ve su detalle.
 * Mismas acciones y permisos que el detalle del pedido (se verifican en el
 * servidor y en la base de datos); aquí solo cambia la presentación.
 */

const VIEWS = [
  { id: "verificar", label: "Por verificar", statuses: ["pending_payment"] },
  { id: "cocina", label: "En cocina", statuses: ["confirmed", "preparing"] },
  { id: "listos", label: "Listos", statuses: ["ready", "out_for_delivery"] },
] as const satisfies readonly { id: string; label: string; statuses: readonly OrderStatus[] }[];
type ViewId = (typeof VIEWS)[number]["id"];

const TONE: Record<OrderStatus, "neutral" | "gold" | "success" | "warning" | "danger" | "primary"> = {
  pending_payment: "warning",
  confirmed: "gold",
  preparing: "gold",
  ready: "success",
  out_for_delivery: "success",
  delivered: "neutral",
  cancelled: "danger",
};

const time = new Intl.DateTimeFormat("es-VE", { timeZone: "America/Caracas", hour: "numeric", minute: "2-digit" });

const reported = (o: AdminOrderSummary) =>
  o.status === "pending_payment" && !!o.payment?.reportedAt && (o.payment.status === "pending" || o.payment.status === "under_review");

function href(view: ViewId, pedido?: string) {
  return `/admin/caja?vista=${view}${pedido ? `&pedido=${pedido}` : ""}`;
}

export default async function CajaPage({ searchParams }: PageProps<"/admin/caja">) {
  await requireStaff(["admin", "cashier"]);
  const { vista, pedido } = await searchParams;
  const view: ViewId = VIEWS.find((v) => v.id === vista)?.id ?? "verificar";
  const selectedId = typeof pedido === "string" && z.uuid().safeParse(pedido).success ? pedido : null;

  const [active, order, settings] = await Promise.all([
    listAdminOrders("activos"),
    selectedId ? getAdminOrder(selectedId) : Promise.resolve(null),
    getSiteSettings(),
  ]);
  const byView = Object.fromEntries(
    VIEWS.map((v) => {
      const list = active.filter((o) => (v.statuses as readonly OrderStatus[]).includes(o.status));
      // Por verificar: primero los que avisaron que pagaron
      if (v.id === "verificar") list.sort((a, b) => Number(reported(b)) - Number(reported(a)));
      return [v.id, list];
    }),
  ) as Record<ViewId, AdminOrderSummary[]>;
  const list = byView[view];

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-4">
      <AutoRefresh />
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/admin"
            className="hidden h-10 items-center gap-2 rounded-control px-3 text-sm font-bold text-fg-muted ring-1 ring-inset ring-line-strong hover:text-fg md:inline-flex"
          >
            <ArrowLeft className="size-4" aria-hidden /> Panel
          </Link>
          <h1 className="display text-4xl xl:text-5xl">Caja</h1>
        </div>
        <SoundToggle />
      </header>

      {/* Pestañas rápidas con contador */}
      <nav aria-label="Vistas de caja" className="grid grid-cols-3 gap-2">
        {VIEWS.map((v) => {
          const n = byView[v.id].length;
          const current = v.id === view;
          return (
            <Link
              key={v.id}
              href={href(v.id)}
              aria-current={current ? "page" : undefined}
              className={cn(
                "flex min-h-14 flex-col items-center justify-center rounded-card px-2 text-center text-sm font-bold ring-1 ring-inset",
                current ? "bg-gold text-on-gold ring-gold" : "bg-surface text-fg-muted ring-line hover:text-fg",
              )}
            >
              <span className="text-xl leading-6 tabular-nums">{n}</span>
              <span className="leading-4">{v.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start">
        {/* Lista: en teléfono se oculta cuando hay un pedido abierto */}
        <section aria-label={`Pedidos: ${VIEWS.find((v) => v.id === view)?.label}`} className={cn(order && "hidden lg:block")}>
          {list.length === 0 ? (
            <p className="rounded-panel bg-surface p-6 text-fg-muted ring-1 ring-line">No hay pedidos en esta vista.</p>
          ) : (
            <ul className="flex flex-col gap-2 lg:max-h-[calc(100dvh-14rem)] lg:overflow-y-auto lg:pr-1">
              {list.map((o) => {
                const isSelected = o.id === order?.id;
                return (
                  <li key={o.id}>
                    <Link
                      href={href(view, o.id)}
                      aria-current={isSelected ? "true" : undefined}
                      className={cn(
                        "grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 rounded-card p-4 ring-1",
                        isSelected ? "bg-gold-soft ring-gold" : "bg-surface ring-line hover:bg-surface-2",
                      )}
                    >
                      <span className="font-bold tabular-nums">{o.orderNumber}</span>
                      <span className="justify-self-end">
                        {reported(o) ? <Badge tone="primary">Pago reportado</Badge> : <Badge tone={TONE[o.status]}>{ORDER_STATUS_LABELS[o.status]}</Badge>}
                      </span>
                      <span className="min-w-0 truncate text-sm">{o.customerName}</span>
                      <span className="whitespace-nowrap text-right font-bold tabular-nums">{formatCents(o.totalCents, o.currency)}</span>
                      <span className="col-span-2 text-xs text-fg-subtle">
                        {time.format(new Date(o.createdAt))} · {o.fulfillment === "delivery" ? "Delivery" : "Retiro"}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Detalle operativo */}
        {order ? (
          <OrderPanel order={order} view={view} businessName={settings.businessName} />
        ) : (
          <p className="hidden rounded-panel bg-surface p-8 text-center text-fg-muted ring-1 ring-line lg:block">
            {selectedId ? "Ese pedido ya no existe o no tienes acceso." : "Elige un pedido de la lista para operar."}
          </p>
        )}
      </div>
    </div>
  );
}

function OrderPanel({ order, view, businessName }: { order: NonNullable<Awaited<ReturnType<typeof getAdminOrder>>>; view: ViewId; businessName: string }) {
  const money = (c: number) => formatCents(c, order.currency);
  const openPayment = order.payments.find((p) => p.status === "pending" || p.status === "under_review");
  const step = nextStep(order.status, order.fulfillment);
  const phone = order.customerPhone.replace(/^0/, "58");
  const wa = buildWhatsAppLink(phone, `Hola ${order.customerName.split(" ")[0]}, te escribimos de Samurai Rolls por tu pedido ${order.orderNumber}.`);
  const closed = order.status === "delivered" || order.status === "cancelled";

  return (
    <section
      aria-label={`Pedido ${order.orderNumber}`}
      // Botones grandes para operar rápido con el dedo
      className="flex flex-col gap-5 rounded-panel bg-surface p-5 ring-1 ring-line sm:p-6 [&_button]:min-h-12 [&_button]:text-base"
    >
      <MarkSeen id={order.id} />
      <Link href={href(view)} className="inline-flex items-center gap-2 self-start text-sm font-bold text-gold lg:hidden">
        <ArrowLeft className="size-4" aria-hidden /> Volver a la lista
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="display text-4xl">{order.orderNumber}</h2>
          <p className="font-bold">{order.customerName}</p>
          <p className="text-sm text-fg-muted">
            {time.format(new Date(order.createdAt))} · {order.fulfillment === "delivery" ? "Delivery" : "Retiro en el local"} · {order.paymentMethodName}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <Badge tone={TONE[order.status]}>{ORDER_STATUS_LABELS[order.status]}</Badge>
          <span className="whitespace-nowrap text-2xl font-extrabold tabular-nums">{order.deliveryFeePending ? `${money(order.totalCents)} + delivery` : money(order.totalCents)}</span>
        </div>
      </div>

      {/* Acción principal según el estado */}
      {order.status === "pending_payment" && (
        <div className="flex flex-col gap-3 rounded-card bg-bg p-4 ring-1 ring-gold/60 [&_button]:w-full sm:[&_button]:w-auto">
          {openPayment ? (
            <>
              <p className="text-sm">
                Referencia: <strong>{openPayment.customerReference || "—"}</strong>
                {openPayment.reportedAt ? ` · avisó a las ${time.format(new Date(openPayment.reportedAt))}` : " · todavía no avisa que pagó"}
              </p>
              <ApprovePayment
                orderId={order.id}
                paymentId={openPayment.id}
                amountText={money(openPayment.amountCents)}
                disabledReason={order.deliveryFeePending ? "Define el costo de delivery en el detalle del pedido antes de aprobar." : undefined}
              />
              <RejectPayment orderId={order.id} paymentId={openPayment.id} />
            </>
          ) : (
            <>
              <p className="text-sm text-fg-muted">El último pago fue rechazado.</p>
              {order.paymentMethodId && <ReopenPayment orderId={order.id} methodId={order.paymentMethodId} />}
            </>
          )}
        </div>
      )}
      {step && (
        <div className="[&_button]:w-full sm:[&_button]:w-auto">
          <AdvanceOrder orderId={order.id} next={step.next} label={step.label} />
        </div>
      )}

      <div className="grid gap-2 sm:grid-cols-2">
        {!closed && order.status !== "pending_payment" && (
          <div className="[&>div]:grid [&>div]:grid-cols-2 [&_button]:w-full sm:col-span-2">
            <PrintButtons businessName={businessName} payload={ticketPayload(order)} />
          </div>
        )}
        {wa && (
          <ExternalButtonLink href={wa} variant="secondary" className="min-h-12 w-full justify-center text-base">
            <MessageCircle className="size-5" aria-hidden /> WhatsApp cliente
          </ExternalButtonLink>
        )}
        <Link
          href={`/admin/pedidos/${order.id}`}
          className="inline-flex min-h-12 items-center justify-center rounded-control px-4 text-base font-bold text-fg-muted ring-1 ring-inset ring-line-strong hover:text-fg"
        >
          Detalle completo
        </Link>
      </div>

      <div className="flex flex-col gap-2 border-t border-line pt-4">
        <h3 className="text-sm font-bold text-fg-muted">Platos</h3>
        <ul className="flex flex-col gap-2 text-sm">
          {order.items.map((i) => (
            <li key={i.id} className="flex justify-between gap-3">
              <span className="min-w-0">
                <strong>
                  {i.quantity} × {i.name}
                </strong>
                {i.options.length > 0 && <span className="text-fg-muted"> · {i.options.map((o) => o.name).filter(Boolean).join(", ")}</span>}
                {i.notes && <span className="block text-gold">Nota: {i.notes}</span>}
              </span>
              <span className="whitespace-nowrap tabular-nums">{money(i.lineTotalCents)}</span>
            </li>
          ))}
        </ul>
        {order.customerNotes && <p className="rounded-card bg-gold-soft p-3 text-sm text-gold">Nota del cliente: {order.customerNotes}</p>}
        {order.fulfillment === "delivery" && (
          <p className="text-sm text-fg-muted">
            {order.deliveryAddress}
            {order.deliveryReference && ` · Ref.: ${order.deliveryReference}`}
            {order.deliveryZoneName && ` · ${order.deliveryZoneName}`}
          </p>
        )}
        {order.fulfillment === "delivery" && mapsLink(order.deliveryLat, order.deliveryLng) && (
          <ExternalButtonLink href={mapsLink(order.deliveryLat, order.deliveryLng)!} variant="secondary" className="min-h-12 w-full justify-center text-base">
            <MapPin className="size-5" aria-hidden /> Ubicación en Google Maps
          </ExternalButtonLink>
        )}
      </div>
    </section>
  );
}
