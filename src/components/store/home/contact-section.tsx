import { MapPin, Clock, MessageCircle, AtSign } from "lucide-react";
import { ExternalButtonLink } from "@/components/ui/button";
import { formatWhatsApp } from "@/config/brand";
import { buildInstagramLink, buildWhatsAppLink } from "@/integrations/whatsapp/link";
import type { SiteSettings } from "@/types/site";

export function ContactSection({ settings }: { settings: SiteSettings }) {
  const whatsapp = buildWhatsAppLink(settings.whatsapp, `Hola ${settings.businessName}, quisiera hacer un pedido.`);
  const instagram = buildInstagramLink(settings.instagram);
  const place = [settings.addressLine, settings.city].filter(Boolean).join(", ");

  return (
    <section id="contacto" aria-labelledby="contacto-titulo" className="scroll-mt-20">
      <div className="reveal relative isolate grid gap-10 overflow-hidden rounded-panel bg-surface p-6 ring-1 ring-line sm:p-10 md:grid-cols-[1fr_1.2fr]">
        <div aria-hidden className="pointer-events-none absolute -left-24 -top-24 -z-10 size-72 rounded-full bg-primary/20 blur-3xl" />
        <div aria-hidden className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-gold via-primary to-transparent" />
        <div className="flex flex-col items-start gap-5">
          <p className="eyebrow eyebrow-start">Delivery o retiro</p>
          <h2 id="contacto-titulo" className="display text-6xl sm:text-7xl">
            Pide ya
          </h2>
          <p className="max-w-[40ch] text-fg-muted">
            Escríbenos para pedir, consultar el menú del día o coordinar tu entrega.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            {whatsapp && (
              <ExternalButtonLink href={whatsapp} size="lg" className="shadow-[var(--shadow-glow-red)]">
                <MessageCircle className="size-5" aria-hidden /> WhatsApp
              </ExternalButtonLink>
            )}
            {instagram && (
              <ExternalButtonLink href={instagram} size="lg" variant="secondary" className="hover:text-gold hover:ring-gold">
                <AtSign className="size-5" aria-hidden /> {settings.instagram}
              </ExternalButtonLink>
            )}
          </div>
        </div>

        <dl className="grid content-start gap-6 sm:grid-cols-2 md:border-l md:border-line md:pl-10">
          {settings.deliveryArea && (
            <div className="flex flex-col gap-1">
              <dt className="flex items-center gap-2 text-sm font-bold text-gold">
                <MapPin className="size-4" aria-hidden /> Delivery
              </dt>
              <dd className="text-fg">{settings.deliveryArea}{settings.city ? `, ${settings.city}` : ""}</dd>
            </div>
          )}
          {place && settings.addressLine && (
            <div className="flex flex-col gap-1">
              <dt className="flex items-center gap-2 text-sm font-bold text-gold">
                <MapPin className="size-4" aria-hidden /> Dirección
              </dt>
              <dd className="text-fg">{place}</dd>
            </div>
          )}
          {settings.whatsapp && (
            <div className="flex flex-col gap-1">
              <dt className="flex items-center gap-2 text-sm font-bold text-gold">
                <MessageCircle className="size-4" aria-hidden /> Teléfono
              </dt>
              <dd className="tabular-nums text-fg">{formatWhatsApp(settings.whatsapp)}</dd>
            </div>
          )}
          <div className="flex flex-col gap-1 sm:col-span-2">
            <dt className="flex items-center gap-2 text-sm font-bold text-gold">
              <Clock className="size-4" aria-hidden /> Horario
            </dt>
            {settings.openingHours.length > 0 ? (
              <dd className="grid gap-1 text-fg">
                {settings.openingHours.map((h) => (
                  <span key={h.days} className="flex justify-between gap-4 border-b border-line pb-1">
                    <span>{h.days}</span>
                    <span className="tabular-nums">{h.hours}</span>
                  </span>
                ))}
              </dd>
            ) : (
              <dd className="text-fg-muted">Consúltalo por WhatsApp.</dd>
            )}
          </div>
        </dl>
      </div>
    </section>
  );
}
