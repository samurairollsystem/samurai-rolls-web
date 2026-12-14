import "server-only";

import { getPublicEnv } from "@/lib/env";
import { publicMediaUrl } from "@/lib/media";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ProductKind } from "@/types/catalog";

/**
 * Lecturas del catálogo para el panel. A diferencia de catalog.service.ts
 * (tienda, anónimo y cacheado), aquí se usa la sesión del admin: RLS deja
 * ver también lo desactivado, y nada se cachea.
 */

export type AdminCategory = {
  id: string;
  slug: string;
  name: string;
  description: string;
  imageId: string | null;
  imageUrl: string | null;
  sortOrder: number;
  isActive: boolean;
  productCount: number;
};

export type AdminProductSummary = {
  id: string;
  slug: string;
  name: string;
  kind: ProductKind;
  categoryId: string;
  categoryName: string;
  priceUsdCents: number | null;
  priceVesCents: number | null;
  imageUrl: string | null;
  isActive: boolean;
  isAvailable: boolean;
  isFeatured: boolean;
  sortOrder: number;
};

export type AdminProduct = AdminProductSummary & {
  description: string;
  ingredients: string[];
  pieces: number | null;
  compareUsdCents: number | null;
  compareVesCents: number | null;
  tags: string[];
  imageIds: string[];
  components: { itemId: string; quantity: number }[];
};

type MediaJoin = { bucket: string; storage_path: string } | null;

async function client() {
  const env = getPublicEnv();
  if (!env) return null;
  return { supabase: await createSupabaseServerClient(), url: env.NEXT_PUBLIC_SUPABASE_URL };
}

export async function listAdminCategories(): Promise<AdminCategory[]> {
  const c = await client();
  if (!c) return [];
  const { data, error } = await c.supabase
    .from("categories")
    .select("id, slug, name, description, image_id, sort_order, is_active, image:media_assets(bucket, storage_path), products(count)")
    .order("sort_order")
    .order("name")
    .returns<
      { id: string; slug: string; name: string; description: string; image_id: string | null; sort_order: number; is_active: boolean;
        image: MediaJoin; products: { count: number }[] }[]
    >();
  if (error) throw new Error(`No se pudieron leer las categorías: ${error.message}`);
  return (data ?? []).map((r) => ({
    id: r.id,
    slug: r.slug,
    name: r.name,
    description: r.description,
    imageId: r.image_id,
    imageUrl: r.image ? publicMediaUrl(c.url, r.image.bucket, r.image.storage_path) : null,
    sortOrder: r.sort_order,
    isActive: r.is_active,
    productCount: r.products[0]?.count ?? 0,
  }));
}

export async function getAdminCategory(id: string): Promise<AdminCategory | null> {
  return (await listAdminCategories()).find((cat) => cat.id === id) ?? null;
}

const SUMMARY_COLS = `id, slug, name, kind, category_id, price_usd_cents, price_ves_cents, is_active, is_available, is_featured, sort_order,
  category:categories(name), product_images(sort_order, is_primary, media:media_assets(bucket, storage_path))`;

type SummaryRow = {
  id: string; slug: string; name: string; kind: ProductKind; category_id: string;
  price_usd_cents: number | null; price_ves_cents: number | null;
  is_active: boolean; is_available: boolean; is_featured: boolean; sort_order: number;
  category: { name: string } | null;
  product_images: { sort_order: number; is_primary: boolean; media: MediaJoin }[];
};

function toSummary(url: string, r: SummaryRow): AdminProductSummary {
  const first = [...r.product_images].sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order)[0];
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    kind: r.kind,
    categoryId: r.category_id,
    categoryName: r.category?.name ?? "",
    priceUsdCents: r.price_usd_cents,
    priceVesCents: r.price_ves_cents === null ? null : Number(r.price_ves_cents),
    imageUrl: first?.media ? publicMediaUrl(url, first.media.bucket, first.media.storage_path) : null,
    isActive: r.is_active,
    isAvailable: r.is_available,
    isFeatured: r.is_featured,
    sortOrder: r.sort_order,
  };
}

export async function listAdminProducts(kind?: ProductKind): Promise<AdminProductSummary[]> {
  const c = await client();
  if (!c) return [];
  let query = c.supabase.from("products").select(SUMMARY_COLS).order("sort_order").order("name");
  if (kind) query = query.eq("kind", kind);
  const { data, error } = await query.returns<SummaryRow[]>();
  if (error) throw new Error(`No se pudieron leer los productos: ${error.message}`);
  return (data ?? []).map((r) => toSummary(c.url, r));
}

export async function getAdminProduct(id: string): Promise<AdminProduct | null> {
  const c = await client();
  if (!c) return null;
  const { data, error } = await c.supabase
    .from("products")
    .select(
      `${SUMMARY_COLS}, description, ingredients, pieces, compare_usd_cents, compare_ves_cents, tags,
       images:product_images(media_id, sort_order, is_primary),
       combo_components!combo_components_combo_id_fkey(item_id, quantity)`,
    )
    .eq("id", id)
    .maybeSingle<
      SummaryRow & {
        description: string; ingredients: string[]; pieces: number | null;
        compare_usd_cents: number | null; compare_ves_cents: number | null; tags: string[];
        images: { media_id: string; sort_order: number; is_primary: boolean }[];
        combo_components: { item_id: string; quantity: number }[];
      }
    >();
  if (error) throw new Error(`No se pudo leer el producto: ${error.message}`);
  if (!data) return null;
  return {
    ...toSummary(c.url, data),
    description: data.description,
    ingredients: data.ingredients ?? [],
    pieces: data.pieces,
    compareUsdCents: data.compare_usd_cents,
    compareVesCents: data.compare_ves_cents === null ? null : Number(data.compare_ves_cents),
    tags: data.tags ?? [],
    imageIds: [...data.images]
      .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order)
      .map((i) => i.media_id),
    components: data.combo_components.map((cc) => ({ itemId: cc.item_id, quantity: cc.quantity })),
  };
}
