"use client";

import { useActionState, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { centsToInput } from "@/lib/money";
import type { OrderStatus } from "@/types/ordering";
import {
  adjustOrderAction,
  advanceOrderAction,
  approvePaymentAction,
  cancelOrderAction,
  rejectPaymentAction,
  reopenPaymentAction,
  type OpState,
} from "../actions";

function Feedback({ state }: { state: OpState }) {
  if (state.error) return <p role="alert" className="text-sm text-danger">{state.error}</p>;
  if (state.message) return <p role="status" className="text-sm text-success">{state.message}</p>;
  return null;
}

export function ApprovePayment({ orderId, paymentId, amountText, disabledReason }: { orderId: string; paymentId: string; amountText: string; disabledReason?: string }) {
  const [state, setState] = useState<OpState>({});
  const [pending, start] = useTransition();
  const [confirming, setConfirming] = useState(false);

  if (disabledReason) return <p className="text-sm text-warning">{disabledReason}</p>;
  return (
    <div className="flex flex-col gap-2">
      {confirming ? (
        <div className="flex flex-col gap-3 rounded-card bg-gold-soft p-4 ring-1 ring-gold">
          <p className="text-sm">
            ¿Verificaste en tu banco o Binance que recibiste <strong>{amountText}</strong>? Al aprobar, el pedido pasa a cocina y no se puede deshacer.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={pending}
              onClick={() => start(async () => setState(await approvePaymentAction(orderId, paymentId)))}
            >
              {pending ? "Aprobando…" : "Sí, el pago llegó"}
            </Button>
            <Button variant="ghost" onClick={() => setConfirming(false)} disabled={pending}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : (
        <Button className="self-start" onClick={() => setConfirming(true)}>
          Aprobar pago
        </Button>
      )}
      <Feedback state={state} />
    </div>
  );
}

export function RejectPayment({ orderId, paymentId }: { orderId: string; paymentId: string }) {
  const [state, action, pending] = useActionState<OpState, FormData>(rejectPaymentAction, {});
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <Button variant="danger" className="self-start" onClick={() => setOpen(true)}>
        Rechazar pago
      </Button>
    );
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="paymentId" value={paymentId} />
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Motivo (lo verás en el historial)
        <input className="field font-normal" name="reason" required minLength={3} maxLength={300} placeholder="No llegó el pago / monto incompleto" />
      </label>
      <div className="flex gap-2">
        <Button type="submit" variant="danger" disabled={pending}>
          {pending ? "Rechazando…" : "Confirmar rechazo"}
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Cancelar
        </Button>
      </div>
      <Feedback state={state} />
    </form>
  );
}

export function AdjustOrder({ orderId, deliveryFeeCents, discountCents, isDelivery }: { orderId: string; deliveryFeeCents: number; discountCents: number; isDelivery: boolean }) {
  const [state, action, pending] = useActionState<OpState, FormData>(adjustOrderAction, {});
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="orderId" value={orderId} />
      <div className="grid gap-3 sm:grid-cols-2">
        {isDelivery && (
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Costo de delivery
            <input className="field font-normal" name="deliveryFee" inputMode="decimal" defaultValue={centsToInput(deliveryFeeCents)} placeholder="0" />
          </label>
        )}
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          Descuento
          <input className="field font-normal" name="discount" inputMode="decimal" defaultValue={centsToInput(discountCents)} placeholder="0" />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold sm:col-span-2">
          Motivo del ajuste
          <input
            className="field font-normal"
            name="reason"
            required
            minLength={3}
            maxLength={300}
            placeholder="Ej.: delivery confirmado con el cliente por WhatsApp"
          />
          <span className="text-xs font-normal text-fg-subtle">Queda registrado con tu nombre y la hora.</span>
        </label>
      </div>
      <Button type="submit" variant="secondary" className="self-start" disabled={pending}>
        {pending ? "Guardando…" : "Actualizar total"}
      </Button>
      <Feedback state={state} />
    </form>
  );
}

export function AdvanceOrder({ orderId, next, label }: { orderId: string; next: OrderStatus; label: string }) {
  const [state, setState] = useState<OpState>({});
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-2">
      <Button size="lg" className="self-start" disabled={pending} onClick={() => start(async () => setState(await advanceOrderAction(orderId, next)))}>
        {pending ? "Actualizando…" : label}
      </Button>
      <Feedback state={state} />
    </div>
  );
}

export function CancelOrder({ orderId, className }: { orderId: string; className?: string }) {
  const [state, action, pending] = useActionState<OpState, FormData>(cancelOrderAction, {});
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <Button variant="ghost" className={cn("self-start text-danger", className)} onClick={() => setOpen(true)}>
        Cancelar pedido
      </Button>
    );
  return (
    <form action={action} className={cn("flex flex-col gap-2 rounded-card bg-danger-soft p-4", className)}>
      <input type="hidden" name="orderId" value={orderId} />
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Motivo de la cancelación
        <input className="field font-normal" name="reason" required minLength={3} maxLength={300} />
      </label>
      <p className="text-xs text-fg-muted">El pedido queda en el historial como cancelado. Si ya cobraste, registra el reembolso aparte.</p>
      <div className="flex gap-2">
        <Button type="submit" variant="danger" disabled={pending}>
          {pending ? "Cancelando…" : "Confirmar cancelación"}
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Volver
        </Button>
      </div>
      <Feedback state={state} />
    </form>
  );
}

export function ReopenPayment({ orderId, methodId }: { orderId: string; methodId: string }) {
  const [state, setState] = useState<OpState>({});
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-2">
      <Button variant="secondary" className="self-start" disabled={pending} onClick={() => start(async () => setState(await reopenPaymentAction(orderId, methodId)))}>
        {pending ? "Abriendo…" : "Permitir un nuevo pago"}
      </Button>
      <Feedback state={state} />
    </div>
  );
}
