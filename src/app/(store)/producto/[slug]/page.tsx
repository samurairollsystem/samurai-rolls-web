import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Container } from "@/components/ui/container";
import { Price } from "@/components/store/price";
import { ProductVisual } from "@/components/store/product-card";
import { getProductBySlug, getProductsByIds, listProducts } from "@/services/catalog.service";

export async function generateStaticParams() {
  const products = await listProducts();
  return products.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/producto/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  return { title: product?.name ?? "Producto", description: product?.description };
}

export default async function ProductPage({ params }: PageProps<"/producto/[slug]">) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();

  const included = product.includes ? await getProductsByIds(product.includes.map((i) => i.productId)) : [];
  const qtyById = new Map(product.includes?.map((i) => [i.productId, i.quantity]));

  return (
    <Container className="pt-6">
      <Link href="/menu" className="inline-flex items-center gap-1 text-sm font-semibold text-ink-soft hover:text-ink">
        <ChevronLeft className="size-4" aria-hidden /> Menú
      </Link>
      <div className="mt-6 grid gap-8 md:grid-cols-2 md:gap-12">
        <div className="relative aspect-square overflow-hidden rounded-panel">
          <ProductVisual product={product} priority />
        </div>
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap gap-2">
            {product.kind === "combo" && <Badge tone="brand">Combo</Badge>}
            {product.tags.map((t) => (
              <Badge key={t} tone={t === "Promo" ? "accent" : "neutral"}>
                {t}
              </Badge>
            ))}
            {!product.isAvailable && <Badge tone="danger">Agotado hoy</Badge>}
          </div>
          <h1 className="font-display text-4xl font-medium leading-tight tracking-tight text-ink sm:text-5xl">{product.name}</h1>
          <p className="max-w-[52ch] text-lg leading-relaxed text-ink-soft">{product.description}</p>
          {product.pieces && <p className="text-sm text-ink-muted">{product.pieces} piezas</p>}
          <Price price={product.price} compareAt={product.compareAtPrice} size="lg" />

          {included.length > 0 && (
            <section aria-labelledby="incluye" className="flex flex-col gap-3 border-t border-line pt-6">
              <h2 id="incluye" className="font-display text-xl text-ink">
                Incluye
              </h2>
              <ul className="flex flex-col gap-2 text-sm">
                {included.map((item) => (
                  <li key={item.id} className="flex justify-between gap-4">
                    <Link href={`/producto/${item.slug}`} className="text-ink hover:text-brand hover:underline">
                      {item.name}
                    </Link>
                    <span className="tabular-nums text-ink-muted">×{qtyById.get(item.id)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <p className="rounded-card bg-brand-soft p-4 text-sm leading-relaxed text-brand">
            Pronto podrás agregar este plato al carrito y completar tu pedido aquí mismo.
          </p>
        </div>
      </div>
    </Container>
  );
}
