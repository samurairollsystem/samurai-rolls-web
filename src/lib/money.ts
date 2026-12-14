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

export function centsIn(money: Money, currency: CurrencyCode): number | null {
  return currency === "USD" ? money.usdCents : money.vesCents;
}

/** Precio en una moneda, o null si el plato no tiene precio en ella. */
export function formatMoney(money: Money, currency: CurrencyCode): string | null {
  const cents = centsIn(money, currency);
  return cents === null ? null : formatCents(cents, currency);
}

/** Moneda principal para mostrar: USD si existe; si no, Bs. */
export function primaryCurrency(money: Money): CurrencyCode {
  return money.usdCents !== null ? "USD" : "VES";
}

export function formatPrimary(money: Money): string {
  return formatMoney(money, primaryCurrency(money)) ?? "";
}
