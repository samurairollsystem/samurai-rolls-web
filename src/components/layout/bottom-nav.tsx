"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, ShoppingBag, Soup, Tag, UtensilsCrossed, type LucideIcon } from "lucide-react";
import { isActivePath } from "@/lib/paths";
import { cn } from "@/lib/cn";
import { useCartCount } from "@/lib/cart/store";

/** Barra inferior en móvil: todas las secciones al alcance del pulgar. */
const items: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/", label: "Inicio", icon: Home },
  { href: "/menu", label: "Menú", icon: UtensilsCrossed },
  { href: "/combos", label: "Combos", icon: Soup },
  { href: "/promociones", label: "Promos", icon: Tag },
  { href: "/carrito", label: "Carrito", icon: ShoppingBag },
];

export function BottomNav() {
  const pathname = usePathname();
  const count = useCartCount();
  return (
    <nav
      aria-label="Navegación móvil"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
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
                  "relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-bold",
                  active ? "text-gold" : "text-fg-subtle",
                )}
              >
                {active && <span aria-hidden className="absolute top-0 h-0.5 w-8 rounded-full bg-primary" />}
                <span className="relative">
                  <Icon className="size-5" aria-hidden strokeWidth={active ? 2.4 : 1.8} />
                  {href === "/carrito" && count > 0 && (
                    <span className="absolute -right-2.5 -top-1.5 inline-flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-4 text-on-primary tabular-nums">
                      {count}
                    </span>
                  )}
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
