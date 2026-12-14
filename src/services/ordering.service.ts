/**
 * Ajustes de venta que ve la tienda: si acepta pedidos, monedas, entrega,
 * métodos de pago (sin sus datos de cobro) y zonas de delivery.
 * Cacheado; el panel lo invalida con updateTag("ordering").
 */
import { cacheLife, cacheTag } from "next/cache";
import type { CurrencyCode } from "@/config/currency";
import { getPublicEnv } from "@/lib/env";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { CACHE_TAGS } from "@/services/cache-tags";
import type { OrderingConfig, PaymentMethodKind } from "@/types/ordering";

const CLOSED: OrderingConfig = {
  ordersEnabled: false,
  currencies: ["USD"],
  defaultCurrency: "USD",
  deliveryEnabled: false,
  pickupEnabled: false,
  pickupAddress: "",
  pickupInstructions: "",
  paymentMethods: [],
  zones: [],
  vesPerUsd: null,
};

export async function getOrderingConfig(): Promise<OrderingConfig> {
  "use cache";
  cacheLife("minutes");
  cacheTag(CACHE_TAGS.ordering);

  if (!getPublicEnv()) return CLOSED;
  const supabase = createSupabasePublicClient();
  if (!supabase) return CLOSED;

  const [settings, methods, zones, rateRes] = await Promise.all([
    supabase
      .from("store_settings")
      .select("orders_enabled, enabled_currencies, default_currency, delivery_enabled, pickup_enabled, pickup_address, pickup_instructions, ves_price_policy")
      .maybeSingle(),
    supabase.from("payment_methods").select("id, kind, display_name, accepted_currencies").eq("is_active", true).order("sort_order"),
    supabase.from("delivery_zones").select("id, name, description, fee_usd_cents, fee_ves_cents").eq("is_active", true).order("sort_order").order("name"),
    supabase.rpc("current_exchange_rate"),
  ]);

  if (settings.error || !settings.data) {
    console.error("[ordering] No se pudieron leer los ajustes:", settings.error?.message);
    return CLOSED;
  }
  const s = settings.data;
  const converting = s.ves_price_policy === "convert_from_usd";
  const rawRate = rateRes.data !== null && rateRes.data !== undefined ? Number(rateRes.data) : Number.NaN;
  const rate = converting && rawRate > 0 ? rawRate : null;
  const paymentMethods = (methods.data ?? []).map((m) => ({
    id: m.id,
    kind: m.kind as PaymentMethodKind,
    name: m.display_name,
    currencies: m.accepted_currencies as CurrencyCode[],
  }));

  return {
    // Sin métodos de pago activos no se puede pagar: la tienda queda cerrada.
    ordersEnabled: s.orders_enabled && paymentMethods.length > 0,
    currencies: s.enabled_currencies as CurrencyCode[],
    defaultCurrency: s.default_currency as CurrencyCode,
    deliveryEnabled: s.delivery_enabled,
    pickupEnabled: s.pickup_enabled,
    pickupAddress: s.pickup_address,
    pickupInstructions: s.pickup_instructions,
    paymentMethods,
    zones: (zones.data ?? []).map((z) => ({
      id: z.id,
      name: z.name,
      description: z.description,
      feeUsdCents: z.fee_usd_cents,
      // Igual que create_order(): costo manual en Bs. o, si se convierte, USD × tasa
      feeVesCents: z.fee_ves_cents !== null ? Number(z.fee_ves_cents) : rate !== null && z.fee_usd_cents !== null ? Math.round(z.fee_usd_cents * rate) : null,
    })),
    vesPerUsd: rate,
  };
}
