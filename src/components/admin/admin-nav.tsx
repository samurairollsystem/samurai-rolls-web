"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  Calculator,
  ChevronsLeft,
  ChevronsRight,
  ExternalLink,
  FolderTree,
  Images,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Palette,
  Printer,
  ReceiptText,
  Soup,
  Tag,
  Truck,
  Users,
  UtensilsCrossed,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  SIDEBAR_COOKIE,
  activeAdminSection,
  adminGroups,
  adminModuleActive,
  visibleAdminModules,
  type AdminGroup,
} from "@/config/navigation";
import { cn } from "@/lib/cn";
import { useFocusTrap } from "@/lib/use-focus-trap";
import type { StaffRole } from "@/types/auth";

/*
 * Navegación del panel.
 *  - Escritorio (≥1024 px): barra lateral fija, expandida por defecto y
 *    contraíble a solo iconos. La preferencia se guarda en una cookie, así
 *    el servidor la pinta ya en su estado (sin parpadeo).
 *  - Tablet (768–1023 px): barra compacta de iconos; al expandirla se
 *    superpone al contenido (no lo aprieta) y se cierra al navegar, con
 *    Escape o al pulsar fuera.
 *  - Teléfono (<768 px): menú lateral superpuesto con botón hamburguesa.
 * Los accesos salen de config/navigation.ts filtrados por rol. Ocultar
 * un acceso no es la protección: cada página verifica el rol en servidor.
 */

const ICONS: Record<string, LucideIcon> = {
  caja: Calculator,
  pedidos: ReceiptText,
  impresion: Printer,
  productos: UtensilsCrossed,
  categorias: FolderTree,
  combos: Soup,
  promociones: Tag,
  biblioteca: Images,
  usuarios: Users,
  ventas: Truck,
  configuracion: Palette,
};

const GROUP_ORDER = Object.keys(adminGroups) as AdminGroup[];

type Item = {
  key: string;
  href: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
};
type Section = { key: string; title: string; items: Item[] };

function useSections(roles: StaffRole[]): Section[] {
  const pathname = usePathname();
  const visible = visibleAdminModules(roles);
  const sections: Section[] = [
    {
      key: "general",
      title: "General",
      items: [
        {
          key: "dashboard",
          href: "/admin",
          label: "Dashboard",
          icon: LayoutDashboard,
          active: pathname === "/admin",
        },
      ],
    },
  ];
  for (const group of GROUP_ORDER) {
    const items = visible
      .filter((m) => m.group === group)
      .map((m) => ({
        key: m.slug,
        href: `/admin/${m.slug}`,
        label: m.label,
        icon: ICONS[m.slug] ?? LayoutDashboard,
        active: adminModuleActive(pathname, m),
      }));
    if (items.length)
      sections.push({ key: group, title: adminGroups[group], items });
  }
  return sections;
}

// --- Tooltip (fuera del contenedor con scroll, para que no se recorte) ------

type Tip = { text: string; top: number; left: number } | null;

function useTooltip(enabled: () => boolean) {
  const [tip, setTip] = useState<Tip>(null);
  const show = useCallback(
    (el: HTMLElement, text: string) => {
      if (!enabled()) return;
      const r = el.getBoundingClientRect();
      setTip({ text, top: r.top + r.height / 2, left: r.right + 10 });
    },
    [enabled],
  );
  const hide = useCallback(() => setTip(null), []);
  const node =
    tip && typeof document !== "undefined"
      ? createPortal(
          <div
            role="tooltip"
            style={{ top: tip.top, left: tip.left }}
            className="pointer-events-none fixed z-[45] -translate-y-1/2 animate-[fade-in_120ms_ease-out] whitespace-nowrap rounded-control bg-surface-2 px-2.5 py-1.5 text-xs font-bold text-fg shadow-lift ring-1 ring-gold/40"
          >
            {tip.text}
          </div>,
          document.body,
        )
      : null;
  return { show, hide, node };
}

// --- Árbol de navegación compartido ---------------------------------------

/**
 * `mode`:
 *  - "rail": la barra de tablet/escritorio. Las etiquetas se ocultan con CSS
 *    cuando la barra está contraída (siguen disponibles para lectores de
 *    pantalla) y aparece un tooltip al pasar el ratón o enfocar.
 *  - "drawer": el menú móvil, siempre con etiquetas.
 */
