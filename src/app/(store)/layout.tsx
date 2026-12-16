import { BottomNav } from "@/components/layout/bottom-nav";
import { StoreFooter } from "@/components/layout/store-footer";
import { StoreHeader } from "@/components/layout/store-header";
import { WhatsAppFab } from "@/components/layout/whatsapp-fab";
import { CartUIProvider } from "@/components/store/cart/cart-ui";
import { buildWhatsAppLink } from "@/integrations/whatsapp/link";
import { getCatalog } from "@/services/catalog.service";
import { getOrderingConfig } from "@/services/ordering.service";
import { getSiteSettings } from "@/services/site.service";

/**
 * Layout de la tienda pública. El grupo (store) no afecta las URLs.
 * CartUIProvider monta el carrito lateral y el aviso de «agregado»;
 * recibe el mismo catálogo y configuración que usa /carrito.
 */
export default async function StoreLayout({ children }: LayoutProps<"/">) {
  const [settings, { categories, products }, ordering] = await Promise.all([getSiteSettings(), getCatalog(), getOrderingConfig()]);
  const whatsapp = buildWhatsAppLink(settings.whatsapp, `Hola ${settings.businessName}, quisiera hacer un pedido.`);

  return (
    <CartUIProvider
      products={products}
      ordersEnabled={ordering.ordersEnabled}
      currencies={ordering.currencies}
      defaultCurrency={ordering.defaultCurrency}
      whatsappPhone={settings.whatsapp}
      businessName={settings.businessName}
    >
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-control focus:bg-gold focus:px-4 focus:py-2 focus:text-on-gold"
      >
        Ir al contenido
      </a>
      <StoreHeader
        settings={{ businessName: settings.businessName, tagline: settings.tagline, whatsapp: settings.whatsapp, logo: settings.logo }}
        categories={categories.map(({ id, slug, name }) => ({ id, slug, name }))}
      />
      <main id="contenido" className="flex-1">
        {children}
      </main>
      <StoreFooter settings={settings} />
      <BottomNav />
      {whatsapp && <WhatsAppFab href={whatsapp} />}
    </CartUIProvider>
  );
}
