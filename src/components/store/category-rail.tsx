import Link from "next/link";
import { cn } from "@/lib/cn";
import type { Category } from "@/types/catalog";

/** Filtro de categorías en píldoras. `activeSlug` undefined = "Todo". */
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
                  "inline-flex h-10 items-center rounded-full px-4 text-sm font-bold transition-colors",
                  active ? "bg-gold text-on-gold" : "bg-surface text-fg-muted ring-1 ring-inset ring-line hover:text-fg",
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
