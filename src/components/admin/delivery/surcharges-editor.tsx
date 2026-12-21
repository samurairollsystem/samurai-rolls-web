"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveDeliverySurcharge, setDeliverySurchargeActive } from "@/app/admin/entregas/actions";
import { CheckboxField, SelectField, TextField } from "@/components/admin/form/fields";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { centsToInput } from "@/lib/money";
import type { AdminDeliveryZone, AdminSurcharge } from "@/services/admin/delivery.admin";
import { clockInput, DAY_LABELS, parseSurchargeForm, type Change } from "@/services/delivery/admin-rules";
import { SaveResult, useConfirmedForm } from "./confirm-submit";
import { usd } from "./delivery-ui";

const fieldsOf = (fd: FormData) => Object.fromEntries([...fd.entries()].map(([k, v]) => [k, String(v)]));
const daysText = (days: number[]) => (days.length === 7 ? "Todos los días" : days.map((d) => DAY_LABELS[d]).join(", "));
const hoursText = (s: AdminSurcharge) => (s.startsAt && s.endsAt ? `${clockInput(s.startsAt)}–${clockInput(s.endsAt)}${s.startsAt > s.endsAt ? " (cruza medianoche)" : ""}` : "Todo el día");

function SurchargeForm({ surcharge, zones, onDone }: { surcharge?: AdminSurcharge; zones: AdminDeliveryZone[]; onDone: () => void }) {
  const zoneName = (id: string | null) => (id ? (zones.find((z) => z.id === id)?.name ?? "—") : "Todas las zonas");
  const form = useConfirmedForm(
    saveDeliverySurcharge,
    (fd) => {
      const parsed = parseSurchargeForm(fieldsOf(fd), fd.getAll("days").map(String), zones);
      if (!parsed.ok) return { errors: parsed.errors };
      if (!surcharge) return { errors: {} };
      const r = parsed.value.row;
      const changes: Change[] = [];
      const add = (field: string, label: string, a: string, b: string) => a !== b && changes.push({ field, label, before: a, after: b });
      add("name", "Nombre", surcharge.name, r.name);
      add("amount", "Importe", usd(surcharge.amountUsdCents), usd(r.amount_usd_cents));
      add("days", "Días", daysText(surcharge.days), daysText(r.days));
      add("hours", "Horario", hoursText(surcharge), r.starts_at ? `${r.starts_at}–${r.ends_at}` : "Todo el día");
      add("zone", "Zona", zoneName(surcharge.zoneId), zoneName(r.zone_id));
      add("active", "Estado", surcharge.isActive ? "Activo" : "Inactivo", r.is_active ? "Activo" : "Inactivo");
      return changes.length ? { errors: {}, changes } : { errors: { form: "No hay cambios que guardar." } };
    },
    onDone,
  );
  const e = form.errors;
  const paidZones = zones.filter((z) => z.pricingMode !== "free");
  return (
    <form onSubmit={form.onSubmit} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="id" value={surcharge?.id ?? ""} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <TextField label="Nombre" name="name" defaultValue={surcharge?.name} error={e.name} maxLength={80} className="sm:col-span-2" />
        <TextField label="Importe (USD)" name="amount" inputMode="decimal" defaultValue={centsToInput(surcharge?.amountUsdCents)} error={e.amount} />
        <SelectField
          label="Zona"
          name="zoneId"
          defaultValue={surcharge?.zoneId ?? ""}
          error={e.zoneId}
          options={[{ value: "", label: "Todas (por distancia)" }, ...paidZones.map((z) => ({ value: z.id, label: z.name }))]}
          hint="Las zonas gratuitas no admiten recargos."
        />
        <TextField label="Desde" name="startsAt" type="time" defaultValue={clockInput(surcharge?.startsAt ?? null)} error={e.startsAt} hint="Vacío = todo el día." />
        <TextField label="Hasta" name="endsAt" type="time" defaultValue={clockInput(surcharge?.endsAt ?? null)} hint="Si es menor que «Desde», cruza la medianoche." />
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="pb-1.5 text-sm font-semibold">Días</legend>
        <div className="flex flex-wrap gap-2">
          {DAY_LABELS.map((label, d) => (
            <label key={label} className="flex items-center gap-2 rounded-control bg-bg px-3 py-2 text-sm ring-1 ring-line has-[:checked]:ring-gold">
              <input type="checkbox" name="days" value={d} defaultChecked={surcharge ? surcharge.days.includes(d) : true} className="size-4 accent-gold" />
              {label}
            </label>
          ))}
        </div>
        {e.days && <span className="text-xs text-danger">{e.days}</span>}
      </fieldset>
      <CheckboxField name="isActive" label="Activo" defaultChecked={surcharge?.isActive ?? true} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={form.pending}>{form.pending ? "Guardando…" : surcharge ? "Guardar recargo" : "Crear recargo"}</Button>
        <Button variant="secondary" onClick={onDone}>Cancelar</Button>
        <SaveResult state={form.state} pending={form.pending} errors={e} />
      </div>
      {form.dialog}
    </form>
  );
}

