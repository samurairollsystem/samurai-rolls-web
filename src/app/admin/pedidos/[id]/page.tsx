import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AutoRefresh } from "@/components/admin/orders/auto-refresh";
import { Badge } from "@/components/ui/badge";
import { ExternalButtonLink } from "@/components/ui/button";
import { buildWhatsAppLink } from "@/integrations/whatsapp/link";
import { BackLink } from "@/components/admin/back-link";
import { hasAnyRole, requireStaff } from "@/lib/auth";
import { formatCents } from "@/lib/money";
import { getAdminOrder } from "@/services/admin/ordering.admin";
import { getSiteSettings } from "@/services/site.service";
import { PrintButtons } from "@/components/admin/print/print-buttons";
import { isWhatsAppApiEnabled } from "@/integrations/whatsapp/cloud-api";
import { buildMessage, kindForStatus, waLink, type NotificationKind } from "@/lib/whatsapp/messages";
import { getMessageOrder, listOrderNotifications } from "@/services/notifications.service";
import { getOrderingConfig } from "@/services/ordering.service";
import { CustomerMessages, type MessageRow } from "./customer-messages";
import { ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS, type OrderStatus } from "@/types/ordering";
import { AdjustOrder, AdvanceOrder, ApprovePayment, CancelOrder, RejectPayment, ReopenPayment } from "./order-actions";

export const metadata: Metadata = { title: "Pedido" };

const time = new Intl.DateTimeFormat("es-VE", { timeZone: "America/Caracas", day: "2-digit", month: "short", hour: "numeric", minute: "2-digit" });

const EVENT_LABELS: Record<string, string> = {
  created: "Pedido creado en la web",
  customer_reported_payment: "El cliente avisó que pagó",
  payment_approved: "Pago aprobado",
  payment_rejected: "Pago rechazado",
  adjustments_set: "Total ajustado",
  refund_recorded: "Reembolso registrado",
};

function nextStep(status: OrderStatus, fulfillment: "delivery" | "pickup"): { next: OrderStatus; label: string } | null {
  switch (status) {
    case "confirmed":
      return { next: "preparing", label: "Empezar a preparar" };
    case "preparing":
      return { next: "ready", label: "Marcar como listo" };
    case "ready":
      return fulfillment === "delivery" ? { next: "out_for_delivery", label: "Salió a entregar" } : { next: "delivered", label: "Entregado al cliente" };
    case "out_for_delivery":
      return { next: "delivered", label: "Marcar como entregado" };
    default:
      return null;
  }
}

