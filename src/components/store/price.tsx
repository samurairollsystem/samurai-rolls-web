import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/cn";
import type { Money } from "@/types/catalog";

/**
 * Muestra el precio en USD con su equivalente en Bs.
 * Cuando exista el selector de moneda (fase Checkout), la moneda
 * principal vendrá del contexto del carrito.
 */
export function Price({ price, compareAt, size = "md", className }: {
  price: Money;
  compareAt?: Money;
  size?: "md" | "lg";
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col", className)}>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className={cn("font-bold tabular-nums text-ink", size === "lg" ? "text-2xl" : "text-base")}>
          {formatMoney(price, "USD")}
        </span>
        {compareAt && (
          <s className="text-sm tabular-nums text-ink-muted" aria-label={`Antes ${formatMoney(compareAt, "USD")}`}>
            {formatMoney(compareAt, "USD")}
          </s>
        )}
      </div>
      <span className="text-xs tabular-nums text-ink-muted">{formatMoney(price, "VES")}</span>
    </div>
  );
}
