"use client";

import Link from "next/link";
import { MessageCircle, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { ButtonLink, ExternalButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ManagedImage } from "@/components/store/product-image";
import { currencyConfig, type CurrencyCode } from "@/config/currency";
import { buildWhatsAppLink } from "@/integrations/whatsapp/link";
import { cart } from "@/lib/cart/store";
import { buildCartMessage } from "@/lib/whatsapp/messages";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/cn";
import type { Product } from "@/types/catalog";
import { useCartDetails } from "./use-cart-details";

export function CurrencySwitch({ currencies, value }: { currencies: CurrencyCode[]; value: CurrencyCode }) {
  if (currencies.length < 2) return null;
  return (
    <div role="radiogroup" aria-label="Moneda de pago" className="inline-flex rounded-full bg-surface p-1 ring-1 ring-line">
      {currencies.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          onClick={() => cart.setCurrency(c)}
          className={cn("h-9 rounded-full px-4 text-sm font-bold", value === c ? "bg-gold text-on-gold" : "text-fg-muted hover:text-fg")}
        >
          {currencyConfig.labels[c]}
        </button>
      ))}
    </div>
  );
}

export function CartView({ products, currencies, defaultCurrency }: { products: Product[]; currencies: CurrencyCode[]; defaultCurrency: CurrencyCode }) {
  const { lines, currency, subtotalCents, hasProblems } = useCartDetails(products, currencies, defaultCurrency);

  if (lines.length === 0) {
    return (
      <EmptyState
        title="Tu carrito está vacío"
        text="Agrega tus rolls favoritos desde el menú y vuelve aquí para finalizar el pedido."
        icon={<ShoppingBag className="size-7 text-gold" aria-hidden />}
      />
    );
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_22rem] lg:items-start">
      <div className="flex flex-col gap-4">
        <CurrencySwitch currencies={currencies} value={currency} />
        <ul className="flex flex-col divide-y divide-line rounded-panel bg-surface ring-1 ring-line">
          {lines.map((l) => (
            <li key={l.productId} className="flex gap-4 p-4">
              <div className="relative size-20 shrink-0 overflow-hidden rounded-card bg-bg">
                <ManagedImage image={l.product?.images[0]} fallbackSeed={l.productId} alt={l.product?.name ?? ""} sizes="80px" />
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="flex items-start justify-between gap-3">
                  {l.product ? (
                    <Link href={`/producto/${l.product.slug}`} className="font-bold hover:text-gold">
                      {l.product.name}
                    </Link>
                  ) : (
                    <span className="font-bold text-fg-muted">Plato no disponible</span>
                  )}
                  <span className="shrink-0 font-bold tabular-nums text-gold">{l.lineCents !== null ? formatCents(l.lineCents, currency) : "—"}</span>
                </div>
                {l.problem && <p className="text-sm text-danger">{l.problem}</p>}
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex h-10 items-center rounded-control ring-1 ring-inset ring-line-strong">
                    <button type="button" onClick={() => cart.setQuantity(l.productId, l.quantity - 1)} className="inline-flex size-10 items-center justify-center text-fg-muted hover:text-fg">
                      <Minus className="size-4" aria-hidden />
                      <span className="sr-only">Quitar uno</span>
                    </button>
                    <span className="w-7 text-center font-bold tabular-nums">{l.quantity}</span>
                    <button type="button" onClick={() => cart.setQuantity(l.productId, l.quantity + 1)} className="inline-flex size-10 items-center justify-center text-fg-muted hover:text-fg">
                      <Plus className="size-4" aria-hidden />
                      <span className="sr-only">Agregar uno</span>
                    </button>
                  </div>
                  <button type="button" onClick={() => cart.remove(l.productId)} className="inline-flex h-10 items-center gap-1.5 text-sm font-bold text-fg-muted hover:text-danger">
                    <Trash2 className="size-4" aria-hidden /> Quitar
                  </button>
                </div>
                <label className="flex flex-col gap-1 text-xs font-semibold text-fg-muted">
                  Nota para cocina (opcional)
                  <input
                    className="field h-10 text-sm font-normal"
                    defaultValue={l.notes}
                    maxLength={200}
                    placeholder="Sin cebollín, salsa aparte…"
                    onBlur={(e) => cart.setNotes(l.productId, e.target.value)}
                  />
                </label>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <aside className="flex flex-col gap-4 rounded-panel bg-surface p-5 ring-1 ring-line lg:sticky lg:top-24">
        <div className="flex items-baseline justify-between gap-4">
          <span className="text-fg-muted">Subtotal</span>
          <span className="text-2xl font-extrabold tabular-nums text-gold">{formatCents(subtotalCents, currency)}</span>
        </div>
        <p className="text-xs text-fg-subtle">El delivery se suma en el siguiente paso. El total final se confirma al registrar el pedido.</p>
        {hasProblems ? (
          <p className="text-sm text-danger">Resuelve los avisos en rojo para continuar.</p>
        ) : (
          <ButtonLink href="/checkout" size="lg" className="uppercase tracking-wide">
            Continuar pedido
          </ButtonLink>
        )}
        <Link href="/menu" className="text-center text-sm font-bold text-fg-muted hover:text-fg">
          Seguir agregando platos
        </Link>
      </aside>
    </div>
  );
}

/**
 * «Pedir por WhatsApp» con el contenido del carrito (platos, cantidades,
 * notas y subtotal estimado). Para cuando los pedidos en línea están apagados.
 */
export function CartWhatsAppButton({
  products,
  currencies,
  defaultCurrency,
  whatsappPhone,
  businessName,
}: {
  products: Product[];
  currencies: CurrencyCode[];
  defaultCurrency: CurrencyCode;
  whatsappPhone: string;
  businessName: string;
}) {
  const { lines, currency } = useCartDetails(products, currencies, defaultCurrency);
  const href = buildWhatsAppLink(
    whatsappPhone,
    buildCartMessage(
      businessName,
      lines.map((l) => ({ name: l.product?.name ?? "Plato", quantity: l.quantity, notes: l.notes, lineCents: l.lineCents })),
      currency,
    ),
  );
  if (!href) return null;
  return (
    <ExternalButtonLink href={href}>
      <MessageCircle className="size-5" aria-hidden />
      {lines.length > 0 ? "Enviar mi pedido por WhatsApp" : "Pedir por WhatsApp"}
    </ExternalButtonLink>
  );
}
