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

export type AdminModuleStatus = "ready" | "planned";

export type AdminModule = {
  slug: string;
  label: string;
  description: string;
  /** Roles con acceso. Se verifica en servidor y en RLS. */
  roles: StaffRole[];
  group: "operacion" | "catalogo" | "finanzas" | "sistema";
  status: AdminModuleStatus;
  /** Etapa del plan en la que se construye (si aún no está lista) */
  stage?: number;
  /** Otras rutas que pertenecen a este módulo (sus pestañas) */
  includes?: string[];
};

export const adminGroups: Record<AdminModule["group"], string> = {
  operacion: "Operación",
  catalogo: "Catálogo",
  finanzas: "Finanzas",
  sistema: "Ajustes",
};

/**
 * Menú simplificado: pocas entradas; cada una agrupa sus funciones en
 * pestañas (ver adminSections). Los módulos «planned» no salen en el menú.
 */
export const adminModules: AdminModule[] = [
  { slug: "pedidos", label: "Pedidos", group: "operacion", roles: ["admin", "cashier", "kitchen"], status: "ready",
    includes: ["/admin/pagos"],
    description: "Pedidos entrantes, verificación de pagos, estados e historial." },
  { slug: "impresion", label: "Impresión", group: "operacion", roles: ["admin", "cashier", "kitchen"], status: "ready",
    description: "Comandas y comprobantes en la impresora térmica." },
  { slug: "productos", label: "Productos", group: "catalogo", roles: ["admin"], status: "ready",
    includes: ["/admin/categorias", "/admin/combos", "/admin/promociones"],
    description: "Platos, categorías, combos y promociones." },
  { slug: "biblioteca", label: "Biblioteca multimedia", group: "catalogo", roles: ["admin"], status: "ready",
    includes: ["/admin/banners"],
    description: "Imágenes de la marca y la tienda, y los banners de inicio." },
  { slug: "ventas", label: "Pagos y entrega", group: "sistema", roles: ["admin"], status: "ready",
    description: "Abrir la tienda, monedas, tasa BCV, métodos de pago y zonas de delivery." },
  { slug: "configuracion", label: "Marca y contacto", group: "sistema", roles: ["admin"], status: "ready",
    description: "Logotipo, favicon, portada, datos de contacto y horario." },
  { slug: "usuarios", label: "Usuarios", group: "sistema", roles: ["admin"], status: "ready",
    description: "Cuentas del personal y qué puede ver cada una." },
  // Próximas etapas (no aparecen en el menú)
  { slug: "repartidores", label: "Repartidores", group: "operacion", roles: ["admin"], status: "planned", stage: 3,
    description: "Asignación de pedidos y registro de entregas." },
  { slug: "clientes", label: "Clientes", group: "catalogo", roles: ["admin"], status: "planned", stage: 3,
    description: "Datos de contacto e historial de pedidos por cliente." },
  { slug: "liquidaciones", label: "Liquidaciones", group: "finanzas", roles: ["admin"], status: "planned", stage: 3,
    description: "Cierre diario de cada repartidor." },
  { slug: "gastos", label: "Gastos", group: "finanzas", roles: ["admin"], status: "planned", stage: 3,
    description: "Registro de egresos del local." },
  { slug: "reportes", label: "Reportes", group: "finanzas", roles: ["admin"], status: "planned", stage: 3,
    description: "Ventas, platos más pedidos y rendimiento por período." },
];

export function getAdminModule(slug: string): AdminModule | undefined {
  return adminModules.find((m) => m.slug === slug);
}

/** Módulos que ve un rol en el menú (solo los listos). */
export function visibleAdminModules(roles: StaffRole[]): AdminModule[] {
  return adminModules.filter((m) => m.status === "ready" && m.roles.some((r) => roles.includes(r)));
}

export type AdminTab = { href: string; label: string; roles: StaffRole[] };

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
} satisfies Record<string, AdminTab[]>;
