"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/components/admin/form/fields";
import { checkbox, describeDbError, fieldErrorsOf } from "@/lib/admin-form";
import { authorizeAction } from "@/lib/auth";
import { slugify, SLUG_PATTERN } from "@/lib/slug";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { CACHE_TAGS } from "@/services/cache-tags";

/** "2026-12-16T18:00" (hora de Caracas, del <input type=datetime-local>) → ISO. */
function caracasToIso(local: string): string | null {
  if (!local) return null;
  const d = new Date(`${local}:00-04:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

const schema = z.object({
  id: z.preprocess((v) => (v ? v : undefined), z.uuid().optional()),
  title: z.string().trim().min(1, "Escribe el título.").max(120),
  slug: z.string().trim().max(80),
  description: z.string().trim().max(600),
  imageId: z.preprocess((v) => (v ? v : null), z.uuid().nullable()),
  startsAt: z.string(),
  endsAt: z.string(),
  sortOrder: z.coerce.number().int().min(-9999).max(9999),
});

export async function savePromotion(_prev: FormState, formData: FormData): Promise<FormState> {
  const auth = await authorizeAction(["admin"]);
  if ("error" in auth) return { error: auth.error };
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Revisa los campos marcados.", fieldErrors: fieldErrorsOf(parsed.error) };
  const d = parsed.data;
  const slug = d.slug ? slugify(d.slug) : slugify(d.title);
  if (!SLUG_PATTERN.test(slug)) return { error: "Revisa los campos marcados.", fieldErrors: { slug: "Usa letras, números y guiones." } };
  const startsAt = caracasToIso(d.startsAt) ?? new Date().toISOString();
  const endsAt = caracasToIso(d.endsAt);
  if (endsAt && endsAt <= startsAt) return { error: "Revisa las fechas.", fieldErrors: { endsAt: "Debe terminar después de empezar." } };
  const productIds = z.array(z.uuid()).max(20).safeParse([...new Set(formData.getAll("productIds").map(String).filter(Boolean))]);
  if (!productIds.success) return { error: "Platos no válidos." };

  const row = { title: d.title, slug, description: d.description, image_id: d.imageId, starts_at: startsAt, ends_at: endsAt, sort_order: d.sortOrder, is_active: checkbox(formData.get("isActive")) };
  const supabase = await createSupabaseServerClient();
  const saved = d.id
    ? await supabase.from("promotions").update(row).eq("id", d.id).select("id").single()
    : await supabase.from("promotions").insert(row).select("id").single();
  if (saved.error) return describeDbError(saved.error);
  const id = saved.data.id;

  // Platos de la promoción: quitar los que salieron, guardar el resto en orden
  const current = await supabase.from("promotion_products").select("product_id").eq("promotion_id", id);
  const removed = (current.data ?? []).map((r) => r.product_id).filter((p) => !productIds.data.includes(p));
  if (removed.length) await supabase.from("promotion_products").delete().eq("promotion_id", id).in("product_id", removed);
  if (productIds.data.length) {
    const up = await supabase.from("promotion_products").upsert(productIds.data.map((product_id, i) => ({ promotion_id: id, product_id, sort_order: i })));
    if (up.error) return { error: "La promoción se guardó, pero no sus platos. Inténtalo de nuevo.", id };
  }

  updateTag(CACHE_TAGS.promotions);
  return { ok: true, id };
}
