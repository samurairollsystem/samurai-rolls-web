import Link from "next/link";
import { cn } from "@/lib/cn";
import type { Category } from "@/types/catalog";

/**
 * Filtro de categorías en píldoras. `activeSlug` undefined = "Todo".
 * Queda fijo bajo el header mientras se recorre el menú (sticky), así
 * cambiar de categoría está siempre a un toque.
 */
export function CategoryRail({ categories, activeSlug }: { categories: Category[]; activeSlug?: string }) {
  const items = [{ slug: undefined, name: "Todo" }, ...categories];
  return (
    <nav
      aria-label="Categorías"
      className="sticky top-16 z-20 -mx-4 border-b border-line bg-bg/90 px-4 py-3 backdrop-blur-md sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8"
    >
      <ul className="flex gap-2 overflow-x-auto [scrollbar-width:none]">
        {items.map((c) => {
          const active = c.slug === activeSlug;
          return (
            <li key={c.slug ?? "all"} className="shrink-0">
              <Link
                href={c.slug ? `/menu/${c.slug}` : "/menu"}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex h-10 items-center rounded-full px-4 text-sm font-bold transition-[background-color,color,box-shadow] duration-[var(--duration-fast)]",
                  active
                    ? "bg-gold text-on-gold shadow-[0_8px_20px_-10px_rgb(229_171_79/0.7)]"
                    : "bg-surface text-fg-muted ring-1 ring-inset ring-line hover:text-fg hover:ring-gold/50",
                )}
              >
                {c.name}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
