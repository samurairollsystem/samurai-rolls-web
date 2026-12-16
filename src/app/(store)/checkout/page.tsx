import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import { CheckoutForm } from "@/components/store/cart/checkout-form";
import { getCatalog } from "@/services/catalog.service";
import { getOrderingConfig } from "@/services/ordering.service";

export const metadata: Metadata = { title: "Finalizar pedido", robots: { index: false } };

export default async function CheckoutPage() {
  const [{ products }, ordering] = await Promise.all([getCatalog(), getOrderingConfig()]);

  return (
    <Container>
      <PageHeader eyebrow="Último paso" title="Finalizar pedido" />
      {ordering.ordersEnabled ? (
        <CheckoutForm products={products} config={ordering} />
      ) : (
        <div className="flex flex-col items-start gap-4 rounded-panel bg-surface p-6 ring-1 ring-line">
          <p className="text-fg-muted">Los pedidos en línea no están activos en este momento.</p>
          <ButtonLink href="/carrito">Volver</ButtonLink>
        </div>
      )}
    </Container>
  );
}
