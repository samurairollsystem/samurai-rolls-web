/**
 * Servicio de catálogo de la tienda.
 * ---------------------------------------------------------------
 * Fuente: Supabase (si está configurado) o datos de demostración.
 * El catálogo completo se lee en UNA consulta cacheada y las demás
 * funciones filtran en memoria: un menú de restaurante tiene decenas
 * de platos, no miles, así que O(n) por consulta es despreciable y
 * evita N viajes a la base de datos.
 */
import { cacheLife, cacheTag } from "next/cache";
import { demoCategories, demoProducts, demoPromotions } from "@/data/demo/catalog";
import { getPublicEnv } from "@/lib/env";
import { toMediaRef, type MediaRow } from "@/lib/media";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { CACHE_TAGS } from "@/services/cache-tags";
import type { Banner, BannerPlacement, Catalog, Category, Product, Promotion } from "@/types/catalog";

const MEDIA_COLS = "id, bucket, storage_path, alt_text, width, height";

type CategoryRow = {
  id: string;
  slug: string;
  name: string;
  description: string;
  sort_order: number;
  image: MediaRow | null;
};

type ProductRow = {
  id: string;
  slug: string;
  category_id: string;
  kind: "item" | "combo";
  name: string;
  description: string;
  ingredients: string[];
  pieces: number | null;
  price_usd_cents: number | null;
  price_ves_cents: number | null;
  compare_usd_cents: number | null;
  compare_ves_cents: number | null;
  tags: string[];
  is_available: boolean;
  is_featured: boolean;
  product_images: { sort_order: number; is_primary: boolean; media: MediaRow | null }[];
  combo_components: { item_id: string; quantity: number }[];
};

/**
 * Bs. a mostrar: el precio manual si existe; si no, y la tienda convierte
 * con la tasa oficial, USD × tasa (misma fórmula que create_order()).
 */
function vesOf(manual: number | null, usdCents: number | null, rate: number | null): number | null {
  if (manual !== null) return Number(manual);
  return rate !== null && usdCents !== null ? Math.round(usdCents * rate) : null;
}

function mapProduct(row: ProductRow, url: string, rate: number | null): Product {
  const images = [...row.product_images]
    .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order)
    .flatMap((pi) => toMediaRef(url, pi.media) ?? []);
  return {
    id: row.id,
    slug: row.slug,
    categoryId: row.category_id,
    kind: row.kind,
    name: row.name,
    description: row.description,
    ingredients: row.ingredients ?? [],
    pieces: row.pieces ?? undefined,
    price: { usdCents: row.price_usd_cents, vesCents: vesOf(row.price_ves_cents, row.price_usd_cents, rate) },
    compareAtPrice:
      row.compare_usd_cents !== null || row.compare_ves_cents !== null
        ? {
            usdCents: row.compare_usd_cents,
            vesCents: vesOf(row.compare_ves_cents, row.compare_usd_cents, rate),
          }
        : undefined,
    images,
    tags: row.tags ?? [],
    isAvailable: row.is_available,
    isFeatured: row.is_featured,
    includes: row.combo_components.length ? row.combo_components.map((c) => ({ productId: c.item_id, quantity: c.quantity })) : undefined,
  };
}

export async function getCatalog(): Promise<Catalog> {
  "use cache";
  cacheTag(CACHE_TAGS.catalog, CACHE_TAGS.ordering);

  const env = getPublicEnv();
  const supabase = createSupabasePublicClient();
  if (!env || !supabase) {
    cacheLife("hours");
    return { categories: demoCategories, products: demoProducts };
  }

  const [cats, prods, settings, rateRes] = await Promise.all([
    supabase
      .from("categories")
      .select(`id, slug, name, description, sort_order, image:media_assets(${MEDIA_COLS})`)
      .eq("is_active", true)
      .order("sort_order")
      .returns<CategoryRow[]>(),
    supabase
      .from("products")
      .select(
        `id, slug, category_id, kind, name, description, ingredients, pieces, price_usd_cents, price_ves_cents,
         compare_usd_cents, compare_ves_cents, tags, is_available, is_featured,
         product_images(sort_order, is_primary, media:media_assets(${MEDIA_COLS})),
         combo_components!combo_components_combo_id_fkey(item_id, quantity)`,
      )
      .eq("is_active", true)
      .order("sort_order")
      .returns<ProductRow[]>(),
    supabase.from("store_settings").select("ves_price_policy").maybeSingle(),
    supabase.rpc("current_exchange_rate"),
  ]);

  // Con conversión, la tasa cambia a diario (y la nueva rige desde la
  // medianoche de su fecha valor): el catálogo se renueva cada pocos minutos.
  const converting = settings.data?.ves_price_policy === "convert_from_usd";
  const rawRate = converting && rateRes.data !== null ? Number(rateRes.data) : Number.NaN;
  const rate = rawRate > 0 ? rawRate : null;
  if (converting) cacheLife("minutes");
  else cacheLife("hours");

  if (cats.error || prods.error) {
    console.error("[catálogo] Error leyendo Supabase:", cats.error?.message ?? prods.error?.message);
    return { categories: [], products: [] };
  }

  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const categories: Category[] = (cats.data ?? []).map((c) => ({
    id: c.id,
    slug: c.slug,
    name: c.name,
    description: c.description,
    sortOrder: c.sort_order,
    image: toMediaRef(url, c.image),
  }));
  const activeCategoryIds = new Set(categories.map((c) => c.id));
  const products = (prods.data ?? []).filter((p) => activeCategoryIds.has(p.category_id)).map((p) => mapProduct(p, url, rate));
  return { categories, products };
}

