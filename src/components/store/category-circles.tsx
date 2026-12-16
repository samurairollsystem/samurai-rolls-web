import Link from "next/link";
import { ManagedImage } from "@/components/store/product-image";
import type { Category } from "@/types/catalog";

/**
 * Categorías como círculos con aro dorado (eco del emblema circular de la
 * marca y de las historias destacadas de Instagram). En móvil se deslizan
 * con «snap»; en escritorio se reparten en una fila.
 */
export function CategoryCircles({ categories }: { categories: Category[] }) {
  return (
    <nav aria-label="Categorías del menú" className="-mx-5 overflow-x-auto px-5 [scrollbar-width:none] sm:mx-0 sm:px-0">
      <ul className="flex w-max snap-x snap-mandatory gap-4 p-1.5 pb-3 sm:w-full sm:flex-wrap sm:justify-center sm:gap-x-8 sm:gap-y-6">
        {categories.map((c) => (
          <li key={c.id} className="snap-start">
            <Link href={`/menu/${c.slug}`} className="group flex w-24 flex-col items-center gap-3 sm:w-28">
              <span className="relative block size-24 rounded-full p-[3px] ring-2 ring-gold/70 transition-[box-shadow,transform] duration-[var(--duration-base)] ease-[var(--ease-out)] group-hover:-translate-y-1 group-hover:ring-gold group-hover:shadow-[0_12px_30px_-12px_rgb(229_171_79/0.55)] group-focus-visible:ring-gold sm:size-28">
                <span className="relative block size-full overflow-hidden rounded-full border-2 border-bg bg-surface-2">
                  <ManagedImage
                    image={c.image}
                    fallbackSeed={c.id}
                    alt={c.name}
                    sizes="112px"
                    className="transition-transform duration-[var(--duration-slow)] group-hover:scale-110"
                  />
                </span>
              </span>
              <span className="text-center text-sm font-bold leading-tight text-fg transition-colors group-hover:text-gold">{c.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
