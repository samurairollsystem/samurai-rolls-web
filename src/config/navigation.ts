import { isActivePath } from "@/lib/paths";
import type { StaffRole } from "@/types/auth";

/**
 * Navegación centralizada. Los menús de la tienda y del panel se
 * generan desde aquí; para agregar o renombrar una sección no hace
 * falta tocar los componentes de layout.
 */
export type NavItem = { href: string; label: string };

export const storeNav: NavItem[] = [
  { href: "/menu", label: "Menú" },
  { href: "/combos", label: "Combos" },
  { href: "/promociones", label: "Promociones" },
  { href: "/#contacto", label: "Contacto" },
];

/** Cookie con la preferencia de la barra lateral del panel ("collapsed" | "expanded"). */
export const SIDEBAR_COOKIE = "admin_sidebar";

export type AdminModuleStatus = "ready" | "planned";

export type AdminGroup = "operaciones" | "catalogo" | "marketing" | "administracion" | "configuracion";

export type AdminModule = {
  slug: string;
  label: string;
  description: string;
  /** Roles que ven el acceso en el menú. La autorización real está en servidor (requireStaff) y en RLS. */
  roles: StaffRole[];
  group: AdminGroup;
  status: AdminModuleStatus;
  /** Etapa del plan en la que se construye (si aún no está lista) */
  stage?: number;
  /** Otras rutas que pertenecen a este acceso (sus pestañas) */
  includes?: string[];
};

/** Categorías de la barra lateral, en orden. «General» (Dashboard) va aparte, arriba. */
export const adminGroups: Record<AdminGroup, string> = {
  operaciones: "Operaciones",
  catalogo: "Catálogo",
  marketing: "Marketing",
  administracion: "Administración",
  configuracion: "Configuración",
};

/**
 * Accesos del panel. Cada uno apunta a una página que existe; los
 * «planned» no salen en el menú (muestran «próximamente» si se visitan).
 * Pagos y entrega son una sola página (/admin/ventas): un solo acceso.
 */
export const adminModules: AdminModule[] = [
  { slug: "caja", label: "Caja", group: "operaciones", roles: ["admin", "cashier"], status: "ready",
    description: "Modo caja: verificar pagos, cocina y despacho en una sola pantalla, con botones grandes." },
  { slug: "pedidos", label: "Pedidos", group: "operaciones", roles: ["admin", "cashier", "kitchen"], status: "ready",
    includes: ["/admin/pagos"],
    description: "Pedidos entrantes, verificación de pagos, estados e historial." },
  { slug: "impresion", label: "Impresión", group: "operaciones", roles: ["admin", "cashier", "kitchen"], status: "ready",
    description: "Comandas y comprobantes en la impresora térmica." },
  { slug: "productos", label: "Productos", group: "catalogo", roles: ["admin"], status: "ready",
    description: "Platos del menú: precios, fotos y disponibilidad." },
  { slug: "categorias", label: "Categorías", group: "catalogo", roles: ["admin"], status: "ready",
    description: "Secciones del menú y su orden." },
  { slug: "combos", label: "Combos", group: "catalogo", roles: ["admin"], status: "ready",
    description: "Combos armados con varios platos." },
  { slug: "promociones", label: "Promociones", group: "marketing", roles: ["admin"], status: "ready",
    description: "Ofertas y precios especiales." },
  { slug: "biblioteca", label: "Multimedia", group: "marketing", roles: ["admin"], status: "ready",
    includes: ["/admin/banners"],
    description: "Imágenes de la marca y la tienda, y los banners de inicio." },
  { slug: "usuarios", label: "Usuarios", group: "administracion", roles: ["admin"], status: "ready",
    description: "Cuentas del personal y qué puede ver cada una." },
  { slug: "ventas", label: "Pagos y entrega", group: "administracion", roles: ["admin"], status: "ready",
    description: "Abrir la tienda, monedas, tasa BCV, métodos de pago y zonas de delivery." },
  { slug: "entregas", label: "Entregas", group: "administracion", roles: ["admin"], status: "ready",
    description: "Motor de delivery: zonas con cobertura, tarifas, recargos, punto de despacho y calculadora." },
  { slug: "configuracion", label: "Marca y contacto", group: "configuracion", roles: ["admin"], status: "ready",
    description: "Logotipo, favicon, portada, datos de contacto y horario." },
  // Próximas etapas (no aparecen en el menú)
  { slug: "repartidores", label: "Repartidores", group: "operaciones", roles: ["admin"], status: "planned", stage: 3,
    description: "Asignación de pedidos y registro de entregas." },
  { slug: "clientes", label: "Clientes", group: "administracion", roles: ["admin"], status: "planned", stage: 3,
    description: "Datos de contacto e historial de pedidos por cliente." },
  { slug: "liquidaciones", label: "Liquidaciones", group: "administracion", roles: ["admin"], status: "planned", stage: 3,
    description: "Cierre diario de cada repartidor." },
  { slug: "gastos", label: "Gastos", group: "administracion", roles: ["admin"], status: "planned", stage: 3,
    description: "Registro de egresos del local." },
  { slug: "reportes", label: "Reportes", group: "administracion", roles: ["admin"], status: "planned", stage: 3,
    description: "Ventas, platos más pedidos y rendimiento por período." },
];

