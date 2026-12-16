"use client";

import { useEffect, type RefObject } from "react";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Mantiene el foco del teclado dentro de `ref` mientras `active` sea true:
 *  - Tab / Shift+Tab dan la vuelta dentro del contenedor;
 *  - Escape llama a `onEscape`;
 *  - al activarse enfoca `initialFocus` (o el primer elemento enfocable);
 *  - al desactivarse devuelve el foco a donde estaba antes.
 * El fondo se bloquea aparte (overlay + `inert` o `aria-modal`).
 */
export function useFocusTrap(
  ref: RefObject<HTMLElement | null>,
  active: boolean,
  { onEscape, initialFocus }: { onEscape?: () => void; initialFocus?: RefObject<HTMLElement | null> } = {},
) {
  useEffect(() => {
    if (!active) return;
    const container = ref.current;
    if (!container) return;
    const previous = document.activeElement as HTMLElement | null;

    const focusables = () =>
      [...container.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null || el === document.activeElement);

    const focusFirst = () => {
      const target = initialFocus?.current ?? focusables()[0] ?? container;
      target.focus();
      return document.activeElement === target;
    };
    // Con «reducir movimiento» la visibilidad puede aplicarse un instante
    // después: si el primer intento falla, se reintenta.
    const retry = focusFirst() ? null : setTimeout(focusFirst, 60);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && onEscape) {
        e.preventDefault();
        onEscape();
        return;
      }
      if (e.key !== "Tab") return;
      const items = focusables();
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const current = document.activeElement;
      if (e.shiftKey && (current === first || !container.contains(current))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (current === last || !container.contains(current))) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      if (retry) clearTimeout(retry);
      document.removeEventListener("keydown", onKeyDown);
      if (previous && document.contains(previous)) previous.focus();
    };
    // onEscape/initialFocus se leen al activar; no reiniciar la trampa en cada render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, ref]);
}
