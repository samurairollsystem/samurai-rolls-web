import type { Metadata, Viewport } from "next";
import { environmentTitlePrefix, shouldIndex } from "@/config/environment";
import { displayFont, sansFont } from "@/config/fonts";
import { EnvironmentBanner } from "@/components/layout/environment-banner";
import { getSiteSettings } from "@/services/site.service";
import "./globals.css";

/** Título, descripción y favicon salen de la configuración del sitio (editable en el panel). */
export async function generateMetadata(): Promise<Metadata> {
  const s = await getSiteSettings();
  const prefix = environmentTitlePrefix();
  return {
    title: { default: `${prefix}${s.businessName} — ${s.tagline || "Sushi a domicilio"}`, template: `${prefix}%s · ${s.businessName}` },
    // Solo producción se indexa; pruebas y desarrollo quedan fuera de Google.
    robots: shouldIndex() ? undefined : { index: false, follow: false, googleBot: { index: false, follow: false } },
    description: s.description,
    icons: s.favicon ? { icon: [{ url: s.favicon.url }], apple: [{ url: s.favicon.url }] } : undefined,
    openGraph: s.heroImage
      ? { images: [{ url: s.heroImage.url, width: s.heroImage.width, height: s.heroImage.height, alt: s.heroImage.alt }] }
      : undefined,
  };
}

export const viewport: Viewport = {
  themeColor: "#080808",
  width: "device-width",
  initialScale: 1,
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${displayFont.variable} ${sansFont.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <EnvironmentBanner />
        {children}
      </body>
    </html>
  );
}
