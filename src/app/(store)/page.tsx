import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { ProductCard } from "@/components/store/product-card";
import { RollIllustration } from "@/components/store/roll-illustration";
import { brand } from "@/config/brand";
import { buildWhatsAppLink } from "@/integrations/whatsapp/link";
import { listActivePromotions, listFeaturedProducts } from "@/services/catalog.service";
import Link from "next/link";

/** Cómo funciona un pedido: es una secuencia real, por eso va numerada. */
const orderSteps = [
  { title: "Arma tu pedido", text: "Elige platos y combos, y si lo quieres a domicilio o para buscar." },
  { title: "Paga a tu manera", text: "Pago Móvil, transferencia o Binance. Te mostramos los datos al finalizar." },
  { title: "Envía el comprobante", text: "Por WhatsApp, con el resumen del pedido ya escrito." },
  { title: "Confirmamos y preparamos", text: "Al verificar el pago tu pedido pasa a cocina. Antes no se prepara nada." },
];

export default async function HomePage() {
  const [featured, promotions] = await Promise.all([listFeaturedProducts(), listActivePromotions()]);

  return (
    <>
      <section className="overflow-hidden border-b border-line">
        <Container className="grid items-center gap-10 py-12 md:grid-cols-[1.15fr_1fr] md:py-20">
          <div className="flex flex-col gap-6">
            <h1 className="font-display text-5xl font-medium leading-[1.02] tracking-tight text-ink sm:text-6xl lg:text-7xl">
              Rolls enrollados cuando los pides.
            </h1>
            <p className="max-w-[46ch] text-lg leading-relaxed text-ink-soft">{brand.description}</p>
            <div className="flex flex-wrap gap-3">
              <ButtonLink href="/menu" size="lg">
                Ver el menú
              </ButtonLink>
              <ButtonLink
                href={buildWhatsAppLink(`Hola ${brand.name}, quisiera hacer un pedido.`)}
                target="_blank"
                rel="noopener noreferrer"
                variant="secondary"
                size="lg"
              >
                Pedir por WhatsApp
              </ButtonLink>
            </div>
          </div>
          <div className="relative mx-auto aspect-square w-full max-w-[18rem] sm:max-w-md">
            <div className="absolute inset-[6%] rounded-full bg-brand" />
            <div className="absolute inset-[16%] drop-shadow-xl">
              <RollIllustration seed="hero-acevichado" title="Corte de un roll de sushi" />
            </div>
            <div className="absolute bottom-[2%] right-[4%] size-[30%] -rotate-12">
              <RollIllustration seed="hero-philadelphia" />
            </div>
          </div>
        </Container>
      </section>

      <Container className="flex flex-col gap-16 pt-14">
        <section aria-labelledby="destacados" className="flex flex-col gap-6">
          <div className="flex items-end justify-between gap-4">
            <h2 id="destacados" className="font-display text-3xl font-medium text-ink">
              Los que más salen
            </h2>
            <Link href="/menu" className="whitespace-nowrap text-sm font-semibold text-brand hover:underline">
              Todo el menú
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {featured.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>

        {promotions.length > 0 && (
          <section aria-labelledby="promos" className="grid gap-4 rounded-panel bg-accent-soft p-6 sm:p-10 md:grid-cols-[1fr_2fr]">
            <h2 id="promos" className="font-display text-3xl font-medium text-on-accent">
              Esta semana
            </h2>
            <ul className="grid gap-4 sm:grid-cols-2">
              {promotions.map((promo) => (
                <li key={promo.id}>
                  <Link href="/promociones" className="flex h-full flex-col gap-1 rounded-card bg-surface p-5 hover:shadow-lift">
                    <span className="font-display text-xl text-ink">{promo.title}</span>
                    <span className="text-sm leading-relaxed text-ink-soft">{promo.description}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="como-pedir" className="flex flex-col gap-8">
          <h2 id="como-pedir" className="font-display text-3xl font-medium text-ink">
            Cómo pedir
          </h2>
          <ol className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {orderSteps.map((step, i) => (
              <li key={step.title} className="flex flex-col gap-2 border-t-2 border-ink pt-4">
                <span className="font-display text-4xl text-brand tabular-nums">{i + 1}</span>
                <h3 className="text-base font-bold text-ink">{step.title}</h3>
                <p className="text-sm leading-relaxed text-ink-soft">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>
      </Container>
    </>
  );
}
