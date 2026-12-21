import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ProductForm } from "@/app/admin/productos/product-form";
import { BackLink } from "@/components/admin/back-link";
import { requireStaff } from "@/lib/auth";
import { getAdminProduct, listAdminCategories, listAdminProducts } from "@/services/admin/catalog.admin";
import { listMediaAssets } from "@/services/admin/media.admin";

export const metadata: Metadata = { title: "Editar combo" };

export default async function EditComboPage({ params, searchParams }: PageProps<"/admin/combos/[id]">) {
  await requireStaff(["admin"]);
  const [{ id }, { creado }] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(id).success) notFound();
  const [product, categories, assets, items] = await Promise.all([getAdminProduct(id), listAdminCategories(), listMediaAssets(), listAdminProducts("item")]);
  if (!product || product.kind !== "combo") notFound();
  return (
    <div className="mx-auto flex max-w-4xl xl:max-w-6xl flex-col gap-8">
      <header className="flex flex-col gap-2">
        <BackLink href="/admin/combos" label="Combos" />
        <h1 className="display page-title xl:text-5xl">{product.name}</h1>
      </header>
      <ProductForm key={product.id} kind="combo" product={product} categories={categories} assets={assets} items={items} created={creado === "1"} />
    </div>
  );
}
