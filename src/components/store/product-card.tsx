import Link from "next/link";
import { Badge, tagTone } from "@/components/ui/badge";
import { QuickAdd } from "@/components/store/cart/quick-add";
import { Price } from "@/components/store/price";
import { ManagedImage } from "@/components/store/product-image";
import { cn } from "@/lib/cn";
import type { Product } from "@/types/catalog";

/**
 * Tarjeta de producto. Toda la tarjeta lleva a la ficha (enlace
 * "estirado") y el botón «+» agrega al carrito sin salir de la página.
 * El botón no va dentro del <a>: HTML no permite botones anidados en enlaces.
 */
export function ProductCard({ product, priority = false, className }: { product: Product; priority?: boolean; className?: string }) {
  const summary = product.ingredients.length > 0 ? product.ingredients.join(" · ") : product.description;
  const onSale = !!product.compareAtPrice;

  return (
    <article
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-card bg-surface ring-1 ring-line",
        "transition-[box-shadow,transform] duration-[var(--duration-base)] ease-[var(--ease-out)]",
        "hover:-translate-y-1 hover:shadow-lift hover:ring-gold/35 has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-gold",
        !product.isAvailable && "opacity-75",
        className,
      )}
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-surface-2">
        <ManagedImage
          image={product.images[0]}
          fallbackSeed={product.id}
          alt={product.name}
          sizes="(min-width: 1024px) 280px, (min-width: 640px) 45vw, 50vw"
          priority={priority}
          className="transition-transform duration-[var(--duration-slow)] ease-[var(--ease-out)] group-hover:scale-[1.05]"
        />
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-surface/80 to-transparent" />
        {(product.tags.length > 0 || !product.isAvailable || onSale) && (
          <div className="absolute left-2 top-2 flex flex-wrap gap-1">
            {!product.isAvailable && <Badge tone="neutral">Agotado hoy</Badge>}
            {onSale && product.tags.every((t) => tagTone(t) !== "primary") && <Badge tone="primary">Oferta</Badge>}
            {product.tags.slice(0, 2).map((t) => (
              <Badge key={t} tone={tagTone(t)}>
                {t}
              </Badge>
            ))}
          </div>
        )}
        {product.pieces && (
          <span className="absolute right-2 top-2 rounded-full bg-bg/80 px-2 py-0.5 text-[11px] font-bold tabular-nums text-fg backdrop-blur-sm">
            {product.pieces} pzs
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-3 p-3 sm:p-4">
        <div className="flex flex-col gap-1">
          <h3 className="display text-[1.55rem] text-fg transition-colors group-hover:text-gold sm:text-[1.75rem]">
            <Link href={`/producto/${product.slug}`} className="stretched-link focus-visible:outline-none">
              {product.name}
            </Link>
          </h3>
          {summary && <p className="line-clamp-2 text-xs leading-relaxed text-fg-muted sm:text-sm">{summary}</p>}
        </div>
        <div className="mt-auto flex items-end justify-between gap-2">
          <Price price={product.price} compareAt={product.compareAtPrice} />
          <QuickAdd productId={product.id} productName={product.name} isAvailable={product.isAvailable} />
        </div>
      </div>
    </article>
  );
}
