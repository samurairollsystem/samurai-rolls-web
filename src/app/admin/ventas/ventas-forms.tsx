"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState, useTransition } from "react";
import { CheckboxField, FormSection, SelectField, TextAreaField, TextField, type FormState } from "@/components/admin/form/fields";
import { Badge } from "@/components/ui/badge";
import { GuardedCancelButton, GuardedForm } from "@/components/admin/form/form-guard";
import { Button } from "@/components/ui/button";
import { currencyConfig, CURRENCIES, type CurrencyCode } from "@/config/currency";
import { centsToInput, formatCents } from "@/lib/money";
import type { AdminPaymentMethod, AdminRate, AdminStoreOrdering, AdminZone } from "@/services/admin/ordering.admin";
import { PAYMENT_DETAIL_FIELDS, PAYMENT_KIND_LABELS, type PaymentMethodKind } from "@/types/ordering";
import { addManualRate, refreshRateAction, savePaymentMethod, saveOrderingSettings, saveZone } from "./actions";

function Result({ state, pending, savedText = "Guardado." }: { state: FormState; pending: boolean; savedText?: string }) {
  if (pending) return null;
  if (state.ok) return <p role="status" className="text-sm text-success">{savedText}</p>;
  if (state.error) return <p role="alert" className="text-sm text-danger">{state.error}</p>;
  return null;
}

