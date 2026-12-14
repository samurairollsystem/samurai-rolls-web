import Link from "next/link";
import { Badge, tagTone } from "@/components/ui/badge";
import { Price } from "@/components/store/price";
import { ManagedImage } from "@/components/store/product-image";
import type { Product } from "@/types/catalog";

export function ProductCard({ product, priority = false }: { product: Product; priority?: boolean }) {
  return (
    <Link
      href={`/producto/${product.slug}`}
      className="group flex flex-col overflow-hidden rounded-card bg-surface ring-1 ring-line transition-[box-shadow,transform] hover:-translate-y-0.5 hover:shadow-lift hover:ring-line-strong"
    >
      <div className="relative aspect-[4/3] overflow-hidden">
        <ManagedImage
          image={product.images[0]}
          fallbackSeed={product.id}
          alt={product.name}
          sizes="(min-width: 1024px) 280px, (min-width: 640px) 45vw, 50vw"
          priority={priority}
          className="transition-transform duration-500 group-hover:scale-[1.03]"
        />
        {(product.tags.length > 0 || !product.isAvailable) && (
          <div className="absolute left-2 top-2 flex flex-wrap gap-1">
            {!product.isAvailable && <Badge tone="neutral">Agotado hoy</Badge>}
            {product.tags.slice(0, 2).map((t) => (
              <Badge key={t} tone={tagTone(t)}>
                {t}
              </Badge>
            ))}
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-3 sm:p-4">
        <div className="flex flex-col gap-1">
          <h3 className="display text-2xl text-fg sm:text-[1.7rem]">{product.name}</h3>
          {product.ingredients.length > 0 ? (
            <p className="line-clamp-2 text-xs leading-relaxed text-fg-muted sm:text-sm">{product.ingredients.join(" · ")}</p>
          ) : (
            <p className="line-clamp-2 text-xs leading-relaxed text-fg-muted sm:text-sm">{product.description}</p>
          )}
        </div>
        <div className="mt-auto flex items-end justify-between gap-2">
          <Price price={product.price} compareAt={product.compareAtPrice} />
          {product.pieces && <span className="shrink-0 text-xs text-fg-subtle">{product.pieces} pzs</span>}
        </div>
      </div>
    </Link>
  );
}