function NavTree({
  sections,
  mode,
  onNavigate,
  tooltip,
}: {
  sections: Section[];
  mode: "rail" | "drawer";
  onNavigate?: () => void;
  tooltip?: ReturnType<typeof useTooltip>;
}) {
  const rail = mode === "rail";
  return (
    <nav aria-label="Módulos del panel" className="flex flex-col gap-1">
      {sections.map((section, i) => (
        <div key={section.key} className="flex flex-col gap-0.5">
          {/* Título de la categoría; contraída, se ve solo un separador */}
          <h2
            className={cn(
              "px-3 pb-1 text-[10px] font-extrabold uppercase tracking-[0.2em] text-gold/70",
              i === 0 ? "pt-1" : "pt-4",
              rail && "sidebar-label",
            )}
          >
            {section.title}
          </h2>
          {rail && i > 0 && (
            <span
              aria-hidden
              className="sidebar-divider mx-3 my-2 h-px bg-line"
            />
          )}
          {section.items.map((item) => (
            <Link
              key={item.key}
              href={item.href}
              aria-current={item.active ? "page" : undefined}
              onClick={onNavigate}
              onMouseEnter={(e) => tooltip?.show(e.currentTarget, item.label)}
              onMouseLeave={tooltip?.hide}
              onFocus={(e) => tooltip?.show(e.currentTarget, item.label)}
              onBlur={tooltip?.hide}
              className={cn(
                "group/item relative flex min-h-11 items-center gap-3 rounded-control px-3 text-sm font-semibold transition-colors duration-[var(--duration-fast)]",
                item.active
                  ? "bg-gold-soft text-gold"
                  : "text-fg-muted hover:bg-surface-2 hover:text-fg",
              )}
            >
              {/* Indicador de acceso activo: filete rojo a la izquierda */}
              <span
                aria-hidden
                className={cn(
                  "absolute inset-y-2 left-0 w-[3px] rounded-full bg-primary transition-transform duration-[var(--duration-base)]",
                  item.active ? "scale-y-100" : "scale-y-0",
                )}
              />
              <item.icon
                className={cn(
                  "size-5 shrink-0",
                  item.active
                    ? "text-gold"
                    : "text-fg-subtle group-hover/item:text-fg",
                )}
                strokeWidth={item.active ? 2.3 : 1.8}
                aria-hidden
              />
              <span className={cn("truncate", rail && "sidebar-label")}>
                {item.label}
              </span>
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}

/** Acciones de cuenta (ver tienda, contraseña, salir) con iconos. */
function AccountActions({
  account,
  signOutAction,
  mode,
  tooltip,
}: {
  account: string;
  signOutAction: () => Promise<void>;
  mode: "rail" | "drawer";
  tooltip?: ReturnType<typeof useTooltip>;
}) {
  const rail = mode === "rail";
  const itemCls =
    "flex min-h-11 w-full items-center gap-3 rounded-control px-3 text-left text-sm text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg";
  const tipProps = (label: string) => ({
    onMouseEnter: (e: React.MouseEvent<HTMLElement>) =>
      tooltip?.show(e.currentTarget, label),
    onMouseLeave: tooltip?.hide,
    onFocus: (e: React.FocusEvent<HTMLElement>) =>
      tooltip?.show(e.currentTarget, label),
    onBlur: tooltip?.hide,
  });
  const initials = account
    .split("·")[0]
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
  return (
    <div className="flex flex-col gap-0.5 border-t border-line pt-3">
      <div
        className="flex min-h-11 items-center gap-3 px-3"
        {...tipProps(account)}
        tabIndex={rail ? -1 : undefined}
      >
        <span
          aria-hidden
          className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[11px] font-extrabold text-gold ring-1 ring-gold/30"
        >
          {initials || "?"}
        </span>
        <span
          className={cn(
            "truncate text-xs text-fg-subtle",
            rail && "sidebar-label",
          )}
        >
          {account}
        </span>
      </div>
      <Link
        href="/"
        target="_blank"
        className={itemCls}
        {...tipProps("Ver tienda")}
      >
        <ExternalLink
          className="size-5 shrink-0"
          aria-hidden
          strokeWidth={1.8}
        />
        <span className={cn(rail && "sidebar-label")}>Ver tienda</span>
      </Link>
      <Link
        href="/cambiar-contrasena"
        className={itemCls}
        {...tipProps("Cambiar contraseña")}
      >
        <KeyRound className="size-5 shrink-0" aria-hidden strokeWidth={1.8} />
        <span className={cn(rail && "sidebar-label")}>Cambiar contraseña</span>
      </Link>
      <form action={signOutAction}>
        <button
          type="submit"
          className={itemCls}
          {...tipProps("Cerrar sesión")}
        >
          <LogOut className="size-5 shrink-0" aria-hidden strokeWidth={1.8} />
          <span className={cn(rail && "sidebar-label")}>Cerrar sesión</span>
        </button>
      </form>
    </div>
  );
}

// --- Barra lateral de tablet y escritorio -----------------------------------

const desktopQuery = "(min-width: 1024px)";
function useIsDesktop(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(desktopQuery);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia(desktopQuery).matches,
    () => true, // en servidor se asume escritorio; el CSS manda en el primer pintado
  );
}

/**
 * Barra lateral (≥768 px). `initialCollapsed` viene de la cookie, leída en
 * el servidor. `brand` es la marca (logo + nombre) renderizada en servidor.
 */
export function AdminSidebar({
  roles,
  account,
  brand,
  signOutAction,
  initialCollapsed,
}: {
  roles: StaffRole[];
  account: string;
  brand: ReactNode;
  signOutAction: () => Promise<void>;
  initialCollapsed: boolean;
}) {
  const pathname = usePathname();
  const sections = useSections(roles);
  const isDesktop = useIsDesktop();
  const [collapsed, setCollapsed] = useState(initialCollapsed); // preferencia de escritorio
  const [tabletOpen, setTabletOpen] = useState(false); // expansión temporal en tablet
  const [openedAt, setOpenedAt] = useState(pathname);
  const panelRef = useRef<HTMLDivElement>(null);

  // En tablet, la barra expandida se cierra al navegar
  if (tabletOpen && openedAt !== pathname) setTabletOpen(false);

  const expanded = isDesktop ? !collapsed : tabletOpen;
  const tooltip = useTooltip(
    () => (panelRef.current?.offsetWidth ?? 999) < 120,
  );

  // Tablet expandida: Escape cierra, el foco queda dentro mientras se superpone
  useFocusTrap(panelRef, !isDesktop && tabletOpen, {
    onEscape: () => setTabletOpen(false),
  });

  // Si se pasa de tablet a escritorio con la barra abierta, se olvida esa expansión temporal
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reacción a un cambio de tamaño de ventana
    if (isDesktop) setTabletOpen(false);
  }, [isDesktop]);

  const toggle = () => {
    tooltip.hide();
    if (isDesktop) {
      const next = !collapsed;
      setCollapsed(next);
      document.cookie = `${SIDEBAR_COOKIE}=${next ? "collapsed" : "expanded"}; path=/; max-age=31536000; samesite=lax`;
    } else {
      setOpenedAt(pathname);
      setTabletOpen((v) => !v);
    }
  };

  // Modo caja: pantalla enfocada, sin barra lateral (tiene su propio «← Panel»)
  if (pathname.startsWith("/admin/caja")) return tooltip.node;

  return (
    <>
      {/* Fondo semitransparente cuando en tablet se expande sobre el contenido */}
      {!isDesktop && tabletOpen && (
        <button
          type="button"
          tabIndex={-1}
          aria-label="Contraer menú"
          onClick={() => setTabletOpen(false)}
          className="fixed inset-0 z-[35] hidden animate-[fade-in_160ms_ease-out] bg-black/50 md:block lg:hidden"
        />
      )}
      {/*
        El contenedor reserva el ancho en el flujo (el contenido se adapta).
        La barra es sticky dentro de él: no tapa la franja de entorno de
        arriba y, en tablet, al expandirse sobresale sobre el contenido.
      */}
      <div
        className={cn(
          "relative z-40 hidden shrink-0 transition-[width] duration-[var(--duration-base)] ease-[var(--ease-out)] md:block md:w-[4.5rem]",
          collapsed ? "lg:w-[4.5rem]" : "lg:w-64",
        )}
      >
        <aside
          ref={panelRef}
          id="panel-sidebar"
          data-collapsed={collapsed ? "true" : "false"}
          data-tablet-open={tabletOpen ? "true" : "false"}
          aria-label="Navegación del panel"
          className={cn(
            "sticky top-0 flex h-dvh flex-col border-r border-line bg-surface",
            "transition-[width,box-shadow] duration-[var(--duration-base)] ease-[var(--ease-out)]",
            // Ancho: tablet compacta salvo que se expanda; escritorio según preferencia
            tabletOpen ? "md:w-64 md:shadow-lift" : "md:w-[4.5rem]",
            collapsed
              ? "lg:w-[4.5rem] lg:shadow-none"
              : "lg:w-64 lg:shadow-none",
          )}
        >
          <div className="flex h-16 shrink-0 items-center overflow-hidden border-b border-line px-4">
            {brand}
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overflow-x-hidden px-2.5 py-4 [scrollbar-width:thin]">
            <NavTree sections={sections} mode="rail" tooltip={tooltip} />
            <div className="mt-auto">
              <AccountActions
                account={account}
                signOutAction={signOutAction}
                mode="rail"
                tooltip={tooltip}
              />
            </div>
          </div>

          <div className="shrink-0 border-t border-line p-2.5">
            <button
              type="button"
              onClick={toggle}
              aria-expanded={expanded}
              aria-controls="panel-sidebar"
              onMouseEnter={(e) =>
                tooltip.show(
                  e.currentTarget,
                  expanded ? "Contraer menú" : "Expandir menú",
                )
              }
              onMouseLeave={tooltip.hide}
              onFocus={(e) =>
                tooltip.show(
                  e.currentTarget,
                  expanded ? "Contraer menú" : "Expandir menú",
                )
              }
              onBlur={tooltip.hide}
              className="flex min-h-11 w-full items-center gap-3 rounded-control px-3 text-sm font-semibold text-fg-muted transition-colors hover:bg-surface-2 hover:text-gold"
            >
              {expanded ? (
                <ChevronsLeft className="size-5 shrink-0" aria-hidden />
              ) : (
                <ChevronsRight className="size-5 shrink-0" aria-hidden />
              )}
              <span className="sidebar-label">
                {expanded ? "Contraer menú" : "Expandir menú"}
              </span>
            </button>
          </div>
        </aside>
      </div>
      {tooltip.node}
    </>
  );
}

// --- Título de la sección actual -------------------------------------------

/** «Catálogo / Productos»: sección activa, sobre el contenido (tablet y escritorio). */
export function AdminSectionTitle({ roles }: { roles: StaffRole[] }) {
  const { group, label } = activeAdminSection(usePathname(), roles);
  return (
    <p className="hidden items-center gap-2 pb-4 text-xs font-bold uppercase tracking-[0.18em] text-fg-subtle md:flex">
      <span>{group}</span>
      <span aria-hidden className="text-line-strong">
        /
      </span>
      <span className="text-gold">{label}</span>
    </p>
  );
}

// --- Teléfono ---------------------------------------------------------------

/**
 * Teléfono: botón «Menú» de la barra superior (la sección actual se anuncia
 * a lectores de pantalla; el título de la página ya la muestra) que
 * abre el menú superpuesto (mismos accesos y categorías). Se cierra al
 * elegir una sección, con Escape o al pulsar fuera; el fondo no se desplaza.
 */
export function AdminMobileNav({
  roles,
  account,
  signOutAction,
}: {
  roles: StaffRole[];
  account: string;
  signOutAction: () => Promise<void>;
}) {
  const pathname = usePathname();
  const sections = useSections(roles);
  const [open, setOpen] = useState(false);
  const [openedAt, setOpenedAt] = useState(pathname);
  const panelRef = useRef<HTMLDivElement>(null);
  if (open && openedAt !== pathname) setOpen(false);
  useFocusTrap(panelRef, open, { onEscape: () => setOpen(false) });

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const { label } = activeAdminSection(pathname, roles);

  return (
    <div className="shrink-0">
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
        <span className="sr-only">. Sección actual: {label}</span>
      </button>
      {open &&
        createPortal(
          <div className="fixed inset-0 z-50 md:hidden">
            <button
              type="button"
              tabIndex={-1}
              aria-label="Cerrar menú"
              className="absolute inset-0 animate-[fade-in_200ms_ease-out] bg-black/80 backdrop-blur-sm"
              onClick={() => setOpen(false)}
            />
            <div
              id="panel-menu-movil"
              ref={panelRef}
              role="dialog"
              aria-modal="true"
              aria-label="Menú del panel"
              className="absolute inset-y-0 left-0 flex w-[min(20rem,88vw)] animate-[slide-in-left_260ms_var(--ease-out)] flex-col gap-4 overflow-y-auto border-r border-line bg-surface px-2.5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-4"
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
              {/* Cerrar también al elegir la sección en la que ya estás */}
              <NavTree
                sections={sections}
                mode="drawer"
                onNavigate={() => setOpen(false)}
              />
              <div className="mt-auto">
                <AccountActions
                  account={account}
                  signOutAction={signOutAction}
                  mode="drawer"
                />
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
