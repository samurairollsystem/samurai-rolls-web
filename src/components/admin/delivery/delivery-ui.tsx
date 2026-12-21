import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";
import { formatCents } from "@/lib/money";
import { PRICING_MODE_LABELS } from "@/services/delivery/admin-rules";
import type { PricingMode } from "@/services/delivery/types";

/** Piezas visuales del panel de Entregas (sin estado: valen en servidor y cliente). */

export const usd = (cents: number | null | undefined) => (cents === null || cents === undefined ? "—" : formatCents(cents, "USD"));
export const kmText = (km: number | null | undefined) => (km === null || km === undefined ? "Sin límite" : `${km.toLocaleString("es-VE")} km`);
export const coord = (n: number) => n.toFixed(6);

const dateFmt = new Intl.DateTimeFormat("es-VE", { timeZone: "America/Caracas", day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
export const when = (iso: string) => dateFmt.format(new Date(iso));

export function ModeBadge({ mode }: { mode: PricingMode }) {
  const tone = mode === "free" ? "success" : mode === "distance" ? "gold" : "neutral";
  return <Badge tone={tone}>{PRICING_MODE_LABELS[mode]}</Badge>;
}

export function ActiveBadge({ active }: { active: boolean }) {
  return active ? <Badge tone="success">Activa</Badge> : <Badge>Inactiva</Badge>;
}

export function Panel({ title, description, actions, children, className }: { title: string; description?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("flex min-w-0 flex-col gap-4 rounded-panel bg-surface p-5 ring-1 ring-line sm:p-6 xl:p-5", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="display text-3xl xl:text-2xl">{title}</h2>
          {description && <p className="max-w-[70ch] text-sm text-fg-muted">{description}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "gold" | "danger" | "success" }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-card bg-bg p-4 ring-1 ring-line">
      <span className="text-xs font-semibold uppercase tracking-wide text-fg-subtle">{label}</span>
      <span className={cn("text-2xl font-extrabold tabular-nums", tone === "gold" && "text-gold", tone === "danger" && "text-danger", tone === "success" && "text-success")}>{value}</span>
      {hint && <span className="text-xs text-fg-muted">{hint}</span>}
    </div>
  );
}

/** Lista de pares etiqueta–valor, compacta. */
export function Facts({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
      {items.map((i) => (
        <div key={i.label} className="flex min-w-0 flex-col gap-0.5">
          <dt className="text-xs text-fg-subtle">{i.label}</dt>
          <dd className="break-words font-semibold">{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Aviso fijo: el motor está apagado y nada de esto afecta al checkout todavía. */
export function EngineNotice({ enabled }: { enabled: boolean }) {
  if (enabled)
    return (
      <p role="status" className="rounded-card bg-success-soft p-3 text-sm text-success ring-1 ring-success/40">
        Motor de delivery <strong>activado</strong>: el checkout cotiza con estas zonas y tarifas.
      </p>
    );
  return (
    <p role="status" className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-card bg-warning-soft p-3 text-sm text-warning ring-1 ring-warning/40">
      <strong>Motor desactivado.</strong>
      <span className="text-fg-muted">
        El checkout sigue cobrando la tarifa fija de cada zona (Pagos y entrega). Las tarifas por distancia, la cobertura y los recargos se aplicarán cuando se active el motor.
      </span>
    </p>
  );
}

export function NotReady() {
  return (
    <p className="rounded-panel bg-surface p-6 text-fg-muted ring-1 ring-line">
      No se pudo leer la configuración de entregas. Si la base de datos todavía no tiene aplicada la migración del motor de delivery
      (<code>20261217000100_delivery_engine.sql</code>), aplícala primero: este módulo trabaja sobre sus tablas.
    </p>
  );
}
