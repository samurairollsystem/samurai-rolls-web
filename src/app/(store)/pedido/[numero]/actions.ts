"use server";

import { reportPayment } from "@/services/orders.service";

export type ReportState = { ok?: boolean; error?: string; reference?: string };

/** «Ya pagué»: deja constancia de la referencia. La verificación es manual. */
export async function reportPaymentAction(_prev: ReportState, formData: FormData): Promise<ReportState> {
  const orderNumber = String(formData.get("orderNumber") ?? "");
  const token = String(formData.get("token") ?? "");
  const reference = String(formData.get("reference") ?? "").trim();
  if (reference.length < 4) return { error: "Escribe la referencia del pago (al menos 4 caracteres)." };
  const result = await reportPayment(orderNumber, token, reference);
  return result.ok ? { ok: true, reference } : { error: result.error };
}
