"use server";

/**
 * Acciones del panel de Entregas. Todas:
 *  1. comprueban en el servidor que quien llama es administrador
 *     (authorizeAction), aunque el menú ya oculte el módulo;
 *  2. validan con las mismas reglas que el formulario (admin-rules.ts);
 *  3. escriben con la SESIÓN del administrador: la base vuelve a aplicar RLS
 *     y el activador audit_row() registra quién, cuándo, valores anteriores
 *     y nuevos en audit_log. Nunca se usa la clave secreta aquí.
 * Ninguna toca engine_enabled ni llama a proveedores de rutas.
 */
import { updateTag } from "next/cache";
import type { FormState } from "@/components/admin/form/fields";
import { describeDbError } from "@/lib/admin-form";
import { authorizeAction } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { countZoneReferences } from "@/services/admin/delivery.admin";
import { CACHE_TAGS } from "@/services/cache-tags";
import {
  parseOriginForm,
  parseProviderSettingsForm,
  parseSurchargeForm,
  parseTariffSettingsForm,
  parseZoneForm,
  sensitiveZoneChanges,
} from "@/services/delivery/admin-rules";
import { zoneFromRow } from "@/services/delivery/types";
import type { Json } from "@/types/database";

const NEEDS_CONFIRMATION: FormState = { error: "Confirma los cambios antes de guardar." };
const fields = (fd: FormData) => Object.fromEntries([...fd.entries()].map(([k, v]) => [k, typeof v === "string" ? v : ""]));
const confirmed = (fd: FormData) => fd.get("confirmed") === "1";

async function adminOnly(): Promise<FormState | null> {
  const auth = await authorizeAction(["admin"]);
  return "error" in auth ? { error: auth.error } : null;
}

function saved(id?: string): FormState {
  // Las zonas activas salen en el checkout actual: se renueva su caché
  updateTag(CACHE_TAGS.ordering);
  return { ok: true, id };
}

function dbError(error: { code?: string; message: string }): FormState {
  if (error.code === "23505") return { error: "Ya existe una zona con ese nombre.", fieldErrors: { name: "Nombre repetido." } };
  if (error.code === "23514") return { error: "La base rechazó los valores: revisa la modalidad, las tarifas y el polígono." };
  return describeDbError(error);
}

// --- Zonas ------------------------------------------------------------------

export async function saveDeliveryZone(_prev: FormState, formData: FormData): Promise<FormState> {
  const denied = await adminOnly();
  if (denied) return denied;
  const parsed = parseZoneForm(fields(formData));
  if (!parsed.ok) return { error: parsed.errors.form ?? "Revisa los campos marcados.", fieldErrors: parsed.errors };
  const { id, row } = parsed.value;
  const db = await createSupabaseServerClient();
  const data = { ...row, area: row.area as unknown as Json };

  if (!id) {
    const res = await db.from("delivery_zones").insert(data).select("id").single();
    return res.error ? dbError(res.error) : saved(res.data.id);
  }

  const current = await db.from("delivery_zones").select("*").eq("id", id).maybeSingle();
  if (current.error || !current.data) return { error: "La zona no existe o no tienes acceso." };
  const changes = sensitiveZoneChanges({ ...zoneFromRow(current.data), feeVesCents: current.data.fee_ves_cents }, row);
  if (changes.length && !confirmed(formData)) return NEEDS_CONFIRMATION;
  // Una zona gratuita no puede tener recargos propios (la volverían pagada)
  if (row.pricing_mode === "free") {
    const own = await db.from("delivery_surcharges").select("id", { count: "exact", head: true }).eq("zone_id", id);
    if (own.error) return describeDbError(own.error);
    if ((own.count ?? 0) > 0) return { error: "Esta zona tiene recargos propios: quítaselos antes de hacerla gratuita.", fieldErrors: { pricingMode: "Tiene recargos asociados." } };
  }
  const res = await db.from("delivery_zones").update(data).eq("id", id).select("id").single();
  return res.error ? dbError(res.error) : saved(res.data.id);
}

export async function setDeliveryZoneActive(id: string, active: boolean, isConfirmed: boolean): Promise<FormState> {
  const denied = await adminOnly();
  if (denied) return denied;
  if (!active && !isConfirmed) return NEEDS_CONFIRMATION;
  const db = await createSupabaseServerClient();
  const res = await db.from("delivery_zones").update({ is_active: active }).eq("id", id).select("id").single();
  return res.error ? dbError(res.error) : saved(id);
}

/** Borra solo si nada apunta a la zona; si no, recomienda desactivarla. */
export async function deleteDeliveryZone(id: string, isConfirmed: boolean): Promise<FormState> {
  const denied = await adminOnly();
  if (denied) return denied;
  if (!isConfirmed) return NEEDS_CONFIRMATION;
  const refs = await countZoneReferences(id);
  if (!refs) return { error: "No se pudo comprobar si la zona está en uso. No se borró." };
  const used = [
    refs.orders && `${refs.orders} pedido(s)`,
    refs.deliveries && `${refs.deliveries} entrega(s)`,
    refs.addresses && `${refs.addresses} dirección(es) de clientes`,
    refs.quotes && `${refs.quotes} cotización(es)`,
    refs.surcharges && `${refs.surcharges} recargo(s)`,
  ].filter(Boolean);
  if (used.length) return { error: `No se puede borrar: la usan ${used.join(", ")}. Desactívala para conservar el historial.` };
  const db = await createSupabaseServerClient();
  const res = await db.from("delivery_zones").delete().eq("id", id).select("id");
  if (res.error) return dbError(res.error);
  if (!res.data.length) return { error: "La zona no existe o no tienes acceso." };
  updateTag(CACHE_TAGS.ordering);
  return { ok: true };
}

