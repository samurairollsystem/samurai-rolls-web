"use client";

import { MessageCircle } from "lucide-react";
import { useCartUI } from "@/components/store/cart/cart-ui";
import { cn } from "@/lib/cn";

/**
 * Acceso flotante a WhatsApp en tablet y escritorio. En móvil no se
 * muestra: taparía el botón «+» de las tarjetas; ahí WhatsApp está en
 * el menú, en «Pide ya» y en el pie de página.
 */
export function WhatsAppFab({ href }: { href: string }) {
  const { isOpen } = useCartUI();
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "group fixed bottom-6 right-6 z-30 hidden h-14 items-center gap-0 overflow-hidden rounded-full bg-primary pl-4 pr-4 text-on-primary shadow-[var(--shadow-glow-red)] md:inline-flex",
        "transition-[gap,padding,opacity,transform] duration-[var(--duration-base)] ease-[var(--ease-out)] hover:gap-2 hover:pr-5 focus-visible:gap-2 focus-visible:pr-5",
        isOpen && "pointer-events-none translate-y-4 opacity-0",
      )}
    >
      <MessageCircle className="size-6 shrink-0" aria-hidden />
      <span className="max-w-0 overflow-hidden whitespace-nowrap text-sm font-bold transition-[max-width] duration-[var(--duration-base)] group-hover:max-w-40 group-focus-visible:max-w-40">
        Pedir por WhatsApp
      </span>
    </a>
  );
}
