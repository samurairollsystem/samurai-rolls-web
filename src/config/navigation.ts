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
};

export const adminGroups: Record<AdminModule["group"], string> = {
  operacion: "Operación",
  catalogo: "Catálogo y contenido",
  finanzas: "Finanzas",
  sistema: "Sistema",
};

export const adminModules: AdminModule[] = [
  { slug: "pedidos", label: "Pedidos", group: "operacion", roles: ["admin", "cashier", "kitchen"], status: "planned", stage: 2,
    description: "Pedidos entrantes, su estado y su historial." },
  { slug: "pagos", label: "Verificación de pagos", group: "operacion", roles: ["admin", "cashier"], status: "planned", stage: 2,
    description: "Revisión manual de comprobantes: aprobar o rechazar cada pago." },
  { slug: "repartidores", label: "Repartidores", group: "operacion", roles: ["admin", "cashier", "driver"], status: "planned", stage: 3,
    description: "Asignación de pedidos y registro de entregas." },
  { slug: "zonas-delivery", label: "Zonas de delivery", group: "operacion", roles: ["admin"], status: "planned", stage: 2,
    description: "Zonas con tarifa fija y costos manuales de envío." },
  { slug: "impresion", label: "Impresión", group: "operacion", roles: ["admin", "cashier", "kitchen"], status: "planned", stage: 3,
    description: "Cola de comandas y comprobantes de la impresora térmica." },
  { slug: "biblioteca", label: "Biblioteca multimedia", group: "catalogo", roles: ["admin"], status: "ready",
    description: "Sube, sustituye y organiza todas las imágenes de la marca y la tienda." },
  { slug: "productos", label: "Productos", group: "catalogo", roles: ["admin"], status: "planned", stage: 2,
    description: "Platos, precios en USD y Bs., ingredientes, fotos y disponibilidad." },
  { slug: "categorias", label: "Categorías", group: "catalogo", roles: ["admin"], status: "planned", stage: 2,
    description: "Secciones del menú, su orden y su imagen." },
  { slug: "combos", label: "Combos", group: "catalogo", roles: ["admin"], status: "planned", stage: 2,
    description: "Combos y los platos que incluyen." },
  { slug: "promociones", label: "Promociones", group: "catalogo", roles: ["admin"], status: "planned", stage: 2,
    description: "Promociones con vigencia, imagen y platos asociados." },
  { slug: "banners", label: "Banners", group: "catalogo", roles: ["admin"], status: "planned", stage: 2,
    description: "Banners de la página de inicio: imagen, texto, enlace y orden." },
  { slug: "clientes", label: "Clientes", group: "catalogo", roles: ["admin", "cashier"], status: "planned", stage: 3,
    description: "Datos de contacto e historial de pedidos por cliente." },
  { slug: "liquidaciones", label: "Liquidaciones", group: "finanzas", roles: ["admin"], status: "planned", stage: 3,
    description: "Cierre diario de cada repartidor." },
  { slug: "gastos", label: "Gastos", group: "finanzas", roles: ["admin"], status: "planned", stage: 3,
    description: "Registro de egresos del local." },
  { slug: "reportes", label: "Reportes", group: "finanzas", roles: ["admin"], status: "planned", stage: 3,
    description: "Ventas, platos más pedidos y rendimiento por período." },
  { slug: "configuracion", label: "Marca y contacto", group: "sistema", roles: ["admin"], status: "ready",
    description: "Logotipo, favicon, portada, datos de contacto y horario." },
];

export function getAdminModule(slug: string): AdminModule | undefined {
  return adminModules.find((m) => m.slug === slug);
}
