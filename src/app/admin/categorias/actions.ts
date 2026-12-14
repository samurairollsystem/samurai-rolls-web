"use server";

import { redirect } from "next/navigation";
import { updateTag } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/components/admin/form/fields";
import { checkbox, describeDbError, fieldErrorsOf } from "@/lib/admin-form";
import { authorizeAction } from "@/lib/auth";
import { getPublicEnv } from "@/lib/env";
import { slugify, SLUG_PATTERN } from "@/lib/slug";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { CACHE_TAGS } from "@/services/cache-tags";

const schema = z.object({
  id: z.preprocess((v) => (v ? v : undefined), z.uuid().optional()),
  name: z.string().trim().min(1, "Escribe el nombre.").max(80, "Máximo 80 caracteres."),
  slug: z.string().trim().max(80),
  description: z.string().trim().max(400, "Máximo 400 caracteres."),
  imageId: z.preprocess((v) => (v ? v : null), z.uuid().nullable()),
  sortOrder: z.coerce.number().int("Número entero.").min(-9999).max(9999),
});

export async function saveCategory(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!getPublicEnv()) return { error: "Supabase no está configurado." };
  const auth = await authorizeAction(["admin"]);
  if ("error" in auth) return { error: auth.error };

  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Revisa los campos marcados.", fieldErrors: fieldErrorsOf(parsed.error) };
  const d = parsed.data;
  const slug = d.slug ? slugify(d.slug) : slugify(d.name);
  if (!SLUG_PATTERN.test(slug)) return { error: "Revisa los campos marcados.", fieldErrors: { slug: "Usa letras, números y guiones." } };

  const row = {
    name: d.name,
    slug,
    description: d.description,
    image_id: d.imageId,
    sort_order: d.sortOrder,
    is_active: checkbox(formData.get("isActive")),
  };

  const supabase = await createSupabaseServerClient();
  const result = d.id
    ? await supabase.from("categories").update(row).eq("id", d.id).select("id").single()
    : await supabase.from("categories").insert(row).select("id").single();
  if (result.error) return describeDbError(result.error);

  updateTag(CACHE_TAGS.catalog);
  if (!d.id) redirect(`/admin/categorias/${result.data.id}?creada=1`);
  return { ok: true, id: result.data.id };
}
