"use client";

import { useState } from "react";
import { Check, Minus, Plus, ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAddToCart } from "./use-add-to-cart";

/**
 * Ficha del producto: cantidad + nota opcional + «Agregar al carrito».
 * Misma respuesta que el «+» de las tarjetas (useAddToCart). El precio no
 * viaja: lo pone el servidor al crear el pedido.
 */
export function AddToCart({ productId, productName }: { productId: string; productName: string }) {
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState("");
  const { add, justAdded } = useAddToCart();

  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-fg-muted">
        Nota para cocina (opcional)
        <input
          className="field h-11 text-sm font-normal"
          value={note}
          maxLength={200}
          placeholder="Sin cebollín, salsa aparte…"
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      <div className="flex gap-3">
        <div className="flex h-13 items-center rounded-control ring-1 ring-inset ring-line-strong" role="group" aria-label="Cantidad">
          <button
            type="button"
            onClick={() => setQty((q) => Math.max(1, q - 1))}
            disabled={qty <= 1}
            className="inline-flex size-13 items-center justify-center text-fg-muted hover:text-fg disabled:opacity-30"
          >
            <Minus className="size-4" aria-hidden />
            <span className="sr-only">Quitar uno</span>
          </button>
          <span className="w-8 text-center text-lg font-bold tabular-nums" aria-live="polite">
            {qty}
          </span>
          <button
            type="button"
            onClick={() => setQty((q) => Math.min(99, q + 1))}
            disabled={qty >= 99}
            className="inline-flex size-13 items-center justify-center text-fg-muted hover:text-fg disabled:opacity-30"
          >
            <Plus className="size-4" aria-hidden />
            <span className="sr-only">Agregar uno</span>
          </button>
        </div>
        <Button
          size="lg"
          variant={justAdded ? "gold" : "primary"}
          className="flex-1 uppercase tracking-wide"
          onClick={() => {
            if (add(productId, productName, qty, note)) {
              setQty(1);
              setNote("");
            }
          }}
        >
          {justAdded ? <Check className="size-5" aria-hidden /> : <ShoppingBag className="size-5" aria-hidden />}
          {justAdded ? "Agregado" : "Agregar al carrito"}
        </Button>
      </div>
    </div>
  );
}
