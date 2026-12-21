import type { CurrencyCode } from "@/config/currency";
import type { Money } from "@/types/catalog";

/**
 * Formato único de montos en toda la app (tienda, panel, tickets y WhatsApp):
 * cifra con miles «.» y decimales «,», y la moneda DESPUÉS: «12,50 USD»,
 * «1.150,00 Bs». Separador sin salto (U+00A0) para que no se parta en dos líneas.
 */
const number = new Intl.NumberFormat("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const CURRENCY_SUFFIX: Record<CurrencyCode, string> = { USD: "USD", VES: "Bs" };

/** Formatea un monto en centavos: 1250 → «12,50 USD». O(1). */
export function formatCents(cents: number, currency: CurrencyCode): string {
  return `${number.format(cents / 100)}\u00a0${CURRENCY_SUFFIX[currency]}`;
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

/**
 * Lee un monto escrito por una persona y lo devuelve en centavos enteros.
 * Acepta "12", "12.5", "12,50", "1.234,56" y "1,234.56": el último separador
 * con 1–2 cifras detrás es el decimal; los demás son de miles.
 * "" → null (sin precio). Texto inválido → NaN. O(n).
 */
export function parseMoneyInput(raw: string): number | null {
  const text = raw.replace(/\s|\$|usd|bs\.?(s\.?)?/gi, "");
  if (text === "") return null;
  if (!/^\d[\d.,]*$/.test(text)) return Number.NaN;
  const lastSep = Math.max(text.lastIndexOf("."), text.lastIndexOf(","));
  const decimals = lastSep >= 0 ? text.slice(lastSep + 1) : "";
  const isDecimal = lastSep >= 0 && decimals.length > 0 && decimals.length <= 2;
  const intPart = (isDecimal ? text.slice(0, lastSep) : text).replace(/[.,]/g, "");
  const frac = isDecimal ? decimals.padEnd(2, "0") : "00";
  const cents = Number(intPart || "0") * 100 + Number(frac);
  return Number.isSafeInteger(cents) ? cents : Number.NaN;
}

/** Centavos → texto editable con coma decimal: 125050 → "1250,50". */
export function centsToInput(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return "";
  const whole = Math.trunc(cents / 100);
  const frac = String(Math.abs(cents % 100)).padStart(2, "0");
  return frac === "00" ? String(whole) : `${whole},${frac}`;
}