export function getAdminModule(slug: string): AdminModule | undefined {
  return adminModules.find((m) => m.slug === slug);
}

/** Módulos que ve un rol en el menú (solo los listos). */
export function visibleAdminModules(roles: StaffRole[]): AdminModule[] {
  return adminModules.filter((m) => m.status === "ready" && m.roles.some((r) => roles.includes(r)));
}

/** ¿La ruta actual pertenece a este acceso (o a una de sus pestañas)? */
export function adminModuleActive(pathname: string, m: AdminModule): boolean {
  return [`/admin/${m.slug}`, ...(m.includes ?? [])].some((href) => isActivePath(pathname, href));
}

/** Acceso activo y su categoría, para el título de la sección actual. */
export function activeAdminSection(pathname: string, roles: StaffRole[]): { group: string; label: string } {
  if (pathname === "/admin") return { group: "General", label: "Dashboard" };
  const m = visibleAdminModules(roles).find((mod) => adminModuleActive(pathname, mod));
  return m ? { group: adminGroups[m.group], label: m.label } : { group: "Panel", label: "Panel" };
}

/** exact: la pestaña solo se marca en su ruta exacta (p. ej. el resumen de un módulo con subpáginas). */
export type AdminTab = { href: string; label: string; roles: StaffRole[]; exact?: boolean };

/** Pestañas dentro de cada módulo agrupado. */
export const adminSections = {
  pedidos: [
    { href: "/admin/pedidos", label: "Pedidos", roles: ["admin", "cashier", "kitchen"] },
    { href: "/admin/pagos", label: "Verificar pagos", roles: ["admin", "cashier"] },
  ],
  productos: [
    { href: "/admin/productos", label: "Platos", roles: ["admin"] },
    { href: "/admin/categorias", label: "Categorías", roles: ["admin"] },
    { href: "/admin/combos", label: "Combos", roles: ["admin"] },
    { href: "/admin/promociones", label: "Promociones", roles: ["admin"] },
  ],
  biblioteca: [
    { href: "/admin/biblioteca", label: "Imágenes", roles: ["admin"] },
    { href: "/admin/banners", label: "Banners", roles: ["admin"] },
  ],
  entregas: [
    { href: "/admin/entregas", label: "Resumen", roles: ["admin"], exact: true },
    { href: "/admin/entregas/zonas", label: "Zonas", roles: ["admin"] },
    { href: "/admin/entregas/cobertura", label: "Cobertura", roles: ["admin"] },
    { href: "/admin/entregas/tarifas", label: "Tarifas", roles: ["admin"] },
    { href: "/admin/entregas/recargos", label: "Recargos", roles: ["admin"] },
    { href: "/admin/entregas/despacho", label: "Despacho y proveedor", roles: ["admin"] },
    { href: "/admin/entregas/calculadora", label: "Calculadora", roles: ["admin"] },
  ],
} satisfies Record<string, AdminTab[]>;