// --- Recargos -----------------------------------------------------------------

export async function saveDeliverySurcharge(_prev: FormState, formData: FormData): Promise<FormState> {
  const denied = await adminOnly();
  if (denied) return denied;
  const db = await createSupabaseServerClient();
  const zones = await db.from("delivery_zones").select("id, pricing_mode");
  if (zones.error) return describeDbError(zones.error);
  const parsed = parseSurchargeForm(
    fields(formData),
    formData.getAll("days").map(String),
    zones.data.map((z) => ({ id: z.id, pricingMode: z.pricing_mode })),
  );
  if (!parsed.ok) return { error: "Revisa los campos marcados.", fieldErrors: parsed.errors };
  const { id, row } = parsed.value;
  if (id && !confirmed(formData)) return NEEDS_CONFIRMATION;
  const res = id
    ? await db.from("delivery_surcharges").update(row).eq("id", id).select("id").single()
    : await db.from("delivery_surcharges").insert(row).select("id").single();
  return res.error ? dbError(res.error) : saved(res.data.id);
}

export async function setDeliverySurchargeActive(id: string, active: boolean, isConfirmed: boolean): Promise<FormState> {
  const denied = await adminOnly();
  if (denied) return denied;
  if (!active && !isConfirmed) return NEEDS_CONFIRMATION;
  const db = await createSupabaseServerClient();
  if (active) {
    // Reactivar no puede dejar un recargo sobre una zona que ahora es gratuita
    const s = await db.from("delivery_surcharges").select("zone_id").eq("id", id).maybeSingle();
    if (s.data?.zone_id) {
      const z = await db.from("delivery_zones").select("pricing_mode").eq("id", s.data.zone_id).maybeSingle();
      if (z.data?.pricing_mode === "free") return { error: "Su zona es gratuita: no admite recargos." };
    }
  }
  const res = await db.from("delivery_surcharges").update({ is_active: active }).eq("id", id).select("id").single();
  return res.error ? dbError(res.error) : saved(id);
}

// --- Configuración (fila única delivery_config) ---------------------------------
// Cada acción escribe SOLO sus columnas: engine_enabled y tariff_version no se tocan
// (tariff_version la sube la base cuando cambian origen, distancia o redondeo).

export async function saveDispatchOrigin(_prev: FormState, formData: FormData): Promise<FormState> {
  const denied = await adminOnly();
  if (denied) return denied;
  const parsed = parseOriginForm(fields(formData));
  if (!parsed.ok) return { error: "Revisa los campos marcados.", fieldErrors: parsed.errors };
  if (!confirmed(formData)) return NEEDS_CONFIRMATION;
  const db = await createSupabaseServerClient();
  const res = await db.from("delivery_config").update(parsed.value).eq("id", 1).select("id").single();
  return res.error ? describeDbError(res.error) : { ok: true };
}

export async function saveTariffSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  const denied = await adminOnly();
  if (denied) return denied;
  const parsed = parseTariffSettingsForm(fields(formData));
  if (!parsed.ok) return { error: "Revisa los campos marcados.", fieldErrors: parsed.errors };
  if (!confirmed(formData)) return NEEDS_CONFIRMATION;
  const db = await createSupabaseServerClient();
  const res = await db.from("delivery_config").update(parsed.value).eq("id", 1).select("id").single();
  return res.error ? describeDbError(res.error) : { ok: true };
}

export async function saveProviderSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  const denied = await adminOnly();
  if (denied) return denied;
  const parsed = parseProviderSettingsForm(fields(formData));
  if (!parsed.ok) return { error: "Revisa los campos marcados.", fieldErrors: parsed.errors };
  const db = await createSupabaseServerClient();
  const res = await db.from("delivery_config").update(parsed.value).eq("id", 1).select("id").single();
  return res.error ? describeDbError(res.error) : { ok: true };
}

/** Cambia solo la prioridad (editor rápido de Cobertura). Pide confirmación. */
export async function setDeliveryZonePriority(id: string, priority: number, isConfirmed: boolean): Promise<FormState> {
  const denied = await adminOnly();
  if (denied) return denied;
  if (!Number.isInteger(priority) || priority < -1000 || priority > 1000) return { error: "Prioridad: número entero entre -1000 y 1000." };
  if (!isConfirmed) return NEEDS_CONFIRMATION;
  const db = await createSupabaseServerClient();
  const res = await db.from("delivery_zones").update({ priority }).eq("id", id).select("id").single();
  return res.error ? dbError(res.error) : saved(id);
}
