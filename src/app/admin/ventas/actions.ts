"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/components/admin/form/fields";
import { checkbox, describeDbError, fieldErrorsOf } from "@/lib/admin-form";
import { authorizeAction } from "@/lib/auth";
import { parseMoneyInput } from "@/lib/money";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { CACHE_TAGS } from "@/services/cache-tags";
import { refreshOfficialRate } from "@/services/exchange-rate.service";
import { PAYMENT_DETAIL_FIELDS, type PaymentMethodKind } from "@/types/ordering";

const currencies = (formData: FormData) =>
  [...new Set(formData.getAll("currencies").map(String))].filter((c): c is "USD" | "VES" => c === "USD" || c === "VES");

const optionalId = z.preprocess((v) => (v ? v : undefined), z.uuid().optional());

async function admin() {
  const auth = await authorizeAction(["admin"]);
  return "error" in auth ? auth : null;
}

// --- Ajustes generales -------------------------------------------------

export async function saveOrderingSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  const denied = await admin();
  if (denied) return denied;

  const enabled = currencies(formData);
  const defaultCurrency = String(formData.get("defaultCurrency"));
  const delivery = checkbox(formData.get("deliveryEnabled"));
  const pickup = checkbox(formData.get("pickupEnabled"));
  const fieldErrors: Record<string, string> = {};
  if (enabled.length === 0) fieldErrors.currencies = "Activa al menos una moneda.";
  if (!enabled.includes(defaultCurrency as "USD" | "VES")) fieldErrors.defaultCurrency = "La moneda principal debe estar activa.";
  if (!delivery && !pickup) fieldErrors.fulfillment = "Activa delivery, retiro o ambos.";
  const pickupAddress = String(formData.get("pickupAddress") ?? "").trim().slice(0, 300);
  if (pickup && pickupAddress.length < 5) fieldErrors.pickupAddress = "Escribe la dirección para retirar.";
  if (Object.keys(fieldErrors).length) return { error: "Revisa los campos marcados.", fieldErrors };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("store_settings")
    .update({
      orders_enabled: checkbox(formData.get("ordersEnabled")),
      enabled_currencies: enabled,
      default_currency: defaultCurrency as "USD" | "VES",
      delivery_enabled: delivery,
      pickup_enabled: pickup,
      pickup_address: pickupAddress,
      pickup_instructions: String(formData.get("pickupInstructions") ?? "").trim().slice(0, 500),
      ves_price_policy: formData.get("vesPolicy") === "convert_from_usd" ? "convert_from_usd" : "manual_only",
    })
    .eq("id", true);
  if (error) return describeDbError(error);
  updateTag(CACHE_TAGS.ordering);
  updateTag(CACHE_TAGS.catalog);
  return { ok: true };
}

// --- Tasa oficial ------------------------------------------------------------

/** «Actualizar ahora»: consulta el BCV y registra la tasa si cambió. */
export async function refreshRateAction(): Promise<FormState> {
  const denied = await admin();
  if (denied) return denied;
  const r = await refreshOfficialRate();
  if (r.status === "error") return { error: `${r.error} Puedes registrarla a mano abajo.` };
  updateTag(CACHE_TAGS.ordering);
  updateTag(CACHE_TAGS.catalog);
  return { ok: true, id: r.status === "saved" ? `Tasa registrada: ${r.vesPerUsd} Bs. por dólar (${r.source}).` : `La tasa no ha cambiado: ${r.vesPerUsd} Bs. por dólar.` };
}

/** Respaldo si el BCV no responde: el admin copia la tasa publicada. */
export async function addManualRate(_prev: FormState, formData: FormData): Promise<FormState> {
  const denied = await admin();
  if (denied) return denied;
  const raw = String(formData.get("rate") ?? "").trim();
  // "301,37" o "1.234,56" (coma decimal) · "301.37" (punto decimal)
  const rate = Number(raw.includes(",") ? raw.replace(/\./g, "").replace(",", ".") : raw);
  if (!(rate >= 1 && rate <= 1_000_000)) return { error: "Tasa no válida. Ejemplo: 301,37", fieldErrors: { rate: "Ejemplo: 301,37" } };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("exchange_rates").insert({ ves_per_usd: Math.round(rate * 1e6) / 1e6, source: "Manual (BCV)", notes: "Registrada desde el panel" });
  if (error) return describeDbError(error);
  updateTag(CACHE_TAGS.ordering);
  updateTag(CACHE_TAGS.catalog);
  return { ok: true, id: `Tasa registrada: ${rate} Bs. por dólar.` };
}