export function SurchargesEditor({ surcharges, zones, activeNowIds }: { surcharges: AdminSurcharge[]; zones: AdminDeliveryZone[]; activeNowIds: string[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<AdminSurcharge | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const zoneName = (id: string | null) => (id ? (zones.find((z) => z.id === id)?.name ?? "Zona borrada") : "Todas las zonas por distancia");
  const appliesNow = (s: AdminSurcharge) => activeNowIds.includes(s.id);

  const toggle = (s: AdminSurcharge, confirmed: boolean) =>
    start(async () => {
      const r = await setDeliverySurchargeActive(s.id, !s.isActive, confirmed);
      setError(r.error ?? null);
      if (r.ok) router.refresh();
    });

  return (
    <div className="flex flex-col gap-3">
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {surcharges.length === 0 && editing !== "new" && <p className="text-sm text-fg-muted">Todavía no hay recargos.</p>}
      <ul className="flex flex-col gap-3">
        {surcharges.map((s) =>
          editing === s.id ? (
            <li key={s.id} className="rounded-card p-4 ring-1 ring-gold">
              <SurchargeForm surcharge={s} zones={zones} onDone={() => setEditing(null)} />
            </li>
          ) : (
            <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card bg-bg p-4 ring-1 ring-line">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="font-bold">
                  {s.name} <span className="tabular-nums text-gold">+{usd(s.amountUsdCents)}</span>
                </span>
                <span className="text-sm text-fg-muted">
                  {daysText(s.days)} · {hoursText(s)} · {zoneName(s.zoneId)}
                </span>
              </div>
              {s.isActive ? (appliesNow(s) ? <Badge tone="gold">Aplica ahora</Badge> : <Badge tone="success">Activo</Badge>) : <Badge>Inactivo</Badge>}
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => setEditing(s.id)}>Editar</Button>
                <Button size="sm" variant="secondary" disabled={pending} onClick={() => (s.isActive ? setConfirm(s) : toggle(s, false))}>
                  {s.isActive ? "Desactivar" : "Activar"}
                </Button>
              </div>
            </li>
          ),
        )}
      </ul>
      {editing === "new" ? (
        <div className="rounded-card p-4 ring-1 ring-gold">
          <SurchargeForm zones={zones} onDone={() => setEditing(null)} />
        </div>
      ) : (
        <Button variant="secondary" className="self-start" onClick={() => setEditing("new")}>Agregar recargo</Button>
      )}
      <ConfirmDialog
        open={!!confirm}
        title={`¿Desactivar «${confirm?.name}»?`}
        message="Dejará de sumarse a las cotizaciones del motor."
        confirmLabel="Desactivar"
        cancelLabel="Cancelar"
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          if (confirm) toggle(confirm, true);
          setConfirm(null);
        }}
      />
    </div>
  );
}
