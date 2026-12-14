"use client";

import Image from "next/image";
import { useState } from "react";
import { ImageOff, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MEDIA_FOLDER_LABELS, type MediaFolder } from "@/lib/media";
import { cn } from "@/lib/cn";
import type { AdminMediaAsset } from "@/services/admin/media.admin";
import { Uploader } from "./uploader";

/**
 * Campo de formulario que guarda el id de una imagen de la biblioteca.
 * Permite elegir una existente o subir una nueva en el momento.
 */
export function MediaPicker({
  name,
  label,
  hint,
  assets,
  onAssetsChange,
  defaultFolder,
  initialId,
  aspect = "aspect-square",
  fit = "cover",
}: {
  name: string;
  label: string;
  hint?: string;
  assets: AdminMediaAsset[];
  onAssetsChange: (asset: AdminMediaAsset) => void;
  defaultFolder: MediaFolder;
  initialId: string | null;
  aspect?: string;
  fit?: "cover" | "contain";
}) {
  const [selectedId, setSelectedId] = useState(initialId);
  const [open, setOpen] = useState(false);
  const [folder, setFolder] = useState<MediaFolder | "all">(defaultFolder);
  const selected = assets.find((a) => a.id === selectedId);
  const list = assets.filter((a) => folder === "all" || a.folder === folder);

  return (
    <div className="flex flex-col gap-2">
      <input type="hidden" name={name} value={selectedId ?? ""} />
      <span className="text-sm font-semibold">{label}</span>
      <div className={cn("relative w-full max-w-56 overflow-hidden rounded-card bg-bg ring-1 ring-line", aspect)}>
        {selected ? (
          <Image src={selected.url} alt={selected.altText} fill sizes="224px" className={fit === "contain" ? "object-contain p-2" : "object-cover"} />
        ) : (
          <span className="flex h-full flex-col items-center justify-center gap-1 text-xs text-fg-subtle">
            <ImageOff className="size-5" aria-hidden /> Sin imagen
          </span>
        )}
      </div>
      {hint && <p className="text-xs text-fg-subtle">{hint}</p>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
          {selected ? "Cambiar" : "Elegir imagen"}
        </Button>
        {selected && (
          <Button size="sm" variant="ghost" onClick={() => setSelectedId(null)}>
            Quitar
          </Button>
        )}
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={label}>
          <button type="button" aria-label="Cerrar" className="absolute inset-0 bg-black/75" onClick={() => setOpen(false)} />
          <div className="relative flex max-h-[92dvh] w-full max-w-3xl flex-col gap-5 overflow-y-auto rounded-t-panel bg-surface p-5 ring-1 ring-line sm:rounded-panel sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="display text-3xl">{label}</h2>
              <button type="button" onClick={() => setOpen(false)} className="inline-flex size-10 items-center justify-center rounded-control text-fg-muted ring-1 ring-inset ring-line-strong">
                <X className="size-4" aria-hidden />
                <span className="sr-only">Cerrar</span>
              </button>
            </div>

            <Uploader
              defaultFolder={defaultFolder}
              lockFolder
              multiple={false}
              onUploaded={(asset) => {
                onAssetsChange(asset);
                setSelectedId(asset.id);
                setOpen(false);
              }}
            />

            <div className="flex flex-wrap gap-2 border-t border-line pt-4">
              {(["all", defaultFolder] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFolder(f)}
                  aria-pressed={folder === f}
                  className={cn("h-9 rounded-full px-3 text-sm font-bold", folder === f ? "bg-gold text-on-gold" : "bg-bg text-fg-muted ring-1 ring-inset ring-line")}
                >
                  {f === "all" ? "Todas" : MEDIA_FOLDER_LABELS[f]}
                </button>
              ))}
            </div>
            {list.length === 0 ? (
              <p className="text-sm text-fg-muted">No hay imágenes aquí todavía. Sube una arriba.</p>
            ) : (
              <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {list.map((a) => (
                  <li key={a.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(a.id);
                        setOpen(false);
                      }}
                      aria-pressed={a.id === selectedId}
                      className={cn("relative block aspect-square w-full overflow-hidden rounded-control bg-bg ring-2", a.id === selectedId ? "ring-gold" : "ring-transparent hover:ring-line-strong")}
                    >
                      <Image src={a.url} alt={a.altText || a.originalFilename} fill sizes="160px" className={fit === "contain" ? "object-contain p-1" : "object-cover"} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
