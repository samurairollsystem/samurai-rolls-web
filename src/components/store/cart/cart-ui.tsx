"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Check, X } from "lucide-react";
import type { CurrencyCode } from "@/config/currency";
import type { Product } from "@/types/catalog";
import { CartDrawer } from "./cart-drawer";

/**
 * Estado de INTERFAZ del carrito (no del carrito en sí):
 * - si el panel lateral está abierto,
 * - el aviso breve «agregado al carrito».
 * Los datos del carrito siguen viviendo en lib/cart/store.ts, intactos.
 */
type CartUIValue = {
  ordersEnabled: boolean;
  isOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  /** Muestra el aviso de confirmación tras agregar un plato. */
  notifyAdded: (productName: string) => void;
};

const CartUIContext = createContext<CartUIValue | null>(null);

export function useCartUI(): CartUIValue {
  const ctx = useContext(CartUIContext);
  if (!ctx) throw new Error("useCartUI debe usarse dentro de <CartUIProvider>");
  return ctx;
}

/** Variante tolerante: fuera del provider (p. ej. en el panel) devuelve null. */
export function useOptionalCartUI(): CartUIValue | null {
  return useContext(CartUIContext);
}

type Props = {
  children: ReactNode;
  products: Product[];
  ordersEnabled: boolean;
  currencies: CurrencyCode[];
  defaultCurrency: CurrencyCode;
  whatsappPhone: string;
  businessName: string;
};

export function CartUIProvider({ children, products, ordersEnabled, currencies, defaultCurrency, whatsappPhone, businessName }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const [toast, setToast] = useState<{ id: number; name: string } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Cierra el panel al cambiar de ruta (con Cache Components la página
  // anterior queda montada, así que el estado no se reinicia solo).
  const pathname = usePathname();
  const [seenPath, setSeenPath] = useState(pathname);
  if (pathname !== seenPath) {
    setSeenPath(pathname);
    if (isOpen) setIsOpen(false);
  }

  const openCart = useCallback(() => {
    setToast(null);
    setIsOpen(true);
  }, []);
  const closeCart = useCallback(() => setIsOpen(false), []);

  const notifyAdded = useCallback((name: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), name });
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
  }, []);

  const value = useMemo(
    () => ({ ordersEnabled, isOpen, openCart, closeCart, notifyAdded }),
    [ordersEnabled, isOpen, openCart, closeCart, notifyAdded],
  );

  return (
    <CartUIContext.Provider value={value}>
      {children}
      <CartDrawer
        open={isOpen}
        onClose={closeCart}
        products={products}
        ordersEnabled={ordersEnabled}
        currencies={currencies}
        defaultCurrency={defaultCurrency}
        whatsappPhone={whatsappPhone}
        businessName={businessName}
      />
      {/* Región viva siempre montada: los lectores de pantalla anuncian cada aviso */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-[60] flex justify-center px-4 md:bottom-6"
      >
        {toast && (
          <div
            key={toast.id}
            role="status"
            className="pointer-events-auto flex w-full max-w-sm animate-toast-in items-center gap-3 rounded-card bg-surface-2 py-2.5 pl-3 pr-2 shadow-lift ring-1 ring-gold/40"
          >
            <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-gold text-on-gold">
              <Check className="size-4" strokeWidth={3} aria-hidden />
            </span>
            <p className="min-w-0 flex-1 text-sm">
              <span className="font-bold">{toast.name}</span>
              <span className="text-fg-muted"> se agregó al carrito</span>
            </p>
            <button
              type="button"
              onClick={openCart}
              className="h-10 shrink-0 rounded-control px-3 text-sm font-bold text-gold hover:bg-gold-soft"
            >
              Ver
            </button>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="inline-flex size-10 shrink-0 items-center justify-center rounded-control text-fg-subtle hover:text-fg"
            >
              <X className="size-4" aria-hidden />
              <span className="sr-only">Cerrar aviso</span>
            </button>
          </div>
        )}
      </div>
    </CartUIContext.Provider>
  );
}
