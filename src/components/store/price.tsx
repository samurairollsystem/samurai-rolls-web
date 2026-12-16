import { formatMoney, primaryCurrency } from "@/lib/money";
import { cn } from "@/lib/cn";
import type { Money } from "@/types/catalog";

/**
 * Precio principal (USD si existe) y, debajo, el de la otra moneda si el
 * plato lo tiene. El precio en Bs. es el manual o, si la tienda convierte,
 * el calculado con la tasa oficial (lo resuelve catalog.service).
 */
export function Price({ price, compareAt, size = "md", tone = "gold", className }: {
  price: Money;
  compareAt?: Money;
  size?: "md" | "lg";
  /** El precio en dorado es parte de la identidad; "plain" para fondos de color. */
  tone?: "gold" | "plain";
  className?: string;
}) {
  const main = primaryCurrency(price);
  const other = main === "USD" ? "VES" : "USD";
  const mainText = formatMoney(price, main);
  const compareText = compareAt ? formatMoney(compareAt, main) : null;
  const otherText = formatMoney(price, other);

  return (
    <div className={cn("flex flex-col", className)}>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className={cn("font-extrabold tabular-nums", tone === "gold" ? "text-gold" : "text-fg", size === "lg" ? "text-3xl" : "text-lg")}>
          {mainText}
        </span>
        {compareText && (
          <s className="text-sm tabular-nums text-fg-subtle">
            <span className="sr-only">Antes </span>
            {compareText}
          </s>
        )}
      </div>
      {otherText && <span className="text-xs tabular-nums text-fg-muted">{otherText}</span>}
    </div>
  );
}
