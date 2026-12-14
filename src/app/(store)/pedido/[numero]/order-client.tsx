"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import { Button, ExternalButtonLink } from "@/components/ui/button";
import { reportPaymentAction, type ReportState } from "./actions";

/** Refresca el estado del pedido cada 20 s mientras siga abierto. */
export function AutoRefresh({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 20_000);
    return () => window.clearInterval(id);
  }, [active, router]);
  return null;
}

export function ReportPaymentForm({ orderNumber, token, whatsappBase }: { orderNumber: string; token: string; whatsappBase: string | null }) {
  const [state, action, pending] = useActionState<ReportState, FormData>(reportPaymentAction, {});
  const message = (ref: string) =>
    `Hola, ya pagué el pedido ${orderNumber}. Referencia: ${ref}. Te envío el comprobante.`;
  const waLink = (ref: string) => (whatsappBase ? `${whatsappBase}?text=${encodeURIComponent(message(ref))}` : null);

  if (state.ok && state.reference) {
    const link = waLink(state.reference);
    return (
      <div className="flex flex-col gap-3 rounded-card bg-success-soft p-4">
        <p className="text-sm text-success">
          Recibimos tu aviso. Envía la captura del comprobante por WhatsApp para verificarlo más rápido.
        </p>
        {link && (
          <ExternalButtonLink href={link} size="lg">
            Enviar comprobante por WhatsApp
          </ExternalButtonLink>
        )}
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="orderNumber" value={orderNumber} />
      <input type="hidden" name="token" value={token} />
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Número de referencia del pago
        <input className="field font-normal" name="reference" required minLength={4} maxLength={120} inputMode="text" placeholder="Últimos dígitos o código de la operación" />
      </label>
      {state.error && (
        <p role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Enviando…" : "Ya pagué"}
      </Button>
    </form>
  );
}
