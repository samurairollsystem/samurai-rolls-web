import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Badge, tagTone } from "@/components/ui/badge";
import { QuickAdd } from "@/components/store/cart/quick-add";
import { Price } from "@/components/store/price";
import { ProductCard } from "@/components/store/product-card";
import { ManagedImage } from "@/components/store/product-image";
import type { Product } from "@/types/catalog";

/**
 * Especialidades: jerarquía superior al catálogo. El primer plato
 * destacado va en formato «protagonista» (foto grande + detalle) y el
 * resto en tarjetas. Funciona igual de bien con 1 plato que con 8.
 */
export function FeaturedProducts({ products }: { products: Product[] }) {
  const [lead, ...rest] = products.slice(0, 7);
  if (!lead) return null;

  return (
    <div className="flex flex-col gap-3 sm:gap-5">
      <Spotlight product={lead} />
      {rest.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
          {rest.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </div>
  );
}

function Spotlight({ product }: { product: Product }) {
  const summary = product.description || product.ingredients.join(" · ");
  return (
    <article className="group relative grid overflow-hidden rounded-panel bg-surface ring-1 ring-line transition-[box-shadow] duration-[var(--duration-base)] hover:shadow-lift hover:ring-gold/40 md:grid-cols-[1.25fr_1fr]">
      <div className="relative aspect-[4/3] overflow-hidden bg-surface-2 md:aspect-auto md:min-h-[26rem]">
        <ManagedImage
          image={product.images[0]}
          fallbackSeed={product.id}
          alt={product.name}
          sizes="(min-width: 768px) 55vw, 100vw"
          priority
          className="transition-transform duration-[var(--duration-slow)] ease-[var(--ease-out)] group-hover:scale-[1.04]"
        />
        <span className="absolute left-4 top-4 inline-flex items-center gap-2 rounded-full bg-bg/85 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-gold backdrop-blur-sm">
          <span aria-hidden className="size-1.5 rounded-full bg-primary" /> Especialidad de la casa
        </span>
      </div>

      <div className="relative flex flex-col justify-center gap-5 p-6 sm:p-8 lg:p-10">
        {/* Disco rojo de la marca, apenas insinuado detrás del texto */}
        <span aria-hidden className="pointer-events-none absolute -right-24 -top-24 size-64 rounded-full bg-primary/10 blur-2xl" />
        {product.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {product.tags.slice(0, 3).map((t) => (
              <Badge key={t} tone={tagTone(t)}>
                {t}
              </Badge>
            ))}
          </div>
        )}
        <h3 className="display text-5xl leading-[0.9] sm:text-6xl">
          <Link href={`/producto/${product.slug}`} className="stretched-link transition-colors hover:text-gold focus-visible:outline-none">
            {product.name}
          </Link>
        </h3>
        {summary && <p className="max-w-[44ch] text-sm leading-relaxed text-fg-muted sm:text-base">{summary}</p>}
        <div className="flex flex-wrap items-end justify-between gap-4 border-t border-line pt-5">
          <div className="flex flex-col gap-1">
            <Price price={product.price} compareAt={product.compareAtPrice} size="lg" />
            {product.pieces && <span className="text-xs font-bold uppercase tracking-widest text-fg-subtle">{product.pieces} piezas</span>}
          </div>
          <div className="flex items-center gap-3">
            <span aria-hidden className="hidden items-center gap-1 text-sm font-bold text-gold sm:inline-flex">
              Ver plato <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
            </span>
            <QuickAdd productId={product.id} productName={product.name} isAvailable={product.isAvailable} variant="full" />
          </div>
        </div>
      </div>
    </article>
  );
}
