"use client";

import { useMemo, useState } from "react";
import { saveDispatchOrigin, saveProviderSettings, saveTariffSettings } from "@/app/admin/entregas/actions";
import { SelectField, TextField } from "@/components/admin/form/fields";
import { Button } from "@/components/ui/button";
import { centsToInput } from "@/lib/money";
import type { AdminDeliveryConfig, AdminDeliveryZone } from "@/services/admin/delivery.admin";
import { parseOriginForm, parseProviderSettingsForm, parseTariffSettingsForm, previewDistancePrices, type Change } from "@/services/delivery/admin-rules";
import { SaveResult, useConfirmedForm } from "./confirm-submit";
import { coord, kmText, usd } from "./delivery-ui";

const fieldsOf = (fd: FormData) => Object.fromEntries([...fd.entries()].map(([k, v]) => [k, String(v)]));
const step = (c: number) => (c === 1 ? "Sin redondeo" : usd(c));
const SAMPLE_KM = [2, 5, 10] as const;

// --- Tarifas globales -----------------------------------------------------------

export function TariffSettingsForm({ config, zones }: { config: AdminDeliveryConfig; zones: AdminDeliveryZone[] }) {
  const [values, setValues] = useState({ roundingStep: centsToInput(config.roundingStepUsdCents), maxDistanceKm: config.maxDistanceKm?.toString() ?? "" });
  const form = useConfirmedForm(saveTariffSettings, (fd) => {
    const parsed = parseTariffSettingsForm(fieldsOf(fd));
    if (!parsed.ok) return { errors: parsed.errors };
    const changes: Change[] = [];
    if (parsed.value.rounding_step_usd_cents !== config.roundingStepUsdCents)
      changes.push({ field: "rounding", label: "Paso de redondeo", before: step(config.roundingStepUsdCents), after: step(parsed.value.rounding_step_usd_cents) });
    if (parsed.value.max_distance_km !== config.maxDistanceKm)
      changes.push({ field: "max", label: "Distancia máxima global", before: kmText(config.maxDistanceKm), after: kmText(parsed.value.max_distance_km) });
    return changes.length ? { errors: {}, changes } : { errors: { form: "No hay cambios que guardar." } };
  });

  // Vista previa: precios de ejemplo con la configuración actual y con la nueva (motor de la Fase 3)
  const preview = useMemo(() => {
    const parsed = parseTariffSettingsForm(values);
    if (!parsed.ok) return null;
    const current = { maxDistanceKm: config.maxDistanceKm, roundingStepUsdCents: config.roundingStepUsdCents, tariffVersion: config.tariffVersion };
    const next = { ...current, maxDistanceKm: parsed.value.max_distance_km, roundingStepUsdCents: parsed.value.rounding_step_usd_cents };
    return zones
      .filter((z) => z.pricingMode === "distance" && z.isActive)
      .map((z) => ({ zone: z, before: previewDistancePrices(z, current, SAMPLE_KM), after: previewDistancePrices(z, next, SAMPLE_KM) }));
  }, [values, config, zones]);

  const e = form.errors;
  const show = (p: { status: string; feeUsdCents: number | null }) => (p.status === "priced" ? usd(p.feeUsdCents) : p.status === "out_of_coverage" ? "Fuera" : "—");
  return (
    <form onSubmit={form.onSubmit} onChange={(ev) => setValues(fieldsOf(new FormData(ev.currentTarget)) as typeof values)} className="flex flex-col gap-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Paso de redondeo (USD)" name="roundingStep" inputMode="decimal" defaultValue={values.roundingStep} error={e.roundingStep} hint="0,01 = sin redondeo. 0,25 redondea hacia arriba al siguiente cuarto de dólar." />
        <TextField label="Distancia máxima global (km)" name="maxDistanceKm" inputMode="decimal" defaultValue={values.maxDistanceKm} error={e.maxDistanceKm} hint="Vacío = sin límite global. Cada zona puede tener uno menor." />
      </div>
      {preview && preview.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-bold">Vista previa (zonas por distancia activas, sin recargos por horario)</h3>
          <div className="overflow-x-auto rounded-card ring-1 ring-line">
            <table className="w-full min-w-[28rem] text-sm">
              <thead className="bg-surface-2 text-left text-xs text-fg-subtle">
                <tr>
                  <th className="px-3 py-2 font-semibold">Zona</th>
                  {SAMPLE_KM.map((k) => (
                    <th key={k} className="px-3 py-2 text-right font-semibold">{k} km</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line bg-bg">
                {preview.map((row) => (
                  <tr key={row.zone.id}>
                    <td className="px-3 py-2 font-semibold">{row.zone.name}</td>
                    {row.after.map((p, i) => {
                      const before = show(row.before[i]!);
                      const after = show(p);
                      return (
                        <td key={p.km} className="px-3 py-2 text-right tabular-nums">
                          {before !== after && <span className="mr-1 text-fg-subtle line-through">{before}</span>}
                          <span className={before !== after ? "font-bold text-gold" : undefined}>{after}</span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={form.pending}>{form.pending ? "Guardando…" : "Guardar tarifas globales"}</Button>
        <SaveResult state={form.state} pending={form.pending} errors={e} savedText="Guardado. La versión de tarifas subió." />
      </div>
      {form.dialog}
    </form>
  );
}

// --- Punto de despacho -------------------------------------------------------

export function OriginForm({ config }: { config: AdminDeliveryConfig }) {
  const form = useConfirmedForm(saveDispatchOrigin, (fd) => {
    const parsed = parseOriginForm(fieldsOf(fd));
    if (!parsed.ok) return { errors: parsed.errors };
    const v = parsed.value;
    const changes: Change[] = [];
    if (v.origin_name !== config.originName) changes.push({ field: "name", label: "Nombre", before: config.originName, after: v.origin_name });
    if (v.origin_address !== config.originAddress) changes.push({ field: "address", label: "Dirección", before: config.originAddress || "(vacía)", after: v.origin_address || "(vacía)" });
    if (v.origin_lat !== config.originLat) changes.push({ field: "lat", label: "Latitud", before: coord(config.originLat), after: coord(v.origin_lat) });
    if (v.origin_lng !== config.originLng) changes.push({ field: "lng", label: "Longitud", before: coord(config.originLng), after: coord(v.origin_lng) });
    if (!changes.length) return { errors: { form: "No hay cambios que guardar." } };
    return { errors: {}, changes, summary: "Todas las distancias de delivery se calculan desde este punto. Cambiar las coordenadas sube la versión de tarifas." };
  });
  const e = form.errors;
  return (
    <form onSubmit={form.onSubmit} className="flex flex-col gap-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Nombre" name="originName" defaultValue={config.originName} error={e.originName} maxLength={120} />
        <TextField
          label="Dirección descriptiva"
          name="originAddress"
          defaultValue={config.originAddress}
          error={e.originAddress}
          maxLength={300}
          placeholder="Pendiente de verificar"
          hint="Déjala vacía hasta tenerla verificada. No se usa para calcular."
        />
        <TextField label="Latitud" name="originLat" inputMode="decimal" defaultValue={coord(config.originLat)} error={e.originLat} hint="Decimal, con punto. Ej. 10.492200" />
        <TextField label="Longitud" name="originLng" inputMode="decimal" defaultValue={coord(config.originLng)} error={e.originLng} hint="Decimal, con punto. Ej. -66.852100" />
      </div>
      <p className="text-xs text-fg-subtle">
        Place ID: {config.originPlaceId ?? "sin Place ID"}. No se edita aquí: solo puede venir de una búsqueda verificada en Google, que este panel no hace.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={form.pending}>{form.pending ? "Guardando…" : "Guardar punto de despacho"}</Button>
        <SaveResult state={form.state} pending={form.pending} errors={e} />
      </div>
      {form.dialog}
    </form>
  );
}

// --- Proveedor ---------------------------------------------------------------

export function ProviderSettingsForm({ config }: { config: AdminDeliveryConfig }) {
  const form = useConfirmedForm(saveProviderSettings, (fd) => {
    const parsed = parseProviderSettingsForm(fieldsOf(fd));
    return parsed.ok ? { errors: {} } : { errors: parsed.errors };
  });
  const e = form.errors;
  return (
    <form onSubmit={form.onSubmit} className="flex flex-col gap-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="Proveedor de distancia"
          name="provider"
          defaultValue="google"
          error={e.provider}
          options={[{ value: "google", label: "Google Routes API" }]}
          hint="Solo para zonas por distancia. Google es de pago y opcional; sin clave, esas zonas quedan «por confirmar». Prevista: OSRM libre en servidor propio."
        />
        <SelectField
          label="Si el proveedor no responde"
          name="fallbackPolicy"
          defaultValue={config.fallbackPolicy}
          error={e.fallbackPolicy}
          options={[
            { value: "manual", label: "Costo por confirmar" },
            { value: "block", label: "Bloquear el pedido" },
          ]}
          hint="Por confirmar: caja o administración fija el costo con motivo."
        />
        <TextField label="Validez de cada cotización (minutos)" name="quoteTtlMinutes" type="number" min={1} max={120} defaultValue={config.quoteTtlMinutes} error={e.quoteTtlMinutes} />
        <TextField label="Límite diario de consultas" name="dailyRouteCap" type="number" min={0} max={100000} defaultValue={config.dailyRouteCap} error={e.dailyRouteCap} hint="0 = ninguna consulta. Cuenta por día de Caracas." />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={form.pending}>{form.pending ? "Guardando…" : "Guardar configuración"}</Button>
        <SaveResult state={form.state} pending={form.pending} errors={e} />
      </div>
      {form.dialog}
    </form>
  );
}
