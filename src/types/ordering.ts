import type { CurrencyCode } from "@/config/currency";

export type PaymentMethodKind = "pago_movil" | "bank_transfer" | "binance";

export const PAYMENT_KIND_LABELS: Record<PaymentMethodKind, string> = {
  pago_movil: "Pago Móvil",
  bank_transfer: "Transferencia bancaria",
  binance: "Binance Pay",
};

/** Lo que la tienda pública sabe de un método de pago (nunca los datos de cobro). */
export type PublicPaymentMethod = {
  id: string;
  kind: PaymentMethodKind;
  name: string;
  currencies: CurrencyCode[];
};

export type DeliveryZone = {
  id: string;
  name: string;
  description: string;
  feeUsdCents: number | null;
  feeVesCents: number | null;
};

export type OrderingConfig = {
  ordersEnabled: boolean;
  currencies: CurrencyCode[];
  defaultCurrency: CurrencyCode;
  deliveryEnabled: boolean;
  pickupEnabled: boolean;
  pickupAddress: string;
  pickupInstructions: string;
  paymentMethods: PublicPaymentMethod[];
  zones: DeliveryZone[];
  /** Tasa oficial usada para mostrar precios en Bs. (null si no se convierte) */
  vesPerUsd: number | null;
};

export type OrderStatus = "pending_payment" | "confirmed" | "preparing" | "ready" | "out_for_delivery" | "delivered" | "cancelled";
export type PaymentStatus = "pending" | "under_review" | "approved" | "rejected" | "refund_recorded";

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending_payment: "Esperando pago",
  confirmed: "Pago confirmado",
  preparing: "En preparación",
  ready: "Listo",
  out_for_delivery: "En camino",
  delivered: "Entregado",
  cancelled: "Cancelado",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: "Pendiente",
  under_review: "En revisión",
  approved: "Aprobado",
  rejected: "Rechazado",
  refund_recorded: "Reembolsado",
};

/**
 * Datos de cobro por tipo de método. Se guardan en payment_method_details
 * (privado) y el cliente los ve solo para SU pedido pendiente de pago.
 */
export const PAYMENT_DETAIL_FIELDS: Record<PaymentMethodKind, { key: string; label: string; placeholder?: string }[]> = {
  pago_movil: [
    { key: "bank", label: "Banco", placeholder: "0102 - Banco de Venezuela" },
    { key: "phone", label: "Teléfono", placeholder: "0414-1234567" },
    { key: "id_number", label: "Cédula o RIF", placeholder: "V-12345678" },
    { key: "holder", label: "Titular" },
  ],
  bank_transfer: [
    { key: "bank", label: "Banco" },
    { key: "account_number", label: "Número de cuenta", placeholder: "0102-0000-00-0000000000" },
    { key: "account_type", label: "Tipo de cuenta", placeholder: "Corriente" },
    { key: "id_number", label: "Cédula o RIF" },
    { key: "holder", label: "Titular" },
  ],
  binance: [
    { key: "binance_id", label: "Binance Pay ID" },
    { key: "email", label: "Correo de Binance" },
    { key: "holder", label: "Titular" },
  ],
};

export function paymentDetailRows(kind: PaymentMethodKind, details: Record<string, unknown>) {
  return PAYMENT_DETAIL_FIELDS[kind]
    .map((f) => ({ label: f.label, value: typeof details[f.key] === "string" ? (details[f.key] as string) : "" }))
    .filter((r) => r.value.trim() !== "");
}
