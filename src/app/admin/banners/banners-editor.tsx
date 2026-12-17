"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { CheckboxField, SelectField, TextField, type FormState } from "@/components/admin/form/fields";
import { MediaPicker } from "@/components/admin/media/media-picker";
import { Badge } from "@/components/ui/badge";
import { GuardedCancelButton, GuardedForm } from "@/components/admin/form/form-guard";
import { Button } from "@/components/ui/button";
import type { AdminBanner } from "@/services/admin/catalog.admin";
import type { AdminMediaAsset } from "@/services/admin/media.admin";
import { saveBanner } from "./actions";

const PLACEMENTS = [
  { value: "home_promo", label: "Inicio · sección de promociones" },
  { value: "editorial", label: "Inicio · franja editorial" },
];

function BannerForm({ banner, assets, onAssetsChange, onDone }: { banner?: AdminBanner; assets: AdminMediaAsset[]; onAssetsChange: (a: AdminMediaAsset) => void; onDone: () => void }) {
  const router = useRouter();
  const [state, action, pending] = useActionState<FormState, FormData>(saveBanner, {});
  const e = state.fieldErrors ?? {};
  useEffect(() => {
    if (state.ok) {
      router.refresh();
      onDone();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  return (
    <GuardedForm action={action} state={state} className="flex flex-col gap-4">
      <input type="hidden" name="id" value={banner?.id ?? ""} />
      <div className="grid gap-6 sm:grid-cols-[14rem_1fr]">
        <div className="flex flex-col gap-1">
          <MediaPicker name="imageId" label="Imagen" assets={assets} onAssetsChange={onAssetsChange} defaultFolder="promotional-banners" initialId={banner?.imageId ?? null} aspect="aspect-[16/9]" />
          {e.imageId && <span className="text-xs text-danger">{e.imageId}</span>}
        </div>
        <div className="grid content-start gap-4 sm:grid-cols-2">
          <SelectField label="Dónde se muestra" name="placement" defaultValue={banner?.placement ?? "home_promo"} options={PLACEMENTS} className="sm:col-span-2" />
          <TextField label="Título" name="title" defaultValue={banner?.title} maxLength={120} />
          <TextField label="Subtítulo" name="subtitle" defaultValue={banner?.subtitle} maxLength={300} />
          <TextField label="Texto del botón" name="ctaLabel" defaultValue={banner?.ctaLabel} maxLength={40} placeholder="Ver menú" />
          <TextField label="Enlace del botón" name="ctaHref" defaultValue={banner?.ctaHref} error={e.ctaHref} maxLength={300} placeholder="/menu" />
          <TextField label="Orden" name="sortOrder" type="number" defaultValue={banner?.sortOrder ?? 0} />
        </div>
      </div>
      <CheckboxField name="isActive" label="Visible" defaultChecked={banner?.isActive ?? true} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Guardando…" : banner ? "Guardar banner" : "Crear banner"}
        </Button>
        <GuardedCancelButton onDone={onDone} />
        {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      </div>
    </GuardedForm>
  );
}

export function BannersEditor({ banners, assets: initialAssets }: { banners: AdminBanner[]; assets: AdminMediaAsset[] }) {
  const [assets, setAssets] = useState(initialAssets);
  const [editing, setEditing] = useState<string | null>(null);
  const addAsset = (a: AdminMediaAsset) => setAssets((prev) => [a, ...prev]);

  return (
    <div className="flex flex-col gap-4">
      {editing === "new" ? (
        <div className="rounded-panel bg-surface p-5 ring-1 ring-gold">
          <BannerForm assets={assets} onAssetsChange={addAsset} onDone={() => setEditing(null)} />
        </div>
      ) : (
        <Button className="self-start" onClick={() => setEditing("new")}>
          Nuevo banner
        </Button>
      )}
      {banners.length === 0 && editing !== "new" && <p className="rounded-panel bg-surface p-6 text-fg-muted ring-1 ring-line">Todavía no hay banners.</p>}
      <ul className="flex flex-col gap-3">
        {banners.map((b) =>
          editing === b.id ? (
            <li key={b.id} className="rounded-panel bg-surface p-5 ring-1 ring-gold">
              <BannerForm banner={b} assets={assets} onAssetsChange={addAsset} onDone={() => setEditing(null)} />
            </li>
          ) : (
            <li key={b.id} className="flex flex-wrap items-center gap-4 rounded-panel bg-surface p-4 ring-1 ring-line xl:py-3">
              <span className="relative aspect-[16/9] w-28 shrink-0 overflow-hidden rounded-card bg-bg ring-1 ring-line xl:w-24">
                {b.imageUrl && <Image src={b.imageUrl} alt="" fill sizes="112px" className="object-cover" />}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-bold">{b.title || "Sin título"}</span>
                <span className="text-sm text-fg-subtle">{PLACEMENTS.find((p) => p.value === b.placement)?.label}</span>
              </span>
              {b.isActive ? <Badge tone="success">Visible</Badge> : <Badge>Oculto</Badge>}
              <Button size="sm" variant="secondary" onClick={() => setEditing(b.id)}>
                Editar
              </Button>
            </li>
          ),
        )}
      </ul>
    </div>
  );
}