export default async function OrderDetailPage({ params }: PageProps<"/admin/pedidos/[id]">) {
  const staff = await requireStaff(["admin", "cashier", "kitchen"]);
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [order, settings] = await Promise.all([getAdminOrder(id), getSiteSettings()]);
  if (!order) notFound();
  const canCashEarly = hasAnyRole(staff, ["admin", "cashier"]);
  const messageRows = canCashEarly ? await buildMessageRows(order.id, order.status, order.fulfillment, settings) : [];

  const money = (c: number) => formatCents(c, order.currency);
  const canCash = hasAnyRole(staff, ["admin", "cashier"]);
  const openPayment = order.payments.find((p) => p.status === "pending" || p.status === "under_review");
  const step = nextStep(order.status, order.fulfillment);
  const canAdvance = step && (canCash || step.next === "preparing" || step.next === "ready");
  const phoneDigits = order.customerPhone.replace(/^0/, "58");
  const waCustomer = buildWhatsAppLink(phoneDigits, `Hola ${order.customerName.split(" ")[0]}, te escribimos de Samurai Rolls por tu pedido ${order.orderNumber}.`);

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 xl:max-w-6xl">
      <AutoRefresh seconds={30} />
      <header className="flex flex-col gap-2">
        <BackLink href="/admin/pedidos" label="Pedidos" />
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="display page-title xl:text-5xl">{order.orderNumber}</h1>
          <Badge tone={order.status === "cancelled" ? "danger" : order.status === "pending_payment" ? "warning" : "gold"}>{ORDER_STATUS_LABELS[order.status]}</Badge>
        </div>
        {order.status !== "pending_payment" && order.status !== "cancelled" && (
          <PrintButtons
            businessName={settings.businessName}
            payload={{
              order_number: order.orderNumber,
              created_at: order.createdAt,
              customer_name: order.customerName,
              customer_phone: order.customerPhone,
              fulfillment: order.fulfillment,
              delivery_address: order.deliveryAddress,
              delivery_reference: order.deliveryReference,
              delivery_zone: order.deliveryZoneName,
              customer_notes: order.customerNotes,
              currency: order.currency,
              subtotal_cents: order.subtotalCents,
              discount_cents: order.discountCents,
              delivery_fee_cents: order.deliveryFeeCents,
              total_cents: order.totalCents,
              items: order.items.map((i) => ({ name: i.name, quantity: i.quantity, options: i.options, notes: i.notes, line_total_cents: i.lineTotalCents })),
            }}
          />
        )}
        <p className="text-sm text-fg-muted">
          {time.format(new Date(order.createdAt))} · {order.fulfillment === "delivery" ? "Delivery" : "Retiro en el local"} · {order.paymentMethodName}
        </p>
      </header>

      <div className="flex flex-col gap-6 xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] xl:grid-rows-[repeat(5,auto)_1fr] xl:gap-x-6 xl:gap-y-0">
      {/* 1. Pago: lo primero que hay que resolver */}
      {order.status === "pending_payment" && canCash && (
        <section className="flex flex-col gap-4 rounded-panel bg-surface p-5 ring-1 ring-gold/60 sm:p-6 xl:col-start-1 xl:mb-6">
          <h2 className="display text-3xl">Verificar pago</h2>
          {order.deliveryFeePending && (
            <p className="rounded-card bg-warning-soft p-3 text-sm text-warning">
              Este pedido no tiene costo de delivery definido. Ponlo abajo, avísale al cliente el total y luego aprueba el pago.
            </p>
          )}
          {openPayment ? (
            <>
              <dl className="grid gap-3 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-fg-subtle">Monto esperado</dt>
                  <dd className="text-xl font-extrabold tabular-nums">{money(openPayment.amountCents)}</dd>
                </div>
                <div>
                  <dt className="text-fg-subtle">Referencia del cliente</dt>
                  <dd className="font-bold">{openPayment.customerReference || "—"}</dd>
                </div>
                <div>
                  <dt className="text-fg-subtle">Avisó que pagó</dt>
                  <dd className="font-bold">{openPayment.reportedAt ? time.format(new Date(openPayment.reportedAt)) : "Todavía no"}</dd>
                </div>
              </dl>
              <ApprovePayment
                orderId={order.id}
                paymentId={openPayment.id}
                amountText={money(openPayment.amountCents)}
                disabledReason={order.deliveryFeePending ? "Define el costo de delivery antes de aprobar." : undefined}
              />
              <RejectPayment orderId={order.id} paymentId={openPayment.id} />
            </>
          ) : (
            <div className="flex flex-col gap-3">
              <p className="text-sm text-fg-muted">
                El último pago fue rechazado. Si el cliente va a volver a pagar, abre un nuevo pago; si no, cancela el pedido.
              </p>
              {order.paymentMethodId && <ReopenPayment orderId={order.id} methodId={order.paymentMethodId} />}
            </div>
          )}
          <details className="rounded-card bg-bg p-4 ring-1 ring-line">
            <summary className="cursor-pointer text-sm font-bold">Ajustar delivery o descuento</summary>
            <div className="pt-4">
              <AdjustOrder orderId={order.id} deliveryFeeCents={order.deliveryFeeCents} discountCents={order.discountCents} isDelivery={order.fulfillment === "delivery"} />
            </div>
          </details>
        </section>
      )}

      {/* 2. Avance en cocina y entrega */}
      {canAdvance && step && (
        <section className="flex flex-col gap-3 rounded-panel bg-surface p-5 ring-1 ring-line sm:p-6 xl:col-start-1 xl:mb-6">
          <h2 className="display text-3xl">Siguiente paso</h2>
          <AdvanceOrder orderId={order.id} next={step.next} label={step.label} />
        </section>
      )}

      {canCash && order.status !== "cancelled" && messageRows.length > 0 && (
        <CustomerMessages orderId={order.id} orderNumber={order.orderNumber} customerName={order.customerName} rows={messageRows} apiEnabled={isWhatsAppApiEnabled()} className="xl:col-start-1 xl:mb-6" />
      )}

      <div className="grid gap-6 md:grid-cols-2 xl:col-start-2 xl:row-span-6 xl:row-start-1 xl:grid-cols-1 xl:self-start">
        <section className="flex flex-col gap-3 rounded-panel bg-surface p-5 ring-1 ring-line">
          <h2 className="display text-3xl">Platos</h2>
          <ul className="flex flex-col gap-3 text-sm">
            {order.items.map((i) => (
              <li key={i.id} className="flex flex-col">
                <span className="flex justify-between gap-3">
                  <span className="font-bold">
                    {i.quantity} × {i.name}
                  </span>
                  <span className="tabular-nums">{money(i.lineTotalCents)}</span>
                </span>
                {i.options.length > 0 && <span className="text-fg-muted">{i.options.map((o) => o.name).join(", ")}</span>}
                {i.notes && <span className="text-warning">Nota: {i.notes}</span>}
              </li>
            ))}
          </ul>
          <dl className="flex flex-col gap-1.5 border-t border-line pt-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-fg-muted">Subtotal</dt>
              <dd className="tabular-nums">{money(order.subtotalCents)}</dd>
            </div>
            {order.discountCents > 0 && (
              <div className="flex justify-between">
                <dt className="text-fg-muted">Descuento</dt>
                <dd className="tabular-nums">−{money(order.discountCents)}</dd>
              </div>
            )}
            {order.fulfillment === "delivery" && (
              <div className="flex justify-between">
                <dt className="text-fg-muted">Delivery {order.deliveryZoneName && `(${order.deliveryZoneName})`}</dt>
                <dd className="tabular-nums">{order.deliveryFeePending ? "Por definir" : money(order.deliveryFeeCents)}</dd>
              </div>
            )}
            <div className="flex justify-between border-t border-line pt-2 font-bold">
              <dt>Total</dt>
              <dd className="tabular-nums">{money(order.totalCents)}</dd>
            </div>
          </dl>
          {order.customerNotes && <p className="rounded-card bg-warning-soft p-3 text-sm text-warning">Nota del cliente: {order.customerNotes}</p>}
        </section>

        <section className="flex flex-col gap-3 rounded-panel bg-surface p-5 ring-1 ring-line">
          <h2 className="display text-3xl">Cliente</h2>
          <dl className="flex flex-col gap-2 text-sm">
            <div>
              <dt className="text-fg-subtle">Nombre</dt>
              <dd className="font-bold">{order.customerName}</dd>
            </div>
            <div>
              <dt className="text-fg-subtle">Teléfono</dt>
              <dd className="font-bold">{order.customerPhone}</dd>
            </div>
            {order.customerEmail && (
              <div>
                <dt className="text-fg-subtle">Correo</dt>
                <dd>{order.customerEmail}</dd>
              </div>
            )}
            {order.fulfillment === "delivery" && (
              <div>
                <dt className="text-fg-subtle">Dirección</dt>
                <dd>{order.deliveryAddress}</dd>
                {order.deliveryReference && <dd className="text-fg-muted">Ref.: {order.deliveryReference}</dd>}
              </div>
            )}
          </dl>
          {waCustomer && (
            <ExternalButtonLink href={waCustomer} variant="secondary" size="sm" className="self-start">
              Escribir por WhatsApp
            </ExternalButtonLink>
          )}
        </section>
      </div>

      <section className="flex flex-col gap-3 rounded-panel bg-surface p-5 ring-1 ring-line xl:col-start-1 xl:mb-6">
        <h2 className="display text-3xl">Historial</h2>
        <ol className="flex flex-col gap-2 text-sm">
          {order.events.map((e) => (
            <li key={e.id} className="flex flex-wrap justify-between gap-2">
              <span>
                {e.type === "status_changed" && e.toStatus ? ORDER_STATUS_LABELS[e.toStatus] : EVENT_LABELS[e.type] ?? e.type}
                {typeof e.details.reason === "string" && e.details.reason && <span className="text-fg-muted"> — {e.details.reason}</span>}
                {typeof e.details.reference === "string" && e.details.reference && <span className="text-fg-muted"> — ref. {e.details.reference}</span>}
              </span>
              <span className="text-fg-subtle">{time.format(new Date(e.createdAt))}</span>
            </li>
          ))}
        </ol>
        {order.payments.length > 0 && (
          <ul className="flex flex-col gap-1 border-t border-line pt-3 text-sm text-fg-muted">
            {order.payments.map((p) => (
              <li key={p.id}>
                Pago {money(p.amountCents)}: {PAYMENT_STATUS_LABELS[p.status]}
                {p.rejectionReason && ` — ${p.rejectionReason}`}
              </li>
            ))}
          </ul>
        )}
      </section>

      {canCash && order.status !== "delivered" && order.status !== "cancelled" && <CancelOrder orderId={order.id} className="xl:col-start-1 xl:justify-self-start" />}
      {order.status === "cancelled" && order.cancelReason && <p className="text-sm text-danger xl:col-start-1">Cancelado: {order.cancelReason}</p>}
      </div>
    </div>
  );
}

