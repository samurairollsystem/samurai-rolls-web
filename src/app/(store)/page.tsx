import { CategoryCircles } from "@/components/store/category-circles";
import { BrandStory } from "@/components/store/home/brand-story";
import { ContactSection } from "@/components/store/home/contact-section";
import { Hero } from "@/components/store/home/hero";
import { PromotionsShowcase } from "@/components/store/home/promotions-showcase";
import { SectionHeading } from "@/components/store/home/section-heading";
import { ProductCard } from "@/components/store/product-card";
import { Container } from "@/components/ui/container";
import {
  getProductsByIds,
  listActivePromotions,
  listBanners,
  listCategories,
  listFeaturedProducts,
} from "@/services/catalog.service";
import { getSiteSettings } from "@/services/site.service";

export default async function HomePage() {
  const [settings, categories, featured, promotions, promoBanners, editorial] = await Promise.all([
    getSiteSettings(),
    listCategories(),
    listFeaturedProducts(),
    listActivePromotions(),
    listBanners("home_promo"),
    listBanners("editorial"),
  ]);
  const promosWithProducts = await Promise.all(
    promotions.slice(0, 4).map(async (promo) => ({ promo, products: await getProductsByIds(promo.productIds) })),
  );
  const hasPromos = promoBanners.length > 0 || promosWithProducts.length > 0;

  return (
    <>
      <Hero settings={settings} />

      <Container className="flex flex-col gap-20 py-14 sm:gap-24">
        {categories.length > 0 && (
          <section aria-labelledby="categorias" className="flex flex-col gap-8">
            <SectionHeading id="categorias" title="Categorías" action={{ href: "/menu", label: "Ver todo el menú" }} />
            <CategoryCircles categories={categories} />
          </section>
        )}

        {featured.length > 0 && (
          <section aria-labelledby="destacados" className="flex flex-col gap-8">
            <SectionHeading id="destacados" title="Especialidades" action={{ href: "/menu", label: "Todo el menú" }} />
            <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
              {featured.slice(0, 8).map((p, i) => (
                <ProductCard key={p.id} product={p} priority={i < 2} />
              ))}
            </div>
          </section>
        )}

        {hasPromos && (
          <section aria-labelledby="promos" className="flex flex-col gap-8">
            <SectionHeading id="promos" title="Combos y promos" action={{ href: "/promociones", label: "Ver promociones" }} />
            <PromotionsShowcase banners={promoBanners} promotions={promosWithProducts} />
          </section>
        )}
      </Container>

      <BrandStory settings={settings} editorial={editorial} />

      <Container className="pt-20">
        <ContactSection settings={settings} />
      </Container>
    </>
  );
}
