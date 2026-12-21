"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { adminSections, type AdminTab } from "@/config/navigation";
import { cn } from "@/lib/cn";
import { isActivePath } from "@/lib/paths";
import type { StaffRole } from "@/types/auth";

/**
 * Pestañas de un módulo agrupado (Productos, Pedidos, Biblioteca, Entregas).
 * `counts` (opcional) muestra un contador junto a la pestaña, por su href.
 */
export function SectionTabs({
  section,
  roles,
  counts,
}: {
  section: keyof typeof adminSections;
  roles: StaffRole[];
  counts?: Record<string, number>;
}) {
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
            {counts?.[t.href] !== undefined && (
              <span
                className={cn(
                  "ml-1.5 inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-xs tabular-nums",
                  counts[t.href] > 0 ? "bg-gold text-on-gold" : "bg-surface-2 text-fg-muted",
                )}
              >
                {counts[t.href]}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