const FLOW: Record<OrderStatus, number> = { pending_payment: 0, confirmed: 1, preparing: 2, ready: 3, out_for_delivery: 4, delivered: 5, cancelled: -1 };

/** Un renglón por aviso: texto listo, si ya se envió y si toca ahora. */
async function buildMessageRows(
  orderId: string,
  status: OrderStatus,
  fulfillment: "delivery" | "pickup",
  settings: { businessName: string; instagram: string },
): Promise<MessageRow[]> {
  const [mo, sent, ordering] = await Promise.all([getMessageOrder(orderId), listOrderNotifications(orderId), getOrderingConfig()]);
  if (!mo) return [];
  const ctx = { businessName: settings.businessName, instagram: settings.instagram, pickupAddress: ordering.pickupAddress };
  const kinds: { kind: NotificationKind; from: number }[] = [
    { kind: "order_received", from: 0 },
    { kind: "preparing", from: 1 },
    fulfillment === "delivery" ? { kind: "out_for_delivery", from: 4 } : { kind: "ready_for_pickup", from: 3 },
    { kind: "feedback", from: 5 },
  ];
  const step = FLOW[status];
  const suggested = status === "delivered" ? "feedback" : kindForStatus(status, fulfillment);
  return kinds.map(({ kind, from }) => {
    const manual = sent.filter((n) => n.kind === kind && n.channel === "whatsapp_link").at(-1);
    const api = sent.find((n) => n.kind === kind && n.channel === "whatsapp_api");
    return {
      kind,
      href: waLink(mo.phone, buildMessage(kind, mo, ctx)),
      sentAt: manual?.createdAt ?? null,
      auto: (api?.status as MessageRow["auto"]) ?? null,
      suggested: kind === suggested,
      available: step >= from,
    };
  });
}
