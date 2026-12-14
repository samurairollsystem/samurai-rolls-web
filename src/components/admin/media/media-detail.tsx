"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import { Copy, RefreshCw, Trash2, X } from "lucide-react";
import { deleteMedia, updateMediaAlt } from "@/app/admin/biblioteca/actions";
import { Button } from "@/components/ui/button";
import { formatBytes, MEDIA_FOLDER_LABELS } from "@/lib/media";
import type { AdminMediaAsset } from "@/services/admin/media.admin";
import { uploadImage } from "./upload-image";

const dateFormat = new Intl.DateTimeFormat("es-VE", { dateStyle: "medium", timeStyle: "short" });

/** Detalle de una imagen: metadatos, uso, texto alternativo, sustituir y eliminar. */
export function MediaDetail({
  asset,
  onClose,
  onChange,
  onDeleted,
}: {
  asset: AdminMediaAsset;
  onClose: () => void;
  onChange: (asset: AdminMediaAsset) => void;
  onDeleted: (id: string) => void;
}) {
  const replaceInputId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [alt, setAlt] = useState(asset.altText);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    dialogRef.current?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function saveAlt() {
    setSaving(true);
    const res = await updateMediaAlt({ id: asset.id, altText: alt });
    setSaving(false);
    if (res.ok) {
      onChange({ ...asset, altText: alt.trim() });
      setMessage({ tone: "ok", text: "Texto alternativo guardado." });
    } else setMessage({ tone: "error", text: res.error });
  }

  async function replace(file: File) {
    setMessage(null);
    setProgress(0);
    const res = await uploadImage({ file, folder: asset.folder, replaceId: asset.id, onProgress: setProgress });
    setProgress(null);
    if (res.ok) {
      onChange(res.asset);
      setMessage({ tone: "ok", text: "Imagen sustituida. La tienda ya muestra la nueva en todos los lugares donde se usa." });
    } else setMessage({ tone: "error", text: res.error });
  }

  async function remove() {
    setSaving(true);
    const res = await deleteMedia({ id: asset.id });
    setSaving(false);
    if (res.ok) onDeleted(asset.id);
    else {
      setConfirmDelete(false);
      setMessage({ tone: "error", text: res.error });
    }
  }

  const busy = saving || progress !== null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-labelledby={`${replaceInputId}-t`}>
      <button type="button" aria-label="Cerrar" className="absolute inset-0 bg-black/75" onClick={onClose} />
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="relative grid max-h-[92dvh] w-full max-w-4xl overflow-y-auto rounded-t-panel bg-surface ring-1 ring-line outline-none sm:rounded-panel md:grid-cols-[1.2fr_1fr]"
      >
        <div className="relative aspect-square bg-bg md:aspect-auto md:min-h-[28rem]">
          <Image src={asset.url} alt={asset.altText} fill sizes="(min-width: 768px) 50vw, 100vw" className="object-contain" />
        </div>

        <div className="flex flex-col gap-5 p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <h2 id={`${replaceInputId}-t`} className="display text-3xl">
              Detalle de imagen
            </h2>
            <button type="button" onClick={onClose} className="inline-flex size-10 items-center justify-center rounded-control text-fg-muted ring-1 ring-inset ring-line-strong">
              <X className="size-4" aria-hidden />
              <span className="sr-only">Cerrar</span>
            </button>
          </div>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            <dt className="text-fg-subtle">Dimensiones</dt>
            <dd className="tabular-nums">{asset.width} × {asset.height} px</dd>
            <dt className="text-fg-subtle">Formato</dt>
            <dd>{asset.mimeType.replace("image/", "").toUpperCase()}</dd>
            <dt className="text-fg-subtle">Peso</dt>
            <dd className="tabular-nums">{formatBytes(asset.sizeBytes)}</dd>
            <dt className="text-fg-subtle">Carpeta</dt>
            <dd>{MEDIA_FOLDER_LABELS[asset.folder]}</dd>
            <dt className="text-fg-subtle">Cargada</dt>
            <dd>{dateFormat.format(new Date(asset.createdAt))}</dd>
            {asset.originalFilename && (
              <>
                <dt className="text-fg-subtle">Archivo</dt>
                <dd className="truncate">{asset.originalFilename}</dd>
              </>
            )}
          </dl>

          <div className="flex flex-col gap-1.5 text-sm">
            <span className="font-semibold">Dónde se usa</span>
            {asset.usedIn.length ? (
              <ul className="flex flex-wrap gap-1.5">
                {asset.usedIn.map((u) => (
                  <li key={u} className="rounded-full bg-gold-soft px-2.5 py-1 text-xs text-gold">
                    {u}
                  </li>
                ))}
              </ul>
            ) : (
              <span className="text-fg-subtle">Todavía no se usa en la tienda.</span>
            )}
          </div>

          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Texto alternativo
            <textarea className="field min-h-20 font-normal" value={alt} maxLength={300} onChange={(e) => setAlt(e.target.value)} placeholder="Ej.: Shotgun roll cortado en 10 piezas sobre plato negro" />
          </label>
          <Button variant="secondary" onClick={saveAlt} disabled={busy || alt.trim() === asset.altText}>
            Guardar texto alternativo
          </Button>

          {progress !== null && (
            <div className="h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label="Subiendo sustitución" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full bg-gold transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
          )}
          {message && (
            <p role={message.tone === "error" ? "alert" : "status"} className={message.tone === "error" ? "text-sm text-danger" : "text-sm text-success"}>
              {message.text}
            </p>
          )}

          <div className="mt-auto flex flex-wrap gap-2 border-t border-line pt-4">
            <label
              htmlFor={replaceInputId}
              aria-disabled={busy}
              className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-control bg-gold px-4 text-sm font-bold text-on-gold hover:brightness-110 aria-disabled:pointer-events-none aria-disabled:opacity-50"
            >
              <RefreshCw className="size-4" aria-hidden /> Sustituir
              <input
                id={replaceInputId}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                className="sr-only"
                disabled={busy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void replace(file);
                }}
              />
            </label>
            <Button
              variant="ghost"
              onClick={() => navigator.clipboard.writeText(asset.url).then(() => setMessage({ tone: "ok", text: "Enlace copiado." }))}
            >
              <Copy className="size-4" aria-hidden /> Copiar enlace
            </Button>
            {confirmDelete ? (
              <Button variant="danger" onClick={remove} disabled={busy}>
                <Trash2 className="size-4" aria-hidden /> Confirmar: eliminar
              </Button>
            ) : (
              <Button
                variant="danger"
                onClick={() => setConfirmDelete(true)}
                disabled={busy || asset.usageCount > 0}
                title={asset.usageCount > 0 ? "Está en uso: sustitúyela o quítala primero de donde se usa" : undefined}
              >
                <Trash2 className="size-4" aria-hidden /> Eliminar
              </Button>
            )}
          </div>
          {asset.usageCount > 0 && (
            <p className="text-xs text-fg-subtle">Para eliminarla, primero quítala de donde se usa. Para cambiarla en todos esos lugares a la vez, usa Sustituir.</p>
          )}
        </div>
      </div>
    </div>
  );
}
