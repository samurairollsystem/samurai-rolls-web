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
export function CustomerMessages({ orderId, rows, apiEnabled, className }: { orderId: string; rows: MessageRow[]; apiEnabled: boolean; className?: string }) {
  const [, start] = useTransition();
  const [justSent, setJustSent] = useState<NotificationKind[]>([]);

  return (
    <section className={cn("flex flex-col gap-3 rounded-panel bg-surface p-5 ring-1 ring-line sm:p-6", className)}>
      <div className="flex flex-col gap-1">
        <h2 className="display text-3xl">Mensajes al cliente</h2>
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
                "flex flex-wrap items-center gap-3 rounded-card p-3 ring-1",
                r.suggested && !sent ? "bg-gold-soft ring-gold" : "bg-bg ring-line",
                !r.available && "opacity-50",
              )}
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-sm font-bold">{NOTIFICATION_LABELS[r.kind]}</span>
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
                            ? "Disponible cuando el pedido llegue a ese paso"
                            : r.suggested
                              ? "Toca enviarlo ahora"
                              : "Sin enviar"}
                </span>
              </span>
              {sent && <Check className="size-5 text-success" aria-label="Enviado" />}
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
                    "inline-flex h-10 items-center gap-2 rounded-control px-4 text-sm font-bold",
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