/** Tras guardar, vuelve a leer la página (los datos vienen del servidor). */
function useRefreshOnSave(state: FormState, onSaved?: () => void) {
  const router = useRouter();
  useEffect(() => {
    if (state.ok) {
      router.refresh();
      onSaved?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
}

function CurrencyChecks({ name, selected, error }: { name: string; selected: CurrencyCode[]; error?: string }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="pb-1.5 text-sm font-semibold">Monedas</legend>
      <div className="flex flex-wrap gap-3">
        {CURRENCIES.map((c) => (
          <label key={c} className="flex items-center gap-2 rounded-control bg-bg px-3 py-2 text-sm ring-1 ring-line">
            <input type="checkbox" name={name} value={c} defaultChecked={selected.includes(c)} className="size-4 accent-gold" />
            {currencyConfig.labels[c]}
          </label>
        ))}
      </div>
      {error && <span className="text-xs text-danger">{error}</span>}
    </fieldset>
  );
}

// --- Ajustes generales ------------------------------------------------------

export function OrderingSettingsForm({ store, readiness }: { store: AdminStoreOrdering; readiness: string[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveOrderingSettings, {});
  useRefreshOnSave(state);
  const e = state.fieldErrors ?? {};

  return (
    <GuardedForm action={action} state={state}>
      <FormSection title="Recepción de pedidos" description="Mientras esté desactivada, la tienda muestra el menú y ofrece pedir por WhatsApp.">
        {readiness.length > 0 && (
          <div className="rounded-card bg-warning-soft p-4 text-sm text-warning">
            <p className="font-bold">Antes de abrir la tienda:</p>
            <ul className="mt-1 list-disc pl-5">
              {readiness.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>
        )}
        <CheckboxField name="ordersEnabled" label="Aceptar pedidos en línea" hint="Activa el carrito y el checkout en la tienda." defaultChecked={store.ordersEnabled} />
        <div className="grid gap-4 sm:grid-cols-2">
          <CurrencyChecks name="currencies" selected={store.currencies} error={e.currencies} />
          <SelectField
            label="Moneda principal"
            name="defaultCurrency"
            defaultValue={store.defaultCurrency}
            error={e.defaultCurrency}
            options={CURRENCIES.map((c) => ({ value: c, label: currencyConfig.labels[c] }))}
          />
        </div>
        <SelectField
          label="Precios en bolívares"
          name="vesPolicy"
          defaultValue={store.vesPolicy}
          hint="Con la tasa BCV, los platos y zonas sin precio en Bs. se calculan solos: USD × tasa oficial del día. Si un plato tiene precio manual en Bs., se usa ese."
          options={[
            { value: "convert_from_usd", label: "Calcular con la tasa oficial del BCV (automático)" },
            { value: "manual_only", label: "Solo precios en Bs. cargados a mano" },
          ]}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <CheckboxField name="deliveryEnabled" label="Delivery" defaultChecked={store.deliveryEnabled} />
          <CheckboxField name="pickupEnabled" label="Retiro en el local" defaultChecked={store.pickupEnabled} />
        </div>
        {e.fulfillment && <p className="text-xs text-danger">{e.fulfillment}</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Dirección para retirar" name="pickupAddress" defaultValue={store.pickupAddress} error={e.pickupAddress} maxLength={300} />
          <TextField label="Instrucciones para retirar" name="pickupInstructions" defaultValue={store.pickupInstructions} maxLength={500} placeholder="Avísanos al llegar por WhatsApp" />
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" disabled={pending}>
            {pending ? "Guardando…" : "Guardar ajustes"}
          </Button>
          <Result state={state} pending={pending} savedText="Ajustes guardados. La tienda ya los usa." />
        </div>
      </FormSection>
    </GuardedForm>
  );
}

// --- Métodos de pago --------------------------------------------------------

export function PaymentMethodForm({ method, onDone }: { method?: AdminPaymentMethod; onDone?: () => void }) {
  const [state, action, pending] = useActionState<FormState, FormData>(savePaymentMethod, {});
  const [kind, setKind] = useState<PaymentMethodKind>(method?.kind ?? "pago_movil");
  useRefreshOnSave(state, onDone);
  const e = state.fieldErrors ?? {};

  return (
    <GuardedForm action={action} state={state} className="flex flex-col gap-4">
      <input type="hidden" name="id" value={method?.id ?? ""} />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="Tipo"
          name="kind"
          value={kind}
          onChange={(ev) => setKind(ev.target.value as PaymentMethodKind)}
          options={(Object.keys(PAYMENT_KIND_LABELS) as PaymentMethodKind[]).map((k) => ({ value: k, label: PAYMENT_KIND_LABELS[k] }))}
        />
        <TextField label="Nombre que ve el cliente" name="name" defaultValue={method?.name ?? PAYMENT_KIND_LABELS[kind]} error={e.name} required maxLength={80} />
        <CurrencyChecks name="currencies" selected={method?.currencies ?? (kind === "binance" ? ["USD"] : ["VES"])} error={e.currencies} />
        <TextField label="Orden" name="sortOrder" type="number" defaultValue={method?.sortOrder ?? 0} />
      </div>
      <div className="grid gap-4 rounded-card bg-bg p-4 ring-1 ring-line sm:grid-cols-2">
        <p className="text-sm font-bold text-gold sm:col-span-2">Datos de cobro (el cliente los ve solo para su pedido)</p>
        {PAYMENT_DETAIL_FIELDS[kind].map((f) => (
          <TextField key={`${kind}-${f.key}`} label={f.label} name={`detail_${f.key}`} defaultValue={method?.details[f.key] ?? ""} placeholder={f.placeholder} maxLength={120} />
        ))}
      </div>
      <TextAreaField label="Instrucciones adicionales" name="instructions" defaultValue={method?.instructions} maxLength={1000} placeholder="Ej.: Envía la captura del pago por WhatsApp." />
      <CheckboxField name="isActive" label="Activo" hint="Solo los métodos activos aparecen en el checkout." defaultChecked={method?.isActive ?? true} />
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={pending}>
          {pending ? "Guardando…" : method ? "Guardar método" : "Agregar método"}
        </Button>
        {onDone && (
          <GuardedCancelButton onDone={onDone} />
        )}
        <Result state={state} pending={pending} />
      </div>
    </GuardedForm>
  );
}

export function PaymentMethodsSection({ methods }: { methods: AdminPaymentMethod[] }) {
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <FormSection title="Métodos de pago" description="Pago Móvil, transferencia y Binance. Los datos de cobro no son públicos: cada cliente solo ve los de su pedido.">
      <ul className="flex flex-col gap-3">
        {methods.map((m) =>
          editing === m.id ? (
            <li key={m.id} className="rounded-card p-4 ring-1 ring-gold">
              <PaymentMethodForm method={m} onDone={() => setEditing(null)} />
            </li>
          ) : (
            <li key={m.id} className="flex flex-wrap items-center gap-3 rounded-card bg-bg p-4 ring-1 ring-line">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-bold">{m.name}</span>
                <span className="text-sm text-fg-subtle">
                  {PAYMENT_KIND_LABELS[m.kind]} · {m.currencies.join(" / ")}
                </span>
              </span>
              {m.isActive ? <Badge tone="success">Activo</Badge> : <Badge>Inactivo</Badge>}
              <Button size="sm" variant="secondary" onClick={() => setEditing(m.id)}>
                Editar
              </Button>
            </li>
          ),
        )}
      </ul>
      {editing === "new" ? (
        <div className="rounded-card p-4 ring-1 ring-gold">
          <PaymentMethodForm onDone={() => setEditing(null)} />
        </div>
      ) : (
        <Button variant="secondary" className="self-start" onClick={() => setEditing("new")}>
          Agregar método de pago
        </Button>
      )}
    </FormSection>
  );
}

// --- Zonas -----------------------------------------------------------------

export function ZoneForm({ zone, onDone }: { zone?: AdminZone; onDone?: () => void }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveZone, {});
  useRefreshOnSave(state, onDone);
  const e = state.fieldErrors ?? {};
  return (
    <GuardedForm action={action} state={state} className="flex flex-col gap-4">
      <input type="hidden" name="id" value={zone?.id ?? ""} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Nombre" name="name" defaultValue={zone?.name} error={e.name} required maxLength={80} placeholder="Chacao" />
        <TextField label="Descripción" name="description" defaultValue={zone?.description} maxLength={300} placeholder="Urbanizaciones que cubre" />
        <TextField label="Costo en USD" name="feeUsd" inputMode="decimal" defaultValue={centsToInput(zone?.feeUsdCents)} error={e.feeUsd} hint="Vacío = se confirma manualmente." />
        <TextField label="Costo en Bs." name="feeVes" inputMode="decimal" defaultValue={centsToInput(zone?.feeVesCents)} error={e.feeVes} hint="Vacío = se confirma manualmente." />
        <TextField label="Orden" name="sortOrder" type="number" defaultValue={zone?.sortOrder ?? 0} />
      </div>
      <CheckboxField name="isActive" label="Activa" defaultChecked={zone?.isActive ?? true} />
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={pending}>
          {pending ? "Guardando…" : zone ? "Guardar zona" : "Agregar zona"}
        </Button>
        {onDone && (
          <GuardedCancelButton onDone={onDone} />
        )}
        <Result state={state} pending={pending} />
      </div>
    </GuardedForm>
  );
}

export function ZonesSection({ zones }: { zones: AdminZone[] }) {
  const [editing, setEditing] = useState<string | null>(null);
  const fee = (c: number | null, cur: CurrencyCode) => (c === null ? "por confirmar" : formatCents(c, cur));
  return (
    <FormSection title="Zonas de delivery" description="Costo fijo por zona. Si una zona no tiene costo en la moneda del pedido, lo confirmas tú desde el pedido antes de aprobar el pago.">
      <p className="text-sm text-fg-muted">
        Cobertura con polígonos, tarifas por distancia, prioridades y recargos:{" "}
        <Link href="/admin/entregas/zonas" className="font-bold text-gold hover:underline">Entregas</Link>.
      </p>
      <ul className="flex flex-col gap-3">
        {zones.map((z) =>
          editing === z.id ? (
            <li key={z.id} className="rounded-card p-4 ring-1 ring-gold">
              <ZoneForm zone={z} onDone={() => setEditing(null)} />
            </li>
          ) : (
            <li key={z.id} className="flex flex-wrap items-center gap-3 rounded-card bg-bg p-4 ring-1 ring-line">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-bold">{z.name}</span>
                <span className="text-sm text-fg-subtle">
                  {fee(z.feeUsdCents, "USD")} · {fee(z.feeVesCents, "VES")}
                </span>
              </span>
              {z.isActive ? <Badge tone="success">Activa</Badge> : <Badge>Inactiva</Badge>}
              <Button size="sm" variant="secondary" onClick={() => setEditing(z.id)}>
                Editar
              </Button>
            </li>
          ),
        )}
      </ul>
      {editing === "new" ? (
        <div className="rounded-card p-4 ring-1 ring-gold">
          <ZoneForm onDone={() => setEditing(null)} />
        </div>
      ) : (
        <Button variant="secondary" className="self-start" onClick={() => setEditing("new")}>
          Agregar zona
        </Button>
      )}
    </FormSection>
  );
}

// --- Tasa BCV ---------------------------------------------------------------

const rateFmt = new Intl.NumberFormat("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
const dateFmt = new Intl.DateTimeFormat("es-VE", { timeZone: "America/Caracas", weekday: "short", day: "2-digit", month: "short", hour: "numeric", minute: "2-digit" });

export function ExchangeRateSection({
  rates,
  current,
  upcoming,
  policy,
}: {
  rates: AdminRate[];
  current: AdminRate | null;
  upcoming: AdminRate | null;
  policy: AdminStoreOrdering["vesPolicy"];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<FormState>({});
  const [manual, manualAction, manualPending] = useActionState<FormState, FormData>(addManualRate, {});
  useRefreshOnSave(manual);

  return (
    <FormSection
      title="Tasa oficial BCV"
      description="Se actualiza sola todos los días (y también cuando entra un pedido si la tasa tiene más de 12 horas). Cada pedido en Bs. guarda la tasa con la que se cobró."
    >
      {policy !== "convert_from_usd" && (
        <p className="rounded-card bg-bg p-3 text-sm text-fg-muted ring-1 ring-line">
          La conversión está desactivada: elige «Calcular con la tasa oficial del BCV» en Recepción de pedidos para usarla en la tienda.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-card bg-bg p-4 ring-1 ring-gold/50">
          <p className="text-xs text-fg-subtle">Vigente</p>
          {current ? (
            <>
              <p className="text-3xl font-extrabold tabular-nums">{rateFmt.format(current.vesPerUsd)} Bs.</p>
              <p className="text-xs text-fg-muted">
                por dólar · {current.source} · desde {dateFmt.format(new Date(current.effectiveAt))}
              </p>
            </>
          ) : (
            <p className="text-sm text-warning">Todavía no hay tasa registrada.</p>
          )}
        </div>
        {upcoming && (
          <div className="rounded-card bg-bg p-4 ring-1 ring-line">
            <p className="text-xs text-fg-subtle">Próxima (ya publicada por el BCV)</p>
            <p className="text-2xl font-extrabold tabular-nums">{rateFmt.format(upcoming.vesPerUsd)} Bs.</p>
            <p className="text-xs text-fg-muted">rige desde {dateFmt.format(new Date(upcoming.effectiveAt))}</p>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="secondary"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await refreshRateAction();
              setResult(r);
              if (r.ok) router.refresh();
            })
          }
        >
          {pending ? "Consultando el BCV…" : "Actualizar ahora"}
        </Button>
        {result.ok && <p role="status" className="text-sm text-success">{result.id}</p>}
        {result.error && <p role="alert" className="text-sm text-danger">{result.error}</p>}
      </div>
      <details className="rounded-card bg-bg p-4 ring-1 ring-line">
        <summary className="cursor-pointer text-sm font-bold">Registrar la tasa a mano (si el BCV no responde)</summary>
        <form action={manualAction} className="flex flex-wrap items-end gap-3 pt-4">
          <TextField label="Bs. por dólar" name="rate" inputMode="decimal" placeholder="301,37" error={manual.fieldErrors?.rate} className="w-48" />
          <Button type="submit" disabled={manualPending}>
            {manualPending ? "Guardando…" : "Registrar tasa"}
          </Button>
          {manual.ok && <p role="status" className="text-sm text-success">{manual.id}</p>}
          {manual.error && !manual.fieldErrors && <p role="alert" className="text-sm text-danger">{manual.error}</p>}
        </form>
      </details>
      {rates.length > 1 && (
        <details>
          <summary className="cursor-pointer text-sm font-bold text-fg-muted">Historial reciente</summary>
          <ul className="mt-3 flex flex-col gap-1 text-sm text-fg-muted">
            {rates.map((r, i) => (
              <li key={i} className="tabular-nums">
                {dateFmt.format(new Date(r.effectiveAt))}: {rateFmt.format(r.vesPerUsd)} Bs. · {r.source}
              </li>
            ))}
          </ul>
        </details>
      )}
    </FormSection>
  );
}
