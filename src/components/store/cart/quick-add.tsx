"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Plus } from "lucide-react";
import { cart } from "@/lib/cart/store";
import { cn } from "@/lib/cn";
import { useOptionalCartUI } from "./cart-ui";

/**
 * Botón «+» de las tarjetas: agrega 1 unidad con la misma función que
 * la ficha (cart.add). Solo aparece si los pedidos en línea están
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
  const ui = useOptionalCartUI();
  const [done, setDone] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  if (!ui?.ordersEnabled || !isAvailable) return null;

  const onClick = () => {
    cart.add(productId, 1);
    ui.notifyAdded(productName);
    setDone(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setDone(false), 1400);
  };

  const Icon = done ? Check : Plus;

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "relative z-[2] inline-flex shrink-0 items-center justify-center gap-2 font-bold transition-[background-color,transform] duration-[var(--duration-fast)] active:scale-95",
        done ? "bg-gold text-on-gold" : "bg-primary text-on-primary hover:bg-primary-hover",
        variant === "icon" ? "size-11 rounded-full" : "h-12 rounded-control px-5 text-sm uppercase tracking-wide",
        className,
      )}
    >
      <Icon className="size-5" strokeWidth={2.6} aria-hidden />
      {variant === "full" ? (
        <span>{done ? "Agregado" : "Agregar"}</span>
      ) : (
        <span className="sr-only">{done ? `${productName} agregado` : `Agregar ${productName} al carrito`}</span>
      )}
    </button>
  );
}
