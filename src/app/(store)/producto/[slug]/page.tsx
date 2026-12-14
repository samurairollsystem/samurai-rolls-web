import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { Badge, tagTone } from "@/components/ui/badge";
import { ExternalButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { Price } from "@/components/store/price";
import { ProductGallery } from "@/components/store/product-gallery";
import { buildWhatsAppLink } from "@/integrations/whatsapp/link";
import { getProductBySlug, getProductsByIds, listCategories, listProducts } from "@/services/catalog.service";
import { getSiteSettings } from "@/services/site.service";
import { getOrderingConfig } from "@/services/ordering.service";
import { AddToCart } from "@/components/store/cart/add-to-cart";

export async function generateStaticParams() {
  const products = await listProducts();
  return products.length ? products.map((p) => ({ slug: p.slug })) : [{ slug: "ejemplo" }];
}

export async function generateMetadata({ params }: PageProps<"/producto/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) return { title: "Producto" };
  const image = product.images[0];
  return {
    title: product.name,
    description: product.description || product.ingredients.join(", "),
    openGraph: image ? { images: [{ url: image.url, width: image.width, height: image.height, alt: image.alt }] } : undefined,
  };
}

export default async function ProductPage({ params }: PageProps<"/producto/[slug]">) {
  const { slug } = await params;
  const [product, settings, categories, ordering] = await Promise.all([getProductBySlug(slug), getSiteSettings(), listCategories(), getOrderingConfig()]);
  if (!product) notFound();

  const category = categories.find((c) => c.id === product.categoryId);
  const included = product.includes ? await getProductsByIds(product.includes.map((i) => i.productId)) : [];
  const qtyById = new Map(product.includes?.map((i) => [i.productId, i.quantity]));
  const whatsapp = buildWhatsAppLink(settings.whatsapp, `Hola ${settings.businessName}, quisiera pedir: ${product.name}.`);

  return (
    <Container className="pt-6">
      <Link
        href={category ? `/menu/${category.slug}` : "/menu"}
        className="inline-flex h-10 items-center gap-1 text-sm font-bold text-fg-muted hover:text-fg"
      >
        <ChevronLeft className="size-4" aria-hidden /> {category?.name ?? "Menú"}
      </Link>

      <div className="mt-4 grid gap-8 md:grid-cols-2 md:gap-14">
        <ProductGallery images={product.images} name={product.name} seed={product.id} />

        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap gap-2">
            {product.kind === "combo" && <Badge tone="gold">Combo</Badge>}
            {product.tags.map((t) => (
              <Badge key={t} tone={tagTone(t)}>
                {t}
              </Badge>
            ))}
            {!product.isAvailable && <Badge tone="danger">Agotado hoy</Badge>}
          </div>

          <h1 className="display text-6xl sm:text-7xl">{product.name}</h1>
          {product.description && <p className="max-w-[52ch] text-lg leading-relaxed text-fg-muted">{product.description}</p>}

          <div className="flex items-end justify-between gap-4 border-y border-line py-5">
            <Price price={product.price} compareAt={product.compareAtPrice} size="lg" />
            {product.pieces && <span className="text-sm text-fg-muted">{product.pieces} piezas</span>}
          </div>

          {product.ingredients.length > 0 && (
            <section aria-labelledby="ingredientes" className="flex flex-col gap-3">
              <h2 id="ingredientes" className="display text-3xl text-gold">
                Ingredientes
              </h2>
              <ul className="flex flex-wrap gap-2">
                {product.ingredients.map((i) => (
                  <li key={i} className="rounded-full bg-surface px-3 py-1.5 text-sm text-fg ring-1 ring-inset ring-line">
                    {i}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {included.length > 0 && (
            <section aria-labelledby="incluye" className="flex flex-col gap-3">
              <h2 id="incluye" className="display text-3xl text-gold">
                Incluye
              </h2>
              <ul className="flex flex-col divide-y divide-line rounded-card bg-surface ring-1 ring-line">
                {included.map((item) => (
                  <li key={item.id}>
                    <Link href={`/producto/${item.slug}`} className="flex justify-between gap-4 px-4 py-3 text-sm hover:text-gold">
                      <span>{item.name}</span>
                      <span className="tabular-nums text-fg-muted">×{qtyById.get(item.id)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {ordering.ordersEnabled && product.isAvailable ? (
            <AddToCart productId={product.id} productName={product.name} />
          ) : (
            <div className="flex flex-col gap-3 rounded-card bg-surface p-4 ring-1 ring-line">
              <p className="text-sm text-fg-muted">
                {product.isAvailable
                  ? "Los pedidos en línea no están activos en este momento. Puedes pedir este plato por WhatsApp."
                  : "Este plato está agotado hoy."}
              </p>
              {whatsapp && product.isAvailable && (
                <ExternalButtonLink href={whatsapp} size="lg">
                  Pedir por WhatsApp
                </ExternalButtonLink>
              )}
            </div>
          )}
        </div>
      </div>
    </Container>
  );
}
