import Image from "next/image";
import { ArrowRight, MapPin, MessageCircle } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { brandAssets } from "@/config/brand";
import { buildWhatsAppLink } from "@/integrations/whatsapp/link";
import type { SiteSettings } from "@/types/site";

/**
 * Portada. Título, subtítulo y foto salen de Panel → Configuración.
 * La foto va en su propio marco y NUNCA queda debajo del texto:
 * dos columnas en escritorio, foto arriba y texto abajo en móvil.
 * El disco rojo detrás de la foto es el círculo del emblema de la marca.
 */
export function Hero({ settings }: { settings: SiteSettings }) {
  const title = settings.heroTitle || settings.businessName;
  const subtitle = settings.heroSubtitle || settings.description;
  const whatsapp = buildWhatsAppLink(settings.whatsapp, `Hola ${settings.businessName}, quisiera hacer un pedido.`);
  const area = [settings.deliveryArea, settings.city].filter(Boolean).join(", ");

  return (
    <section className="relative isolate overflow-hidden border-b border-line">
      {/* Atmósfera: resplandor rojo y dorado muy tenue, como la luz del local */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -left-40 bottom-[-30%] size-[36rem] rounded-full bg-primary/15 blur-3xl" />
        <div className="absolute right-[-10%] top-[-20%] size-[28rem] rounded-full bg-gold/10 blur-3xl" />
        <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-gold/50 to-transparent" />
      </div>

      <div className="mx-auto grid w-full max-w-6xl items-center gap-8 px-5 pb-14 pt-6 sm:px-8 md:grid-cols-[1.05fr_1fr] md:gap-14 md:py-24">
        <div className="order-2 flex flex-col items-start gap-6 md:order-1">
          <p className="eyebrow animate-fade-up">{settings.tagline || "Cocina japonesa"}</p>
          <h1 className="display animate-fade-up text-[clamp(3.4rem,14vw,7.75rem)] text-fg [animation-delay:80ms]">{title}</h1>
          <p className="max-w-[44ch] animate-fade-up text-base leading-relaxed text-fg-muted [animation-delay:160ms] sm:text-lg">
            {subtitle}
          </p>
          <div className="flex w-full animate-fade-up flex-col gap-3 [animation-delay:240ms] sm:w-auto sm:flex-row">
            <ButtonLink href="/menu" size="lg" className="group uppercase tracking-wide shadow-[var(--shadow-glow-red)]">
              Explorar menú
              <ArrowRight className="size-5 transition-transform group-hover:translate-x-1" aria-hidden />
            </ButtonLink>
            <ButtonLink href="/promociones" size="lg" variant="secondary" className="uppercase tracking-wide hover:ring-gold hover:text-gold">
              Ver promociones
            </ButtonLink>
          </div>
          {(area || whatsapp) && (
            <ul className="flex animate-fade-up flex-wrap gap-x-6 gap-y-2 pt-2 text-sm text-fg-muted [animation-delay:320ms]">
              {area && (
                <li className="inline-flex items-center gap-2">
                  <MapPin className="size-4 text-gold" aria-hidden /> Delivery en {area}
                </li>
              )}
              {whatsapp && (
                <li>
                  <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 hover:text-fg">
                    <MessageCircle className="size-4 text-gold" aria-hidden /> Pedidos por WhatsApp
                  </a>
                </li>
              )}
            </ul>
          )}
        </div>

        <div className="order-1 md:order-2">
          <div className="relative mx-auto w-full max-w-[30rem] animate-fade-up">
            <div aria-hidden className="pointer-events-none absolute -right-[12%] -top-[9%] aspect-square w-[68%] rounded-full bg-primary shadow-[0_0_80px_-10px_rgb(189_6_11/0.6)]" />
            <div aria-hidden className="absolute inset-0 translate-x-3 translate-y-3 rounded-panel ring-1 ring-gold/60" />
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
                // Sin foto de portada: el logotipo oficial ocupa el marco
                <div className="flex h-full w-full items-center justify-center bg-surface p-[14%]">
                  <Image
                    src={brandAssets.logo.src}
                    alt={settings.businessName}
                    width={brandAssets.logo.width}
                    height={brandAssets.logo.height}
                    priority
                    className="h-full w-auto object-contain"
                  />
                </div>
              )}
              <div aria-hidden className="pointer-events-none absolute inset-0 rounded-panel ring-1 ring-inset ring-white/5" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
