/**
 * Tipos del motor de delivery (Fase 3). Reflejan las columnas de la
 * migración 20261217000100 en camelCase; zoneFromRow() hace la conversión.
 * Todos los importes son centavos de USD, enteros.
 */
import type { Tables } from "@/types/database";
import type { LatLng } from "@/lib/geo";

export type PricingMode = "free" | "distance" | "fixed";

export type DeliveryZone = {
  id: string;
  name: string;
  isActive: boolean;
  pricingMode: PricingMode;
  priority: number;
  sortOrder: number;
  /** GeoJSON tal como viene de la base (se valida antes de usarlo) */
  area: unknown;
  feeUsdCents: number | null;
  baseUsdCents: number | null;
  perKmUsdCents: number | null;
  surchargeUsdCents: number | null;
  minFeeUsdCents: number | null;
  maxFeeUsdCents: number | null;
  maxDistanceKm: number | null;
};

export type DeliverySurcharge = {
  id: string;
  name: string;
  amountUsdCents: number;
  /** 0 = domingo … 6 = sábado */
  days: number[];
  /** "HH:MM" o "HH:MM:SS" en hora de Caracas; null = todo el día */
  startsAt: string | null;
  endsAt: string | null;
  zoneId: string | null;
  isActive: boolean;
};

/** Parte de delivery_config que usa el cálculo */
export type TariffConfig = {
  maxDistanceKm: number | null;
  /** 1 = sin redondeo */
  roundingStepUsdCents: number;
  tariffVersion: number;
};

/** Hora local de Caracas del momento del cálculo (se pasa como dato: el motor no lee el reloj). */
export type LocalTime = { day: number; minutes: number };

export type ZoneIssue =
  | "invalid_area"
  | "missing_rates"
  | "free_with_rates"
  | "min_above_max"
  | "fixed_without_fee"
  | "negative_amount"
  | "bad_max_distance";

export const zoneFromRow = (r: Tables<"delivery_zones">): DeliveryZone => ({
  id: r.id,
  name: r.name,
  isActive: r.is_active,
  pricingMode: r.pricing_mode,
  priority: r.priority,
  sortOrder: r.sort_order,
  area: r.area,
  feeUsdCents: r.fee_usd_cents,
  baseUsdCents: r.base_usd_cents,
  perKmUsdCents: r.per_km_usd_cents,
  surchargeUsdCents: r.surcharge_usd_cents,
  minFeeUsdCents: r.min_fee_usd_cents,
  maxFeeUsdCents: r.max_fee_usd_cents,
  maxDistanceKm: r.max_distance_km === null ? null : Number(r.max_distance_km),
});

export const surchargeFromRow = (r: Tables<"delivery_surcharges">): DeliverySurcharge => ({
  id: r.id,
  name: r.name,
  amountUsdCents: r.amount_usd_cents,
  days: [...r.days],
  startsAt: r.starts_at,
  endsAt: r.ends_at,
  zoneId: r.zone_id,
  isActive: r.is_active,
});

export const tariffConfigFromRow = (r: Tables<"delivery_config">): TariffConfig => ({
  maxDistanceKm: r.max_distance_km === null ? null : Number(r.max_distance_km),
  roundingStepUsdCents: r.rounding_step_usd_cents,
  tariffVersion: r.tariff_version,
});

export type { LatLng };
