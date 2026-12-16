"use client";

import { Check, Plus } from "lucide-react";
import { cn } from "@/lib/cn";
import { useAddToCart } from "./use-add-to-cart";

/**
 * Botón «+» de las tarjetas: agrega 1 unidad igual que la ficha del
 * producto (useAddToCart). Solo aparece si los pedidos en línea están
 * activos y el plato está disponible; si no, la tarjeta lleva a la ficha.
 */
export function QuickAdd({
  productId,
  productName,
  isAvailable,
  variant = "icon",
  className,
}: {
  productId: string;
  productName: string;
  isAvailable: boolean;
  variant?: "icon" | "full";
  className?: string;
}) {
  const { add, justAdded, ordersEnabled } = useAddToCart();
  if (!ordersEnabled || !isAvailable) return null;

  const Icon = justAdded ? Check : Plus;
  return (
    <button
      type="button"
      onClick={() => add(productId, productName)}
      className={cn(
        "relative z-[2] inline-flex shrink-0 items-center justify-center gap-2 font-bold transition-[background-color,transform] duration-[var(--duration-fast)] active:scale-95",
        justAdded ? "bg-gold text-on-gold" : "bg-primary text-on-primary hover:bg-primary-hover",
        variant === "icon" ? "size-11 rounded-full" : "h-12 rounded-control px-5 text-sm uppercase tracking-wide",
        className,
      )}
    >
      <Icon className="size-5" strokeWidth={2.6} aria-hidden />
      {variant === "full" ? (
        <span>{justAdded ? "Agregado" : "Agregar"}</span>
      ) : (
        <span className="sr-only">{justAdded ? `${productName} agregado` : `Agregar ${productName} al carrito`}</span>
      )}
    </button>
  );
}
