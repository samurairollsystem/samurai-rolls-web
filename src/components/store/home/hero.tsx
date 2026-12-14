import Image from "next/image";
import { ButtonLink } from "@/components/ui/button";
import { RollIllustration } from "@/components/store/roll-illustration";
import type { SiteSettings } from "@/types/site";

/**
 * Portada. La fotografía (Panel → Configuración → Portada) va en su
 * propio marco y NUNCA queda debajo del texto: composición en dos
 * columnas en escritorio y foto arriba / texto abajo en móvil.
 */
export function Hero({ settings }: { settings: SiteSettings }) {
  const title = settings.heroTitle || settings.businessName;
  const subtitle = settings.heroSubtitle || settings.description;

  return (
    <section className="relative overflow-hidden border-b border-line">
      <div className="relative mx-auto grid w-full max-w-6xl items-center gap-8 px-5 pb-12 pt-6 sm:px-8 md:grid-cols-[1.05fr_1fr] md:gap-12 md:py-20">
        <div className="order-2 flex flex-col gap-6 md:order-1">
          {settings.tagline && <p className="text-sm font-bold text-gold sm:text-base">{settings.tagline}</p>}
          <h1 className="display text-[clamp(3.6rem,15vw,8.5rem)] text-fg">{title}</h1>
          <p className="max-w-[44ch] text-base leading-relaxed text-fg-muted sm:text-lg">{subtitle}</p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <ButtonLink href="/menu" size="lg" className="uppercase tracking-wide">
              Explorar menú
            </ButtonLink>
            <ButtonLink href="/promociones" size="lg" variant="secondary" className="uppercase tracking-wide">
              Ver promociones
            </ButtonLink>
          </div>
        </div>

        <div className="order-1 md:order-2">
          <div className="relative mx-auto w-full max-w-[30rem]">
            {/* Disco rojo: eco del círculo de la marca, asomando detrás de la foto */}
            <div aria-hidden className="pointer-events-none absolute -right-[14%] -top-[10%] aspect-square w-[70%] rounded-full bg-primary" />
            <div aria-hidden className="absolute inset-0 translate-x-3 translate-y-3 rounded-panel ring-1 ring-gold/70" />
            <div className="relative aspect-[4/5] overflow-hidden rounded-panel bg-surface max-md:aspect-[4/3]">
              {settings.heroImage ? (
                <Image
                  src={settings.heroImage.url}
                  alt={settings.heroImage.alt || `Plato de ${settings.businessName}`}
                  fill
                  priority
                  sizes="(min-width: 768px) 480px, 100vw"
                  className="object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-surface p-[18%]">
                  <RollIllustration seed="hero" title="Ilustración de un roll de sushi" />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
