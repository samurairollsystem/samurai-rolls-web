"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { adminSections, type AdminTab } from "@/config/navigation";
import { cn } from "@/lib/cn";
import { isActivePath } from "@/lib/paths";
import type { StaffRole } from "@/types/auth";

/** Pestañas de un módulo agrupado (Productos, Pedidos, Biblioteca, Entregas). */
export function SectionTabs({ section, roles }: { section: keyof typeof adminSections; roles: StaffRole[] }) {
  const pathname = usePathname();
  const tabs: AdminTab[] = adminSections[section].filter((t) => t.roles.some((r) => roles.includes(r as StaffRole)));
  if (tabs.length < 2) return null;
  return (
    <nav aria-label="Secciones" className="-mx-1 flex gap-1 overflow-x-auto border-b border-line px-1 overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {tabs.map((t) => {
        const active = t.exact ? pathname === t.href : isActivePath(pathname, t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "-mb-px shrink-0 border-b-2 px-4 py-3 text-sm font-bold",
              active ? "border-gold text-fg" : "border-transparent text-fg-muted hover:text-fg",
            )}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
