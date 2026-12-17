"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { ImageOff } from "lucide-react";
import { CheckboxField, TextAreaField, TextField, type FormState } from "@/components/admin/form/fields";
import { MediaPicker } from "@/components/admin/media/media-picker";
import { Badge } from "@/components/ui/badge";
import { GuardedCancelButton, GuardedForm } from "@/components/admin/form/form-guard";
import { Button } from "@/components/ui/button";
import { slugify } from "@/lib/slug";
import type { AdminProductSummary, AdminPromotion } from "@/services/admin/catalog.admin";
import type { AdminMediaAsset } from "@/services/admin/media.admin";
import { savePromotion } from "./actions";

/** ISO → valor para <input type="datetime-local"> en hora de Caracas. */
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(new Date(iso).getTime() - 4 * 3600_000);
  return d.toISOString().slice(0, 16);
}

const dateFmt = new Intl.DateTimeFormat("es-VE", { timeZone: "America/Caracas", day: "2-digit", month: "short", hour: "numeric", minute: "2-digit" });

function PromotionForm({
  promo,
  products,
  assets,
  onAssetsChange,
  onDone,
}: {
  promo?: AdminPromotion;
  products: AdminProductSummary[];
  assets: AdminMediaAsset[];
  onAssetsChange: (a: AdminMediaAsset) => void;
  onDone: () => void;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState<FormState, FormData>(savePromotion, {});
  const [title, setTitle] = useState(promo?.title ?? "");
  const [slug, setSlug] = useState(promo?.slug ?? "");
  const [touched, setTouched] = useState(!!promo);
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
      <input type="hidden" name="id" value={promo?.id ?? ""} />
      <div className="grid gap-6 sm:grid-cols-[12rem_1fr]">
        <MediaPicker name="imageId" label="Imagen" assets={assets} onAssetsChange={onAssetsChange} defaultFolder="promotional-banners" initialId={promo?.imageId ?? null} />
        <div className="grid content-start gap-4 sm:grid-cols-2">
          <TextField
            label="Título"
            name="title"
            value={title}
            onChange={(ev) => {
              setTitle(ev.target.value);
              if (!touched) setSlug(slugify(ev.target.value));
            }}
            error={e.title}
            required
            maxLength={120}
            placeholder="2x1 en rolls fríos"
          />
          <TextField label="Dirección web" name="slug" value={slug} onChange={(ev) => { setTouched(true); setSlug(ev.target.value); }} error={e.slug} maxLength={80} />
          <TextAreaField label="Descripción" name="description" defaultValue={promo?.description} maxLength={600} className="sm:col-span-2" />
          <TextField label="Empieza" name="startsAt" type="datetime-local" defaultValue={toLocalInput(promo?.startsAt ?? null)} hint="Vacío = desde ya" />
          <TextField label="Termina" name="endsAt" type="datetime-local" defaultValue={toLocalInput(promo?.endsAt ?? null)} error={e.endsAt} hint="Vacío = sin fecha de fin" />
          <TextField label="Orden" name="sortOrder" type="number" defaultValue={promo?.sortOrder ?? 0} />
        </div>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="pb-2 text-sm font-semibold">Platos y combos de la promoción</legend>
        <div className="grid max-h-64 gap-2 overflow-y-auto rounded-card bg-bg p-3 ring-1 ring-line sm:grid-cols-2 xl:grid-cols-3">
          {products.map((p) => (
            <label key={p.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="productIds" value={p.id} defaultChecked={promo?.productIds.includes(p.id)} className="size-4 accent-gold" />
              {p.name}
              {p.kind === "combo" && <span className="text-xs text-gold">combo</span>}
            </label>
          ))}
        </div>
      </fieldset>
      <CheckboxField name="isActive" label="Activa" hint="Solo se muestra en la tienda dentro de sus fechas." defaultChecked={promo?.isActive ?? true} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Guardando…" : promo ? "Guardar promoción" : "Crear promoción"}
        </Button>
        <GuardedCancelButton onDone={onDone} />
        {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      </div>
    </GuardedForm>
  );
}

export function PromotionsEditor({ promotions, products, assets: initialAssets }: { promotions: AdminPromotion[]; products: AdminProductSummary[]; assets: AdminMediaAsset[] }) {
  const [assets, setAssets] = useState(initialAssets);
  const [editing, setEditing] = useState<string | null>(null);
  const addAsset = (a: AdminMediaAsset) => setAssets((prev) => [a, ...prev]);

  return (
    <div className="flex flex-col gap-4">
      {editing === "new" ? (
        <div className="rounded-panel bg-surface p-5 ring-1 ring-gold">
          <PromotionForm products={products} assets={assets} onAssetsChange={addAsset} onDone={() => setEditing(null)} />
        </div>
      ) : (
        <Button className="self-start" onClick={() => setEditing("new")}>
          Nueva promoción
        </Button>
      )}
      {promotions.length === 0 && editing !== "new" && <p className="rounded-panel bg-surface p-6 text-fg-muted ring-1 ring-line">Todavía no hay promociones.</p>}
      <ul className="flex flex-col gap-3">
        {promotions.map((p) =>
          editing === p.id ? (
            <li key={p.id} className="rounded-panel bg-surface p-5 ring-1 ring-gold">
              <PromotionForm promo={p} products={products} assets={assets} onAssetsChange={addAsset} onDone={() => setEditing(null)} />
            </li>
          ) : (
            <li key={p.id} className="flex flex-wrap items-center gap-4 rounded-panel bg-surface p-4 ring-1 ring-line xl:py-3">
              <span className="relative size-16 shrink-0 overflow-hidden rounded-card bg-bg ring-1 ring-line xl:size-12">
                {p.imageUrl ? <Image src={p.imageUrl} alt="" fill sizes="64px" className="object-cover" /> : <ImageOff className="absolute inset-0 m-auto size-4 text-fg-subtle" aria-hidden />}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-bold">{p.title}</span>
                <span className="text-sm text-fg-subtle">
                  {p.productIds.length} platos · desde {dateFmt.format(new Date(p.startsAt))}
                  {p.endsAt && ` hasta ${dateFmt.format(new Date(p.endsAt))}`}
                </span>
              </span>
              {p.isActive ? <Badge tone="success">Activa</Badge> : <Badge>Inactiva</Badge>}
              <Button size="sm" variant="secondary" onClick={() => setEditing(p.id)}>
                Editar
              </Button>
            </li>
          ),
        )}
      </ul>
    </div>
  );
}
