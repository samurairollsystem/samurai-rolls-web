"use server";

import { redirect } from "next/navigation";
import { updateTag } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/components/admin/form/fields";
import { checkbox, describeDbError, fieldErrorsOf } from "@/lib/admin-form";
import { authorizeAction } from "@/lib/auth";
import { getPublicEnv } from "@/lib/env";
import { parseMoneyInput } from "@/lib/money";
import { slugify, SLUG_PATTERN } from "@/lib/slug";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { CACHE_TAGS } from "@/services/cache-tags";

const money = z.string().transform((v, ctx) => {
  const cents = parseMoneyInput(v);
  if (Number.isNaN(cents)) {
    ctx.addIssue({ code: "custom", message: "Monto no válido. Ejemplo: 12,50" });
    return z.NEVER;
  }
  return cents;
});

/** "salmón, queso crema,  aguacate" → ["salmón", "queso crema", "aguacate"] */
const list = (max: number) =>
  z.string().transform((v) =>
    v
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, max)
      .map((s) => s.slice(0, 60)),
  );

const schema = z
  .object({
    id: z.preprocess((v) => (v ? v : undefined), z.uuid().optional()),
    kind: z.enum(["item", "combo"]),
    name: z.string().trim().min(1, "Escribe el nombre.").max(120, "Máximo 120 caracteres."),
    slug: z.string().trim().max(80),
    categoryId: z.uuid("Elige una categoría."),
    description: z.string().trim().max(1000, "Máximo 1000 caracteres."),
    ingredients: list(30),
    tags: list(10),
    pieces: z.preprocess((v) => (v === "" ? null : v), z.coerce.number().int().min(1, "Mínimo 1.").max(500).nullable()),
    priceUsd: money,
    priceVes: money,
    compareUsd: money,
    compareVes: money,
    sortOrder: z.coerce.number().int("Número entero.").min(-9999).max(9999),
  })
  .superRefine((d, ctx) => {
    if (d.priceUsd === null && d.priceVes === null)
      ctx.addIssue({ code: "custom", path: ["priceUsd"], message: "Pon al menos un precio (USD o Bs.)." });
    if (d.compareUsd !== null && (d.priceUsd === null || d.compareUsd <= d.priceUsd))
      ctx.addIssue({ code: "custom", path: ["compareUsd"], message: "Debe ser mayor que el precio en USD." });
    if (d.compareVes !== null && (d.priceVes === null || d.compareVes <= d.priceVes))
      ctx.addIssue({ code: "custom", path: ["compareVes"], message: "Debe ser mayor que el precio en Bs." });
  });

const imageIdsSchema = z.array(z.uuid()).max(8, "Máximo 8 fotos.");

/** Componentes de un combo: pares item/cantidad enviados en paralelo. */
function readComponents(formData: FormData, comboId: string | undefined) {
  const items = formData.getAll("componentItem").map(String);
  const qtys = formData.getAll("componentQty").map(Number);
  const merged = new Map<string, number>();
  items.forEach((itemId, i) => {
    if (!itemId) return;
    merged.set(itemId, (merged.get(itemId) ?? 0) + (qtys[i] || 0));
  });
  const parsed = z
    .array(z.object({ itemId: z.uuid(), quantity: z.number().int().min(1, "Cantidad mínima 1.").max(50) }))
    .max(20)
    .safeParse([...merged].map(([itemId, quantity]) => ({ itemId, quantity })));
  if (!parsed.success) return { error: "Revisa los productos del combo (cantidad entre 1 y 50)." } as const;
  if (comboId && parsed.data.some((c) => c.itemId === comboId)) return { error: "Un combo no puede incluirse a sí mismo." } as const;
  return { data: parsed.data } as const;
}

