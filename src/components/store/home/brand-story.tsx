import Image from "next/image";
import type { Banner, MediaRef } from "@/types/catalog";
import type { SiteSettings } from "@/types/site";

/**
 * Sección de identidad. Solo usa lo que el restaurante configuró:
 * logotipo, frase, descripción y fotografías. No inventa historia,
 * premios ni afirmaciones comerciales.
 */
export function BrandStory({ settings, editorial }: { settings: SiteSettings; editorial: Banner[] }) {
  const photos = [settings.brandImage, ...editorial.map((b) => b.image)].filter((x): x is MediaRef => !!x).slice(0, 3);

  return (
    <section aria-labelledby="marca" className="relative overflow-hidden bg-surface">
      <div aria-hidden className="absolute inset-y-0 left-0 w-1.5 bg-primary" />
      <div className={`mx-auto grid w-full max-w-6xl items-center gap-10 px-5 py-16 sm:px-8 md:py-24 ${photos.length > 0 ? "md:grid-cols-2" : ""}`}>
        <div className="flex flex-col items-start gap-6">
          {settings.logo && (
            <div className="relative size-36 sm:size-44">
              <Image src={settings.logo.url} alt={settings.logo.alt || settings.businessName} fill sizes="176px" className="object-contain" />
            </div>
          )}
          <h2 id="marca" className="display text-6xl sm:text-7xl">
            {settings.businessName}
          </h2>
          {settings.tagline && <p className="display text-3xl text-gold">{settings.tagline}</p>}
          <p className="max-w-[48ch] text-base leading-relaxed text-fg-muted">{settings.description}</p>
        </div>

        {photos.length > 0 && (
          <div className="grid grid-cols-2 gap-3">
            {photos.map((img, i) => (
              <div
                key={img.id}
                className={`relative overflow-hidden rounded-card bg-bg ${i === 0 ? "col-span-2 aspect-[16/10]" : "aspect-square"}`}
              >
                <Image src={img.url} alt={img.alt || settings.businessName} fill sizes="(min-width: 768px) 40vw, 90vw" className="object-cover" />
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
