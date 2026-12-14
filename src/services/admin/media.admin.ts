import "server-only";

import { getPublicEnv } from "@/lib/env";
import { publicMediaUrl, type MediaFolder } from "@/lib/media";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Imagen tal como la ve el panel: con metadatos y dónde se usa. */
export type AdminMediaAsset = {
  id: string;
  folder: MediaFolder;
  bucket: string;
  storagePath: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  altText: string;
  originalFilename: string;
  createdAt: string;
  updatedAt: string;
  usageCount: number;
  usedIn: string[];
};

export type MediaAssetRow = {
  id: string;
  bucket: string;
  folder: MediaFolder;
  storage_path: string;
  mime_type: string;
  size_bytes: number;
  width: number;
  height: number;
  alt_text: string;
  original_filename: string;
  created_at: string;
  updated_at: string;
};

export const MEDIA_ASSET_COLS =
  "id, bucket, folder, storage_path, mime_type, size_bytes, width, height, alt_text, original_filename, created_at, updated_at";

export function toAdminAsset(
  supabaseUrl: string,
  row: MediaAssetRow,
  usage?: { usage_count: number; used_in: string[] },
): AdminMediaAsset {
  return {
    id: row.id,
    folder: row.folder,
    bucket: row.bucket,
    storagePath: row.storage_path,
    url: publicMediaUrl(supabaseUrl, row.bucket, row.storage_path),
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    width: row.width,
    height: row.height,
    altText: row.alt_text,
    originalFilename: row.original_filename,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    usageCount: usage?.usage_count ?? 0,
    usedIn: usage?.used_in ?? [],
  };
}

/** Lista la biblioteca (más recientes primero) con su uso. Requiere sesión admin (RLS). */
export async function listMediaAssets(): Promise<AdminMediaAsset[]> {
  const env = getPublicEnv();
  if (!env) return [];
  const supabase = await createSupabaseServerClient();

  const [assets, usage] = await Promise.all([
    supabase.from("media_assets").select(MEDIA_ASSET_COLS).order("created_at", { ascending: false }).limit(1000).returns<MediaAssetRow[]>(),
    supabase.from("media_usage").select("media_id, usage_count, used_in").returns<{ media_id: string; usage_count: number; used_in: string[] }[]>(),
  ]);
  if (assets.error) throw new Error(`No se pudo leer la biblioteca: ${assets.error.message}`);

  const usageById = new Map((usage.data ?? []).map((u) => [u.media_id, u]));
  return (assets.data ?? []).map((row) => toAdminAsset(env.NEXT_PUBLIC_SUPABASE_URL, row, usageById.get(row.id)));
}
