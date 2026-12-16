"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { MessageCircle, Minus, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import { ButtonLink, ExternalButtonLink } from "@/components/ui/button";
import { ManagedImage } from "@/components/store/product-image";
import type { CurrencyCode } from "@/config/currency";
import { cart } from "@/lib/cart/store";
import { cn } from "@/lib/cn";
import { formatCents } from "@/lib/money";
import type { Product } from "@/types/catalog";
import { CurrencySwitch } from "./cart-view";
import { useCartDetails } from "./use-cart-details";

type Props = {
  open: boolean;
  onClose: () => void;
  products: Product[];
  ordersEnabled: boolean;
  currencies: CurrencyCode[];
  defaultCurrency: CurrencyCode;
  whatsappLink: string | null;
};

/**
 * Carrito lateral. Reutiliza exactamente la misma lógica que /carrito
 * (useCartDetails + cart.*): solo cambia la presentación.
 * Siempre montado para poder animar apertura y cierre; cerrado queda
 * `inert` (ni foco ni lectores de pantalla entran).
 */
export function CartDrawer({ open, onClose, products, ordersEnabled, currencies, defaultCurrency, whatsappLink }: Props) {
  const { lines, currency, subtotalCents, hasProblems, count } = useCartDetails(products, currencies, defaultCurrency);
  const closeRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    returnFocus.current = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Mueve el foco al panel. Con «reducir movimiento» la regla global da a
    // cada descendiente una transición mínima de `visibility` (heredada), así
    // que el botón puede no ser enfocable todavía: se reintenta poco después.
    closeRef.current?.focus();
    const retry = setTimeout(() => {
      if (document.activeElement !== closeRef.current) closeRef.current?.focus();
    }, 60);
    return () => {
      clearTimeout(retry);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      returnFocus.current?.focus?.();
    };
  }, [open, onClose]);

  return (
    <div
      className={cn(
        "fixed inset-0 z-50",
        // Al abrir, visible al instante (si no, focus() falla); al cerrar, espera a que termine la animación
        open ? "visible" : "invisible transition-[visibility] duration-[var(--duration-base)]",
      )}
      inert={!open}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Cerrar carrito"
        onClick={onClose}
        className={cn(
          "absolute inset-0 bg-black/70 backdrop-blur-[2px] transition-opacity duration-[var(--duration-base)]",
          open ? "opacity-100" : "opacity-0",
        )}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="carrito-titulo"
        className={cn(
          "absolute inset-y-0 right-0 flex w-full max-w-[26rem] flex-col border-l border-line bg-bg shadow-lift",
          "transition-transform duration-[var(--duration-base)] ease-[var(--ease-out)]",
          open ? "translate-x-0" : "translate-x-full",
        )}
      >
        <header className="flex items-center justify-between gap-4 border-b border-line px-5 py-4">
          <div className="flex flex-col gap-1">
            <span className="eyebrow eyebrow-start text-[0.65rem]">Tu pedido</span>
            <h2 id="carrito-titulo" className="display text-4xl">
              Carrito {count > 0 && <span className="text-gold tabular-nums">({count})</span>}
            </h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="inline-flex size-11 items-center justify-center rounded-control text-fg ring-1 ring-inset ring-line-strong hover:ring-fg-muted"
          >
            <X className="size-5" aria-hidden />
            <span className="sr-only">Cerrar carrito</span>
          </button>
        </header>

        {lines.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-5 px-8 text-center">
            <span className="inline-flex size-20 items-center justify-center rounded-full bg-surface ring-1 ring-line">
              <ShoppingBag className="size-8 text-gold" aria-hidden />
            </span>
            <div className="flex flex-col gap-2">
              <p className="display text-3xl">Tu carrito está vacío</p>
              <p className="text-sm text-fg-muted">Agrega tus rolls favoritos desde el menú.</p>
            </div>
            <ButtonLink href="/menu" onClick={onClose} size="lg" className="w-full uppercase tracking-wide">
              Explorar menú
            </ButtonLink>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4">
              {ordersEnabled && currencies.length > 1 && (
                <div className="mb-4">
                  <CurrencySwitch currencies={currencies} value={currency} />
                </div>
              )}
              <ul className="flex flex-col divide-y divide-line">
                {lines.map((l) => (
                  <li key={l.productId} className="flex gap-3 py-4 first:pt-0">
                    <div className="relative size-20 shrink-0 overflow-hidden rounded-card bg-surface">
                      <ManagedImage image={l.product?.images[0]} fallbackSeed={l.productId} alt={l.product?.name ?? ""} sizes="80px" />
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <div className="flex items-start justify-between gap-3">
                        {l.product ? (
                          <Link href={`/producto/${l.product.slug}`} onClick={onClose} className="font-bold leading-snug hover:text-gold">
                            {l.product.name}
                          </Link>
                        ) : (
                          <span className="font-bold text-fg-muted">Plato no disponible</span>
                        )}
                        <span className="shrink-0 font-bold tabular-nums text-gold">
                          {l.lineCents !== null ? formatCents(l.lineCents, currency) : "—"}
                        </span>
                      </div>
                      {l.problem && <p className="text-xs text-danger">{l.problem}</p>}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex h-10 items-center rounded-control ring-1 ring-inset ring-line-strong">
                          <button
                            type="button"
                            onClick={() => cart.setQuantity(l.productId, l.quantity - 1)}
                            className="inline-flex size-10 items-center justify-center text-fg-muted hover:text-fg"
                          >
                            <Minus className="size-4" aria-hidden />
                            <span className="sr-only">Quitar uno de {l.product?.name ?? "este plato"}</span>
                          </button>
                          <span className="w-7 text-center font-bold tabular-nums">{l.quantity}</span>
                          <button
                            type="button"
                            onClick={() => cart.setQuantity(l.productId, l.quantity + 1)}
                            className="inline-flex size-10 items-center justify-center text-fg-muted hover:text-fg"
                          >
                            <Plus className="size-4" aria-hidden />
                            <span className="sr-only">Agregar uno de {l.product?.name ?? "este plato"}</span>
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => cart.remove(l.productId)}
                          className="inline-flex size-10 items-center justify-center rounded-control text-fg-subtle hover:bg-danger-soft hover:text-danger"
                        >
                          <Trash2 className="size-4" aria-hidden />
                          <span className="sr-only">Eliminar {l.product?.name ?? "este plato"}</span>
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <footer className="flex flex-col gap-3 border-t border-line bg-surface px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-4">
              <div className="flex items-baseline justify-between gap-4">
                <span className="text-sm font-bold uppercase tracking-widest text-fg-muted">Subtotal</span>
                <span className="text-2xl font-extrabold tabular-nums text-gold">{formatCents(subtotalCents, currency)}</span>
              </div>
              {ordersEnabled ? (
                <>
                  <p className="text-xs text-fg-subtle">El delivery se suma en el siguiente paso.</p>
                  {hasProblems ? (
                    <p className="text-sm text-danger">Resuelve los avisos en rojo para continuar.</p>
                  ) : (
                    <ButtonLink href="/checkout" onClick={onClose} size="lg" className="uppercase tracking-wide">
                      Continuar pedido
                    </ButtonLink>
                  )}
                  <Link href="/carrito" onClick={onClose} className="py-1 text-center text-sm font-bold text-fg-muted hover:text-fg">
                    Ver carrito y agregar notas
                  </Link>
                </>
              ) : (
                <>
                  <p className="text-xs text-fg-subtle">Los pedidos en línea no están activos ahora. Puedes pedir por WhatsApp.</p>
                  {whatsappLink && (
                    <ExternalButtonLink href={whatsappLink} size="lg">
                      <MessageCircle className="size-5" aria-hidden /> Pedir por WhatsApp
                    </ExternalButtonLink>
                  )}
                </>
              )}
            </footer>
          </>
        )}
      </aside>
    </div>
  );
}
