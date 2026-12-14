/** Imagen ya resuelta para mostrar (URL pública de Supabase Storage). */
export type MediaRef = {
  id: string;
  url: string;
  alt: string;
  width: number;
  height: number;
};

/**
 * Precio en centavos enteros (sin errores de coma flotante). Cada moneda
 * es independiente y opcional: null = el plato no tiene precio en esa
 * moneda. No se convierte automáticamente (ver store_settings.ves_price_policy).
 */
export type Money = {
  usdCents: number | null;
  vesCents: number | null;
};

export type Category = {
  id: string;
  slug: string;
  name: string;
  description: string;
  sortOrder: number;
  image?: MediaRef;
};

export type ProductKind = "item" | "combo";

export type Product = {
  id: string;
  slug: string;
  categoryId: string;
  kind: ProductKind;
  name: string;
  description: string;
  ingredients: string[];
  pieces?: number;
  price: Money;
  compareAtPrice?: Money;
  /** Primera = fotografía principal */
  images: MediaRef[];
  tags: string[];
  isAvailable: boolean;
  isFeatured: boolean;
  includes?: { productId: string; quantity: number }[];
};

export type Promotion = {
  id: string;
  slug: string;
  title: string;
  description: string;
  productIds: string[];
  image?: MediaRef;
};

export type BannerPlacement = "home_promo" | "editorial";

export type Banner = {
  id: string;
  placement: BannerPlacement;
  title: string;
  subtitle: string;
  ctaLabel: string;
  ctaHref: string;
  image: MediaRef;
};

export type Catalog = {
  categories: Category[];
  products: Product[];
};
