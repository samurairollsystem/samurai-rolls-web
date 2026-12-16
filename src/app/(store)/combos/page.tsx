import type { Metadata } from "next";
import { Soup } from "lucide-react";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { ProductCard } from "@/components/store/product-card";
import { listProducts } from "@/services/catalog.service";

export const metadata: Metadata = { title: "Combos" };

export default async function CombosPage() {
  const combos = await listProducts({ kind: "combo" });
  return (
    <Container>
      <PageHeader eyebrow="Para compartir" title="Combos" description="Surtidos pensados para compartir, con mejor precio que pedir cada plato por separado." />
      {combos.length === 0 ? (
        <EmptyState
          title="Combos en camino"
          text="Todavía no hay combos publicados. Arma tu pedido con los platos del menú."
          icon={<Soup className="size-7 text-gold" aria-hidden />}
        />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {combos.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </Container>
  );
}
