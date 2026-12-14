import Image from "next/image";
import Link from "next/link";
import { ManagedImage } from "@/components/store/product-image";
import { formatMoney, primaryCurrency } from "@/lib/money";
import type { Banner, Product, Promotion } from "@/types/catalog";

type PromoWithProducts = { promo: Promotion; products: Product[] };

/**
 * Bloque comercial de promociones: banners administrables (Panel → Banners)
 * y promociones vigentes con su plato y precio destacado.
 * Más limpio que una publicación de Instagram: una foto, un titular, un precio.
 */
export function PromotionsShowcase({ banners, promotions }: { banners: Banner[]; promotions: PromoWithProducts[] }) {
  return (
    <div className="flex flex-col gap-5">
      {banners.map((b) => {
        const inner = (
          <>
            <div className="relative aspect-[16/9] md:aspect-auto md:min-h-80">
              <Image src={b.image.url} alt={b.image.alt || b.title} fill sizes="(min-width: 768px) 60vw, 100vw" className="object-cover" />
            </div>
            {(b.title || b.subtitle || b.ctaLabel) && (
              <div className="flex flex-col justify-center gap-3 p-6 sm:p-8">
                {b.title && <h3 className="display text-5xl text-fg">{b.title}</h3>}
                {b.subtitle && <p className="text-sm leading-relaxed text-fg-muted">{b.subtitle}</p>}
                {b.ctaLabel && b.ctaHref && <span className="text-sm font-bold text-gold">{b.ctaLabel}</span>}
              </div>
            )}
          </>
        );
        const cls = "grid overflow-hidden rounded-panel bg-surface ring-1 ring-line md:grid-cols-[1.5fr_1fr]";
        return b.ctaHref ? (
          b.ctaHref.startsWith("/") ? (
            <Link key={b.id} href={b.ctaHref} className={`${cls} hover:ring-gold/60`}>
              {inner}
            </Link>
          ) : (
            <a key={b.id} href={b.ctaHref} target="_blank" rel="noopener noreferrer" className={`${cls} hover:ring-gold/60`}>
              {inner}
            </a>
          )
        ) : (
          <div key={b.id} className={cls}>
            {inner}
          </div>
        );
      })}

      {promotions.length > 0 && (
        <ul className="grid gap-5 md:grid-cols-2">
          {promotions.map(({ promo, products }) => {
            const lead = products[0];
            const image = promo.image ?? lead?.images[0];
            return (
              <li key={promo.id}>
                <Link
                  href={lead ? `/producto/${lead.slug}` : "/promociones"}
                  className="group grid h-full grid-cols-[1fr_1.1fr] overflow-hidden rounded-panel bg-primary text-on-primary"
                >
                  <div className="flex flex-col justify-between gap-4 p-5 sm:p-7">
                    <div className="flex flex-col gap-2">
                      <h3 className="display text-4xl sm:text-5xl">{promo.title}</h3>
                      {promo.description && <p className="text-sm leading-relaxed text-on-primary/80">{promo.description}</p>}
                    </div>
                    {lead && (
                      <div className="flex flex-col">
                        {lead.compareAtPrice && (
                          <s className="text-sm tabular-nums text-on-primary/70">
                            {formatMoney(lead.compareAtPrice, primaryCurrency(lead.price))}
                          </s>
                        )}
                        <span className="display text-5xl tabular-nums text-fg">
                          {formatMoney(lead.price, primaryCurrency(lead.price))}
                        </span>
                        <span className="mt-2 text-sm font-bold text-gold underline-offset-4 group-hover:underline">
                          Ver {lead.name}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="relative min-h-56 bg-bg">
                    <ManagedImage image={image} fallbackSeed={promo.id} alt={promo.title} sizes="(min-width: 768px) 30vw, 55vw" />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
