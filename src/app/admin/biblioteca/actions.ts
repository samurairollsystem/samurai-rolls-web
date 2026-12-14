"use server";

/**
 * Acciones de la Biblioteca multimedia.
 * ---------------------------------------------------------------
 * Flujo de subida (el archivo NO pasa por nuestro servidor, así no
 * choca con el límite de 4,5 MB de las funciones de Vercel):
 *   1. prepareUpload   → valida, genera una ruta única y una URL firmada.
 *   2. el navegador sube el archivo directo a Supabase Storage (con progreso).
 *   3. finalizeUpload  → verifica en Storage tamaño y tipo REALES y
 *                        registra la fila en media_assets.
 * Sustituir = mismo flujo, pero se actualiza la fila existente (mismo id),
 * así todo lo que usa la imagen cambia a la vez, sin tocar código.
 */
import { randomUUID } from "node:crypto";
import { updateTag } from "next/cache";
import { z } from "zod";
import { authorizeAction } from "@/lib/auth";
import { getPublicEnv } from "@/lib/env";
import {
  ALLOWED_IMAGE_TYPES,
  EXTENSION_BY_TYPE,
  isAllowedImageType,
  MAX_IMAGE_BYTES,
  UPLOAD_BUCKET,
  MEDIA_FOLDERS,
} from "@/lib/media";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { MEDIA_ASSET_COLS, toAdminAsset, type AdminMediaAsset } from "@/services/admin/media.admin";
import { MEDIA_DEPENDENT_TAGS } from "@/services/cache-tags";

type Fail = { ok: false; error: string };
type Ok<T> = { ok: true } & T;

const folderSchema = z.enum(MEDIA_FOLDERS);
const PATH_RE = /^(brand-assets|product-images|category-images|promotional-banners|homepage-media)\/\d{4}\/[0-9a-f-]{36}\.(jpg|png|webp|avif)$/;

const dimensions = {
  width: z.number().int().min(1).max(20000),
  height: z.number().int().min(1).max(20000),
};

async function adminContext(): Promise<Fail | { supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>; url: string }> {
  const env = getPublicEnv();
  if (!env) return { ok: false, error: "Supabase no está configurado." };
  const auth = await authorizeAction(["admin"]);
  if ("error" in auth) return { ok: false, error: auth.error };
  return { supabase: await createSupabaseServerClient(), url: env.NEXT_PUBLIC_SUPABASE_URL };
}

function invalidateStore() {
  for (const tag of MEDIA_DEPENDENT_TAGS) updateTag(tag);
}

