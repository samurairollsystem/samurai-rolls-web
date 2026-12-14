"use client";

import { useEffect, useId, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatBytes, MEDIA_FOLDER_LABELS, MEDIA_FOLDERS, type MediaFolder } from "@/lib/media";
import type { AdminMediaAsset } from "@/services/admin/media.admin";
import { uploadImage, validateImageFile } from "./upload-image";

type Pending = {
  key: string;
  file: File;
  previewUrl: string;
  altText: string;
  status: "ready" | "uploading" | "done" | "error";
  progress: number;
  error?: string;
};

/**
 * Selector de archivos con vista previa ANTES de subir, texto alternativo
 * por imagen y progreso individual. Funciona en móvil (abre cámara o galería).
 */
export function Uploader({
  defaultFolder = "product-images",
  lockFolder = false,
  multiple = true,
  onUploaded,
}: {
  defaultFolder?: MediaFolder;
  lockFolder?: boolean;
  multiple?: boolean;
  onUploaded: (asset: AdminMediaAsset) => void;
}) {
  const inputId = useId();
  const [folder, setFolder] = useState<MediaFolder>(defaultFolder);
  const [items, setItems] = useState<Pending[]>([]);
  const busy = items.some((i) => i.status === "uploading");

  // Libera las vistas previas al desmontar
  useEffect(() => () => items.forEach((i) => URL.revokeObjectURL(i.previewUrl)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const patch = (key: string, change: Partial<Pending>) =>
    setItems((prev) => prev.map((i) => (i.key === key ? { ...i, ...change } : i)));

  function addFiles(list: FileList | null) {
    if (!list) return;
    const next = Array.from(list).map<Pending>((file) => {
      const error = validateImageFile(file);
      return {
        key: crypto.randomUUID(),
        file,
        previewUrl: URL.createObjectURL(file),
        altText: "",
        status: error ? "error" : "ready",
        progress: 0,
        error: error ?? undefined,
      };
    });
    setItems((prev) => (multiple ? [...prev, ...next] : next.slice(0, 1)));
  }

  function remove(key: string) {
    setItems((prev) => {
      const item = prev.find((i) => i.key === key);
      if (item) URL.revokeObjectURL(item.previewUrl);
      return prev.filter((i) => i.key !== key);
    });
  }

  async function uploadAll() {
    // Secuencial: el progreso se entiende mejor y no satura conexiones móviles
    for (const item of items.filter((i) => i.status === "ready")) {
      patch(item.key, { status: "uploading", progress: 0, error: undefined });
      const res = await uploadImage({
        file: item.file,
        folder,
        altText: item.altText,
        onProgress: (p) => patch(item.key, { progress: p }),
      });
      if (res.ok) {
        patch(item.key, { status: "done", progress: 1 });
        onUploaded(res.asset);
      } else {
        patch(item.key, { status: "error", error: res.error });
      }
    }
    // Quita de la lista las que ya quedaron guardadas
    setItems((prev) => {
      prev.filter((i) => i.status === "done").forEach((i) => URL.revokeObjectURL(i.previewUrl));
      return prev.filter((i) => i.status !== "done");
    });
  }

  const readyCount = items.filter((i) => i.status === "ready").length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        {!lockFolder && (
          <label className="flex flex-col gap-1.5 text-sm font-semibold sm:w-64">
            Carpeta
            <select className="field" value={folder} onChange={(e) => setFolder(e.target.value as MediaFolder)} disabled={busy}>
              {MEDIA_FOLDERS.map((f) => (
                <option key={f} value={f}>
                  {MEDIA_FOLDER_LABELS[f]}
                </option>
              ))}
            </select>
          </label>
        )}
        <label
          htmlFor={inputId}
          className="flex min-h-24 flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-card border-2 border-dashed border-line-strong px-4 py-5 text-center text-sm text-fg-muted hover:border-gold hover:text-fg"
        >
          <ImagePlus className="size-6 text-gold" aria-hidden />
          <span className="font-bold text-fg">Elegir {multiple ? "imágenes" : "imagen"}</span>
          <span>JPG, PNG, WebP o AVIF · hasta 5 MB</span>
          <input
            id={inputId}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            multiple={multiple}
            className="sr-only"
            disabled={busy}
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
      </div>

      {items.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {items.map((item) => (
            <li key={item.key} className="flex gap-3 rounded-card bg-bg p-3 ring-1 ring-line">
              {/* Vista previa local antes de subir */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={item.previewUrl} alt="" className="size-20 shrink-0 rounded-control object-cover" />
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <span className="truncate text-sm font-semibold">{item.file.name}</span>
                  {item.status !== "uploading" && (
                    <button type="button" onClick={() => remove(item.key)} className="shrink-0 text-fg-subtle hover:text-fg">
                      <X className="size-4" aria-hidden />
                      <span className="sr-only">Quitar {item.file.name}</span>
                    </button>
                  )}
                </div>
                <span className="text-xs text-fg-subtle">{formatBytes(item.file.size)}</span>
                {item.status === "error" ? (
                  <p role="alert" className="text-xs text-danger">
                    {item.error}
                  </p>
                ) : item.status === "uploading" ? (
                  <div className="h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={Math.round(item.progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={`Subiendo ${item.file.name}`}>
                    <div className="h-full bg-gold transition-[width]" style={{ width: `${Math.round(item.progress * 100)}%` }} />
                  </div>
                ) : (
                  <input
                    className="field min-h-10 text-sm"
                    placeholder="Describe la foto (texto alternativo)"
                    value={item.altText}
                    maxLength={300}
                    onChange={(e) => patch(item.key, { altText: e.target.value })}
                  />
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {readyCount > 0 && (
        <Button size="lg" onClick={uploadAll} disabled={busy} className="self-start">
          {busy ? "Subiendo…" : `Subir ${readyCount} ${readyCount === 1 ? "imagen" : "imágenes"}`}
        </Button>
      )}
    </div>
  );
}
