import type { Metadata } from "next";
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
      <PageHeader title="Promociones" description="Precios especiales vigentes." />
      {withProducts.length === 0 ? (
        <p className="text-fg-muted">No hay promociones activas en este momento. Revisa el menú completo.</p>
      ) : (
        <div className="flex flex-col gap-12">
          {withProducts.map(({ promo, products }) => (
            <section key={promo.id} aria-labelledby={promo.slug} className="flex flex-col gap-5">
              <div className="flex flex-col gap-1">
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
