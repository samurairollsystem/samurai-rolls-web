"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { sendAutomaticNotification, sendForStatus } from "@/services/notifications.service";
import type { NotificationKind } from "@/lib/whatsapp/messages";
import { z } from "zod";
import { authorizeAction } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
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
  revalidatePath("/admin/caja");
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
  if (!r.ok) return { error: r.error };
  // Con la API de WhatsApp configurada, el cliente recibe el aviso solo
  after(() => sendAutomaticNotification(orderId, "preparing"));
  return done(orderId, "Pago aprobado. El pedido pasó a cocina. Avisa al cliente abajo.");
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
  const reason = String(formData.get("reason") ?? "").trim();
  if (reason.length < 3) return { error: "Escribe el motivo del ajuste." };
  if (reason.length > 300) return { error: "El motivo es demasiado largo (máximo 300 caracteres)." };
  const r = await setOrderAdjustments(orderId, discount, fee, reason);
  return r.ok ? done(orderId, "Total actualizado. Avísale al cliente el nuevo monto.") : { error: r.error };
}

const NEXT: OrderStatus[] = ["preparing", "ready", "out_for_delivery", "delivered"];

export async function advanceOrderAction(orderId: string, status: OrderStatus): Promise<OpState> {
  const auth = await authorizeAction(["admin", "cashier", "kitchen"]);
  if ("error" in auth) return { error: auth.error };
  if (!uuid.safeParse(orderId).success || !NEXT.includes(status)) return { error: "Datos no válidos." };
  const r = await setOrderStatus(orderId, status);
  if (!r.ok) return { error: r.error };
  after(() => sendForStatus(orderId, status));
  const notify = status === "out_for_delivery" || status === "ready";
  return done(orderId, notify ? "Estado actualizado. Avisa al cliente abajo." : "Estado actualizado.");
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

const KINDS = ["order_received", "preparing", "out_for_delivery", "ready_for_pickup", "feedback"] as const;

/** El personal pulsó «Enviar por WhatsApp»: queda registrado quién y cuándo. */
export async function markNotificationSent(orderId: string, kind: NotificationKind): Promise<OpState> {
  const auth = await authorizeAction(["admin", "cashier"]);
  if ("error" in auth) return { error: auth.error };
  if (!uuid.safeParse(orderId).success || !(KINDS as readonly string[]).includes(kind)) return { error: "Datos no válidos." };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("order_notifications").insert({ order_id: orderId, kind, channel: "whatsapp_link" });
  if (error) return { error: "No se pudo registrar el aviso." };
  revalidatePath(`/admin/pedidos/${orderId}`);
  revalidatePath("/admin/pedidos");
  return { ok: true };
}
