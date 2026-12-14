"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Menu, ShoppingBag, X } from "lucide-react";
import { BrandMark } from "@/components/layout/brand-mark";
import { storeNav } from "@/config/navigation";
import { buildWhatsAppLink } from "@/integrations/whatsapp/link";
import { isActivePath } from "@/lib/paths";
import { cn } from "@/lib/cn";
import { useCartCount } from "@/lib/cart/store";
import type { Category } from "@/types/catalog";
import type { SiteSettings } from "@/types/site";

type Props = {
  settings: Pick<SiteSettings, "businessName" | "logo" | "whatsapp">;
  categories: Pick<Category, "id" | "slug" | "name">[];
};

export function StoreHeader({ settings, categories }: Props) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [openedAt, setOpenedAt] = useState(pathname);
  const panelRef = useRef<HTMLDivElement>(null);

  // Cierra el menú al navegar (con Cache Components la ruta anterior
  // queda montada en <Activity>, así que el estado no se reinicia solo).
  if (open && openedAt !== pathname) setOpen(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    panelRef.current?.querySelector<HTMLElement>("a, button")?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  const whatsapp = buildWhatsAppLink(settings.whatsapp, `Hola ${settings.businessName}, quisiera hacer un pedido.`);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
        <BrandMark settings={settings} />

        <nav aria-label="Principal" className="hidden md:block">
          <ul className="flex items-center gap-1">
            {storeNav.map((item) => {
              const active = !item.href.includes("#") && isActivePath(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "rounded-control px-3 py-2 text-sm font-bold transition-colors",
                      active ? "text-gold" : "text-fg-muted hover:text-fg",
                    )}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="flex items-center gap-2">
          <Link
            href="/carrito"
            className="inline-flex h-11 items-center gap-2 rounded-control bg-primary px-3 text-sm font-bold text-on-primary hover:bg-primary-hover sm:px-4"
          >
            <ShoppingBag className="size-5" aria-hidden />
            <span className="sr-only sm:not-sr-only">Carrito</span>
            <CartCount />
          </Link>
          <button
            type="button"
            onClick={() => {
              setOpenedAt(pathname);
              setOpen(true);
            }}
            aria-expanded={open}
            aria-controls="menu-movil"
            className="inline-flex size-11 items-center justify-center rounded-control text-fg ring-1 ring-inset ring-line-strong md:hidden"
          >
            <Menu className="size-5" aria-hidden />
            <span className="sr-only">Abrir menú</span>
          </button>
        </div>
      </div>

      {/* Portal a <body>: el backdrop-blur del header crearía un contexto que confina "fixed" */}
      {open && createPortal(
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Menú">
          <button type="button" aria-label="Cerrar menú" className="absolute inset-0 bg-black/70" onClick={() => setOpen(false)} />
          <div
            id="menu-movil"
            ref={panelRef}
            className="absolute inset-y-0 right-0 flex w-[min(22rem,88vw)] flex-col gap-8 overflow-y-auto bg-surface px-6 pb-10 pt-5"
          >
            <div className="flex items-center justify-between">
              <span className="display text-2xl text-gold">Menú</span>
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
                {[{ href: "/", label: "Inicio" }, ...storeNav].map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={() => setOpen(false)}
                      className="display block border-b border-line py-3 text-4xl text-fg hover:text-gold"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            {categories.length > 0 && (
              <nav aria-label="Categorías" className="flex flex-col gap-3">
                <h2 className="text-sm font-bold text-fg-subtle">Categorías</h2>
                <ul className="flex flex-wrap gap-2">
                  {categories.map((c) => (
                    <li key={c.id}>
                      <Link
                        href={`/menu/${c.slug}`}
                        onClick={() => setOpen(false)}
                        className="inline-flex h-10 items-center rounded-full px-4 text-sm font-bold text-fg ring-1 ring-inset ring-gold/50 hover:bg-gold-soft"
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
                className="mt-auto inline-flex h-13 items-center justify-center rounded-control bg-primary text-base font-bold text-on-primary"
              >
                Pedir por WhatsApp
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
    <span className="inline-flex min-w-6 items-center justify-center rounded-full bg-gold px-1.5 text-xs font-bold tabular-nums text-on-gold">
      {count}
      <span className="sr-only"> platos</span>
    </span>
  );
}
