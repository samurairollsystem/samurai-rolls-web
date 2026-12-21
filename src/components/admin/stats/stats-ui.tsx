import Link from "next/link";
import type { ReactNode } from "react";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/cn";

type Money = { USD: number; VES: number };

/** Monto por moneda: solo muestra las que tienen movimiento. Nunca suma monedas. */
export function MoneyLines({ value, size = "lg" }: { value: Money; size?: "lg" | "md" }) {
  const parts = (["USD", "VES"] as const).filter((c) => value[c] > 0);
  if (parts.length === 0) return <span className={cn("font-extrabold tabular-nums", size === "lg" ? "text-3xl" : "text-xl")}>—</span>;
  return (
    <span className="flex flex-col">
      {parts.map((c, i) => (
        <span key={c} className={cn("whitespace-nowrap font-extrabold tabular-nums", i === 0 ? (size === "lg" ? "text-3xl" : "text-xl") : "text-base text-fg-muted")}>
          {formatCents(value[c], c)}
        </span>
      ))}
    </span>
  );
}

const DOT = { gold: "bg-gold", warning: "bg-warning", primary: "bg-primary-text", success: "bg-success" } as const;

/**
 * Tarjeta de un indicador. Con `href` es un enlace y lo indica con «›».
 * `dot` marca el estado con un color (prioridad de un vistazo); `className`
 * permite, por ejemplo, ocupar dos columnas en teléfonos.
 */
export function StatTile({
  label,
  children,
  hint,
  href,
  tone,
  dot,
  className,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
  href?: string;
  tone?: "alert";
  dot?: keyof typeof DOT;
  className?: string;
}) {
  const body = (
    <>
      <span className="flex items-start justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2 text-sm text-fg-muted">
          {dot && <span aria-hidden className={cn("size-2 shrink-0 rounded-full", DOT[dot])} />}
          <span className="min-w-0">{label}</span>
        </span>
        {href && (
          <span aria-hidden className="text-lg leading-5 text-fg-subtle transition-colors group-hover/tile:text-gold">
            ›
          </span>
        )}
      </span>
      <span className="mt-1 min-w-0">{children}</span>
      {hint && <span className="mt-1 text-xs text-fg-subtle">{hint}</span>}
    </>
  );
  const cls = cn(
    "group/tile flex min-w-0 flex-col rounded-card bg-surface p-4 ring-1 xl:py-3",
    tone === "alert" ? "ring-gold" : "ring-line",
    href && "transition-[box-shadow,background-color] hover:bg-surface-2 hover:ring-gold/70 active:bg-surface-2",
    className,
  );
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export function BigCount({ value }: { value: number }) {
  return <span className="text-3xl font-extrabold tabular-nums xl:text-[1.75rem] xl:leading-9">{value}</span>;
}

/**
 * Columnas de una sola serie (pedidos vendidos por día). Un solo color:
 * no hace falta leyenda; el título dice qué se mide. Cada columna muestra su
 * detalle al pasar el cursor o enfocarla, y hay una tabla para lectores.
 */
export function DailyBars({ data }: { data: { day: string; label: string; sold: number; revenue: Money }[] }) {
  const max = Math.max(1, ...data.map((d) => d.sold));
  const ticks = [max, Math.round(max / 2), 0].filter((v, i, a) => a.indexOf(v) === i);
  return (
    <figure className="flex flex-col gap-3">
      <div className="flex gap-2">
        <div className="-my-1.5 flex h-[calc(11rem+0.75rem)] w-5 flex-col justify-between text-right text-[11px] leading-3 tabular-nums text-fg-subtle" aria-hidden>
          {ticks.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
        <div className="relative flex h-44 flex-1 items-end gap-[2px] border-b border-line pb-0">
          {data.map((d) => {
            const h = (d.sold / max) * 100;
            const detail = [`${d.sold} ${d.sold === 1 ? "pedido" : "pedidos"}`, d.revenue.USD ? formatCents(d.revenue.USD, "USD") : "", d.revenue.VES ? formatCents(d.revenue.VES, "VES") : ""].filter(Boolean).join(" · ");
            return (
              <div key={d.day} className="group relative flex h-full flex-1 flex-col items-center justify-end" tabIndex={0} aria-label={`${d.label}: ${detail}`}>
                <div className="pointer-events-none absolute bottom-full z-10 mb-1 hidden whitespace-nowrap rounded-control bg-surface-2 px-2 py-1 text-xs text-fg ring-1 ring-line-strong group-hover:block group-focus:block">
                  <span className="font-bold">{d.label}</span> · {detail}
                </div>
                <div
                  className="w-full max-w-7 rounded-t-[4px] bg-gold transition-opacity group-hover:opacity-80"
                  style={{ height: d.sold ? `max(${h}%, 3px)` : 0 }}
                />
              </div>
            );
          })}
        </div>
      </div>
      <div className="flex gap-[2px] pl-7 text-[10px] text-fg-subtle" aria-hidden>
        {data.map((d, i) => (
          <span key={d.day} className="flex-1 text-center">
            {i % 2 === data.length % 2 ? d.label.split(" ").slice(-1)[0] : ""}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>Pedidos vendidos por día</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.day}>
              <th scope="row">{d.label}</th>
              <td>{d.sold}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** Ranking con barras horizontales de un solo color y el valor escrito. */
export function RankBars({ items, unit }: { items: { name: string; value: number }[]; unit: string }) {
  if (items.length === 0) return <p className="text-sm text-fg-subtle">Todavía no hay datos.</p>;
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="flex flex-col gap-3">
      {items.map((i) => (
        <li key={i.name} className="flex flex-col gap-1">
          <span className="flex justify-between gap-3 text-sm">
            <span className="truncate">{i.name}</span>
            <span className="shrink-0 font-bold tabular-nums">
              {i.value} <span className="font-normal text-fg-subtle">{unit}</span>
            </span>
          </span>
          <span className="h-2 rounded-full bg-surface-2">
            <span className="block h-2 rounded-full bg-gold" style={{ width: `${(i.value / max) * 100}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}
