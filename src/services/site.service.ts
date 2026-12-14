import { cacheLife, cacheTag } from "next/cache";
import { defaultSiteSettings } from "@/config/brand";
import { getPublicEnv } from "@/lib/env";
import { toMediaRef, type MediaRow } from "@/lib/media";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { CACHE_TAGS } from "@/services/cache-tags";
import type { OpeningHours, SiteSettings } from "@/types/site";

const MEDIA_COLS = "id, bucket, storage_path, alt_text, width, height";

type SettingsRow = {
  business_name: string;
  tagline: string;
  description: string;
  whatsapp: string;
  instagram: string;
  email: string;
  address_line: string;
  city: string;
  delivery_area: string;
  opening_hours: unknown;
  hero_title: string;
  hero_subtitle: string;
  contact_confirmed_at: string | null;
  logo: MediaRow | null;
  favicon: MediaRow | null;
  hero: MediaRow | null;
  brand_image: MediaRow | null;
};

function parseHours(value: unknown): OpeningHours[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((h) =>
    h && typeof h === "object" && typeof h.days === "string" && typeof h.hours === "string"
      ? [{ days: h.days, hours: h.hours }]
      : [],
  );
}

/**
 * Marca, contacto y portada del sitio. Cacheado; se invalida con
 * updateTag("site") cuando el administrador guarda cambios.
 */
export async function getSiteSettings(): Promise<SiteSettings> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAGS.site);

  const env = getPublicEnv();
  const supabase = createSupabasePublicClient();
  if (!env || !supabase) return defaultSiteSettings;

  const { data, error } = await supabase
    .from("store_settings")
    .select(
      `business_name, tagline, description, whatsapp, instagram, email, address_line, city, delivery_area,
       opening_hours, hero_title, hero_subtitle, contact_confirmed_at,
       logo:media_assets!store_settings_logo_id_fkey(${MEDIA_COLS}),
       favicon:media_assets!store_settings_favicon_id_fkey(${MEDIA_COLS}),
       hero:media_assets!store_settings_hero_image_id_fkey(${MEDIA_COLS}),
       brand_image:media_assets!store_settings_brand_image_id_fkey(${MEDIA_COLS})`,
    )
    .maybeSingle<SettingsRow>();

  if (error || !data) {
    console.error("[site] No se pudo leer store_settings:", error?.message);
    return defaultSiteSettings;
  }

  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  return {
    businessName: data.business_name,
    tagline: data.tagline,
    description: data.description,
    whatsapp: data.whatsapp,
    instagram: data.instagram,
    email: data.email,
    addressLine: data.address_line,
    city: data.city,
    deliveryArea: data.delivery_area,
    openingHours: parseHours(data.opening_hours),
    heroTitle: data.hero_title,
    heroSubtitle: data.hero_subtitle,
    logo: toMediaRef(url, data.logo),
    favicon: toMediaRef(url, data.favicon),
    heroImage: toMediaRef(url, data.hero),
    brandImage: toMediaRef(url, data.brand_image),
    contactConfirmed: data.contact_confirmed_at !== null,
  };
}
