/**
 * Servicio de catálogo.
 * ---------------------------------------------------------------
 * Capa de acceso a datos de la tienda. Hoy lee los datos de
 * demostración; en la fase de Catálogo la implementación cambiará
 * a consultas de Supabase sin modificar las firmas ni los componentes.
 *
 * Todas las funciones son async a propósito: así el contrato ya es
 * el mismo que tendrá la versión con base de datos.
 */
import { demoCategories, demoProducts, demoPromotions } from "@/data/demo/catalog";
import type { Category, Product, Promotion } from "@/types/catalog";

export async function listCategories(): Promise<Category[]> {
  return [...demoCategories].sort((a, b) => a.sortOrder - b.sortOrder);
}

export async function getCategoryBySlug(slug: string): Promise<Category | null> {
  return demoCategories.find((c) => c.slug === slug) ?? null;
}

export async function listProducts(filter?: { categoryId?: string; kind?: Product["kind"] }): Promise<Product[]> {
  return demoProducts.filter(
    (p) =>
      (!filter?.categoryId || p.categoryId === filter.categoryId) &&
      (!filter?.kind || p.kind === filter.kind),
  );
}

export async function listFeaturedProducts(): Promise<Product[]> {
  return demoProducts.filter((p) => p.isFeatured && p.isAvailable);
}

export async function getProductBySlug(slug: string): Promise<Product | null> {
  return demoProducts.find((p) => p.slug === slug) ?? null;
}

/** Resuelve varios productos por id preservando el orden de entrada. O(n + m). */
export async function getProductsByIds(ids: string[]): Promise<Product[]> {
  const byId = new Map(demoProducts.map((p) => [p.id, p]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}

/**
 * Promociones vigentes. Con Supabase, la vigencia se filtrará en la
 * consulta (now() del servidor de BD). Con datos demo, si no se pasa
 * fecha se devuelven todas, para no depender del reloj en el prerender.
 */
export async function listActivePromotions(now?: Date): Promise<Promotion[]> {
  if (!now) return demoPromotions;
  const today = now.toISOString().slice(0, 10);
  return demoPromotions.filter((p) => p.startsAt <= today && today <= p.endsAt);
}
