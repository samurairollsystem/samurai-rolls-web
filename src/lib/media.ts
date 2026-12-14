import type { MediaRef } from "@/types/catalog";

/**
 * Bucket donde se SUBEN las imágenes nuevas (migración 0600). Las imágenes
 * antiguas pueden seguir en el bucket "media": cada fila guarda el suyo.
 * Las "carpetas" son prefijos de ruta.
 */
export const UPLOAD_BUCKET = "storefront-media";
export const MEDIA_BUCKETS = ["media", "storefront-media"] as const;
export type MediaBucket = (typeof MEDIA_BUCKETS)[number];

export const MEDIA_FOLDERS = [
  "brand-assets",
  "product-images",
  "category-images",
  "promotional-banners",
  "homepage-media",
] as const;
export type MediaFolder = (typeof MEDIA_FOLDERS)[number];

export const MEDIA_FOLDER_LABELS: Record<MediaFolder, string> = {
  "brand-assets": "Marca",
  "product-images": "Productos",
  "category-images": "Categorías",
  "promotional-banners": "Banners y promociones",
  "homepage-media": "Página de inicio",
};

export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"] as const;
export type AllowedImageType = (typeof ALLOWED_IMAGE_TYPES)[number];
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export const EXTENSION_BY_TYPE: Record<AllowedImageType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

export function isAllowedImageType(type: string): type is AllowedImageType {
  return (ALLOWED_IMAGE_TYPES as readonly string[]).includes(type);
}

/** URL pública de un objeto del bucket. Pura: no hace peticiones. */
export function publicMediaUrl(supabaseUrl: string, bucket: string, storagePath: string): string {
  const encoded = storagePath.split("/").map(encodeURIComponent).join("/");
  return `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/public/${encodeURIComponent(bucket)}/${encoded}`;
}

/** Fila de media_assets tal como la devuelve PostgREST */
export type MediaRow = {
  id: string;
  bucket: string;
  storage_path: string;
  alt_text: string;
  width: number;
  height: number;
};

export function toMediaRef(supabaseUrl: string, row: MediaRow | null | undefined): MediaRef | undefined {
  if (!row) return undefined;
  return {
    id: row.id,
    url: publicMediaUrl(supabaseUrl, row.bucket, row.storage_path),
    alt: row.alt_text,
    width: row.width,
    height: row.height,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
