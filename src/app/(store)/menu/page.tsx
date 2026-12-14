import type { Metadata } from "next";
import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import { CategoryRail } from "@/components/store/category-rail";
import { ProductCard } from "@/components/store/product-card";
import { listCategories, listProducts } from "@/services/catalog.service";

export const metadata: Metadata = { title: "Menú" };

export default async function MenuPage() {
  const [categories, products] = await Promise.all([listCategories(), listProducts()]);

  return (
    <Container>
      <PageHeader title="Menú" description="Todo se prepara al momento. Los precios en bolívares usan la tasa de referencia del día.">
        <CategoryRail categories={categories} />
      </PageHeader>
      <div className="flex flex-col gap-14">
        {categories.map((cat) => {
          const items = products.filter((p) => p.categoryId === cat.id);
          if (items.length === 0) return null;
          return (
            <section key={cat.id} aria-labelledby={`cat-${cat.slug}`} className="flex flex-col gap-5">
              <div className="flex flex-col gap-1">
                <h2 id={`cat-${cat.slug}`} className="font-display text-2xl font-medium text-ink">
                  {cat.name}
                </h2>
                <p className="text-sm text-ink-muted">{cat.description}</p>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
                {items.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </Container>
  );
}
