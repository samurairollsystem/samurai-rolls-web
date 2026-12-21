import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { Badge } from "@/components/ui/badge";
import { ButtonLink, ExternalButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { buildWhatsAppLink } from "@/integrations/whatsapp/link";
import { formatCents } from "@/lib/money";
import { getGuestOrder, getPaymentInstructions } from "@/services/orders.service";
import { getSiteSettings } from "@/services/site.service";
import { ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS, paymentDetailRows, type OrderStatus } from "@/types/ordering";
import { AutoRefresh, ReportPaymentForm } from "./order-client";

export const metadata: Metadata = { title: "Tu pedido", robots: { index: false, follow: false } };

/**
 * Cache Components exige conocer algún parámetro para prerenderizar la
 * estructura de la página; el pedido real se lee siempre en el momento
 * (dentro de Suspense, con connection()). Este valor no corresponde a
 * ningún pedido.
 */
export async function generateStaticParams() {
  return [{ numero: "SR-000000" }];
}

const STEPS: OrderStatus[] = ["pending_payment", "confirmed", "preparing", "ready", "delivered"];

export default function OrderPage(props: PageProps<"/pedido/[numero]">) {
  return (
    <Container className="max-w-3xl pt-10">
      <Suspense fallback={<p className="text-fg-muted">Cargando tu pedido…</p>}>
        <OrderBody {...props} />
      </Suspense>
    </Container>
  );
}

async function OrderBody({ params, searchParams }: PageProps<"/pedido/[numero]">) {
  await connection();
  const [{ numero }, { t }] = await Promise.all([params, searchParams]);
  const token = typeof t === "string" ? t : "";
  const [order, settings] = await Promise.all([getGuestOrder(numero, token), getSiteSettings()]);

  if (!order) {
    return (
      <div className="flex flex-col items-start gap-4">
        <h1 className="display text-5xl">Pedido no encontrado</h1>
        <p className="text-fg-muted">Revisa el enlace que recibiste al hacer el pedido.</p>
        <ButtonLink href="/menu">Ir al menú</ButtonLink>
      </div>
    );
  }

  const pay = order.status === "pending_payment" ? await getPaymentInstructions(numero, token) : null;
  const waDigits = settings.whatsapp.replace(/\D/g, "");
  const whatsappBase = waDigits ? `https://wa.me/${waDigits}` : null;
  const helpLink = buildWhatsAppLink(settings.whatsapp, `Hola, tengo una consulta sobre mi pedido ${order.orderNumber}.`);
  const locationLink = buildWhatsAppLink(settings.whatsapp, `Hola, les envío mi ubicación para el pedido ${order.orderNumber}.`);
  const money = (c: number) => formatCents(c, order.currency);
  const open = order.status !== "delivered" && order.status !== "cancelled";
  const stepIndex = STEPS.indexOf(order.status === "out_for_delivery" ? "ready" : order.status);
  const rejected = order.paymentStatus === "rejected";

  return (
    <div className="flex flex-col gap-8">
      <AutoRefresh active={open} />
      <header className="flex flex-col gap-3">
        <p className="text-sm font-bold text-gold">Pedido {order.orderNumber}</p>
        <h1 className="display text-6xl">{ORDER_STATUS_LABELS[order.status]}</h1>
        <p className="text-sm text-fg-muted">Guarda esta página: aquí ves el estado de tu pedido en todo momento.</p>
      </header>

      {order.status !== "cancelled" && (
        <ol className="grid grid-cols-5 gap-1" aria-label="Avance del pedido">
          {STEPS.map((s, i) => (
            <li key={s} className="flex flex-col gap-1.5">
              <span className={i <= stepIndex ? "h-1.5 rounded-full bg-gold" : "h-1.5 rounded-full bg-surface-2"} />
              <span className={i <= stepIndex ? "text-[11px] font-bold text-fg" : "text-[11px] text-fg-subtle"}>
                {s === "delivered" && order.fulfillment === "pickup" ? "Retirado" : ORDER_STATUS_LABELS[s]}
              </span>
            </li>
          ))}
        </ol>
      )}

      {pay && (
        <section className="flex flex-col gap-5 rounded-panel bg-surface p-5 ring-1 ring-gold/50 sm:p-6">
          <div className="flex flex-col gap-1">
            <h2 className="display text-3xl">Paga con {pay.methodName}</h2>
            {pay.deliveryFeePending ? (
              <p className="text-sm text-warning">
                Estamos calculando el costo del delivery a tu zona. Te escribiremos por WhatsApp con el total; espera ese mensaje antes de pagar.
              </p>
            ) : (
              <p className="text-fg-muted">
                Monto a pagar: <strong className="text-2xl font-extrabold tabular-nums text-fg">{money(pay.totalCents)}</strong>
              </p>
            )}
            {rejected && <p className="text-sm text-danger">Tu pago anterior no se pudo verificar. Escríbenos por WhatsApp.</p>}
          </div>

          {paymentDetailRows(pay.kind, pay.details).length > 0 && (
            <dl className="grid gap-x-6 gap-y-3 rounded-card bg-bg p-4 ring-1 ring-line sm:grid-cols-2">
              {paymentDetailRows(pay.kind, pay.details).map((r) => (
                <div key={r.label} className="flex flex-col">
                  <dt className="text-xs text-fg-subtle">{r.label}</dt>
                  <dd className="select-all font-bold">{r.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {pay.instructions && <p className="whitespace-pre-line text-sm text-fg-muted">{pay.instructions}</p>}

          {!pay.deliveryFeePending && <ReportPaymentForm orderNumber={order.orderNumber} token={token} whatsappBase={whatsappBase} />}
        </section>
      )}

      {order.status === "pending_payment" && !pay && (
        <p className="rounded-card bg-warning-soft p-4 text-sm text-warning">Estamos revisando tu pago. Esta página se actualiza sola.</p>
      )}

      <section className="flex flex-col gap-4 rounded-panel bg-surface p-5 ring-1 ring-line sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="display text-3xl">Detalle</h2>
          {order.paymentStatus && <Badge tone={order.paymentStatus === "approved" ? "success" : order.paymentStatus === "rejected" ? "danger" : "neutral"}>Pago: {PAYMENT_STATUS_LABELS[order.paymentStatus]}</Badge>}
        </div>
        <ul className="flex flex-col gap-2 text-sm">
          {order.items.map((i, idx) => (
            <li key={idx} className="flex justify-between gap-3">
              <span>
                {i.quantity} × {i.name}
              </span>
              <span className="tabular-nums">{money(i.lineTotalCents)}</span>
            </li>
          ))}
        </ul>
        <dl className="flex flex-col gap-2 border-t border-line pt-3 text-sm">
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
              <dt className="text-fg-muted">Delivery</dt>
              <dd className="tabular-nums">{order.deliveryFeePending ? "Por confirmar" : money(order.deliveryFeeCents)}</dd>
            </div>
          )}
          <div className="flex items-baseline justify-between border-t border-line pt-2">
            <dt className="font-bold">Total</dt>
            <dd className="text-xl font-extrabold tabular-nums">{money(order.totalCents)}</dd>
          </div>
        </dl>
      </section>

      {/* Alternativa al GPS: el cliente envía su ubicación desde WhatsApp */}
      {order.fulfillment === "delivery" && open && locationLink && (
        <section className="flex flex-col gap-3 rounded-panel bg-surface p-5 ring-1 ring-line sm:p-6">
          <h2 className="display text-3xl">Tu ubicación</h2>
          <p className="text-sm text-fg-muted">
            Si no compartiste tu ubicación al pedir, envíala por WhatsApp: se abre el chat con el mensaje listo; solo adjunta tu ubicación con el clip (📎 → Ubicación).
          </p>
          <ExternalButtonLink href={locationLink} className="w-full justify-center sm:w-auto sm:self-start">
            Compartir ubicación por WhatsApp
          </ExternalButtonLink>
        </section>
      )}

      {helpLink && (
        <ExternalButtonLink href={helpLink} variant="secondary" className="self-start">
          ¿Dudas? Escríbenos por WhatsApp
        </ExternalButtonLink>
      )}
    </div>
  );
}
