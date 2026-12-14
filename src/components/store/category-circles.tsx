import Link from "next/link";
import { ManagedImage } from "@/components/store/product-image";
import type { Category } from "@/types/catalog";

/**
 * Categorías como círculos con aro dorado, en la línea de las historias
 * destacadas de Instagram de la marca. Desplazables en móvil.
 */
export function CategoryCircles({ categories }: { categories: Category[] }) {
  return (
    <nav aria-label="Categorías del menú" className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
      <ul className="flex w-max gap-5 p-1.5 pb-2 sm:w-full sm:justify-between sm:gap-6">
        {categories.map((c) => (
          <li key={c.id}>
            <Link href={`/menu/${c.slug}`} className="group flex w-24 flex-col items-center gap-3 sm:w-28">
              <span className="relative block size-24 rounded-full p-[3px] ring-2 ring-gold transition-[box-shadow] group-hover:ring-4 sm:size-28">
                <span className="relative block size-full overflow-hidden rounded-full border-2 border-bg">
                  <ManagedImage image={c.image} fallbackSeed={c.id} alt={c.name} sizes="112px" />
                </span>
              </span>
              <span className="text-center text-sm font-bold leading-tight text-fg group-hover:text-gold">{c.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