export async function listCategories(): Promise<Category[]> {
  return (await getCatalog()).categories;
}

export async function getCategoryBySlug(slug: string): Promise<Category | null> {
  return (await getCatalog()).categories.find((c) => c.slug === slug) ?? null;
}

export async function listProducts(filter?: { categoryId?: string; kind?: Product["kind"] }): Promise<Product[]> {
  const { products } = await getCatalog();
  return products.filter(
    (p) => (!filter?.categoryId || p.categoryId === filter.categoryId) && (!filter?.kind || p.kind === filter.kind),
  );
}

export async function listFeaturedProducts(): Promise<Product[]> {
  return (await getCatalog()).products.filter((p) => p.isFeatured && p.isAvailable);
}

export async function getProductBySlug(slug: string): Promise<Product | null> {
  return (await getCatalog()).products.find((p) => p.slug === slug) ?? null;
}

/** Resuelve varios productos por id conservando el orden. O(n + m). */
export async function getProductsByIds(ids: string[]): Promise<Product[]> {
  const byId = new Map((await getCatalog()).products.map((p) => [p.id, p]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}

/** Promociones vigentes. La vigencia la decide RLS con el reloj de la BD. */
export async function listActivePromotions(): Promise<Promotion[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(CACHE_TAGS.promotions);

  const env = getPublicEnv();
  const supabase = createSupabasePublicClient();
  if (!env || !supabase) return demoPromotions;

  const { data, error } = await supabase
    .from("promotions")
    .select(`id, slug, title, description, image:media_assets(${MEDIA_COLS}), promotion_products(product_id, sort_order)`)
    .order("sort_order")
    .returns<
      { id: string; slug: string; title: string; description: string; image: MediaRow | null;
        promotion_products: { product_id: string; sort_order: number }[] }[]
    >();
  if (error) {
    console.error("[promociones]", error.message);
    return [];
  }
  return (data ?? []).map((p) => ({
    id: p.id,
    slug: p.slug,
    title: p.title,
    description: p.description,
    image: toMediaRef(env.NEXT_PUBLIC_SUPABASE_URL, p.image),
    productIds: [...p.promotion_products].sort((a, b) => a.sort_order - b.sort_order).map((pp) => pp.product_id),
  }));
}

export async function listBanners(placement: BannerPlacement): Promise<Banner[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(CACHE_TAGS.banners);

  const env = getPublicEnv();
  const supabase = createSupabasePublicClient();
  if (!env || !supabase) return [];

  const { data, error } = await supabase
    .from("banners")
    .select(`id, placement, title, subtitle, cta_label, cta_href, image:media_assets(${MEDIA_COLS})`)
    .eq("placement", placement)
    .order("sort_order")
    .returns<
      { id: string; placement: BannerPlacement; title: string; subtitle: string; cta_label: string; cta_href: string;
        image: MediaRow | null }[]
    >();
  if (error) {
    console.error("[banners]", error.message);
    return [];
  }
  return (data ?? []).flatMap((b) => {
    const image = toMediaRef(env.NEXT_PUBLIC_SUPABASE_URL, b.image);
    return image
      ? [{ id: b.id, placement: b.placement, title: b.title, subtitle: b.subtitle, ctaLabel: b.cta_label, ctaHref: b.cta_href, image }]
      : [];
  });
}
