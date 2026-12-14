"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cart } from "@/lib/cart/store";

/** Cantidad + «Agregar al carrito». El precio no viaja: lo pone el servidor. */
export function AddToCart({ productId, productName }: { productId: string; productName: string }) {
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-3">
        <div className="flex h-13 items-center rounded-control ring-1 ring-inset ring-line-strong">
          <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} className="inline-flex size-13 items-center justify-center text-fg-muted hover:text-fg">
            <Minus className="size-4" aria-hidden />
            <span className="sr-only">Quitar uno</span>
          </button>
          <span className="w-8 text-center text-lg font-bold tabular-nums" aria-live="polite">
            {qty}
          </span>
          <button type="button" onClick={() => setQty((q) => Math.min(99, q + 1))} className="inline-flex size-13 items-center justify-center text-fg-muted hover:text-fg">
            <Plus className="size-4" aria-hidden />
            <span className="sr-only">Agregar uno</span>
          </button>
        </div>
        <Button
          size="lg"
          className="flex-1"
          onClick={() => {
            cart.add(productId, qty);
            setAdded(true);
            setQty(1);
          }}
        >
          Agregar al carrito
        </Button>
      </div>
      {added && (
        <p role="status" className="flex flex-wrap items-center gap-2 text-sm text-success">
          <Check className="size-4" aria-hidden /> {productName} está en tu carrito.
          <Link href="/carrito" className="font-bold text-gold underline-offset-4 hover:underline">
            Ver carrito
          </Link>
        </p>
      )}
    </div>
  );
}
