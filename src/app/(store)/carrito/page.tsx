import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import { CartView, CartWhatsAppButton } from "@/components/store/cart/cart-view";
import { getCatalog } from "@/services/catalog.service";
import { getOrderingConfig } from "@/services/ordering.service";
import { getSiteSettings } from "@/services/site.service";

export const metadata: Metadata = { title: "Carrito", robots: { index: false } };

export default async function CartPage() {
  const [{ products }, ordering, settings] = await Promise.all([getCatalog(), getOrderingConfig(), getSiteSettings()]);

  if (!ordering.ordersEnabled) {
    return (
      <Container>
        <PageHeader eyebrow="Tu pedido" title="Tu carrito" />
        <div className="flex flex-col items-start gap-4 rounded-panel bg-surface p-6 ring-1 ring-line">
          <p className="max-w-[56ch] text-fg-muted">
            Los pedidos en línea no están activos en este momento. Puedes pedir por WhatsApp: el mensaje incluye los platos, cantidades y notas de tu carrito.
          </p>
          <div className="flex flex-wrap gap-3">
            <CartWhatsAppButton
              products={products}
              currencies={ordering.currencies}
              defaultCurrency={ordering.defaultCurrency}
              whatsappPhone={settings.whatsapp}
              businessName={settings.businessName}
            />
            <ButtonLink href="/menu" variant="secondary">
              Ver el menú
            </ButtonLink>
          </div>
        </div>
      </Container>
    );
  }

  return (
    <Container>
      <PageHeader eyebrow="Tu pedido" title="Tu carrito" />
      <CartView products={products} currencies={ordering.currencies} defaultCurrency={ordering.defaultCurrency} />
    </Container>
  );
}
