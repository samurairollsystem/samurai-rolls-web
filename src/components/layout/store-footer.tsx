import Link from "next/link";
import { BrandMark } from "@/components/layout/brand-mark";
import { formatWhatsApp } from "@/config/brand";
import { storeNav } from "@/config/navigation";
import { buildInstagramLink, buildWhatsAppLink } from "@/integrations/whatsapp/link";
import type { SiteSettings } from "@/types/site";

export function StoreFooter({ settings }: { settings: SiteSettings }) {
  const whatsapp = buildWhatsAppLink(settings.whatsapp, `Hola ${settings.businessName}, quisiera hacer una consulta.`);
  const instagram = buildInstagramLink(settings.instagram);
  const location = [settings.addressLine, settings.deliveryArea, settings.city].filter(Boolean).join(", ");

  return (
    <footer className="mt-24 border-t-2 border-primary bg-surface pb-24 md:pb-0">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-5 py-14 sm:px-8 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="flex flex-col gap-4">
          <BrandMark settings={settings} size="lg" />
          {settings.tagline && <p className="text-sm font-bold text-gold">{settings.tagline}</p>}
          <p className="max-w-[38ch] text-sm leading-relaxed text-fg-muted">{settings.description}</p>
        </div>

        <nav aria-label="Pie de página" className="flex flex-col gap-3">
          <h2 className="display text-2xl text-fg">Navegación</h2>
          <ul className="flex flex-col gap-2 text-sm text-fg-muted">
            {storeNav.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="hover:text-fg">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex flex-col gap-3 text-sm">
          <h2 className="display text-2xl text-fg">Contacto</h2>
          <ul className="flex flex-col gap-2 text-fg-muted">
            {whatsapp && (
              <li>
                <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="hover:text-fg">
                  WhatsApp {formatWhatsApp(settings.whatsapp)}
                </a>
              </li>
            )}
            {instagram && (
              <li>
                <a href={instagram} target="_blank" rel="noopener noreferrer" className="hover:text-fg">
                  Instagram @{settings.instagram}
                </a>
              </li>
            )}
            {settings.email && (
              <li>
                <a href={`mailto:${settings.email}`} className="hover:text-fg">
                  {settings.email}
                </a>
              </li>
            )}
            {location && <li>{location}</li>}
          </ul>
        </div>

        <div className="flex flex-col gap-3 text-sm">
          <h2 className="display text-2xl text-fg">Horario</h2>
          {settings.openingHours.length > 0 ? (
            <dl className="grid gap-1 text-fg-muted">
              {settings.openingHours.map((h) => (
                <div key={h.days} className="flex justify-between gap-4">
                  <dt>{h.days}</dt>
                  <dd className="tabular-nums">{h.hours}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-fg-muted">Consúltalo por WhatsApp.</p>
          )}
        </div>
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-5 text-xs text-fg-subtle sm:px-8">
          <span>
            © {settings.businessName}
          </span>
          <Link href="/login" className="hover:text-fg-muted">
            Acceso del personal
          </Link>
        </div>
      </div>
    </footer>
  );
}