// --- Métodos de pago -----------------------------------------------------

const methodSchema = z.object({
  id: optionalId,
  kind: z.enum(["pago_movil", "bank_transfer", "binance"]),
  name: z.string().trim().min(1, "Escribe un nombre.").max(80),
  instructions: z.string().trim().max(1000),
  sortOrder: z.coerce.number().int().min(-9999).max(9999),
});

export async function savePaymentMethod(_prev: FormState, formData: FormData): Promise<FormState> {
  const denied = await admin();
  if (denied) return denied;
  const parsed = methodSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Revisa los campos marcados.", fieldErrors: fieldErrorsOf(parsed.error) };
  const d = parsed.data;
  const accepted = currencies(formData);
  if (accepted.length === 0) return { error: "Elige al menos una moneda.", fieldErrors: { currencies: "Elige al menos una moneda." } };

  const details: Record<string, string> = {};
  for (const f of PAYMENT_DETAIL_FIELDS[d.kind as PaymentMethodKind]) {
    const v = String(formData.get(`detail_${f.key}`) ?? "").trim().slice(0, 120);
    if (v) details[f.key] = v;
  }
  const isActive = checkbox(formData.get("isActive"));
  if (isActive && Object.keys(details).length === 0)
    return { error: "Carga los datos de cobro antes de activar el método: el cliente los necesita para pagar." };

  const supabase = await createSupabaseServerClient();
  const row = { kind: d.kind, display_name: d.name, customer_instructions: d.instructions, accepted_currencies: accepted, is_active: isActive, sort_order: d.sortOrder };
  const saved = d.id
    ? await supabase.from("payment_methods").update(row).eq("id", d.id).select("id").single()
    : await supabase.from("payment_methods").insert(row).select("id").single();
  if (saved.error) return describeDbError(saved.error);

  const det = await supabase.from("payment_method_details").upsert({ method_id: saved.data.id, details });
  if (det.error) return { error: "El método se guardó, pero no sus datos de cobro. Inténtalo de nuevo.", id: saved.data.id };

  updateTag(CACHE_TAGS.ordering);
  return { ok: true, id: saved.data.id };
}

// --- Zonas de delivery --------------------------------------------------

const money = z.string().transform((v, ctx) => {
  const cents = parseMoneyInput(v);
  if (Number.isNaN(cents)) {
    ctx.addIssue({ code: "custom", message: "Monto no válido." });
    return z.NEVER;
  }
  return cents;
});

const zoneSchema = z.object({
  id: optionalId,
  name: z.string().trim().min(1, "Escribe el nombre.").max(80),
  description: z.string().trim().max(300),
  feeUsd: money,
  feeVes: money,
  sortOrder: z.coerce.number().int().min(-9999).max(9999),
});

export async function saveZone(_prev: FormState, formData: FormData): Promise<FormState> {
  const denied = await admin();
  if (denied) return denied;
  const parsed = zoneSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Revisa los campos marcados.", fieldErrors: fieldErrorsOf(parsed.error) };
  const d = parsed.data;
  const row = {
    name: d.name,
    description: d.description,
    fee_usd_cents: d.feeUsd,
    fee_ves_cents: d.feeVes,
    sort_order: d.sortOrder,
    is_active: checkbox(formData.get("isActive")),
  };
  const supabase = await createSupabaseServerClient();
  const saved = d.id
    ? await supabase.from("delivery_zones").update(row).eq("id", d.id).select("id").single()
    : await supabase.from("delivery_zones").insert(row).select("id").single();
  if (saved.error) {
    if (saved.error.code === "23505") return { error: "Ya existe una zona con ese nombre.", fieldErrors: { name: "Nombre repetido." } };
    return describeDbError(saved.error);
  }
  updateTag(CACHE_TAGS.ordering);
  return { ok: true, id: saved.data.id };
}
