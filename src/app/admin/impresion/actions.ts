"use server";

import { z } from "zod";
import type { TicketPayload } from "@/components/admin/print/ticket";
import { authorizeAction } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Estación de impresión en el navegador.
 * ---------------------------------------------------------------
 * La cola (print_jobs) la llena la base de datos sola: comanda al confirmar
 * el pago y comprobante al marcar «listo». Tomar y cerrar trabajos son
 * funciones reservadas a service_role; aquí se llaman SOLO después de
 * comprobar que quien pide es personal del local. La clave secreta nunca
 * sale del servidor.
 */
const ROLES = ["admin", "cashier", "kitchen"] as const;
const stationSchema = z.string().regex(/^[a-z0-9-]{4,24}$/);

export type ClaimedJob = { id: string; type: "kitchen_ticket" | "sale_receipt"; orderNumber: string; payload: TicketPayload };
export type StationResult<T> = { ok: true; data: T } | { ok: false; error: string };

async function worker(station: string): Promise<StationResult<string>> {
  const auth = await authorizeAction([...ROLES]);
  if ("error" in auth) return { ok: false, error: auth.error };
  if (!stationSchema.safeParse(station).success) return { ok: false, error: "Estación no válida." };
  return { ok: true, data: `web:${auth.userId.slice(0, 8)}:${station}` };
}

function admin() {
  try {
    return createSupabaseAdminClient();
  } catch {
    return null;
  }
}

/** Toma hasta 3 trabajos pendientes (o abandonados hace más de 5 min). */
export async function claimPrintJobs(station: string): Promise<StationResult<ClaimedJob[]>> {
  const w = await worker(station);
  if (!w.ok) return w;
  const client = admin();
  if (!client) return { ok: false, error: "Falta SUPABASE_SECRET_KEY en el servidor." };
  const { data, error } = await client.rpc("claim_print_jobs", { p_worker: w.data, p_limit: 3 });
  if (error) return { ok: false, error: "No se pudo leer la cola de impresión." };
  return {
    ok: true,
    data: (data ?? []).map((j) => {
      const payload = j.payload as unknown as TicketPayload;
      return { id: j.id, type: j.job_type, orderNumber: payload.order_number, payload };
    }),
  };
}

export async function completePrintJob(station: string, jobId: string): Promise<StationResult<null>> {
  const w = await worker(station);
  if (!w.ok) return w;
  if (!z.uuid().safeParse(jobId).success) return { ok: false, error: "Trabajo no válido." };
  const client = admin();
  if (!client) return { ok: false, error: "Falta SUPABASE_SECRET_KEY en el servidor." };
  const { error } = await client.rpc("complete_print_job", { p_job_id: jobId, p_worker: w.data });
  return error ? { ok: false, error: error.message } : { ok: true, data: null };
}

export async function failPrintJob(station: string, jobId: string, message: string): Promise<StationResult<null>> {
  const w = await worker(station);
  if (!w.ok) return w;
  if (!z.uuid().safeParse(jobId).success) return { ok: false, error: "Trabajo no válido." };
  const client = admin();
  if (!client) return { ok: false, error: "Falta SUPABASE_SECRET_KEY en el servidor." };
  const { error } = await client.rpc("fail_print_job", { p_job_id: jobId, p_worker: w.data, p_error: message.slice(0, 300) });
  return error ? { ok: false, error: error.message } : { ok: true, data: null };
}

export type RecentJob = {
  id: string;
  type: "kitchen_ticket" | "sale_receipt";
  status: "pending" | "processing" | "completed" | "failed";
  orderNumber: string;
  createdAt: string;
  printedAt: string | null;
  isReprint: boolean;
  lastError: string | null;
  payload: TicketPayload;
};

/** Últimos trabajos (con la sesión del usuario: RLS decide qué ve). */
export async function listRecentPrintJobs(): Promise<StationResult<RecentJob[]>> {
  const auth = await authorizeAction([...ROLES]);
  if ("error" in auth) return { ok: false, error: auth.error };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("print_jobs")
    .select("id, job_type, status, payload, created_at, printed_at, is_reprint, last_error")
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) return { ok: false, error: "No se pudo leer el historial de impresión." };
  return {
    ok: true,
    data: (data ?? []).map((j) => {
      const payload = j.payload as unknown as TicketPayload;
      return {
        id: j.id,
        type: j.job_type,
        status: j.status,
        orderNumber: payload.order_number,
        createdAt: j.created_at,
        printedAt: j.printed_at,
        isReprint: j.is_reprint,
        lastError: j.last_error,
        payload,
      };
    }),
  };
}
