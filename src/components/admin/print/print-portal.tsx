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

// Desplazamiento horizontal (mm), por equipo: cada impresora empieza a
// imprimir en un punto distinto del rollo. Se calibra con la página de prueba.
const OFFSET_KEY = "samurai-ticket-offset";
const offsetListeners = new Set<() => void>();
const DEFAULT_OFFSET: Record<PaperWidth, number> = { "58": 4, "80": 0 };

function readOffset(): string {
  try {
    return window.localStorage.getItem(OFFSET_KEY) ?? "";
  } catch {
    return "";
  }
}

export function usePrintOffset(width: PaperWidth): [number, (mm: number) => void] {
  const raw = useSyncExternalStore(
    (l) => {
      offsetListeners.add(l);
      return () => offsetListeners.delete(l);
    },
    readOffset,
    () => "",
  );
  const parsed = Number(raw);
  const value = raw !== "" && Number.isFinite(parsed) ? parsed : DEFAULT_OFFSET[width];
  const set = (mm: number) => {
    const clamped = Math.max(-5, Math.min(10, Math.round(mm)));
    try {
      window.localStorage.setItem(OFFSET_KEY, String(clamped));
    } catch {}
    offsetListeners.forEach((l) => l());
  };
  return [value, set];
}

export function PrintOffsetControl() {
  const [width] = usePaperWidth();
  const [offset, setOffset] = usePrintOffset(width);
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="font-semibold">Margen izquierdo</span>
      <button type="button" onClick={() => setOffset(offset - 1)} className="inline-flex size-9 items-center justify-center rounded-control font-bold ring-1 ring-inset ring-line-strong">
        −<span className="sr-only">Mover a la izquierda</span>
      </button>
      <span className="w-12 text-center font-bold tabular-nums">{offset} mm</span>
      <button type="button" onClick={() => setOffset(offset + 1)} className="inline-flex size-9 items-center justify-center rounded-control font-bold ring-1 ring-inset ring-line-strong">
        +<span className="sr-only">Mover a la derecha</span>
      </button>
    </div>
  );
}
