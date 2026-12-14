import type { CurrencyCode } from "@/config/currency";
import type { Money } from "@/types/catalog";

const formatters: Record<CurrencyCode, Intl.NumberFormat> = {
  USD: new Intl.NumberFormat("es-VE", { style: "currency", currency: "USD" }),
  VES: new Intl.NumberFormat("es-VE", { style: "currency", currency: "VES" }),
};

/** Formatea un monto en centavos. O(1). */
export function formatCents(cents: number, currency: CurrencyCode): string {
  return formatters[currency].format(cents / 100);
}

export function formatMoney(money: Money, currency: CurrencyCode): string {
  return formatCents(currency === "USD" ? money.usdCents : money.vesCents, currency);
}
