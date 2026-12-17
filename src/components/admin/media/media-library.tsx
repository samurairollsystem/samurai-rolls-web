"use client";

import Image from "next/image";
import { useMemo, useState, useTransition } from "react";
import { Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { MEDIA_FOLDER_LABELS, MEDIA_FOLDERS, type MediaFolder } from "@/lib/media";
import { cn } from "@/lib/cn";
import type { AdminMediaAsset } from "@/services/admin/media.admin";
import { MediaDetail } from "./media-detail";
import { Uploader } from "./uploader";

/** Biblioteca: subir, filtrar por carpeta, buscar y abrir el detalle de cada imagen. */
export function MediaLibrary({ initialAssets }: { initialAssets: AdminMediaAsset[] }) {
  const [assets, setAssets] = useState(initialAssets);
  const [folder, setFolder] = useState<MediaFolder | "all">("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showUploader, setShowUploader] = useState(initialAssets.length === 0);
  const [, startTransition] = useTransition();

  const counts = useMemo(() => {
    const c = new Map<string, number>();
    for (const a of assets) c.set(a.folder, (c.get(a.folder) ?? 0) + 1);
    return c;
  }, [assets]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return assets.filter(
      (a) =>
        (folder === "all" || a.folder === folder) &&
        (!q || a.altText.toLowerCase().includes(q) || a.originalFilename.toLowerCase().includes(q)),
    );
  }, [assets, folder, query]);

  const selected = assets.find((a) => a.id === selectedId) ?? null;

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-4 rounded-panel bg-surface p-4 ring-1 ring-line sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="display text-3xl">Subir imágenes</h2>
          <button type="button" onClick={() => setShowUploader((v) => !v)} className="text-sm font-bold text-gold hover:underline" aria-expanded={showUploader}>
            {showUploader ? "Ocultar" : "Mostrar"}
          </button>
        </div>
        {showUploader && (
          <Uploader
            defaultFolder={folder === "all" ? "product-images" : folder}
            onUploaded={(asset) => startTransition(() => setAssets((prev) => [asset, ...prev]))}
          />
        )}
      </section>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0 overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <ul className="flex w-max gap-2" aria-label="Carpetas">
            {(["all", ...MEDIA_FOLDERS] as const).map((f) => (
              <li key={f}>
                <button
                  type="button"
                  onClick={() => setFolder(f)}
                  aria-pressed={folder === f}
                  className={cn(
                    "inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-bold",
                    folder === f ? "bg-gold text-on-gold" : "bg-surface text-fg-muted ring-1 ring-inset ring-line hover:text-fg",
                  )}
                >
                  {f === "all" ? "Todas" : MEDIA_FOLDER_LABELS[f]}
                  <span className="tabular-nums opacity-70">{f === "all" ? assets.length : (counts.get(f) ?? 0)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <label className="relative lg:w-72">
          <span className="sr-only">Buscar imágenes</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
          <input className="field pl-9" type="search" placeholder="Buscar por nombre o descripción" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-panel border border-dashed border-line-strong p-8 text-sm text-fg-muted">
          {assets.length === 0
            ? "La biblioteca está vacía. Sube el logotipo, la foto de portada y las fotos de tus platos para empezar."
            : "No hay imágenes con ese filtro."}
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
          {visible.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                onClick={() => setSelectedId(a.id)}
                className="group flex w-full flex-col overflow-hidden rounded-card bg-surface text-left ring-1 ring-line hover:ring-gold/60"
              >
                <span className="relative block aspect-square bg-bg">
                  <Image src={a.url} alt={a.altText} fill sizes="(min-width: 1024px) 200px, 45vw" className="object-cover" />
                  {a.usageCount > 0 && (
                    <Badge tone="gold" className="absolute left-2 top-2">
                      En uso
                    </Badge>
                  )}
                </span>
                <span className="flex flex-col gap-0.5 p-2.5">
                  <span className="truncate text-xs font-semibold text-fg">{a.altText || a.originalFilename || "Sin descripción"}</span>
                  <span className="text-[11px] tabular-nums text-fg-subtle">
                    {a.width}×{a.height} · {MEDIA_FOLDER_LABELS[a.folder]}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {selected && (
        <MediaDetail
          asset={selected}
          onClose={() => setSelectedId(null)}
          onChange={(updated) => setAssets((prev) => prev.map((a) => (a.id === updated.id ? { ...a, ...updated, usageCount: a.usageCount, usedIn: a.usedIn } : a)))}
          onDeleted={(id) => {
            setAssets((prev) => prev.filter((a) => a.id !== id));
            setSelectedId(null);
          }}
        />
      )}
    </div>
  );
}
