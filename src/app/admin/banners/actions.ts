"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/components/admin/form/fields";
import { checkbox, describeDbError, fieldErrorsOf } from "@/lib/admin-form";
import { authorizeAction } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { CACHE_TAGS } from "@/services/cache-tags";

const schema = z.object({
  id: z.preprocess((v) => (v ? v : undefined), z.uuid().optional()),
  placement: z.enum(["home_promo", "editorial"]),
  title: z.string().trim().max(120),
  subtitle: z.string().trim().max(300),
  ctaLabel: z.string().trim().max(40),
  // Igual que el check de la BD: ruta interna o https
  ctaHref: z.string().trim().max(300).refine((v) => v === "" || v.startsWith("/") || v.startsWith("https://"), "Usa una ruta como /menu o un enlace https://"),
  imageId: z.uuid("Elige una imagen."),
  sortOrder: z.coerce.number().int().min(-9999).max(9999),
});

export async function saveBanner(_prev: FormState, formData: FormData): Promise<FormState> {
  const auth = await authorizeAction(["admin"]);
  if ("error" in auth) return { error: auth.error };
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Revisa los campos marcados.", fieldErrors: fieldErrorsOf(parsed.error) };
  const d = parsed.data;
  if (d.ctaLabel && !d.ctaHref) return { error: "Revisa los campos marcados.", fieldErrors: { ctaHref: "El botón necesita un enlace." } };
  const row = {
    placement: d.placement,
    title: d.title,
    subtitle: d.subtitle,
    cta_label: d.ctaLabel,
    cta_href: d.ctaHref,
    image_id: d.imageId,
    sort_order: d.sortOrder,
    is_active: checkbox(formData.get("isActive")),
  };
  const supabase = await createSupabaseServerClient();
  const saved = d.id
    ? await supabase.from("banners").update(row).eq("id", d.id).select("id").single()
    : await supabase.from("banners").insert(row).select("id").single();
  if (saved.error) return describeDbError(saved.error);
  updateTag(CACHE_TAGS.banners);
  return { ok: true, id: saved.data.id };
}
