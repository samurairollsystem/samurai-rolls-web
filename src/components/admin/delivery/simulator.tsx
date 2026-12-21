"use client";

import { useState, type FormEvent } from "react";
import { SelectField, TextField } from "@/components/admin/form/fields";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { AdminDeliveryZone, AdminSurcharge } from "@/services/admin/delivery.admin";
import { DAY_LABELS, PRICING_MODE_LABELS, simulateDelivery, type Simulation } from "@/services/delivery/admin-rules";
import type { LocalTime, TariffConfig } from "@/services/delivery/types";
import { usd } from "./delivery-ui";

const STATUS_TEXT: Record<Simulation["status"], string> = {
  free: "Cubierto · gratuito",
  priced: "Cubierto · con tarifa",
  out_of_coverage: "Fuera de cobertura",
  rejected: "Destino rechazado",
  needs_route: "Falta la distancia",
  invalid_config: "Configuración incompleta",
  ambiguous_zone: "Zonas empatadas",
};

const REASON_TEXT: Record<Simulation["reason"], string> = {
  free_zone: "Zona gratuita: 0 USD sin importar la distancia.",
  distance_rate: "Tarifa por distancia aplicada.",
  fixed_rate: "Tarifa fija de la zona.",
  invalid_coordinates: "Coordenadas no válidas.",
  no_zone: "El punto no cae dentro de ninguna zona activa con polígono.",
  equal_priority: "El punto cae en varias zonas con la misma prioridad: el motor no elige.",
  over_max_distance: "La distancia supera el máximo permitido.",
  missing_distance: "Zona por distancia: escribe una distancia de prueba. En una cotización real la daría el proveedor.",
  invalid_distance: "La distancia debe ser un número entero de metros entre 0 y 500.000.",
  invalid_zone_config: "La zona tiene la tarifa incompleta o incoherente.",
  invalid_tariff_config: "Los parámetros globales no son válidos.",
};

/**
 * Calculadora: el motor de tarifas en el navegador, con los datos guardados.
 * No llama al proveedor, no crea cotizaciones y no consume cuota.
 */
export function DeliverySimulator({ zones, surcharges, config, initialTime }: { zones: AdminDeliveryZone[]; surcharges: AdminSurcharge[]; config: TariffConfig; initialTime: LocalTime }) {
  const [result, setResult] = useState<Simulation | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const num = (k: string) => {
      const raw = String(fd.get(k) ?? "").trim().replace(",", ".");
      return raw === "" ? null : Number(raw);
    };
    const lat = num("lat");
    const lng = num("lng");
    const meters = num("meters");
    const [hh, mm] = String(fd.get("time") ?? "12:00").split(":").map(Number);
    const errs: Record<string, string> = {};
    if (lat === null || !Number.isFinite(lat) || lat < -90 || lat > 90) errs.lat = "Latitud entre -90 y 90.";
    if (lng === null || !Number.isFinite(lng) || lng < -180 || lng > 180) errs.lng = "Longitud entre -180 y 180.";
    if (meters !== null && (!Number.isInteger(meters) || meters < 0 || meters > 500000)) errs.meters = "Metros enteros entre 0 y 500.000.";
    setErrors(errs);
    if (Object.keys(errs).length) return setResult(null);
    setResult(
      simulateDelivery({
        point: { lat: lat!, lng: lng! },
        manualDistanceMeters: meters,
        zones,
        surcharges,
        config,
        at: { day: Number(fd.get("day")), minutes: (hh ?? 12) * 60 + (mm ?? 0) },
      }),
    );
  };

  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] xl:items-start xl:gap-5">
      <form onSubmit={onSubmit} className="flex flex-col gap-4 rounded-panel bg-surface p-5 ring-1 ring-line sm:p-6 xl:p-5" noValidate>
        <h2 className="display text-3xl xl:text-2xl">Datos de prueba</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Latitud del destino" name="lat" inputMode="decimal" placeholder="10.480000" error={errors.lat} />
          <TextField label="Longitud del destino" name="lng" inputMode="decimal" placeholder="-66.858000" error={errors.lng} />
          <TextField
            label="Distancia manual (metros)"
            name="meters"
            inputMode="numeric"
            placeholder="Solo zonas por distancia"
            error={errors.meters}
            hint="Simulación controlada. Las zonas gratuitas y fijas no la necesitan."
            className="sm:col-span-2"
          />
          <SelectField label="Día" name="day" defaultValue={String(initialTime.day)} options={DAY_LABELS.map((d, i) => ({ value: String(i), label: d }))} />
          <TextField label="Hora (Caracas)" name="time" type="time" defaultValue={`${pad(Math.floor(initialTime.minutes / 60))}:${pad(initialTime.minutes % 60)}`} hint="Para los recargos por horario." />
        </div>
        <Button type="submit" className="self-start">Simular</Button>
      </form>

      <section aria-live="polite" className="flex min-w-0 flex-col gap-4 rounded-panel bg-surface p-5 ring-1 ring-line sm:p-6 xl:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="display mr-auto text-3xl xl:text-2xl">Resultado</h2>
          <Badge tone="warning">Simulación</Badge>
        </div>
        {!result ? (
          <p className="text-sm text-fg-muted">Escribe unas coordenadas y pulsa «Simular».</p>
        ) : (
          <>
            <p className="rounded-card bg-warning-soft p-3 text-xs text-warning">
              {result.distanceSource === "manual"
                ? "Simulación con distancia manual: no es una cotización real de Google ni se guarda."
                : "Simulación con el motor de tarifas: no consulta a Google, no crea cotizaciones ni consume cuota."}
            </p>
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <span className="text-4xl font-extrabold tabular-nums">{result.feeUsdCents === null ? "—" : usd(result.feeUsdCents)}</span>
              <span className={result.status === "free" || result.status === "priced" ? "font-semibold text-success" : "font-semibold text-warning"}>{STATUS_TEXT[result.status]}</span>
            </div>
            <p className="text-sm text-fg-muted">{REASON_TEXT[result.reason]}</p>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
              <Item label="Zona" value={result.zone ? result.zone.name : "—"} />
              <Item label="Modalidad" value={result.zone ? PRICING_MODE_LABELS[result.zone.pricingMode] : "—"} />
              <Item label="Distancia usada" value={result.distanceMeters === null ? "No aplica" : `${result.distanceMeters.toLocaleString("es-VE")} m (manual)`} />
              <Item label="Tarifa base" value={usd(result.baseUsdCents)} />
              <Item label="Importe por distancia" value={usd(result.distanceUsdCents)} />
              <Item label="Recargos" value={result.surcharges.length ? result.surcharges.map((s) => `${s.name} ${usd(s.amountUsdCents)}`).join(" · ") : "—"} />
              <Item label="Bruto" value={usd(result.rawUsdCents)} />
              <Item label="Mín. / Máx." value={`${usd(result.minFeeUsdCents)} / ${usd(result.maxFeeUsdCents)}`} />
              <Item label="Dist. máxima" value={result.maxDistanceKm === null ? "—" : `${result.maxDistanceKm} km`} />
            </dl>
            <details className="rounded-card bg-bg p-3 ring-1 ring-line">
              <summary className="cursor-pointer text-sm font-bold">Desglose completo</summary>
              <pre className="mt-3 overflow-x-auto text-xs text-fg-muted">{JSON.stringify(result.breakdown, null, 2)}</pre>
            </details>
          </>
        )}
      </section>
    </div>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-xs text-fg-subtle">{label}</dt>
      <dd className="break-words font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
