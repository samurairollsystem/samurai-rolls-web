"use client";

import { useActionState, useState } from "react";
import { Plus, X } from "lucide-react";
import {
  CheckboxField,
  FormFooter,
  FormSection,
  SelectField,
  TextAreaField,
  TextField,
  type FormState,
} from "@/components/admin/form/fields";
import { FormResetBoundary, GuardedForm } from "@/components/admin/form/form-guard";
import { MediaListPicker } from "@/components/admin/media/media-picker";
import { Button } from "@/components/ui/button";
import { centsToInput } from "@/lib/money";
import { slugify } from "@/lib/slug";
import type { AdminCategory, AdminProduct, AdminProductSummary } from "@/services/admin/catalog.admin";
import type { AdminMediaAsset } from "@/services/admin/media.admin";
import type { ProductKind } from "@/types/catalog";
import { saveProduct } from "./actions";

type Props = {
  kind: ProductKind;
  product?: AdminProduct;
  categories: AdminCategory[];
  assets: AdminMediaAsset[];
  /** Platos que se pueden incluir en un combo */
  items?: AdminProductSummary[];
  created?: boolean;
  defaultCategoryId?: string;
};

/** Formulario de plato o combo, con aviso de cambios sin guardar y «Cancelar». */
export function ProductForm(props: Props) {
  return (
    <FormResetBoundary>
      <ProductFormInner {...props} />
    </FormResetBoundary>
  );
}

function ProductFormInner({ kind, product, categories, assets: initialAssets, items = [], created, defaultCategoryId }: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveProduct, created ? { ok: true } : {});
  const [assets, setAssets] = useState(initialAssets);
  const [slugTouched, setSlugTouched] = useState(!!product);
  const [name, setName] = useState(product?.name ?? "");
  const [slug, setSlug] = useState(product?.slug ?? "");
  const e = state.fieldErrors ?? {};
  const noun = kind === "combo" ? "combo" : "producto";
  const listHref = kind === "combo" ? "/admin/combos" : "/admin/productos";

  return (
    <GuardedForm action={action} state={state} backHref={listHref} backLabel={kind === "combo" ? "Volver a combos" : "Volver a productos"} className="flex flex-col gap-8 xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(0,21rem)] xl:items-start xl:gap-6">
      <input type="hidden" name="id" value={product?.id ?? ""} />
      <input type="hidden" name="kind" value={kind} />

      <div className="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-6">
      <FormSection title="Datos principales">
        <div className="grid gap-4 sm:grid-cols-2">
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
            maxLength={120}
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
            hint={`/producto/${slug || "…"}`}
          />
          <SelectField
            label="Categoría"
            name="categoryId"
            defaultValue={product?.categoryId ?? defaultCategoryId ?? ""}
            error={e.categoryId}
            required
            options={[
              { value: "", label: "Elige una categoría" },
              ...categories.map((c) => ({ value: c.id, label: c.isActive ? c.name : `${c.name} (oculta)` })),
            ]}
          />
          <TextField label="Piezas" name="pieces" type="number" min={1} max={500} defaultValue={product?.pieces ?? ""} error={e.pieces} hint="Opcional. Ej.: 10 piezas." />
          <TextAreaField label="Descripción" name="description" defaultValue={product?.description} error={e.description} maxLength={1000} className="sm:col-span-2" />
          {kind === "item" && (
            <TextField
              label="Ingredientes"
              name="ingredients"
              defaultValue={product?.ingredients.join(", ")}
              error={e.ingredients}
              hint="Separados por comas: salmón, queso crema, aguacate"
              className="sm:col-span-2"
            />
          )}
          {kind === "combo" && <input type="hidden" name="ingredients" value="" />}
          <TextField label="Etiquetas" name="tags" defaultValue={product?.tags.join(", ")} error={e.tags} hint="Separadas por comas: Nuevo, Picante, Favorito" />
          <TextField label="Orden" name="sortOrder" type="number" defaultValue={product?.sortOrder ?? 0} error={e.sortOrder} hint="Menor número = aparece primero." />
        </div>
      </FormSection>

      <FormSection title="Precios" description="Pon al menos uno. Si la tienda calcula Bs. con la tasa BCV (Pagos y entrega), deja vacío el precio en Bs.: se calcula solo cada día. Si lo llenas, se usa ese precio fijo.">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Precio en USD" name="priceUsd" inputMode="decimal" defaultValue={centsToInput(product?.priceUsdCents)} error={e.priceUsd} placeholder="12,50" />
          <TextField label="Precio en Bs." name="priceVes" inputMode="decimal" defaultValue={centsToInput(product?.priceVesCents)} error={e.priceVes} placeholder="1250,00" />
          <TextField label="Precio anterior en USD" name="compareUsd" inputMode="decimal" defaultValue={centsToInput(product?.compareUsdCents)} error={e.compareUsd} hint="Opcional: se muestra tachado como oferta." />
          <TextField label="Precio anterior en Bs." name="compareVes" inputMode="decimal" defaultValue={centsToInput(product?.compareVesCents)} error={e.compareVes} hint="Opcional." />
        </div>
      </FormSection>

      {kind === "combo" && <ComboComponents items={items} initial={product?.components ?? []} />}
      </div>

      <div className="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-6">

      <FormSection title="Fotos">
        <MediaListPicker
          name="imageIds"
          label="Fotos del plato"
          hint="La primera es la principal: aparece en el menú. Puedes reordenarlas."
          assets={assets}
          onAssetsChange={(a) => setAssets((prev) => [a, ...prev])}
          defaultFolder="product-images"
          initialIds={product?.imageIds ?? []}
        />
      </FormSection>

      <FormSection title="Visibilidad">
        <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-1">
          <CheckboxField name="isActive" label="Visible en la tienda" hint={`Desmarcar oculta el ${noun} sin borrarlo.`} defaultChecked={product?.isActive ?? true} />
          <CheckboxField name="isAvailable" label="Disponible hoy" hint="Desmárcalo si se agotó: se ve, pero no se puede pedir." defaultChecked={product?.isAvailable ?? true} />
          <CheckboxField name="isFeatured" label="Destacado" hint="Aparece en la página de inicio." defaultChecked={product?.isFeatured ?? false} />
        </div>
      </FormSection>
      </div>

      <FormFooter className="xl:col-span-2" pending={pending} state={state} label={product ? "Guardar cambios" : `Crear ${noun}`} savedText="Guardado. Ya se ve en la tienda." />
    </GuardedForm>
  );
}

