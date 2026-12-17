import Link from "next/link";
import { AtSign, Clock, MapPin, MessageCircle } from "lucide-react";
import { BrandLogo } from "@/components/layout/brand-mark";
import { formatWhatsApp } from "@/config/brand";
import { storeNav } from "@/config/navigation";
import { buildInstagramLink, buildWhatsAppLink } from "@/integrations/whatsapp/link";
import type { SiteSettings } from "@/types/site";

/** Pie de página. Solo muestra datos reales de Panel → Configuración. */
export function StoreFooter({ settings }: { settings: SiteSettings }) {
  const whatsapp = buildWhatsAppLink(settings.whatsapp, `Hola ${settings.businessName}, quisiera hacer una consulta.`);
  const instagram = buildInstagramLink(settings.instagram);
  const location = [settings.addressLine, settings.deliveryArea, settings.city].filter(Boolean).join(", ");

  return (
    <footer className="relative mt-16 bg-bg pb-24 sm:mt-24 md:pb-0">
      <div aria-hidden className="h-px bg-gradient-to-r from-transparent via-gold/60 to-transparent" />
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-12 sm:grid-cols-2 sm:px-6 sm:py-16 lg:grid-cols-[1.3fr_1fr_1.2fr_1fr] lg:gap-12 lg:px-8">
        <div className="flex flex-col items-start gap-4 sm:gap-5">
          <BrandLogo settings={settings} className="h-24 w-24 sm:h-32 sm:w-28" sizes="112px" />
          <p className="max-w-[36ch] text-sm leading-relaxed text-fg-muted">{settings.description}</p>
          <div className="flex gap-2">
            {whatsapp && (
              <a
                href={whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex size-11 items-center justify-center rounded-full bg-primary text-on-primary transition-colors hover:bg-primary-hover"
              >
                <MessageCircle className="size-5" aria-hidden />
                <span className="sr-only">WhatsApp</span>
              </a>
            )}
            {instagram && (
              <a
                href={instagram}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex size-11 items-center justify-center rounded-full text-fg ring-1 ring-inset ring-line-strong transition-colors hover:text-gold hover:ring-gold"
              >
                <AtSign className="size-5" aria-hidden />
                <span className="sr-only">Instagram</span>
              </a>
            )}
          </div>
        </div>

        <nav aria-label="Pie de página" className="flex flex-col gap-4">
          <h2 className="eyebrow eyebrow-start text-[0.65rem]">Navegación</h2>
          <ul className="flex flex-col gap-1 text-sm text-fg-muted">
            {[{ href: "/", label: "Inicio" }, ...storeNav].map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="inline-flex min-h-11 items-center transition-colors hover:text-gold">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex flex-col gap-4 text-sm">
          <h2 className="eyebrow eyebrow-start text-[0.65rem]">Contacto</h2>
          <ul className="flex flex-col gap-3 text-fg-muted">
            {whatsapp && (
              <li>
                <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2.5 hover:text-fg">
                  <MessageCircle className="size-4 shrink-0 text-gold" aria-hidden />
                  <span className="tabular-nums">{formatWhatsApp(settings.whatsapp)}</span>
                </a>
              </li>
            )}
            {instagram && (
              <li>
                <a href={instagram} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2.5 hover:text-fg">
                  <AtSign className="size-4 shrink-0 text-gold" aria-hidden />@{settings.instagram}
                </a>
              </li>
            )}
            {settings.email && (
              <li>
                <a href={`mailto:${settings.email}`} className="break-all hover:text-fg">
                  {settings.email}
                </a>
              </li>
            )}
            {location && (
              <li className="inline-flex items-start gap-2.5">
                <MapPin className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden />
                {location}
              </li>
            )}
          </ul>
        </div>

        <div className="flex flex-col gap-4 text-sm">
          <h2 className="eyebrow eyebrow-start text-[0.65rem]">Horario</h2>
          {settings.openingHours.length > 0 ? (
            <dl className="grid gap-1.5 text-fg-muted">
              {settings.openingHours.map((h) => (
                <div key={h.days} className="flex justify-between gap-4">
                  <dt>{h.days}</dt>
                  <dd className="tabular-nums text-fg">{h.hours}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="inline-flex items-start gap-2.5 text-fg-muted">
              <Clock className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden />
              Consúltalo por WhatsApp.
            </p>
          )}
        </div>
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-5 text-xs text-fg-subtle sm:px-6 lg:px-8">
          <span>
            © {settings.businessName}
            {settings.tagline ? ` · ${settings.tagline}` : ""}
          </span>
          <Link href="/login" className="hover:text-fg-muted">
            Acceso del personal
          </Link>
        </div>
      </div>
    </footer>
  );
}
