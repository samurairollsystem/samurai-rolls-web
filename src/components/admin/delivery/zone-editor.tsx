"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { deleteDeliveryZone, saveDeliveryZone } from "@/app/admin/entregas/actions";
import { CheckboxField, SelectField, TextAreaField, TextField } from "@/components/admin/form/fields";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { LatLng } from "@/lib/geo";
import { centsToInput } from "@/lib/money";
import type { AdminDeliveryZone, MapsBrowserAccess, ZoneReferences } from "@/services/admin/delivery.admin";
import type { ZoneArea } from "@/lib/geo";
import {
  findOverlaps,
  parseAreaText,
  parseZoneForm,
  previewDistancePrices,
  PRICING_MODE_LABELS,
  sensitiveZoneChanges,
  zoneFromForm,
} from "@/services/delivery/admin-rules";
import type { PricingMode, TariffConfig } from "@/services/delivery/types";
import { SaveResult, useConfirmedForm } from "./confirm-submit";
import { usd } from "./delivery-ui";
import { ZoneMap } from "./zone-map";
import { GoogleZoneEditor, MapsUnavailable } from "./maps-panel";

const SAMPLE_KM = [1, 3, 5, 8, 12] as const;
const DRAFT_ID = "draft";

const fieldsOf = (fd: FormData) => Object.fromEntries([...fd.entries()].map(([k, v]) => [k, String(v)]));
/** GeoJSON legible: un punto [lng, lat] por línea. */
const pretty = (area: unknown) => (area ? JSON.stringify(area, null, 2).replace(/\[\s*(-?[\d.eE+-]+),\s*(-?[\d.eE+-]+)\s*\]/g, "[$1, $2]") : "");

