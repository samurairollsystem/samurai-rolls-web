"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, ShoppingBag, Soup, Tag, UtensilsCrossed, type LucideIcon } from "lucide-react";
import { isActivePath } from "@/lib/paths";
import { cn } from "@/lib/cn";

/** Barra inferior para móvil: el pulgar alcanza todas las secciones. */
const items: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/", label: "Inicio", icon: Home },
  { href: "/menu", label: "Menú", icon: UtensilsCrossed },
  { href: "/combos", label: "Combos", icon: Soup },
  { href: "/promociones", label: "Promos", icon: Tag },
  { href: "/carrito", label: "Carrito", icon: ShoppingBag },
];

export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Navegación móvil"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="grid grid-cols-5">
        {items.map(({ href, label, icon: Icon }) => {
          const active = isActivePath(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold",
                  active ? "text-brand" : "text-ink-muted",
                )}
              >
                <Icon className="size-5" aria-hidden strokeWidth={active ? 2.4 : 1.8} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
