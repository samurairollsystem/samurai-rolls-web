"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { PaperWidth } from "./ticket";

/**
 * Coloca el contenido a imprimir en <div id="print-root"> (hijo directo de
 * <body>). En pantalla está oculto; al imprimir es lo único visible.
 */
function printRoot(): HTMLElement {
  let el = document.getElementById("print-root");
  if (!el) {
    el = document.createElement("div");
    el.id = "print-root";
    document.body.appendChild(el);
  }
  return el;
}

export function PrintPortal({ children }: { children: ReactNode }) {
  const root = useSyncExternalStore(
    () => () => {},
    printRoot,
    () => null,
  );
  return root ? createPortal(children, root) : null;
}

/** Espera a que React pinte el ticket y abre la impresión. Resuelve al cerrarse el diálogo. */
export function printAfterPaint(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        window.print();
        resolve();
      }),
    );
  });
}

// Ancho del rollo, recordado por equipo (cada caja/cocina puede tener su impresora)
const KEY = "samurai-ticket-width";
const listeners = new Set<() => void>();

function readWidth(): PaperWidth {
  try {
    return window.localStorage.getItem(KEY) === "58" ? "58" : "80";
  } catch {
    return "80";
  }
}

export function usePaperWidth(): [PaperWidth, (w: PaperWidth) => void] {
  const width = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    readWidth,
    () => "80" as PaperWidth,
  );
  const set = (w: PaperWidth) => {
    try {
      window.localStorage.setItem(KEY, w);
    } catch {}
    listeners.forEach((l) => l());
  };
  return [width, set];
}

export function PaperWidthSwitch() {
  const [width, setWidth] = usePaperWidth();
  return (
    <div role="radiogroup" aria-label="Ancho del papel" className="inline-flex rounded-full bg-surface p-1 ring-1 ring-line">
      {(["58", "80"] as const).map((w) => (
        <button
          key={w}
          type="button"
          role="radio"
          aria-checked={width === w}
          onClick={() => setWidth(w)}
          className={width === w ? "h-9 rounded-full bg-gold px-4 text-sm font-bold text-on-gold" : "h-9 rounded-full px-4 text-sm font-bold text-fg-muted"}
        >
          {w} mm
        </button>
      ))}
    </div>
  );
}
