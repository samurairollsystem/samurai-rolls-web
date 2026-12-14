"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShoppingBag } from "lucide-react";
import { Container } from "@/components/ui/container";
import { Wordmark } from "@/components/layout/wordmark";
import { storeNav } from "@/config/navigation";
import { isActivePath } from "@/lib/paths";
import { cn } from "@/lib/cn";

export function StoreHeader() {
  const pathname = usePathname();
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-paper/90 backdrop-blur">
      <Container className="flex h-16 items-center justify-between gap-6">
        <Wordmark />
        <nav aria-label="Principal" className="hidden md:block">
          <ul className="flex items-center gap-1">
            {storeNav.map((item) => {
              const active = isActivePath(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "rounded-control px-3 py-2 text-sm font-semibold transition-colors",
                      active ? "text-ink" : "text-ink-soft hover:text-ink",
                    )}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <Link
          href="/carrito"
          className="hidden h-10 items-center gap-2 rounded-control bg-brand px-4 text-sm font-semibold text-on-brand hover:bg-brand-strong md:inline-flex"
        >
          <ShoppingBag className="size-4" aria-hidden />
          Ver carrito
        </Link>
      </Container>
    </header>
  );
}
