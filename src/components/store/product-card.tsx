import Image from "next/image";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Price } from "@/components/store/price";
import { RollIllustration } from "@/components/store/roll-illustration";
import type { Product } from "@/types/catalog";

export function ProductVisual({ product, priority = false }: { product: Product; priority?: boolean }) {
  if (product.imageUrl) {
    return (
      <Image
        src={product.imageUrl}
        alt={product.name}
        fill
        sizes="(min-width: 1024px) 280px, 50vw"
        className="object-cover"
        priority={priority}
      />
    );
  }
  return (
    <div className="flex h-full w-full items-center justify-center bg-brand-soft p-[14%]">
      <RollIllustration seed={product.id} />
    </div>
  );
}

export function ProductCard({ product }: { product: Product }) {
  return (
    <Link
      href={`/producto/${product.slug}`}
      className="group flex flex-col overflow-hidden rounded-card bg-surface ring-1 ring-line transition-shadow hover:shadow-lift"
    >
      <div className="relative aspect-[4/3] overflow-hidden">
        <ProductVisual product={product} />
        {!product.isAvailable && (
          <div className="absolute inset-0 flex items-end bg-paper/60 p-3">
            <Badge tone="neutral">Agotado hoy</Badge>
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex flex-col gap-1">
          <h3 className="font-display text-lg leading-snug text-ink">{product.name}</h3>
          <p className="line-clamp-2 text-sm leading-relaxed text-ink-soft">{product.description}</p>
        </div>
        <div className="mt-auto flex items-end justify-between gap-2">
          <Price price={product.price} compareAt={product.compareAtPrice} />
          {product.pieces && <span className="text-xs text-ink-muted">{product.pieces} pzs</span>}
        </div>
      </div>
    </Link>
  );
}