export async function saveProduct(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!getPublicEnv()) return { error: "Supabase no está configurado." };
  const auth = await authorizeAction(["admin"]);
  if ("error" in auth) return { error: auth.error };

  const raw = Object.fromEntries(formData);
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return { error: "Revisa los campos marcados.", fieldErrors: fieldErrorsOf(parsed.error) };
  const d = parsed.data;

  const slug = d.slug ? slugify(d.slug) : slugify(d.name);
  if (!SLUG_PATTERN.test(slug)) return { error: "Revisa los campos marcados.", fieldErrors: { slug: "Usa letras, números y guiones." } };

  const images = imageIdsSchema.safeParse([...new Set(formData.getAll("imageIds").map(String))]);
  if (!images.success) return { error: images.error.issues[0]?.message ?? "Fotos no válidas." };

  const components = d.kind === "combo" ? readComponents(formData, d.id) : { data: [] };
  if ("error" in components) return { error: components.error };
  if (d.kind === "combo" && components.data.length === 0) return { error: "Agrega al menos un producto al combo." };

  const row = {
    kind: d.kind,
    name: d.name,
    slug,
    category_id: d.categoryId,
    description: d.description,
    ingredients: d.ingredients,
    tags: d.tags,
    pieces: d.pieces,
    price_usd_cents: d.priceUsd,
    price_ves_cents: d.priceVes,
    compare_usd_cents: d.compareUsd,
    compare_ves_cents: d.compareVes,
    sort_order: d.sortOrder,
    is_active: checkbox(formData.get("isActive")),
    is_available: checkbox(formData.get("isAvailable")),
    is_featured: checkbox(formData.get("isFeatured")),
  };

  const supabase = await createSupabaseServerClient();
  const saved = d.id
    ? await supabase.from("products").update(row).eq("id", d.id).select("id").single()
    : await supabase.from("products").insert(row).select("id").single();
  if (saved.error) return describeDbError(saved.error);
  const productId = saved.data.id;

  // Fotos: se quitan las que ya no están, se guardan las demás en orden y la
  // primera queda como principal. Pasos idempotentes: repetir el guardado
  // termina en el mismo estado aunque un paso anterior hubiera fallado.
  const imageError = await syncImages(supabase, productId, images.data);
  if (imageError) return { error: `El producto se guardó, pero no sus fotos: ${imageError}`, id: productId };

  if (d.kind === "combo") {
    const comboError = await syncComponents(supabase, productId, components.data);
    if (comboError) return { error: `El combo se guardó, pero no su contenido: ${comboError}`, id: productId };
  }

  updateTag(CACHE_TAGS.catalog);
  updateTag(CACHE_TAGS.promotions);
  const base = d.kind === "combo" ? "/admin/combos" : "/admin/productos";
  if (!d.id) redirect(`${base}/${productId}?creado=1`);
  return { ok: true, id: productId };
}

type Client = Awaited<ReturnType<typeof createSupabaseServerClient>>;

async function syncImages(supabase: Client, productId: string, mediaIds: string[]): Promise<string | null> {
  const current = await supabase.from("product_images").select("media_id").eq("product_id", productId);
  if (current.error) return "no se pudieron leer";
  const removed = current.data.map((r) => r.media_id).filter((id) => !mediaIds.includes(id));
  if (removed.length) {
    const del = await supabase.from("product_images").delete().eq("product_id", productId).in("media_id", removed);
    if (del.error) return "no se pudieron quitar las anteriores";
  }
  if (mediaIds.length === 0) return null;
  // Primero todas sin «principal» (el índice único admite solo una), luego la primera.
  const up = await supabase
    .from("product_images")
    .upsert(mediaIds.map((media_id, i) => ({ product_id: productId, media_id, sort_order: i, is_primary: false })));
  if (up.error) return "no se pudieron guardar";
  const primary = await supabase.from("product_images").update({ is_primary: true }).eq("product_id", productId).eq("media_id", mediaIds[0]);
  return primary.error ? "no se pudo marcar la principal" : null;
}

async function syncComponents(supabase: Client, comboId: string, items: { itemId: string; quantity: number }[]): Promise<string | null> {
  const current = await supabase.from("combo_components").select("item_id").eq("combo_id", comboId);
  if (current.error) return "no se pudo leer";
  const keep = new Set(items.map((i) => i.itemId));
  const removed = current.data.map((r) => r.item_id).filter((id) => !keep.has(id));
  if (removed.length) {
    const del = await supabase.from("combo_components").delete().eq("combo_id", comboId).in("item_id", removed);
    if (del.error) return "no se pudieron quitar productos";
  }
  if (items.length === 0) return null;
  const up = await supabase.from("combo_components").upsert(items.map((i) => ({ combo_id: comboId, item_id: i.itemId, quantity: i.quantity })));
  return up.error ? "no se pudieron guardar los productos" : null;
}
