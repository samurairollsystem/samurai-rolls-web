"use client";

import { useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { useFocusTrap } from "@/lib/use-focus-trap";

/**
 * Diálogo de confirmación accesible (role="alertdialog"): foco atrapado,
 * Escape = cancelar, el foco vuelve a su sitio al cerrar. Por defecto el
 * foco empieza en la opción segura (cancelar).
 */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  tone = "danger",
  details,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel: string;
  tone?: "danger" | "primary";
  /** Contenido adicional bajo el mensaje (p. ej. la lista de cambios) */
  details?: ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descId = useId();
  useFocusTrap(panelRef, open, { onEscape: onCancel, initialFocus: cancelRef });

  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end justify-center p-4 sm:items-center">
      <div aria-hidden className="absolute inset-0 animate-[fade-in_160ms_ease-out] bg-black/75" onClick={onCancel} />
      <div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={message ? descId : undefined}
        className="relative flex w-full max-w-md animate-toast-in flex-col gap-5 rounded-panel bg-surface p-6 shadow-lift ring-1 ring-line-strong"
      >
        <div className="flex flex-col gap-2">
          <h2 id={titleId} className="text-lg font-bold leading-snug">
            {title}
          </h2>
          {message && (
            <p id={descId} className="text-sm text-fg-muted">
              {message}
            </p>
          )}
        </div>
        {details}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button ref={cancelRef} variant="secondary" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button variant={tone === "danger" ? "danger" : "primary"} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
