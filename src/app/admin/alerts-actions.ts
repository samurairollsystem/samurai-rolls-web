"use server";

import { z } from "zod";
import { authorizeAction } from "@/lib/auth";
import { listOrdersCreatedAfter, type NewOrderAlert } from "@/services/admin/ordering.admin";

export type NewOrdersResult = { cursor: string; orders: NewOrderAlert[] } | { error: string };

const since = z.iso.datetime({ offset: true }).nullable();

/** Pedidos nuevos desde `cursor`. Solo caja y administración (se comprueba aquí y por RLS). */
export async function pollNewOrders(cursor: string | null): Promise<NewOrdersResult> {
  const auth = await authorizeAction(["admin", "cashier"]);
  if ("error" in auth) return { error: auth.error };
  const parsed = since.safeParse(cursor);
  if (!parsed.success) return { error: "Cursor no válido." };
  try {
    return await listOrdersCreatedAfter(parsed.data);
  } catch {
    return { error: "No se pudieron consultar los pedidos nuevos." };
  }
}
