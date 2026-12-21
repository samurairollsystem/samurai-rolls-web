"use client";

import { useState, useTransition } from "react";
import { Check, MessageCircle } from "lucide-react";
import { cn } from "@/lib/cn";
import { NOTIFICATION_LABELS, type NotificationKind } from "@/lib/whatsapp/messages";
import { markNotificationSent } from "../actions";

export type MessageRow = {
  kind: NotificationKind;
  href: string | null;
  sentAt: string | null;
  /** Enviado por la API (automático) */
  auto: "sent" | "failed" | "sending" | null;
  suggested: boolean;
  available: boolean;
};

const when = new Intl.DateTimeFormat("es-VE", { timeZone: "America/Caracas", hour: "numeric", minute: "2-digit" });

/** Avisos al cliente: un botón por mensaje, con el texto listo en WhatsApp. */
/** Qué falta para poder enviar un aviso que todavía no está disponible. */
const UNAVAILABLE: Partial<Record<NotificationKind, string>> = {
  out_for_delivery: "Disponible al despachar el pedido",
  ready_for_pickup: "Disponible cuando el pedido esté listo",
  feedback: "Disponible al entregar el pedido",
};

export function CustomerMessages({
  orderId,
  orderNumber,
  customerName,
  rows,
  apiEnabled,
  className,
}: {
  orderId: string;
  orderNumber: string;
  customerName: string;
  rows: MessageRow[];
  apiEnabled: boolean;
  className?: string;
}) {
  const [, start] = useTransition();
  const [justSent, setJustSent] = useState<NotificationKind[]>([]);

  return (
    <section className={cn("flex flex-col gap-3 rounded-panel bg-surface p-5 ring-1 ring-line sm:p-6", className)}>
      <div className="flex flex-col gap-1">
        <h2 className="display text-3xl">Mensajes al cliente</h2>
        {/* A quién se escribe: evita enviar un aviso al pedido equivocado */}
        <p className="text-sm font-bold">
          Para {customerName} · {orderNumber}
        </p>
        <p className="text-sm text-fg-muted">
          {apiEnabled
            ? "Se envían solos por la API de WhatsApp. Si alguno falla, envíalo con su botón."
            : "Pulsa el botón: se abre WhatsApp con el mensaje escrito; solo tienes que darle a Enviar."}
        </p>
      </div>
      <ul className="flex flex-col gap-2">
        {rows.map((r) => {
          const sent = !!r.sentAt || justSent.includes(r.kind) || r.auto === "sent";
          return (
            <li
              key={r.kind}
              className={cn(
                // Teléfono: texto arriba y botón debajo a todo lo ancho; desde 640 px, en una fila
                "flex flex-col gap-3 rounded-card p-3 ring-1 sm:flex-row sm:items-center",
                r.suggested && !sent ? "bg-gold-soft ring-gold" : "bg-bg ring-line",
                !r.available && "border border-dashed border-line-strong bg-transparent ring-0",
              )}
            >
              <span className="flex min-w-0 flex-1 items-start gap-2">
                <span className="flex min-w-0 flex-1 flex-col">
                <span className={cn("text-sm font-bold", !r.available && "text-fg-muted")}>{NOTIFICATION_LABELS[r.kind]}</span>
                <span className="text-xs text-fg-subtle">
                  {r.auto === "sent"
                    ? "Enviado automáticamente"
                    : r.auto === "failed"
                      ? "El envío automático falló: envíalo a mano"
                      : r.sentAt
                        ? `Enviado a las ${when.format(new Date(r.sentAt))}`
                        : justSent.includes(r.kind)
                          ? "Enviado"
                          : !r.available
                            ? (UNAVAILABLE[r.kind] ?? "Disponible cuando el pedido llegue a ese paso")
                            : r.suggested
                              ? "Toca enviarlo ahora"
                              : "Sin enviar"}
                </span>
                </span>
                {sent && <Check className="size-5 shrink-0 text-success" aria-label="Enviado" />}
              </span>
              {r.href && r.available && (
                <a
                  href={r.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    setJustSent((prev) => [...prev, r.kind]);
                    start(async () => {
                      await markNotificationSent(orderId, r.kind);
                    });
                  }}
                  className={cn(
                    "inline-flex h-11 w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-control px-4 text-sm font-bold sm:h-10 sm:w-auto",
                    r.suggested && !sent ? "bg-primary text-on-primary" : "text-fg ring-1 ring-inset ring-line-strong",
                  )}
                >
                  <MessageCircle className="size-4" aria-hidden />
                  {sent ? "Reenviar" : "Enviar por WhatsApp"}
                </a>
              )}
            </li>
          );
        })}
      </ul>
      {!rows.some((r) => r.href) && <p className="text-sm text-danger">El teléfono del cliente no parece válido para WhatsApp.</p>}
    </section>
  );
}
