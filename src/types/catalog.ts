/** Precio expresado en ambas monedas admitidas. Montos en unidades enteras
 *  mínimas (centavos) para evitar errores de coma flotante. */
export type Money = {
  usdCents: number;
  vesCents: number;
};

export type Category = {
  id: string;
  slug: string;
  name: string;
  description: string;
  sortOrder: number;
};

export type ProductKind = "item" | "combo";

export type Product = {
  id: string;
  slug: string;
  categoryId: string;
  kind: ProductKind;
  name: string;
  description: string;
  /** Piezas o unidades que trae el plato */
  pieces?: number;
  price: Money;
  /** Precio antes de la promoción, si aplica */
  compareAtPrice?: Money;
  imageUrl?: string;
  tags: string[];
  isAvailable: boolean;
  isFeatured: boolean;
  /** Para combos: productos incluidos */
  includes?: { productId: string; quantity: number }[];
};

export type Promotion = {
  id: string;
  slug: string;
  title: string;
  description: string;
  productIds: string[];
  startsAt: string;
  endsAt: string;
};
