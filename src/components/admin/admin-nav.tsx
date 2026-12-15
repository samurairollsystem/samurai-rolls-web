"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { adminGroups, visibleAdminModules, type AdminModule } from "@/config/navigation";
import { isActivePath } from "@/lib/paths";
import { cn } from "@/lib/cn";
import type { StaffRole } from "@/types/auth";

const groupOrder = Object.keys(adminGroups) as AdminModule["group"][];

function moduleActive(pathname: string, m: AdminModule) {
  return [`/admin/${m.slug}`, ...(m.includes ?? [])].some((href) => isActivePath(pathname, href));
}

function NavLink({ href, label, active, compact, ready }: { href: string; label: string; active: boolean; compact?: boolean; ready?: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex items-center justify-between gap-2 rounded-control text-sm font-semibold transition-colors",
        compact ? "h-10 whitespace-nowrap px-3" : "px-3 py-2",
        active ? "bg-primary text-on-primary" : "text-fg-muted hover:bg-surface-2 hover:text-fg",
      )}
    >
      {label}
      {!compact && ready === false && <span className="text-[10px] font-bold text-fg-subtle">pronto</span>}
    </Link>
  );
}

/** Barra lateral en escritorio. Solo muestra los módulos del rol actual. */
export function AdminSidebarNav({ roles }: { roles: StaffRole[] }) {
  const pathname = usePathname();
  const visible = visibleAdminModules(roles);
  return (
    <nav aria-label="Módulos del panel" className="flex flex-col gap-6">
      <NavLink href="/admin" label="Dashboard" active={pathname === "/admin"} />
      {groupOrder.map((group) => {
        const items = visible.filter((m) => m.group === group);
        if (!items.length) return null;
        return (
          <div key={group} className="flex flex-col gap-1">
            <h2 className="px-3 pb-1 text-xs font-bold text-gold/80">{adminGroups[group]}</h2>
            {items.map((m) => (
              <NavLink
                key={m.slug}
                href={`/admin/${m.slug}`}
                label={m.label}
                ready={m.status === "ready"}
                active={moduleActive(pathname, m)}
              />
            ))}
          </div>
        );
      })}
    </nav>
  );
}

/** Fila desplazable en móvil. */
export function AdminMobileNav({ roles }: { roles: StaffRole[] }) {
  const pathname = usePathname();
  const visible = visibleAdminModules(roles);
  return (
    <nav aria-label="Módulos del panel" className="overflow-x-auto px-4 pb-3">
      <ul className="flex w-max gap-1">
        <li>
          <NavLink compact href="/admin" label="Dashboard" active={pathname === "/admin"} />
        </li>
        {visible.map((m) => (
          <li key={m.slug}>
            <NavLink compact href={`/admin/${m.slug}`} label={m.label} active={moduleActive(pathname, m)} />
          </li>
        ))}
      </ul>
    </nav>
  );
}
