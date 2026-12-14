"use client";

import { useMemo } from "react";
import type { CurrencyCode } from "@/config/currency";
import { centsIn } from "@/lib/money";
import { useCart, type CartLine } from "@/lib/cart/store";
import type { Product } from "@/types/catalog";

export type CartDetailLine = CartLine & {
  product: Product | null;
  /** Precio unitario en la moneda elegida, o null si no tiene */
  unitCents: number | null;
  lineCents: number | null;
  problem: string | null;
};

/**
 * Une el carrito con el catálogo actual. Es solo una ESTIMACIÓN para
 * mostrar: el total que vale es el que calcula la base de datos. O(n + m).
 */
export function useCartDetails(products: Product[], currencies: CurrencyCode[], defaultCurrency: CurrencyCode) {
  const { lines, currency: chosen } = useCart();
  const currency: CurrencyCode = chosen && currencies.includes(chosen) ? chosen : defaultCurrency;

  return useMemo(() => {
    const byId = new Map(products.map((p) => [p.id, p]));
    const detail: CartDetailLine[] = lines.map((line) => {
      const product = byId.get(line.productId) ?? null;
      const unitCents = product ? centsIn(product.price, currency) : null;
      const problem = !product
        ? "Este plato ya no está en el menú. Quítalo para continuar."
        : !product.isAvailable
          ? "Agotado hoy. Quítalo para continuar."
          : unitCents === null
            ? `No tiene precio en ${currency === "USD" ? "dólares" : "bolívares"}. Cambia la moneda o quítalo.`
            : null;
      return { ...line, product, unitCents, lineCents: unitCents === null ? null : unitCents * line.quantity, problem };
    });
    const subtotalCents = detail.reduce((sum, l) => sum + (l.lineCents ?? 0), 0);
    const hasProblems = detail.some((l) => l.problem);
    return { lines: detail, currency, subtotalCents, hasProblems, count: lines.reduce((s, l) => s + l.quantity, 0) };
  }, [lines, products, currency]);
}
