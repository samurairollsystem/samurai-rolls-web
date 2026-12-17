"use client";

import { useActionState, useState } from "react";
import { FormFooter } from "@/components/admin/form/fields";
import { FormResetBoundary, GuardedForm } from "@/components/admin/form/form-guard";
import { MediaPicker } from "@/components/admin/media/media-picker";
import type { AdminMediaAsset } from "@/services/admin/media.admin";
import type { SiteSettings } from "@/types/site";
import { saveSiteSettings, type SettingsState } from "./actions";

function Field({ label, name, defaultValue, error, hint, ...rest }: {
  label: string;
  name: string;
  defaultValue: string;
  error?: string;
  hint?: string;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-semibold">
      {label}
      <input className="field font-normal" name={name} defaultValue={defaultValue} aria-invalid={!!error} {...rest} />
      {hint && !error && <span className="text-xs font-normal text-fg-subtle">{hint}</span>}
      {error && <span className="text-xs font-normal text-danger">{error}</span>}
    </label>
  );
}

type Props = { settings: SiteSettings; assets: AdminMediaAsset[] };

/** Marca y contacto, con aviso de cambios sin guardar y «Cancelar». */
export function SettingsForm(props: Props) {
  return (
    <FormResetBoundary>
      <SettingsFormInner {...props} />
    </FormResetBoundary>
  );
}

function SettingsFormInner({ settings, assets: initialAssets }: Props) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(saveSiteSettings, {});
  const [assets, setAssets] = useState(initialAssets);
  const addAsset = (a: AdminMediaAsset) => setAssets((prev) => [a, ...prev]);
  const e = state.fieldErrors ?? {};
  const hoursText = settings.openingHours.map((h) => `${h.days} | ${h.hours}`).join("\n");

  return (
    <GuardedForm action={action} state={state} className="flex flex-col gap-8">
      {!settings.contactConfirmed && (
        <p className="rounded-card bg-warning-soft p-4 text-sm text-warning">
          Los datos de contacto son los iniciales tomados de Instagram (@samurairoll_ccs) y están pendientes de confirmar. Revísalos y
          guarda para confirmarlos.
        </p>
      )}

      <section className="flex flex-col gap-5 rounded-panel bg-surface p-5 ring-1 ring-line sm:p-6">
        <h2 className="display text-3xl">Identidad</h2>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <MediaPicker name="logoId" label="Logotipo" hint="PNG transparente, sin recortes. Si es cuadrado (un emblema) también se usa en el encabezado; si es vertical u horizontal, el encabezado usa el emblema oficial y este logo va en el pie de página." assets={assets} onAssetsChange={addAsset} defaultFolder="brand-assets" initialId={settings.logo?.id ?? null} fit="contain" />
          <MediaPicker name="faviconId" label="Favicon" hint="Cuadrado, PNG de al menos 512 × 512 px." assets={assets} onAssetsChange={addAsset} defaultFolder="brand-assets" initialId={settings.favicon?.id ?? null} fit="contain" />
          <MediaPicker name="heroImageId" label="Foto de portada" hint="Vertical u horizontal, mínimo 1600 px de ancho." assets={assets} onAssetsChange={addAsset} defaultFolder="homepage-media" initialId={settings.heroImage?.id ?? null} aspect="aspect-[4/5]" />
          <MediaPicker name="brandImageId" label="Foto de la sección de marca" assets={assets} onAssetsChange={addAsset} defaultFolder="homepage-media" initialId={settings.brandImage?.id ?? null} aspect="aspect-[16/10]" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombre del restaurante" name="businessName" defaultValue={settings.businessName} error={e.businessName} required maxLength={80} />
          <Field label="Frase de marca" name="tagline" defaultValue={settings.tagline} error={e.tagline} maxLength={120} placeholder="Japanese food experience" />
          <label className="flex flex-col gap-1.5 text-sm font-semibold sm:col-span-2">
            Descripción breve
            <textarea className="field min-h-20 font-normal" name="description" defaultValue={settings.description} maxLength={400} />
          </label>
        </div>
      </section>

      <div className="contents xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)] xl:items-start xl:gap-6">
      <section className="flex flex-col gap-5 rounded-panel bg-surface p-5 ring-1 ring-line sm:p-6">
        <h2 className="display text-3xl">Portada</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
          <Field label="Título de portada" name="heroTitle" defaultValue={settings.heroTitle} error={e.heroTitle} maxLength={80} hint="Si lo dejas vacío, se usa el nombre del restaurante." />
          <Field label="Texto de portada" name="heroSubtitle" defaultValue={settings.heroSubtitle} error={e.heroSubtitle} maxLength={240} hint="Si lo dejas vacío, se usa la descripción breve." />
        </div>
      </section>

      <section className="flex flex-col gap-5 rounded-panel bg-surface p-5 ring-1 ring-line sm:p-6">
        <h2 className="display text-3xl">Contacto y ubicación</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="WhatsApp" name="whatsapp" defaultValue={settings.whatsapp} error={e.whatsapp} inputMode="tel" hint="Con código de país, sin + ni espacios: 584142114675" />
          <Field label="Instagram" name="instagram" defaultValue={settings.instagram} error={e.instagram} hint="Solo el usuario, sin @" />
          <Field label="Correo" name="email" type="email" defaultValue={settings.email} error={e.email} />
          <Field label="Zona de delivery" name="deliveryArea" defaultValue={settings.deliveryArea} error={e.deliveryArea} placeholder="Chacao" />
          <Field label="Dirección" name="addressLine" defaultValue={settings.addressLine} error={e.addressLine} />
          <Field label="Ciudad" name="city" defaultValue={settings.city} error={e.city} />
          <label className="flex flex-col gap-1.5 text-sm font-semibold sm:col-span-2">
            Horario
            <textarea className="field min-h-28 font-mono text-sm font-normal" name="openingHours" defaultValue={hoursText} placeholder={"Martes a jueves | 12:00 – 22:00\nViernes y sábado | 12:00 – 23:30"} />
            <span className="text-xs font-normal text-fg-subtle">Una línea por franja: días | horas. Vacío = «Consúltalo por WhatsApp».</span>
          </label>
        </div>
      </section>
      </div>

      <FormFooter pending={pending} state={state} label="Guardar cambios" savedText="Cambios guardados. Ya se ven en la tienda." />
    </GuardedForm>
  );
}
