"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Menu, X } from "lucide-react";
import { adminGroups, visibleAdminModules, type AdminModule } from "@/config/navigation";
import { isActivePath } from "@/lib/paths";
import { cn } from "@/lib/cn";
import { useFocusTrap } from "@/lib/use-focus-trap";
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
        compact ? "h-10 whitespace-nowrap px-3" : "min-h-11 px-3 py-2",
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

/** Nombre del módulo activo (para la barra móvil). */
function currentLabel(pathname: string, roles: StaffRole[]): string {
  if (pathname === "/admin") return "Dashboard";
  return visibleAdminModules(roles).find((m) => moduleActive(pathname, m))?.label ?? "Panel";
}

/**
 * Navegación del panel en móvil: barra con la sección actual y un botón
 * «Menú» que abre los módulos agrupados (igual que la barra lateral de
 * escritorio). Foco atrapado, Escape cierra y el fondo queda bloqueado.
 * `footer` trae las acciones de cuenta (cerrar sesión es una Server Action).
 */
export function AdminMobileNav({ roles, account, footer }: { roles: StaffRole[]; account: string; footer: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [openedAt, setOpenedAt] = useState(pathname);
  const panelRef = useRef<HTMLDivElement>(null);
  // Cierra al navegar
  if (open && openedAt !== pathname) setOpen(false);
  useFocusTrap(panelRef, open, { onEscape: () => setOpen(false) });

  return (
    <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-2">
      <p className="min-w-0 truncate text-sm font-bold">
        <span className="sr-only">Sección actual: </span>
        {currentLabel(pathname, roles)}
      </p>
      <button
        type="button"
        onClick={() => {
          setOpenedAt(pathname);
          setOpen(true);
        }}
        aria-expanded={open}
        aria-controls="panel-menu-movil"
        className="inline-flex h-11 shrink-0 items-center gap-2 rounded-control px-3 text-sm font-bold text-fg ring-1 ring-inset ring-line-strong"
      >
        <Menu className="size-5" aria-hidden />
        Menú
      </button>
      {open &&
        createPortal(
          <div className="fixed inset-0 z-50">
            <button type="button" tabIndex={-1} aria-label="Cerrar menú" className="absolute inset-0 animate-[fade-in_200ms_ease-out] bg-black/70" onClick={() => setOpen(false)} />
            <div
              id="panel-menu-movil"
              ref={panelRef}
              role="dialog"
              aria-modal="true"
              aria-label="Menú del panel"
              className="absolute inset-y-0 left-0 flex w-[min(20rem,88vw)] animate-[slide-in-left_260ms_var(--ease-out)] flex-col gap-6 overflow-y-auto border-r border-line bg-surface px-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-4"
            >
              <div className="flex items-center justify-between px-2">
                <span className="eyebrow eyebrow-start">Panel</span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="inline-flex size-11 items-center justify-center rounded-control text-fg ring-1 ring-inset ring-line-strong"
                >
                  <X className="size-5" aria-hidden />
                  <span className="sr-only">Cerrar menú</span>
                </button>
              </div>
              <AdminSidebarNav roles={roles} />
              <div className="mt-auto flex flex-col gap-3 border-t border-line px-3 pt-4 text-sm">
                <span className="truncate text-xs text-fg-subtle">{account}</span>
                {footer}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
