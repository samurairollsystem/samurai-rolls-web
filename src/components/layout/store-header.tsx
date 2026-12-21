"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Menu, MessageCircle, ShoppingBag, X } from "lucide-react";
import { BrandMark } from "@/components/layout/brand-mark";
import { useCartUI } from "@/components/store/cart/cart-ui";
import { storeNav } from "@/config/navigation";
import { buildWhatsAppLink } from "@/integrations/whatsapp/link";
import { isActivePath } from "@/lib/paths";
import { cn } from "@/lib/cn";
import { useFocusTrap } from "@/lib/use-focus-trap";
import { useCartCount } from "@/lib/cart/store";
import type { Category } from "@/types/catalog";
import type { SiteSettings } from "@/types/site";

type Props = {
  settings: Pick<SiteSettings, "businessName" | "tagline" | "whatsapp" | "logo">;
  categories: Pick<Category, "id" | "slug" | "name">[];
};

export function StoreHeader({ settings, categories }: Props) {
  const pathname = usePathname();
  const { openCart } = useCartUI();
  const [open, setOpen] = useState(false);
  const [openedAt, setOpenedAt] = useState(pathname);
  const [scrolled, setScrolled] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  // Cierra el menú al navegar (con Cache Components la ruta anterior
  // queda montada en <Activity>, así que el estado no se reinicia solo).
  const menuOpen = open && openedAt === pathname;

  // Header más compacto y opaco al hacer scroll
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Modal: foco atrapado (Tab/Shift+Tab), Escape cierra y el foco vuelve al botón «Abrir menú».
  useFocusTrap(panelRef, menuOpen, { onEscape: () => setOpen(false) });
  useEffect(() => {
    if (!menuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [menuOpen]);

  const whatsapp = buildWhatsAppLink(settings.whatsapp, `Hola ${settings.businessName}, quisiera hacer un pedido.`);

  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b backdrop-blur-md transition-[background-color,border-color] duration-[var(--duration-base)]",
        scrolled ? "border-line bg-bg/95" : "border-transparent bg-bg/70",
      )}
    >
      <div
        className={cn(
          "mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-4 transition-[height] duration-[var(--duration-base)] sm:gap-4 sm:px-6 lg:px-8",
          scrolled ? "h-16" : "h-16 md:h-20",
        )}
      >
        <BrandMark settings={settings} />

        <nav aria-label="Principal" className="hidden md:block">
          <ul className="flex items-center gap-0.5 lg:gap-1">
            {storeNav.map((item) => {
              const active = !item.href.includes("#") && isActivePath(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group relative inline-flex h-11 items-center px-2.5 text-xs font-bold uppercase tracking-[0.1em] transition-colors lg:px-3 lg:text-sm lg:tracking-[0.12em]",
                      active ? "text-gold" : "text-fg-muted hover:text-fg",
                    )}
                  >
                    {item.label}
                    <span
                      aria-hidden
                      className={cn(
                        "absolute inset-x-3 bottom-1.5 h-0.5 origin-left rounded-full bg-primary transition-transform duration-[var(--duration-base)] ease-[var(--ease-out)]",
                        active ? "scale-x-100" : "scale-x-0 group-hover:scale-x-100",
                      )}
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="flex items-center gap-2">
          {whatsapp && (
            <a
              href={whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden h-11 items-center gap-2 rounded-control px-3 text-sm font-bold text-fg-muted ring-1 ring-inset ring-line-strong transition-colors hover:text-gold hover:ring-gold/60 lg:inline-flex"
            >
              <MessageCircle className="size-5" aria-hidden />
              WhatsApp
            </a>
          )}
          <button
            type="button"
            onClick={openCart}
            // En teléfonos el carrito está en la barra inferior (con su contador): aquí solo desde 768 px
            className="hidden h-11 items-center gap-2 rounded-control bg-primary px-3 text-sm font-bold text-on-primary transition-colors hover:bg-primary-hover sm:px-4 md:inline-flex"
          >
            <ShoppingBag className="size-5" aria-hidden />
            <span className="sr-only sm:not-sr-only">Carrito</span>
            <CartCount />
          </button>
          <button
            type="button"
            onClick={() => {
              setOpenedAt(pathname);
              setOpen(true);
            }}
            aria-expanded={menuOpen}
            aria-controls="menu-movil"
            className="inline-flex size-11 items-center justify-center rounded-control text-fg ring-1 ring-inset ring-line-strong md:hidden"
          >
            <Menu className="size-5" aria-hidden />
            <span className="sr-only">Abrir menú</span>
          </button>
        </div>
      </div>

      {/* Portal a <body>: el backdrop-blur del header crearía un contexto que confina "fixed" */}
      {menuOpen &&
        createPortal(
          <div className="fixed inset-0 z-50 md:hidden">
            <button type="button" tabIndex={-1} aria-label="Cerrar menú" className="absolute inset-0 animate-[fade-in_200ms_ease-out] bg-black/70" onClick={() => setOpen(false)} />
            <div
              id="menu-movil"
              ref={panelRef}
              role="dialog"
              aria-modal="true"
              aria-label="Menú"
              className="absolute inset-y-0 right-0 flex w-[min(22rem,88vw)] animate-[slide-in_280ms_var(--ease-out)] flex-col gap-8 overflow-y-auto border-l border-line bg-bg px-6 pb-[calc(2.5rem+env(safe-area-inset-bottom))] pt-5"
            >
              <div className="flex items-center justify-between">
                <span className="eyebrow eyebrow-start">Menú</span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="inline-flex size-11 items-center justify-center rounded-control text-fg ring-1 ring-inset ring-line-strong"
                >
                  <X className="size-5" aria-hidden />
                  <span className="sr-only">Cerrar menú</span>
                </button>
              </div>
              <nav aria-label="Secciones">
                <ul className="flex flex-col">
                  {[{ href: "/", label: "Inicio" }, ...storeNav].map((item) => {
                    const active = !item.href.includes("#") && isActivePath(pathname, item.href);
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          onClick={() => setOpen(false)}
                          aria-current={active ? "page" : undefined}
                          className={cn(
                            "display flex items-center justify-between border-b border-line py-3 text-4xl transition-colors hover:text-gold",
                            active ? "text-gold" : "text-fg",
                          )}
                        >
                          {item.label}
                          {active && <span aria-hidden className="size-2 rounded-full bg-primary" />}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </nav>
              {categories.length > 0 && (
                <nav aria-label="Categorías" className="flex flex-col gap-3">
                  <h2 className="text-xs font-bold uppercase tracking-[0.25em] text-fg-subtle">Categorías</h2>
                  <ul className="flex flex-wrap gap-2">
                    {categories.map((c) => (
                      <li key={c.id}>
                        <Link
                          href={`/menu/${c.slug}`}
                          onClick={() => setOpen(false)}
                          className="inline-flex min-h-11 items-center rounded-full px-4 text-sm font-bold text-fg ring-1 ring-inset ring-gold/50 hover:bg-gold-soft"
                        >
                          {c.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </nav>
              )}
              {whatsapp && (
                <a
                  href={whatsapp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-auto inline-flex h-13 items-center justify-center gap-2 rounded-control bg-primary text-base font-bold text-on-primary"
                >
                  <MessageCircle className="size-5" aria-hidden /> Pedir por WhatsApp
                </a>
              )}
            </div>
          </div>,
          document.body,
        )}
    </header>
  );
}

function CartCount() {
  const count = useCartCount();
  if (count === 0) return null;
  return (
    // key = count: cada cambio vuelve a montar el número y dispara el «latido»
    <span
      key={count}
      className="inline-flex min-w-6 animate-bump items-center justify-center rounded-full bg-gold px-1.5 text-xs font-bold tabular-nums text-on-gold"
    >
      {count}
      <span className="sr-only"> platos</span>
    </span>
  );
}
