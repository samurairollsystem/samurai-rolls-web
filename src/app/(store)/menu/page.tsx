import type { Metadata } from "next";
import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import { CategoryRail } from "@/components/store/category-rail";
import { MenuBrowser } from "@/components/store/menu-browser";
import { getCatalog } from "@/services/catalog.service";

export const metadata: Metadata = { title: "Menú" };

export default async function MenuPage() {
  const { categories, products } = await getCatalog();

  return (
    <Container>
      <PageHeader
        eyebrow="Cocina japonesa"
        title="Menú"
        description="Todo se prepara al momento. Los precios en bolívares usan la tasa de referencia del día."
      />
      <CategoryRail categories={categories} />
      {products.length > 0 ? (
        <div className="pt-8">
          <MenuBrowser categories={categories} products={products} />
        </div>
      ) : (
        <p className="pt-8 text-fg-muted">El menú se está actualizando. Escríbenos por WhatsApp para pedir.</p>
      )}
    </Container>
  );
}
