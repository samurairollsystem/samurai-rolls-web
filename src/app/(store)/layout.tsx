import { BottomNav } from "@/components/layout/bottom-nav";
import { StoreFooter } from "@/components/layout/store-footer";
import { StoreHeader } from "@/components/layout/store-header";
import { listCategories } from "@/services/catalog.service";
import { getSiteSettings } from "@/services/site.service";

/** Layout de la tienda pública. El grupo (store) no afecta las URLs. */
export default async function StoreLayout({ children }: LayoutProps<"/">) {
  const [settings, categories] = await Promise.all([getSiteSettings(), listCategories()]);
  return (
    <>
      <a href="#contenido" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-control focus:bg-gold focus:px-4 focus:py-2 focus:text-on-gold">
        Ir al contenido
      </a>
      <StoreHeader
        settings={{ businessName: settings.businessName, logo: settings.logo, whatsapp: settings.whatsapp }}
        categories={categories.map(({ id, slug, name }) => ({ id, slug, name }))}
      />
      <main id="contenido" className="flex-1">
        {children}
      </main>
      <StoreFooter settings={settings} />
      <BottomNav />
    </>
  );
}
