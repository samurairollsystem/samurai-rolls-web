import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import { CategoryRail } from "@/components/store/category-rail";
import { ProductCard } from "@/components/store/product-card";
import { getCategoryBySlug, listCategories, listProducts } from "@/services/catalog.service";

/** Prerender de categorías conocidas (requisito de Cache Components para usar params sin Suspense). */
export async function generateStaticParams() {
  const categories = await listCategories();
  return categories.map((c) => ({ category: c.slug }));
}

export async function generateMetadata({ params }: PageProps<"/menu/[category]">): Promise<Metadata> {
  const { category } = await params;
  const cat = await getCategoryBySlug(category);
  return { title: cat?.name ?? "Categoría" };
}

export default async function CategoryPage({ params }: PageProps<"/menu/[category]">) {
  const { category } = await params;
  const [cat, categories] = await Promise.all([getCategoryBySlug(category), listCategories()]);
  if (!cat) notFound();
  const products = await listProducts({ categoryId: cat.id });

  return (
    <Container>
      <PageHeader title={cat.name} description={cat.description}>
        <CategoryRail categories={categories} activeSlug={cat.slug} />
      </PageHeader>
      {products.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {products.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      ) : (
        <p className="text-ink-soft">Esta categoría todavía no tiene platos. Revisa las demás secciones del menú.</p>
      )}
    </Container>
  );
}
