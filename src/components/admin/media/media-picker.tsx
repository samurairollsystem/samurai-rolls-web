"use client";

import Image from "next/image";
import { useState } from "react";
import { ArrowLeft, ArrowRight, ImageOff, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MEDIA_FOLDER_LABELS, type MediaFolder } from "@/lib/media";
import { cn } from "@/lib/cn";
import type { AdminMediaAsset } from "@/services/admin/media.admin";
import { Uploader } from "./uploader";

type DialogProps = {
  label: string;
  assets: AdminMediaAsset[];
  onAssetsChange: (asset: AdminMediaAsset) => void;
  defaultFolder: MediaFolder;
  selectedIds: string[];
  onPick: (id: string) => void;
  onClose: () => void;
  fit?: "cover" | "contain";
};

/** Ventana para elegir una imagen de la biblioteca o subir una nueva. */
export function MediaChooserDialog({ label, assets, onAssetsChange, defaultFolder, selectedIds, onPick, onClose, fit = "cover" }: DialogProps) {
  const [folder, setFolder] = useState<MediaFolder | "all">(defaultFolder);
  const list = assets.filter((a) => folder === "all" || a.folder === folder);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={label}>
      <button type="button" aria-label="Cerrar" className="absolute inset-0 bg-black/75" onClick={onClose} />
      <div className="relative flex max-h-[92dvh] w-full max-w-3xl flex-col gap-5 overflow-y-auto rounded-t-panel bg-surface p-5 ring-1 ring-line sm:rounded-panel sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="display text-3xl">{label}</h2>
          <button type="button" onClick={onClose} className="inline-flex size-10 items-center justify-center rounded-control text-fg-muted ring-1 ring-inset ring-line-strong">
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
            onPick(asset.id);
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
            {list.map((a) => {
              const selected = selectedIds.includes(a.id);
              return (
                <li key={a.id}>
                  <button
                    type="button"
                    onClick={() => onPick(a.id)}
                    aria-pressed={selected}
                    className={cn("relative block aspect-square w-full overflow-hidden rounded-control bg-bg ring-2", selected ? "ring-gold" : "ring-transparent hover:ring-line-strong")}
                  >
                    <Image src={a.url} alt={a.altText || a.originalFilename} fill sizes="160px" className={fit === "contain" ? "object-contain p-1" : "object-cover"} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

/**
 * Campo de formulario que guarda el id de UNA imagen de la biblioteca.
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
  const selected = assets.find((a) => a.id === selectedId);

  return (
    <div className="flex flex-col gap-2">
      <input type="hidden" name={name} value={selectedId ?? ""} />
      <span className="text-sm font-semibold">{label}</span>
      <div className={cn("relative w-full max-w-56 overflow-hidden rounded-card bg-bg ring-1 ring-line xl:max-w-44", aspect)}>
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
        <MediaChooserDialog
          label={label}
          assets={assets}
          onAssetsChange={onAssetsChange}
          defaultFolder={defaultFolder}
          selectedIds={selectedId ? [selectedId] : []}
          fit={fit}
          onClose={() => setOpen(false)}
          onPick={(id) => {
            setSelectedId(id);
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}

/**
 * Varias imágenes ordenadas (p. ej. fotos de un producto). La primera es la
 * principal. Envía un campo oculto `name` por imagen, en orden.
 */
export function MediaListPicker({
  name,
  label,
  hint,
  assets,
  onAssetsChange,
  defaultFolder,
  initialIds,
  max = 8,
}: {
  name: string;
  label: string;
  hint?: string;
  assets: AdminMediaAsset[];
  onAssetsChange: (asset: AdminMediaAsset) => void;
  defaultFolder: MediaFolder;
  initialIds: string[];
  max?: number;
}) {
  const [ids, setIds] = useState(initialIds);
  const [open, setOpen] = useState(false);
  const byId = new Map(assets.map((a) => [a.id, a]));

  const move = (index: number, delta: -1 | 1) =>
    setIds((prev) => {
      const next = [...prev];
      const target = index + delta;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  return (
    <div className="flex flex-col gap-2">
      {ids.map((id) => (
        <input key={id} type="hidden" name={name} value={id} />
      ))}
      <span className="text-sm font-semibold">{label}</span>
      {hint && <p className="text-xs text-fg-subtle">{hint}</p>}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-2">
        {ids.map((id, i) => {
          const asset = byId.get(id);
          return (
            <li key={id} className="flex flex-col gap-2">
              <div className={cn("relative aspect-square overflow-hidden rounded-card bg-bg ring-1", i === 0 ? "ring-gold" : "ring-line")}>
                {asset ? (
                  <Image src={asset.url} alt={asset.altText} fill sizes="200px" className="object-cover" />
                ) : (
                  <span className="flex h-full items-center justify-center text-xs text-fg-subtle">Imagen no disponible</span>
                )}
                {i === 0 && <span className="absolute left-2 top-2 rounded-full bg-gold px-2 py-0.5 text-[11px] font-bold text-on-gold">Principal</span>}
              </div>
              <div className="flex gap-1">
                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="inline-flex size-9 items-center justify-center rounded-control text-fg-muted ring-1 ring-inset ring-line disabled:opacity-30">
                  <ArrowLeft className="size-4" aria-hidden />
                  <span className="sr-only">Mover antes</span>
                </button>
                <button type="button" onClick={() => move(i, 1)} disabled={i === ids.length - 1} className="inline-flex size-9 items-center justify-center rounded-control text-fg-muted ring-1 ring-inset ring-line disabled:opacity-30">
                  <ArrowRight className="size-4" aria-hidden />
                  <span className="sr-only">Mover después</span>
                </button>
                <button type="button" onClick={() => setIds((prev) => prev.filter((x) => x !== id))} className="ml-auto inline-flex h-9 items-center rounded-control px-2 text-xs font-bold text-danger ring-1 ring-inset ring-danger/40">
                  Quitar
                </button>
              </div>
            </li>
          );
        })}
        {ids.length < max && (
          <li>
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="flex aspect-square w-full flex-col items-center justify-center gap-2 rounded-card bg-bg text-sm font-bold text-fg-muted border-2 border-dashed border-line-strong hover:text-fg"
            >
              <Plus className="size-5" aria-hidden />
              Agregar foto
            </button>
          </li>
        )}
      </ul>

      {open && (
        <MediaChooserDialog
          label={label}
          assets={assets}
          onAssetsChange={onAssetsChange}
          defaultFolder={defaultFolder}
          selectedIds={ids}
          onClose={() => setOpen(false)}
          onPick={(id) => {
            setIds((prev) => (prev.includes(id) ? prev : [...prev, id].slice(0, max)));
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}
