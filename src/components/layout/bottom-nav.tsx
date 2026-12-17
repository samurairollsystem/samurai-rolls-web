"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, ShoppingBag, Soup, Tag, UtensilsCrossed, type LucideIcon } from "lucide-react";
import { useCartUI } from "@/components/store/cart/cart-ui";
import { isActivePath } from "@/lib/paths";
import { cn } from "@/lib/cn";
import { useCartCount } from "@/lib/cart/store";

/** Barra inferior en móvil: todas las secciones al alcance del pulgar. */
const items: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/", label: "Inicio", icon: Home },
  { href: "/menu", label: "Menú", icon: UtensilsCrossed },
  { href: "/combos", label: "Combos", icon: Soup },
  { href: "/promociones", label: "Promos", icon: Tag },
];

const itemClass =
  "relative flex h-16 w-full min-w-0 flex-col items-center justify-center gap-1 px-1 text-[11px] font-bold transition-colors focus-visible:outline-offset-[-2px]";

export function BottomNav() {
  const pathname = usePathname();
  const count = useCartCount();
  const { openCart, isOpen } = useCartUI();
  const cartActive = isOpen || isActivePath(pathname, "/carrito") || isActivePath(pathname, "/checkout");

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
              <Link href={href} aria-current={active ? "page" : undefined} className={cn(itemClass, active ? "text-gold" : "text-fg-subtle")}>
                <ActiveBar active={active} />
                <Icon className="size-5" aria-hidden strokeWidth={active ? 2.4 : 1.8} />
                {label}
              </Link>
            </li>
          );
        })}
        <li>
          {/* El carrito abre el panel lateral; la página /carrito sigue disponible desde él */}
          <button type="button" onClick={openCart} className={cn(itemClass, cartActive ? "text-gold" : "text-fg-subtle")}>
            <ActiveBar active={cartActive} />
            <span className="relative">
              <ShoppingBag className="size-5" aria-hidden strokeWidth={cartActive ? 2.4 : 1.8} />
              {count > 0 && (
                <span
                  key={count}
                  className="absolute -right-2.5 -top-1.5 inline-flex min-w-4 animate-bump items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-4 text-on-primary tabular-nums"
                >
                  {count}
                  <span className="sr-only"> platos en el carrito</span>
                </span>
              )}
            </span>
            Carrito
          </button>
        </li>
      </ul>
    </nav>
  );
}

function ActiveBar({ active }: { active: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "absolute top-0 h-0.5 w-8 rounded-full bg-primary transition-transform duration-[var(--duration-base)]",
        active ? "scale-x-100" : "scale-x-0",
      )}
    />
  );
}