function ComboComponents({ items, initial }: { items: AdminProductSummary[]; initial: { itemId: string; quantity: number }[] }) {
  const [rows, setRows] = useState(() =>
    (initial.length ? initial : [{ itemId: "", quantity: 1 }]).map((r, i) => ({ ...r, key: `r${i}` })),
  );
  const options = [{ value: "", label: "Elige un plato" }, ...items.map((p) => ({ value: p.id, label: p.isActive ? p.name : `${p.name} (oculto)` }))];

  return (
    <FormSection title="Qué incluye" description="Platos del combo y su cantidad.">
      {items.length === 0 ? (
        <p className="text-sm text-warning">Primero crea platos en Productos: un combo se arma con ellos.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((row) => (
            <li key={row.key} className="grid grid-cols-[1fr_6rem_auto] items-end gap-2">
              <SelectField
                label="Plato"
                name="componentItem"
                value={row.itemId}
                onChange={(ev) => setRows((prev) => prev.map((r) => (r.key === row.key ? { ...r, itemId: ev.target.value } : r)))}
                options={options}
              />
              <TextField
                label="Cantidad"
                name="componentQty"
                type="number"
                min={1}
                max={50}
                value={row.quantity}
                onChange={(ev) => setRows((prev) => prev.map((r) => (r.key === row.key ? { ...r, quantity: Number(ev.target.value) } : r)))}
              />
              <button
                type="button"
                onClick={() => setRows((prev) => prev.filter((r) => r.key !== row.key))}
                disabled={rows.length === 1}
                className="inline-flex size-11 items-center justify-center rounded-control text-fg-muted ring-1 ring-inset ring-line disabled:opacity-30"
              >
                <X className="size-4" aria-hidden />
                <span className="sr-only">Quitar plato</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {items.length > 0 && (
        <Button variant="secondary" size="sm" className="self-start" onClick={() => setRows((prev) => [...prev, { itemId: "", quantity: 1, key: `r${Date.now()}` }])}>
          <Plus className="size-4" aria-hidden /> Agregar plato
        </Button>
      )}
    </FormSection>
  );
}
