"use client";

import { useActionState, useState } from "react";
import { CheckboxField, FormFooter, FormSection, TextAreaField, TextField, type FormState } from "@/components/admin/form/fields";
import { FormResetBoundary, GuardedForm } from "@/components/admin/form/form-guard";
import { MediaPicker } from "@/components/admin/media/media-picker";
import { slugify } from "@/lib/slug";
import type { AdminMediaAsset } from "@/services/admin/media.admin";
import type { AdminCategory } from "@/services/admin/catalog.admin";
import { saveCategory } from "./actions";

type Props = { category?: AdminCategory; assets: AdminMediaAsset[]; created?: boolean };

/** Formulario de categoría, con aviso de cambios sin guardar y «Cancelar». */
export function CategoryForm(props: Props) {
  return (
    <FormResetBoundary>
      <CategoryFormInner {...props} />
    </FormResetBoundary>
  );
}

function CategoryFormInner({ category, assets: initialAssets, created }: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveCategory, created ? { ok: true } : {});
  const [assets, setAssets] = useState(initialAssets);
  const [name, setName] = useState(category?.name ?? "");
  const [slugTouched, setSlugTouched] = useState(!!category);
  const [slug, setSlug] = useState(category?.slug ?? "");
  const e = state.fieldErrors ?? {};

  return (
    <GuardedForm action={action} state={state} backHref="/admin/categorias" backLabel="Volver a categorías" className="flex flex-col gap-8">
      <input type="hidden" name="id" value={category?.id ?? ""} />
      <FormSection title="Datos">
        <div className="grid gap-6 sm:grid-cols-[14rem_1fr]">
          <MediaPicker
            name="imageId"
            label="Imagen"
            hint="Se muestra en el círculo de la categoría."
            assets={assets}
            onAssetsChange={(a) => setAssets((prev) => [a, ...prev])}
            defaultFolder="category-images"
            initialId={category?.imageId ?? null}
          />
          <div className="grid content-start gap-4 sm:grid-cols-2">
            <TextField
              label="Nombre"
              name="name"
              value={name}
              onChange={(ev) => {
                setName(ev.target.value);
                if (!slugTouched) setSlug(slugify(ev.target.value));
              }}
              error={e.name}
              required
              maxLength={80}
              placeholder="Rolls fríos"
            />
            <TextField
              label="Dirección web"
              name="slug"
              value={slug}
              onChange={(ev) => {
                setSlugTouched(true);
                setSlug(ev.target.value);
              }}
              error={e.slug}
              maxLength={80}
              hint={`/menu/${slug || "…"}`}
            />
            <TextAreaField label="Descripción" name="description" defaultValue={category?.description} error={e.description} maxLength={400} className="sm:col-span-2" />
            <TextField label="Orden" name="sortOrder" type="number" defaultValue={category?.sortOrder ?? 0} error={e.sortOrder} hint="Menor número = aparece primero." />
          </div>
        </div>
        <CheckboxField name="isActive" label="Visible en la tienda" hint="Si la desactivas, la categoría y sus productos dejan de verse. No se borra nada." defaultChecked={category?.isActive ?? true} />
      </FormSection>
      <FormFooter pending={pending} state={state} label={category ? "Guardar cambios" : "Crear categoría"} savedText="Guardado. Ya se ve en la tienda." />
    </GuardedForm>
  );
}