export function ZoneEditor({
  zone,
  others,
  config,
  origin,
  references,
  maps,
}: {
  zone?: AdminDeliveryZone;
  others: AdminDeliveryZone[];
  config: TariffConfig;
  origin: LatLng | null;
  references?: ZoneReferences | null;
  /** Clave de navegador de Google Maps (pública) y su estado */
  maps: MapsBrowserAccess;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<PricingMode>(zone?.pricingMode ?? "distance");
  const [areaText, setAreaText] = useState(pretty(zone?.area));
  // Área guardada y última área válida que se muestra en el mapa
  const [savedArea] = useState<ZoneArea | null>(() => {
    const p = parseAreaText(pretty(zone?.area));
    return p.ok ? p.value : null;
  });
  const [mapArea, setMapArea] = useState<ZoneArea | null>(savedArea);
  const editText = (text: string) => {
    setAreaText(text);
    const p = parseAreaText(text);
    if (p.ok) setMapArea(p.value);
  };
  // Valores actuales del formulario (para la vista previa); arrancan con los guardados
  const [values, setValues] = useState<Record<string, string>>(() => ({
    name: zone?.name ?? "",
    priority: String(zone?.priority ?? 0),
    sortOrder: String(zone?.sortOrder ?? 0),
    isActive: zone?.isActive === false ? "" : "on",
    base: centsToInput(zone?.baseUsdCents),
    perKm: centsToInput(zone?.perKmUsdCents),
    minFee: centsToInput(zone?.minFeeUsdCents),
    maxFee: centsToInput(zone?.maxFeeUsdCents),
    zoneSurcharge: centsToInput(zone?.surchargeUsdCents),
    maxDistanceKm: zone?.maxDistanceKm === null || zone?.maxDistanceKm === undefined ? "" : String(zone.maxDistanceKm),
  }));
  const [askDelete, setAskDelete] = useState(false);
  const [deleting, startDelete] = useTransition();
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const form = useConfirmedForm(
    saveDeliveryZone,
    (fd) => {
      const parsed = parseZoneForm(fieldsOf(fd));
      if (!parsed.ok) return { errors: parsed.errors };
      return { errors: {}, changes: zone ? sensitiveZoneChanges(zone, parsed.value.row) : [] };
    },
    () => {
      if (!zone) router.push("/admin/entregas/zonas");
    },
  );
  const e = form.errors;

  // Vista en vivo del polígono y de sus superposiciones
  const area = useMemo(() => parseAreaText(areaText), [areaText]);
  const draftActive = values.isActive === "on";
  const draftPriority = Number(values.priority ?? zone?.priority ?? 0);
  const overlaps = useMemo(() => {
    if (!area.ok || !area.value) return [];
    const draft = { ...(zone ?? ({} as AdminDeliveryZone)), id: DRAFT_ID, name: values.name || zone?.name || "Esta zona", isActive: true, area: area.value, priority: draftPriority, pricingMode: mode };
    return findOverlaps([draft, ...others]).filter((o) => o.a.id === DRAFT_ID || o.b.id === DRAFT_ID).map((o) => (o.a.id === DRAFT_ID ? o.b : o.a));
  }, [area, others, draftPriority, mode, values.name, zone]);

  // Vista previa de precios con el motor (solo zonas por distancia)
  const preview = useMemo(() => {
    if (mode !== "distance") return null;
    const parsed = parseZoneForm({ ...values, pricingMode: "distance", area: areaText, name: values.name ?? zone?.name ?? "x", priority: values.priority ?? String(zone?.priority ?? 0), sortOrder: values.sortOrder ?? String(zone?.sortOrder ?? 0) });
    if (!parsed.ok) return null;
    return previewDistancePrices(zoneFromForm("preview", parsed.value.row), config, SAMPLE_KM);
  }, [mode, values, areaText, config, zone]);

  // Demás zonas para el mapa (memorizado: el mapa redibuja su capa solo si cambian)
  const mapOthers = useMemo(
    () =>
      others.flatMap((z) => {
        const p = parseAreaText(pretty(z.area));
        return p.ok && p.value
          ? [{ id: z.id, name: z.name, mode: z.pricingMode, active: z.isActive, area: p.value, overlapTie: overlaps.some((o) => o.id === z.id && o.priority === draftPriority) }]
          : [];
      }),
    [others, overlaps, draftPriority],
  );

  const blockers = references
    ? [
        references.orders && `${references.orders} pedido(s)`,
        references.deliveries && `${references.deliveries} entrega(s)`,
        references.addresses && `${references.addresses} dirección(es)`,
        references.quotes && `${references.quotes} cotización(es)`,
        references.surcharges && `${references.surcharges} recargo(s)`,
      ].filter(Boolean)
    : null;

  const money = (cents: number | null | undefined) => centsToInput(cents);
  return (
    <form
      onSubmit={form.onSubmit}
      onChange={(ev) => {
        const fd = new FormData(ev.currentTarget);
        setValues({ ...fieldsOf(fd), isActive: fd.get("isActive") === "on" ? "on" : "" });
      }}
      className="flex flex-col gap-6 xl:gap-5"
      noValidate
    >
      <input type="hidden" name="id" value={zone?.id ?? ""} />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] xl:items-start xl:gap-5">
        <div className="flex min-w-0 flex-col gap-6 xl:gap-5">
          <fieldset className="flex flex-col gap-4 rounded-panel bg-surface p-5 ring-1 ring-line sm:p-6 xl:p-5">
            <legend className="sr-only">Datos de la zona</legend>
            <h2 className="display text-3xl xl:text-2xl">Zona</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Nombre" name="name" defaultValue={zone?.name} error={e.name} required maxLength={80} />
              <SelectField
                label="Modalidad"
                name="pricingMode"
                value={mode}
                onChange={(ev) => setMode(ev.target.value as PricingMode)}
                error={e.pricingMode}
                options={(["free", "fixed", "distance"] as const).map((m) => ({ value: m, label: PRICING_MODE_LABELS[m] }))}
              />
              <TextField label="Prioridad" name="priority" type="number" min={-1000} max={1000} defaultValue={zone?.priority ?? 0} error={e.priority} hint="Mayor número = gana si se superpone." />
              <TextField label="Orden en listas" name="sortOrder" type="number" defaultValue={zone?.sortOrder ?? 0} error={e.sortOrder} />
              <TextAreaField label="Descripción" name="description" defaultValue={zone?.description} error={e.description} maxLength={300} className="sm:col-span-2" rows={2} />
            </div>
            <CheckboxField name="isActive" label="Zona activa" hint="Las zonas activas aparecen en el checkout actual y las usa el motor." defaultChecked={zone?.isActive ?? true} />
          </fieldset>

          <fieldset className="flex flex-col gap-4 rounded-panel bg-surface p-5 ring-1 ring-line sm:p-6 xl:p-5">
            <legend className="sr-only">Tarifa</legend>
            <h2 className="display text-3xl xl:text-2xl">Tarifa · {PRICING_MODE_LABELS[mode]}</h2>
            {mode === "free" && (
              <p className="rounded-card bg-success-soft p-3 text-sm text-success">
                Siempre USD 0, sin importar la distancia ni el monto del pedido. No admite tarifa base, precio por km ni recargos.
              </p>
            )}
            {mode !== "free" && (
              <>
                <p className="text-sm text-fg-muted">
                  {mode === "fixed"
                    ? "La zona cobra siempre la misma tarifa. Es la que usa hoy el checkout."
                    : "Tarifa fija que sigue usando el checkout actual mientras el motor esté apagado."}
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField label="Tarifa fija en USD" name="feeUsd" inputMode="decimal" defaultValue={money(zone?.feeUsdCents)} error={e.feeUsd} hint="Vacío = por confirmar." />
                  <TextField label="Tarifa fija en Bs." name="feeVes" inputMode="decimal" defaultValue={money(zone?.feeVesCents)} error={e.feeVes} hint="Vacío = por confirmar." />
                </div>
              </>
            )}
            {mode === "distance" && (
              <>
                <p className="rounded-card bg-bg p-3 text-sm ring-1 ring-line">
                  <span className="font-semibold text-gold">Con el motor:</span> base + km × precio/km + recargos → mínimo → máximo → redondeo hacia arriba (paso global{" "}
                  {config.roundingStepUsdCents === 1 ? "sin redondeo" : usd(config.roundingStepUsdCents)}), en USD.
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField label="Tarifa base (USD)" name="base" inputMode="decimal" defaultValue={money(zone?.baseUsdCents)} error={e.base} required />
                  <TextField label="Precio por km (USD)" name="perKm" inputMode="decimal" defaultValue={money(zone?.perKmUsdCents)} error={e.perKm} required />
                  <TextField label="Precio mínimo (USD)" name="minFee" inputMode="decimal" defaultValue={money(zone?.minFeeUsdCents)} error={e.minFee} hint="Opcional." />
                  <TextField label="Precio máximo (USD)" name="maxFee" inputMode="decimal" defaultValue={money(zone?.maxFeeUsdCents)} error={e.maxFee} hint="Opcional." />
                  <TextField label="Recargo de la zona (USD)" name="zoneSurcharge" inputMode="decimal" defaultValue={money(zone?.surchargeUsdCents)} error={e.zoneSurcharge} hint="Opcional, siempre se suma." />
                  <TextField
                    label="Distancia máxima (km)"
                    name="maxDistanceKm"
                    inputMode="decimal"
                    defaultValue={zone?.maxDistanceKm ?? ""}
                    error={e.maxDistanceKm}
                    hint={config.maxDistanceKm ? `Global: ${config.maxDistanceKm} km. Se usa la menor.` : "Opcional."}
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <h3 className="text-sm font-bold">Vista previa (motor de tarifas, sin recargos por horario)</h3>
                  {preview ? (
                    <div className="grid grid-cols-3 gap-2 text-center sm:grid-cols-5">
                      {preview.map((p) => (
                        <div key={p.km} className="rounded-card bg-bg px-1 py-2 ring-1 ring-line">
                          <div className="text-xs text-fg-subtle">{p.km} km</div>
                          <div className="text-sm font-bold tabular-nums">{p.status === "priced" ? usd(p.feeUsdCents) : "Fuera"}</div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-fg-subtle">Completa la tarifa base, el precio por km y el polígono para ver precios de ejemplo.</p>
                  )}
                </div>
              </>
            )}
          </fieldset>
        </div>

        <fieldset className="flex min-w-0 flex-col gap-4 rounded-panel bg-surface p-5 ring-1 ring-line sm:p-6 xl:p-5">
          <legend className="sr-only">Cobertura</legend>
          <h2 className="display text-3xl xl:text-2xl">Cobertura</h2>
          {maps.key ? (
            <GoogleZoneEditor
              apiKey={maps.key}
              value={mapArea}
              initial={savedArea}
              onChange={(next) => {
                setMapArea(next);
                setAreaText(pretty(next));
              }}
              others={mapOthers}
              origin={origin}
              mode={mode}
              name={values.name || zone?.name || "Esta zona"}
            />
          ) : (
            <>
          <MapsUnavailable status={maps.status} />
          <ZoneMap
            zones={[
              ...others.map((z) => ({
                id: z.id,
                name: z.name,
                mode: z.pricingMode,
                area: z.area,
                active: z.isActive,
                emphasis: overlaps.some((o) => o.id === z.id && o.priority === draftPriority) ? ("overlap" as const) : undefined,
              })),
              ...(area.ok && area.value ? [{ id: DRAFT_ID, name: values.name || zone?.name || "Esta zona", mode, area: area.value, active: draftActive, emphasis: "draft" as const }] : []),
            ]}
            origin={origin}
          />
            </>
          )}
          {overlaps.length > 0 && (
            <ul className="flex flex-col gap-1 text-sm">
              {overlaps.map((o) => (
                <li key={o.id} className={o.priority === draftPriority ? "text-danger" : "text-fg-muted"}>
                  Se superpone con «{o.name}» (prioridad {o.priority}):{" "}
                  {o.priority === draftPriority ? "misma prioridad, el motor no podrá elegir. Cambia una de las dos." : o.priority > draftPriority ? `gana «${o.name}».` : "gana esta zona."}
                </li>
              ))}
            </ul>
          )}
          <TextAreaField
            label="Polígono GeoJSON"
            name="area"
            value={areaText}
            onChange={(ev) => editText(ev.target.value)}
            error={e.area ?? (!area.ok ? area.error : undefined)}
            hint={
              <>
                Polygon o MultiPolygon con coordenadas <strong>[longitud, latitud]</strong>. También acepta un Feature. Máximo 500 vértices. El borde cuenta como dentro.
                {mode === "fixed" && " Opcional en zonas fijas (sin polígono, el motor no la usa para ubicar direcciones)."}
              </>
            }
            rows={maps.key ? 6 : 10}
            spellCheck={false}
            className="font-normal [&_textarea]:font-mono [&_textarea]:text-xs"
          />
        </fieldset>
      </div>

      <div className="sticky bottom-0 z-10 -mx-5 flex flex-wrap items-center gap-3 border-t border-line bg-bg/95 px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] backdrop-blur sm:-mx-8 sm:px-8">
        <Button type="submit" size="lg" disabled={form.pending}>
          {form.pending ? "Guardando…" : zone ? "Guardar zona" : "Crear zona"}
        </Button>
        <SaveResult state={form.state} pending={form.pending} errors={e} savedText="Zona guardada." />
        {zone && (
          <div className="ml-auto flex flex-col items-end gap-1">
            <Button variant="danger" size="sm" disabled={deleting || !blockers || blockers.length > 0} onClick={() => setAskDelete(true)}>
              Borrar zona
            </Button>
            <span className="max-w-[40ch] text-right text-xs text-fg-subtle">
              {deleteError ?? (!blockers ? "No se pudo comprobar su uso." : blockers.length ? `En uso: ${blockers.join(", ")}. Desactívala en su lugar.` : "Nada la usa todavía.")}
            </span>
          </div>
        )}
      </div>
      {form.dialog}
      <ConfirmDialog
        open={askDelete}
        title={`¿Borrar «${zone?.name}»?`}
        message="Se borra de forma definitiva. Solo es posible porque ningún pedido, dirección, cotización ni recargo la usa."
        confirmLabel="Borrar"
        cancelLabel="Cancelar"
        onCancel={() => setAskDelete(false)}
        onConfirm={() => {
          setAskDelete(false);
          if (!zone) return;
          startDelete(async () => {
            const r = await deleteDeliveryZone(zone.id, true);
            if (r.ok) router.push("/admin/entregas/zonas");
            else setDeleteError(r.error ?? "No se pudo borrar.");
          });
        }}
      />
    </form>
  );
}
