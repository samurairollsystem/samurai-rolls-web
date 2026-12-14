/**
 * Configuración de monedas.
 * La tasa de referencia será administrable desde el panel (Configuración)
 * y cada pedido guardará una copia de la tasa usada. Este valor solo se
 * usa para el contenido de demostración.
 */
export const CURRENCIES = ["USD", "VES"] as const;
export type CurrencyCode = (typeof CURRENCIES)[number];

export const currencyConfig = {
  defaultCurrency: "USD" as CurrencyCode,
  /** Bs. por 1 USD — VALOR DE DEMOSTRACIÓN, no usar como tasa real */
  demoReferenceRate: 250,
  labels: {
    USD: "Dólares (USD)",
    VES: "Bolívares (Bs.)",
  } satisfies Record<CurrencyCode, string>,
};
