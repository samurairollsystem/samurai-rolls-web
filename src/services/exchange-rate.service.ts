import "server-only";

import { revalidateTag } from "next/cache";
import { fetchOfficialRate } from "@/integrations/bcv/rate";
import { getPublicEnv } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { CACHE_TAGS } from "@/services/cache-tags";

/**
 * Tasa vigente y su actualización automática.
 * Las tasas se guardan en exchange_rates (historial: no se editan ni se
 * borran). Cada pedido en Bs. guarda la tasa con la que se calculó.
 */

export type StoredRate = { vesPerUsd: number; effectiveAt: string; source: string; createdAt: string };

/** Última tasa que ya rige (effective_at <= ahora). Lectura pública. */
export async function getCurrentRate(): Promise<StoredRate | null> {
  if (!getPublicEnv()) return null;
  const supabase = createSupabasePublicClient();
  if (!supabase) return null;
  const { data } = await supabase
    .from("exchange_rates")
    .select("ves_per_usd, effective_at, source, created_at")
    .lte("effective_at", new Date().toISOString())
    .order("effective_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ? { vesPerUsd: Number(data.ves_per_usd), effectiveAt: data.effective_at, source: data.source, createdAt: data.created_at } : null;
}

export type RefreshResult =
  | { status: "saved"; vesPerUsd: number; effectiveAt: string; source: string }
  | { status: "unchanged"; vesPerUsd: number; source: string }
  | { status: "error"; error: string };

/**
 * Consulta la tasa oficial y la registra si es nueva.
 * Se llama desde el servicio programado diario, desde el panel («Actualizar
 * ahora») y, si la tasa tiene más de 12 h, antes de crear un pedido.
 */
export async function refreshOfficialRate(): Promise<RefreshResult> {
  let admin;
  try {
    admin = createSupabaseAdminClient();
  } catch {
    return { status: "error", error: "Falta SUPABASE_SECRET_KEY en el servidor." };
  }

  const { rate, errors } = await fetchOfficialRate();
  if (!rate) {
    console.error("[tasa] No se pudo obtener la tasa oficial:", errors.join(" | "));
    return { status: "error", error: "No se pudo consultar la tasa del BCV en este momento." };
  }

  const vesPerUsd = Math.round(rate.vesPerUsd * 1e6) / 1e6;
  const now = new Date();
  // Si es la primera tasa, rige desde ya aunque el BCV la publique para mañana
  // (si no, no habría tasa para convertir hoy).
  const current = await getCurrentRate();
  let effectiveAt = rate.effectiveAt;
  if (!current && effectiveAt > now) effectiveAt = now;

  // ¿Ya está registrada esta misma tasa para esa fecha valor (o la vigente es igual)?
  const { data: same } = await admin
    .from("exchange_rates")
    .select("id")
    .eq("ves_per_usd", vesPerUsd)
    .gte("effective_at", new Date(effectiveAt.getTime() - 36 * 3600_000).toISOString())
    .limit(1);
  if (same && same.length > 0) return { status: "unchanged", vesPerUsd, source: rate.source };

  const { error } = await admin.from("exchange_rates").insert({
    ves_per_usd: vesPerUsd,
    effective_at: effectiveAt.toISOString(),
    source: rate.source,
    notes: "Registro automático",
  });
  if (error) {
    console.error("[tasa] No se pudo guardar:", error.code, error.message);
    return { status: "error", error: "No se pudo guardar la tasa." };
  }

  // Los precios en Bs. de la tienda dependen de la tasa
  revalidateTag(CACHE_TAGS.catalog, "max");
  revalidateTag(CACHE_TAGS.ordering, "max");
  return { status: "saved", vesPerUsd, effectiveAt: effectiveAt.toISOString(), source: rate.source };
}

/** Actualiza solo si la tasa vigente tiene más de `maxAgeHours` (o no hay). Nunca lanza. */
export async function refreshRateIfStale(maxAgeHours = 12): Promise<void> {
  try {
    const current = await getCurrentRate();
    const age = current ? Date.now() - new Date(current.createdAt).getTime() : Infinity;
    if (age > maxAgeHours * 3600_000) await refreshOfficialRate();
  } catch (e) {
    console.error("[tasa]", e instanceof Error ? e.message : e);
  }
}
