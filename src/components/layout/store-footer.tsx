import Link from "next/link";
import { Container } from "@/components/ui/container";
import { Wordmark } from "@/components/layout/wordmark";
import { brand } from "@/config/brand";
import { buildWhatsAppLink } from "@/integrations/whatsapp/link";

export function StoreFooter() {
  return (
    <footer className="mt-20 bg-ink pb-24 text-paper md:pb-0">
      <Container className="grid gap-10 py-12 md:grid-cols-3">
        <div className="flex flex-col gap-3">
          <Wordmark inverted />
          <p className="max-w-[36ch] text-sm leading-relaxed text-paper/70">{brand.description}</p>
        </div>
        <div className="flex flex-col gap-2 text-sm">
          <h2 className="font-display text-lg">Horario</h2>
          <dl className="grid gap-1 text-paper/80">
            {brand.openingHours.map((h) => (
              <div key={h.days} className="flex justify-between gap-4">
                <dt>{h.days}</dt>
                <dd className="tabular-nums">{h.hours}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="flex flex-col gap-2 text-sm">
          <h2 className="font-display text-lg">Contacto</h2>
          <p className="text-paper/80">
            {brand.address.line1}, {brand.address.city}
          </p>
          <a
            href={buildWhatsAppLink(`Hola ${brand.name}, quisiera hacer una consulta.`)}
            target="_blank"
            rel="noopener noreferrer"
            className="text-paper underline decoration-accent underline-offset-4 hover:decoration-2"
          >
            WhatsApp {brand.contact.whatsappDisplay}
          </a>
          <Link href="/admin" className="mt-4 text-xs text-paper/50 hover:text-paper/80">
            Acceso del personal
          </Link>
        </div>
      </Container>
    </footer>
  );
}
