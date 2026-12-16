import Image from "next/image";
import { brandAssets } from "@/config/brand";
import type { Banner, MediaRef } from "@/types/catalog";
import type { SiteSettings } from "@/types/site";

/**
 * Sección editorial (la única sobre papel claro). Sobre fondo claro la
 * marca pide su versión NEGRA del logotipo, así que aquí no se usa el
 * logotipo a color del panel. Solo muestra lo que el restaurante
 * configuró: nombre, frase, descripción y fotografías. No inventa
 * historia, premios ni afirmaciones comerciales.
 */
export function BrandStory({ settings, editorial }: { settings: SiteSettings; editorial: Banner[] }) {
  const photos = [settings.brandImage, ...editorial.map((b) => b.image)].filter((x): x is MediaRef => !!x).slice(0, 3);

  return (
    <section aria-labelledby="marca" className="relative isolate overflow-hidden bg-cream text-ink">
      <div aria-hidden className="absolute inset-x-0 top-0 h-1.5 bg-primary" />
      <div aria-hidden className="pointer-events-none absolute -right-40 top-1/2 -z-10 size-[26rem] -translate-y-1/2 rounded-full bg-primary/[0.045]" />
      <div
        className={`mx-auto grid w-full max-w-6xl items-center gap-12 px-5 py-20 sm:px-8 md:py-28 ${photos.length > 0 ? "md:grid-cols-[1fr_1.1fr]" : ""}`}
      >
        <div className={`reveal flex flex-col gap-7 ${photos.length > 0 ? "items-start" : "items-center text-center"}`}>
          <Image
            src={brandAssets.logoDark.src}
            alt={settings.businessName}
            width={brandAssets.logoDark.width}
            height={brandAssets.logoDark.height}
            sizes="200px"
            className="h-40 w-auto sm:h-48"
          />
          <h2 id="marca" className="sr-only">
            {settings.businessName}
          </h2>
          {settings.tagline && (
            <p className="eyebrow text-ink [&::after]:bg-primary [&::before]:bg-primary">{settings.tagline}</p>
          )}
          <p className="max-w-[46ch] text-lg leading-relaxed text-ink-muted">{settings.description}</p>
        </div>

        {photos.length > 0 && (
          <div className="reveal grid grid-cols-2 gap-3">
            {photos.map((img, i) => (
              <div
                key={img.id}
                className={`relative overflow-hidden rounded-card bg-cream-2 shadow-[0_24px_50px_-30px_rgb(8_8_8/0.6)] ${i === 0 ? "col-span-2 aspect-[16/10]" : "aspect-square"}`}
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
