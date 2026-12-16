import type { Metadata } from "next";
import { Tag } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import { ProductCard } from "@/components/store/product-card";
import { getProductsByIds, listActivePromotions } from "@/services/catalog.service";

export const metadata: Metadata = { title: "Promociones" };

export default async function PromotionsPage() {
  const promotions = await listActivePromotions();
  const withProducts = await Promise.all(
    promotions.map(async (promo) => ({ promo, products: await getProductsByIds(promo.productIds) })),
  );

  return (
    <Container>
      <PageHeader eyebrow="Precios especiales" title="Promociones" description="Precios especiales vigentes." />
      {withProducts.length === 0 ? (
        <EmptyState
          title="Sin promociones por ahora"
          text="No hay promociones activas en este momento. Mientras tanto, todo el menú te espera."
          icon={<Tag className="size-7 text-gold" aria-hidden />}
        />
      ) : (
        <div className="flex flex-col gap-12">
          {withProducts.map(({ promo, products }) => (
            <section key={promo.id} aria-labelledby={promo.slug} className="flex flex-col gap-5">
              <div className="flex flex-col gap-2 border-l-4 border-primary pl-4">
                <span className="text-[11px] font-extrabold uppercase tracking-[0.25em] text-gold">Promo</span>
                <h2 id={promo.slug} className="display text-5xl">
                  {promo.title}
                </h2>
                <p className="max-w-[60ch] text-sm text-fg-muted">{promo.description}</p>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
                {products.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </Container>
  );
}

