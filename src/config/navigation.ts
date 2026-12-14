import type { StaffRole } from "@/types/auth";

/**
 * Navegación centralizada. Los menús de la tienda y del panel se
 * generan desde aquí; para agregar o renombrar una sección no hace
 * falta tocar los componentes de layout.
 */
export type NavItem = {
  href: string;
  label: string;
};

export const storeNav: NavItem[] = [
  { href: "/menu", label: "Menú" },
  { href: "/combos", label: "Combos" },
  { href: "/promociones", label: "Promociones" },
];

export type AdminModuleStatus = "ready" | "planned";

export type AdminModule = {
  slug: string;
  label: string;
  description: string;
  /** Roles con acceso. El control real se hará en servidor + RLS. */
  roles: StaffRole[];
  group: "operacion" | "catalogo" | "finanzas" | "sistema";
  status: AdminModuleStatus;
};

export const adminGroups: Record<AdminModule["group"], string> = {
  operacion: "Operación",
  catalogo: "Catálogo",
  finanzas: "Finanzas",
  sistema: "Sistema",
};

export const adminModules: AdminModule[] = [
  { slug: "pedidos", label: "Pedidos", group: "operacion", roles: ["admin", "cashier", "kitchen"], status: "planned",
    description: "Pedidos entrantes, su estado y su historial." },
  { slug: "pagos", label: "Verificación de pagos", group: "operacion", roles: ["admin", "cashier"], status: "planned",
    description: "Revisión manual de comprobantes: aprobar o rechazar cada pago." },
  { slug: "delivery", label: "Delivery", group: "operacion", roles: ["admin", "cashier"], status: "planned",
    description: "Zonas, tarifas fijas y costos manuales de envío." },
  { slug: "repartidores", label: "Repartidores", group: "operacion", roles: ["admin", "cashier", "courier"], status: "planned",
    description: "Asignación de pedidos y registro de entregas." },
  { slug: "impresion", label: "Impresión", group: "operacion", roles: ["admin", "cashier", "kitchen"], status: "planned",
    description: "Cola de comandas y comprobantes de la impresora térmica." },
  { slug: "productos", label: "Productos", group: "catalogo", roles: ["admin"], status: "planned",
    description: "Platos, combos, precios en USD y Bs. y disponibilidad." },
  { slug: "categorias", label: "Categorías", group: "catalogo", roles: ["admin"], status: "planned",
    description: "Secciones del menú y su orden." },
  { slug: "banners", label: "Banners", group: "catalogo", roles: ["admin"], status: "planned",
    description: "Imágenes y mensajes de la página de inicio." },
  { slug: "clientes", label: "Clientes", group: "catalogo", roles: ["admin", "cashier"], status: "planned",
    description: "Datos de contacto e historial de pedidos por cliente." },
  { slug: "liquidaciones", label: "Liquidaciones", group: "finanzas", roles: ["admin"], status: "planned",
    description: "Cierre diario de cada repartidor." },
  { slug: "gastos", label: "Gastos", group: "finanzas", roles: ["admin"], status: "planned",
    description: "Registro de egresos del local." },
  { slug: "reportes", label: "Reportes", group: "finanzas", roles: ["admin"], status: "planned",
    description: "Ventas, productos más pedidos y rendimiento por período." },
  { slug: "configuracion", label: "Configuración", group: "sistema", roles: ["admin"], status: "planned",
    description: "Datos del negocio, tasa de referencia, métodos de pago y usuarios." },
];

export function getAdminModule(slug: string): AdminModule | undefined {
  return adminModules.find((m) => m.slug === slug);
}
