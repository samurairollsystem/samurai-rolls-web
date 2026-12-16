import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import { CategoryRail } from "@/components/store/category-rail";
import { MenuBrowser } from "@/components/store/menu-browser";
import { getCategoryBySlug, listCategories, listProducts } from "@/services/catalog.service";

/** Prerender de categorías conocidas (Cache Components exige params conocidos o Suspense). */
export async function generateStaticParams() {
  const categories = await listCategories();
  return categories.length ? categories.map((c) => ({ category: c.slug })) : [{ category: "rolls" }];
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
      <PageHeader eyebrow="Menú" title={cat.name} description={cat.description} />
      <CategoryRail categories={categories} activeSlug={cat.slug} />
      {products.length > 0 ? (
        <div className="pt-8">
          <MenuBrowser categories={[cat]} products={products} />
        </div>
      ) : (
        <p className="pt-8 text-fg-muted">Esta categoría todavía no tiene platos. Revisa las demás secciones del menú.</p>
      )}
    </Container>
  );
}
