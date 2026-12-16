"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { cart } from "@/lib/cart/store";
import { useOptionalCartUI } from "./cart-ui";

/** Ventana en la que un segundo clic se considera accidental (doble clic, rebote). */
const DUPLICATE_WINDOW_MS = 600;

/**
 * Única forma de agregar platos desde la tienda (tarjeta «+» y ficha del
 * producto), para que ambas respondan igual:
 *  1. suma la cantidad con cart.add (conserva la nota que ya tuviera el plato);
 *  2. guarda la nota nueva, si se escribió una;
 *  3. muestra el aviso «… se agregó al carrito» con acceso al carrito;
 *  4. ignora un segundo clic accidental en menos de 600 ms;
 *  5. deja el botón en estado «Agregado» un momento.
 */
export function useAddToCart() {
  const ui = useOptionalCartUI();
  const [justAdded, setJustAdded] = useState(false);
  const last = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const add = useCallback(
    (productId: string, productName: string, quantity = 1, notes?: string) => {
      const now = Date.now();
      if (now - last.current < DUPLICATE_WINDOW_MS) return false;
      last.current = now;
      cart.add(productId, quantity);
      const note = notes?.trim();
      if (note) cart.setNotes(productId, note);
      ui?.notifyAdded(quantity > 1 ? `${quantity} × ${productName}` : productName);
      setJustAdded(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setJustAdded(false), 1400);
      return true;
    },
    [ui],
  );

  return { add, justAdded, ordersEnabled: ui?.ordersEnabled ?? true };
}
