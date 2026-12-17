import "server-only";

/**
 * Operaciones del personal (pagos, estados, entregas, impresión, liquidaciones).
 * ---------------------------------------------------------------
 * Cada función llama a una función SQL transaccional con la SESIÓN del
 * usuario: la base de datos comprueba el rol (require_role) y aplica RLS.
 * Aquí no se decide ningún permiso: este módulo solo traduce errores.
 */
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database, Enums } from "@/types/database";

type Fn = Database["public"]["Functions"];
export type OpResult<T> = { ok: true; data: T } | { ok: false; error: string };

const FRIENDLY_CODES = new Set(["P0001", "P0002", "22023", "42501"]);

async function call<K extends keyof Fn>(fn: K, args: Fn[K]["Args"]): Promise<OpResult<Fn[K]["Returns"]>> {
  const supabase = await createSupabaseServerClient();
  // El cliente tipado exige el nombre literal; los argumentos ya están tipados por K
  const { data, error } = await (supabase.rpc as (f: K, a: Fn[K]["Args"]) => ReturnType<typeof supabase.rpc>)(fn, args);
  if (error) {
    return {
      ok: false,
      error: FRIENDLY_CODES.has(error.code ?? "") ? error.message : "La operación no se pudo completar. Inténtalo de nuevo.",
    };
  }
  return { ok: true, data: data as Fn[K]["Returns"] };
}

// --- Pagos (verificación manual) -------------------------------------
export const approvePayment = (paymentId: string) => call("approve_payment", { p_payment_id: paymentId });
export const startPaymentReview = (paymentId: string, reference?: string) =>
  call("start_payment_review", { p_payment_id: paymentId, p_reference: reference });
export const rejectPayment = (paymentId: string, reason: string) =>
  call("reject_payment", { p_payment_id: paymentId, p_reason: reason });
export const createPaymentForOrder = (orderId: string, methodId: string, reference = "") =>
  call("create_payment_for_order", { p_order_id: orderId, p_method_id: methodId, p_reference: reference });
export const recordRefund = (paymentId: string, note: string) => call("record_refund", { p_payment_id: paymentId, p_note: note });

// --- Pedidos ------------------------------------------------------------
/** Ajuste manual de descuento y delivery. El motivo es obligatorio (lo exige la base). */
export const setOrderAdjustments = (orderId: string, discountCents: number, deliveryFeeCents: number, reason: string) =>
  call("set_order_adjustments", {
    p_order_id: orderId,
    p_discount_cents: discountCents,
    p_delivery_fee_cents: deliveryFeeCents,
    p_reason: reason,
  });
export const setOrderStatus = (orderId: string, status: Enums<"order_status">, reason?: string) =>
  call("set_order_status", { p_order_id: orderId, p_status: status, p_reason: reason });

// --- Entregas -----------------------------------------------------------
export const assignDelivery = (deliveryId: string, driverId: string, driverPayCents?: number, currency?: Enums<"currency_code">) =>
  call("assign_delivery", {
    p_delivery_id: deliveryId,
    p_driver_id: driverId,
    p_driver_pay_cents: driverPayCents,
    p_driver_pay_currency: currency,
  });
export const driverUpdateDelivery = (deliveryId: string, status: Enums<"delivery_status">, note?: string) =>
  call("driver_update_delivery", { p_delivery_id: deliveryId, p_status: status, p_note: note });

// --- Impresión (el servicio local usa claim/complete/fail con su propia clave) ---
export const retryPrintJob = (jobId: string) => call("retry_print_job", { p_job_id: jobId });
export const reprintOrderTicket = (orderId: string, type: Enums<"print_job_type">) =>
  call("reprint_order_ticket", { p_order_id: orderId, p_type: type });

// --- Liquidaciones ------------------------------------------------------
export const createDriverSettlement = (driverId: string, date: string, currency: Enums<"currency_code">) =>
  call("create_driver_settlement", { p_driver_id: driverId, p_date: date, p_currency: currency });
export const closeDriverSettlement = (settlementId: string, amountPaidCents: number, notes = "") =>
  call("close_driver_settlement", { p_settlement_id: settlementId, p_amount_paid_cents: amountPaidCents, p_notes: notes });
