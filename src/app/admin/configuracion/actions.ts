"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { authorizeAction } from "@/lib/auth";
import { getPublicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { CACHE_TAGS } from "@/services/cache-tags";

export type SettingsState = { ok?: boolean; error?: string; fieldErrors?: Record<string, string> };

const optionalId = z.preprocess((v) => (v === "" || v == null ? null : v), z.uuid().nullable());

const schema = z.object({
  businessName: z.string().trim().min(1, "Escribe el nombre del restaurante.").max(80),
  tagline: z.string().trim().max(120),
  description: z.string().trim().max(400),
  whatsapp: z
    .string()
    .transform((v) => v.replace(/\D/g, ""))
    .refine((v) => v === "" || (v.length >= 10 && v.length <= 15), "Número con código de país, p. ej. 584142114675."),
  instagram: z
    .string()
    .trim()
    .transform((v) => v.replace(/^@/, ""))
    .refine((v) => /^[A-Za-z0-9._]{0,30}$/.test(v), "Usuario de Instagram no válido."),
  email: z.union([z.literal(""), z.email("Correo no válido.")]),
  addressLine: z.string().trim().max(160),
  city: z.string().trim().max(80),
  deliveryArea: z.string().trim().max(160),
  openingHours: z.string().max(1000),
  heroTitle: z.string().trim().max(80),
  heroSubtitle: z.string().trim().max(240),
  logoId: optionalId,
  faviconId: optionalId,
  heroImageId: optionalId,
  brandImageId: optionalId,
});

/** "Martes a jueves | 12:00 – 22:00" por línea → [{days, hours}] */
function parseHoursText(text: string) {
  return text
    .split("\n")
    .map((line) => line.split("|").map((s) => s.trim()))
    .filter(([days, hours]) => days && hours)
    .slice(0, 14)
    .map(([days, hours]) => ({ days: days.slice(0, 60), hours: hours.slice(0, 60) }));
}

export async function saveSiteSettings(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  if (!getPublicEnv()) return { error: "Supabase no está configurado." };
  const auth = await authorizeAction(["admin"]);
  if ("error" in auth) return { error: auth.error };

  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return { error: "Revisa los campos marcados.", fieldErrors };
  }
  const d = parsed.data;

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("store_settings")
    .update({
      business_name: d.businessName,
      tagline: d.tagline,
      description: d.description,
      whatsapp: d.whatsapp,
      instagram: d.instagram,
      email: d.email,
      address_line: d.addressLine,
      city: d.city,
      delivery_area: d.deliveryArea,
      opening_hours: parseHoursText(d.openingHours),
      hero_title: d.heroTitle,
      hero_subtitle: d.heroSubtitle,
      logo_id: d.logoId,
      favicon_id: d.faviconId,
      hero_image_id: d.heroImageId,
      brand_image_id: d.brandImageId,
      contact_confirmed_at: new Date().toISOString(),
    })
    .eq("id", true);

  if (error) return { error: "No se pudieron guardar los cambios. Inténtalo de nuevo." };
  updateTag(CACHE_TAGS.site);
  return { ok: true };
}
