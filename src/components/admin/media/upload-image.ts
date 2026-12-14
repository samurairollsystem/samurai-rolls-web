"use client";

import { finalizeReplace, finalizeUpload, prepareUpload } from "@/app/admin/biblioteca/actions";
import { isAllowedImageType, MAX_IMAGE_BYTES, type MediaFolder } from "@/lib/media";
import type { AdminMediaAsset } from "@/services/admin/media.admin";

export type UploadResult = { ok: true; asset: AdminMediaAsset } | { ok: false; error: string };

/** Validación previa en el navegador (el servidor y Storage vuelven a validar). */
export function validateImageFile(file: File): string | null {
  if (!isAllowedImageType(file.type)) return "Formato no admitido. Usa JPG, PNG, WebP o AVIF.";
  if (file.size > MAX_IMAGE_BYTES) return "La imagen supera 5 MB. Redúcela antes de subirla.";
  return null;
}

/** Dimensiones reales de la imagen, para reservar su espacio en la tienda (sin saltos). */
export async function readImageSize(file: File): Promise<{ width: number; height: number }> {
  try {
    const bitmap = await createImageBitmap(file);
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return size;
  } catch {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        resolve({ width: img.naturalWidth, height: img.naturalHeight });
        URL.revokeObjectURL(url);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("No se pudo leer la imagen. ¿El archivo está dañado?"));
      };
      img.src = url;
    });
  }
}

/** PUT directo a Supabase Storage con progreso (fetch no informa progreso de subida). */
function putWithProgress(url: string, file: File, onProgress?: (fraction: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("content-type", file.type);
    xhr.setRequestHeader("x-upsert", "false");
    // Rutas únicas por archivo: el navegador y la CDN pueden cachear un año
    xhr.setRequestHeader("cache-control", "max-age=31536000");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Storage respondió ${xhr.status}`)));
    xhr.onerror = () => reject(new Error("Se perdió la conexión durante la subida."));
    xhr.send(file);
  });
}

/**
 * Sube una imagen a la biblioteca, o sustituye una existente si se
 * pasa `replaceId`. Devuelve la imagen registrada o un error legible.
 */
export async function uploadImage(options: {
  file: File;
  folder: MediaFolder;
  altText?: string;
  replaceId?: string;
  onProgress?: (fraction: number) => void;
}): Promise<UploadResult> {
  const { file, folder, altText = "", replaceId, onProgress } = options;
  const invalid = validateImageFile(file);
  if (invalid) return { ok: false, error: invalid };

  let size: { width: number; height: number };
  try {
    size = await readImageSize(file);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const prep = await prepareUpload({ folder, mimeType: file.type, sizeBytes: file.size });
  if (!prep.ok) return prep;

  try {
    await putWithProgress(prep.signedUrl, file, onProgress);
  } catch (e) {
    return { ok: false, error: `No se pudo subir: ${(e as Error).message}` };
  }

  const base = { path: prep.path, ...size, originalFilename: file.name.slice(0, 255) };
  return replaceId ? finalizeReplace({ ...base, id: replaceId }) : finalizeUpload({ ...base, altText });
}
