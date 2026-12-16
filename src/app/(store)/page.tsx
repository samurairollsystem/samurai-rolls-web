import { CategoryCircles } from "@/components/store/category-circles";
import { BrandStory } from "@/components/store/home/brand-story";
import { ContactSection } from "@/components/store/home/contact-section";
import { FeaturedProducts } from "@/components/store/home/featured-products";
import { Hero } from "@/components/store/home/hero";
import { PromotionsShowcase } from "@/components/store/home/promotions-showcase";
import { SectionHeading } from "@/components/store/home/section-heading";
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

      <Container className="flex flex-col gap-20 py-16 sm:gap-28 sm:py-20">
        {categories.length > 0 && (
          <section aria-labelledby="categorias" className="reveal flex flex-col gap-8">
            <SectionHeading id="categorias" eyebrow="Nuestro menú" title="Categorías" action={{ href: "/menu", label: "Ver todo el menú" }} />
            <CategoryCircles categories={categories} />
          </section>
        )}

        {featured.length > 0 && (
          <section aria-labelledby="destacados" className="flex flex-col gap-8">
            <SectionHeading id="destacados" eyebrow="Recomendados" title="Especialidades" action={{ href: "/menu", label: "Todo el menú" }} />
            <FeaturedProducts products={featured} />
          </section>
        )}

        {hasPromos && (
          <section aria-labelledby="promos" className="reveal flex flex-col gap-8">
            <SectionHeading id="promos" eyebrow="Precios especiales" title="Combos y promos" action={{ href: "/promociones", label: "Ver promociones" }} />
            <PromotionsShowcase banners={promoBanners} promotions={promosWithProducts} />
          </section>
        )}
      </Container>

      <BrandStory settings={settings} editorial={editorial} />

      <Container className="pt-20 sm:pt-28">
        <ContactSection settings={settings} />
      </Container>
    </>
  );
}
