import Link from "next/link";
import { cn } from "@/lib/cn";
import type { Category } from "@/types/catalog";

/** Filtro de categorías desplazable en móvil. `activeSlug` undefined = "Todo". */
export function CategoryRail({ categories, activeSlug }: { categories: Category[]; activeSlug?: string }) {
  const items = [{ slug: undefined, name: "Todo" }, ...categories];
  return (
    <nav aria-label="Categorías" className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
      <ul className="flex w-max gap-2 pb-1">
        {items.map((c) => {
          const active = c.slug === activeSlug;
          return (
            <li key={c.slug ?? "all"}>
              <Link
                href={c.slug ? `/menu/${c.slug}` : "/menu"}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex h-9 items-center rounded-full px-4 text-sm font-semibold transition-colors",
                  active ? "bg-ink text-paper" : "bg-surface text-ink-soft ring-1 ring-line hover:text-ink",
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
