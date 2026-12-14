"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { adminGroups, adminModules, type AdminModule } from "@/config/navigation";
import { isActivePath } from "@/lib/paths";
import { cn } from "@/lib/cn";

const groupOrder = Object.keys(adminGroups) as AdminModule["group"][];

function NavLink({ href, label, active, compact }: { href: string; label: string; active: boolean; compact?: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "block rounded-control text-sm font-medium transition-colors",
        compact ? "whitespace-nowrap px-3 py-1.5" : "px-3 py-2",
        active ? "bg-paper/15 text-paper" : "text-paper/65 hover:bg-paper/10 hover:text-paper",
      )}
    >
      {label}
    </Link>
  );
}

/** Barra lateral en escritorio. */
export function AdminSidebarNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Módulos del panel" className="flex flex-col gap-6">
      <NavLink href="/admin" label="Dashboard" active={pathname === "/admin"} />
      {groupOrder.map((group) => (
        <div key={group} className="flex flex-col gap-1">
          <h2 className="px-3 pb-1 text-xs font-semibold text-paper/45">{adminGroups[group]}</h2>
          {adminModules
            .filter((m) => m.group === group)
            .map((m) => (
              <NavLink key={m.slug} href={`/admin/${m.slug}`} label={m.label} active={isActivePath(pathname, `/admin/${m.slug}`)} />
            ))}
        </div>
      ))}
    </nav>
  );
}

/** Fila desplazable en móvil. */
export function AdminMobileNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Módulos del panel" className="overflow-x-auto px-4 pb-3">
      <ul className="flex w-max gap-1">
        <li>
          <NavLink compact href="/admin" label="Dashboard" active={pathname === "/admin"} />
        </li>
        {adminModules.map((m) => (
          <li key={m.slug}>
            <NavLink compact href={`/admin/${m.slug}`} label={m.label} active={isActivePath(pathname, `/admin/${m.slug}`)} />
          </li>
        ))}
      </ul>
    </nav>
  );
}
