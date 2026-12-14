import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { getAdminProduct, listAdminCategories } from "@/services/admin/catalog.admin";
import { listMediaAssets } from "@/services/admin/media.admin";
import { ProductForm } from "../product-form";

export const metadata: Metadata = { title: "Editar producto" };

export default async function EditProductPage({ params, searchParams }: PageProps<"/admin/productos/[id]">) {
  await requireStaff(["admin"]);
  const [{ id }, { creado }] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(id).success) notFound();
  const [product, categories, assets] = await Promise.all([getAdminProduct(id), listAdminCategories(), listMediaAssets()]);
  if (!product || product.kind !== "item") notFound();

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-8">
      <header className="flex flex-col gap-2">
        <Link href="/admin/productos" className="text-sm font-bold text-fg-muted hover:text-fg">
          Productos
        </Link>
        <h1 className="display text-6xl">{product.name}</h1>
        {product.isActive && (
          <Link href={`/producto/${product.slug}`} target="_blank" className="self-start text-sm font-bold text-gold hover:underline">
            Ver en la tienda
          </Link>
        )}
      </header>
      <ProductForm key={product.id} kind="item" product={product} categories={categories} assets={assets} created={creado === "1"} />
    </div>
  );
}
