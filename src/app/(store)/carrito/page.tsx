import type { Metadata } from "next";
import { ButtonLink, ExternalButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import { CartView } from "@/components/store/cart/cart-view";
import { buildWhatsAppLink } from "@/integrations/whatsapp/link";
import { getCatalog } from "@/services/catalog.service";
import { getOrderingConfig } from "@/services/ordering.service";
import { getSiteSettings } from "@/services/site.service";

export const metadata: Metadata = { title: "Carrito", robots: { index: false } };

export default async function CartPage() {
  const [{ products }, ordering, settings] = await Promise.all([getCatalog(), getOrderingConfig(), getSiteSettings()]);

  if (!ordering.ordersEnabled) {
    const whatsapp = buildWhatsAppLink(settings.whatsapp, `Hola ${settings.businessName}, quisiera hacer un pedido.`);
    return (
      <Container>
        <PageHeader eyebrow="Tu pedido" title="Tu carrito" />
        <div className="flex flex-col items-start gap-4 rounded-panel bg-surface p-6 ring-1 ring-line">
          <p className="max-w-[56ch] text-fg-muted">Los pedidos en línea no están activos en este momento. Puedes pedir por WhatsApp.</p>
          <div className="flex flex-wrap gap-3">
            {whatsapp && <ExternalButtonLink href={whatsapp}>Pedir por WhatsApp</ExternalButtonLink>}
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
