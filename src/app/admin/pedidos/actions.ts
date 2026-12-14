"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authorizeAction } from "@/lib/auth";
import { parseMoneyInput } from "@/lib/money";
import {
  approvePayment,
  createPaymentForOrder,
  rejectPayment,
  setOrderAdjustments,
  setOrderStatus,
} from "@/services/admin/operations.admin";
import type { OrderStatus } from "@/types/ordering";

export type OpState = { ok?: boolean; error?: string; message?: string };

const uuid = z.uuid();
const done = (id: string, message: string): OpState => {
  revalidatePath(`/admin/pedidos/${id}`);
  return { ok: true, message };
};

/**
 * Cada acción vuelve a comprobar el rol aquí y, sobre todo, en la función
 * SQL (require_role): el botón visible no es la seguridad.
 */
export async function approvePaymentAction(orderId: string, paymentId: string): Promise<OpState> {
  const auth = await authorizeAction(["admin", "cashier"]);
  if ("error" in auth) return { error: auth.error };
  if (!uuid.safeParse(paymentId).success || !uuid.safeParse(orderId).success) return { error: "Datos no válidos." };
  const r = await approvePayment(paymentId);
  return r.ok ? done(orderId, "Pago aprobado. El pedido pasó a cocina.") : { error: r.error };
}

export async function rejectPaymentAction(_prev: OpState, formData: FormData): Promise<OpState> {
  const auth = await authorizeAction(["admin", "cashier"]);
  if ("error" in auth) return { error: auth.error };
  const orderId = String(formData.get("orderId"));
  const paymentId = String(formData.get("paymentId"));
  const reason = String(formData.get("reason") ?? "").trim();
  if (!uuid.safeParse(paymentId).success || !uuid.safeParse(orderId).success) return { error: "Datos no válidos." };
  if (reason.length < 3) return { error: "Escribe el motivo del rechazo." };
  const r = await rejectPayment(paymentId, reason);
  return r.ok ? done(orderId, "Pago rechazado.") : { error: r.error };
}

export async function adjustOrderAction(_prev: OpState, formData: FormData): Promise<OpState> {
  const auth = await authorizeAction(["admin", "cashier"]);
  if ("error" in auth) return { error: auth.error };
  const orderId = String(formData.get("orderId"));
  if (!uuid.safeParse(orderId).success) return { error: "Datos no válidos." };
  const fee = parseMoneyInput(String(formData.get("deliveryFee") ?? "")) ?? 0;
  const discount = parseMoneyInput(String(formData.get("discount") ?? "")) ?? 0;
  if (Number.isNaN(fee) || Number.isNaN(discount)) return { error: "Monto no válido. Ejemplo: 3,50" };
  const r = await setOrderAdjustments(orderId, discount, fee);
  return r.ok ? done(orderId, "Total actualizado. Avísale al cliente el nuevo monto.") : { error: r.error };
}

const NEXT: OrderStatus[] = ["preparing", "ready", "out_for_delivery", "delivered"];

export async function advanceOrderAction(orderId: string, status: OrderStatus): Promise<OpState> {
  const auth = await authorizeAction(["admin", "cashier", "kitchen"]);
  if ("error" in auth) return { error: auth.error };
  if (!uuid.safeParse(orderId).success || !NEXT.includes(status)) return { error: "Datos no válidos." };
  const r = await setOrderStatus(orderId, status);
  return r.ok ? done(orderId, "Estado actualizado.") : { error: r.error };
}

export async function cancelOrderAction(_prev: OpState, formData: FormData): Promise<OpState> {
  const auth = await authorizeAction(["admin", "cashier"]);
  if ("error" in auth) return { error: auth.error };
  const orderId = String(formData.get("orderId"));
  const reason = String(formData.get("reason") ?? "").trim();
  if (!uuid.safeParse(orderId).success) return { error: "Datos no válidos." };
  if (reason.length < 3) return { error: "Escribe el motivo de la cancelación." };
  const r = await setOrderStatus(orderId, "cancelled", reason);
  return r.ok ? done(orderId, "Pedido cancelado.") : { error: r.error };
}

/** Tras un rechazo: abre un nuevo pago para que el cliente vuelva a pagar. */
export async function reopenPaymentAction(orderId: string, methodId: string): Promise<OpState> {
  const auth = await authorizeAction(["admin", "cashier"]);
  if ("error" in auth) return { error: auth.error };
  if (!uuid.safeParse(orderId).success || !uuid.safeParse(methodId).success) return { error: "Datos no válidos." };
  const r = await createPaymentForOrder(orderId, methodId);
  return r.ok ? done(orderId, "Nuevo pago abierto. El cliente puede volver a pagar desde su enlace.") : { error: r.error };
}