/** Paso 1: ruta única + URL firmada de subida (válida 2 h, de un solo uso). */
export async function prepareUpload(input: {
  folder: string;
  mimeType: string;
  sizeBytes: number;
}): Promise<Ok<{ path: string; signedUrl: string }> | Fail> {
  const ctx = await adminContext();
  if ("ok" in ctx) return ctx;

  const parsed = z
    .object({
      folder: folderSchema,
      mimeType: z.enum(ALLOWED_IMAGE_TYPES, { error: "Formato no admitido. Usa JPG, PNG, WebP o AVIF." }),
      sizeBytes: z.number().int().positive().max(MAX_IMAGE_BYTES, { error: "La imagen supera 5 MB." }),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Archivo no válido." };

  const { folder, mimeType } = parsed.data;
  const path = `${folder}/${new Date().getUTCFullYear()}/${randomUUID()}.${EXTENSION_BY_TYPE[mimeType]}`;

  const { data, error } = await ctx.supabase.storage.from(UPLOAD_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return { ok: false, error: "No se pudo preparar la subida. Revisa tu conexión e inténtalo de nuevo." };
  return { ok: true, path, signedUrl: data.signedUrl };
}

/** Lee del propio Storage el tamaño y tipo reales del archivo subido. */
async function verifyStoredObject(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  path: string,
): Promise<Fail | { mimeType: (typeof ALLOWED_IMAGE_TYPES)[number]; sizeBytes: number }> {
  const { data, error } = await supabase.storage.from(UPLOAD_BUCKET).info(path);
  if (error || !data) return { ok: false, error: "El archivo no llegó a Storage. Vuelve a subirlo." };
  const mimeType = String(data.contentType ?? "");
  const sizeBytes = Number(data.size ?? 0);
  if (!isAllowedImageType(mimeType) || sizeBytes <= 0 || sizeBytes > MAX_IMAGE_BYTES) {
    await supabase.storage.from(UPLOAD_BUCKET).remove([path]);
    return { ok: false, error: "El archivo no es una imagen admitida (JPG, PNG, WebP o AVIF de hasta 5 MB)." };
  }
  return { mimeType, sizeBytes };
}

const finalizeSchema = z.object({
  path: z.string().regex(PATH_RE),
  ...dimensions,
  altText: z.string().trim().max(300).default(""),
  originalFilename: z.string().trim().max(255).default(""),
});

/** Paso 3 (nueva imagen): registra la fila en media_assets. */
export async function finalizeUpload(input: z.input<typeof finalizeSchema>): Promise<Ok<{ asset: AdminMediaAsset }> | Fail> {
  const ctx = await adminContext();
  if ("ok" in ctx) return ctx;
  const parsed = finalizeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Datos de la imagen no válidos." };
  const { path, width, height, altText, originalFilename } = parsed.data;

  const stored = await verifyStoredObject(ctx.supabase, path);
  if ("ok" in stored) return stored;

  const { data, error } = await ctx.supabase
    .from("media_assets")
    .insert({
      bucket: UPLOAD_BUCKET,
      folder: path.split("/")[0] as (typeof MEDIA_FOLDERS)[number],
      storage_path: path,
      mime_type: stored.mimeType,
      size_bytes: stored.sizeBytes,
      width,
      height,
      alt_text: altText,
      original_filename: originalFilename,
    })
    .select(MEDIA_ASSET_COLS)
    .single();

  if (error || !data) {
    await ctx.supabase.storage.from(UPLOAD_BUCKET).remove([path]); // sin huérfanos
    return { ok: false, error: "No se pudo registrar la imagen en la biblioteca." };
  }
  return { ok: true, asset: toAdminAsset(ctx.url, data) };
}

const replaceSchema = finalizeSchema.omit({ altText: true }).extend({ id: z.uuid() });

/** Paso 3 (sustitución): misma fila, archivo nuevo. Borra el archivo anterior. */
export async function finalizeReplace(input: z.input<typeof replaceSchema>): Promise<Ok<{ asset: AdminMediaAsset }> | Fail> {
  const ctx = await adminContext();
  if ("ok" in ctx) return ctx;
  const parsed = replaceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Datos de la imagen no válidos." };
  const { id, path, width, height, originalFilename } = parsed.data;

  const { data: current } = await ctx.supabase.from("media_assets").select("storage_path, folder, bucket").eq("id", id).single();
  if (!current) {
    await ctx.supabase.storage.from(UPLOAD_BUCKET).remove([path]);
    return { ok: false, error: "La imagen que quieres sustituir ya no existe." };
  }
  if (path.split("/")[0] !== current.folder) {
    await ctx.supabase.storage.from(UPLOAD_BUCKET).remove([path]);
    return { ok: false, error: "La sustitución debe quedar en la misma carpeta." };
  }

  const stored = await verifyStoredObject(ctx.supabase, path);
  if ("ok" in stored) return stored;

  const { data, error } = await ctx.supabase
    .from("media_assets")
    .update({ bucket: UPLOAD_BUCKET, storage_path: path, mime_type: stored.mimeType, size_bytes: stored.sizeBytes, width, height, original_filename: originalFilename })
    .eq("id", id)
    .select(MEDIA_ASSET_COLS)
    .single();

  if (error || !data) {
    await ctx.supabase.storage.from(UPLOAD_BUCKET).remove([path]);
    return { ok: false, error: "No se pudo sustituir la imagen. La anterior sigue publicada." };
  }

  // La fila ya apunta al archivo nuevo: ahora sí es seguro borrar el viejo.
  await ctx.supabase.storage.from(current.bucket).remove([current.storage_path]);
  invalidateStore();
  return { ok: true, asset: toAdminAsset(ctx.url, data) };
}

export async function updateMediaAlt(input: { id: string; altText: string }): Promise<Ok<object> | Fail> {
  const ctx = await adminContext();
  if ("ok" in ctx) return ctx;
  const parsed = z.object({ id: z.uuid(), altText: z.string().trim().max(300) }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "El texto alternativo admite hasta 300 caracteres." };

  const { error } = await ctx.supabase.from("media_assets").update({ alt_text: parsed.data.altText }).eq("id", parsed.data.id);
  if (error) return { ok: false, error: "No se pudo guardar el texto alternativo." };
  invalidateStore();
  return { ok: true };
}

/** Elimina una imagen. Si está en uso, la base de datos lo impide (FK RESTRICT). */
export async function deleteMedia(input: { id: string }): Promise<Ok<object> | Fail> {
  const ctx = await adminContext();
  if ("ok" in ctx) return ctx;
  const parsed = z.object({ id: z.uuid() }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Imagen no válida." };

  const { data: row } = await ctx.supabase.from("media_assets").select("storage_path, bucket").eq("id", parsed.data.id).single();
  if (!row) return { ok: false, error: "La imagen ya no existe." };

  const { error } = await ctx.supabase.from("media_assets").delete().eq("id", parsed.data.id);
  if (error) {
    // 23001 = restrict_violation, 23503 = foreign_key_violation
    if (error.code === "23001" || error.code === "23503") {
      return { ok: false, error: "Esta imagen está en uso. Sustitúyela, o quítala primero de donde se usa." };
    }
    return { ok: false, error: "No se pudo eliminar la imagen." };
  }
  await ctx.supabase.storage.from(row.bucket).remove([row.storage_path]);
  return { ok: true };
}
