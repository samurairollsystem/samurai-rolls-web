import type { Metadata } from "next";
import { BackLink } from "@/components/admin/back-link";
import { requireStaff } from "@/lib/auth";
import { listAdminCategories } from "@/services/admin/catalog.admin";
import { listMediaAssets } from "@/services/admin/media.admin";
import { ProductForm } from "../product-form";

export const metadata: Metadata = { title: "Nuevo producto" };

export default async function NewProductPage({ searchParams }: PageProps<"/admin/productos/nuevo">) {
  await requireStaff(["admin"]);
  const { categoria } = await searchParams;
  const [categories, assets] = await Promise.all([listAdminCategories(), listMediaAssets()]);
  return (
    <div className="mx-auto flex max-w-4xl xl:max-w-6xl flex-col gap-8">
      <header className="flex flex-col gap-2">
        <BackLink href="/admin/productos" label="Productos" />
        <h1 className="display page-title xl:text-5xl">Nuevo producto</h1>
      </header>
      <ProductForm kind="item" categories={categories} assets={assets} defaultCategoryId={typeof categoria === "string" ? categoria : undefined} />
    </div>
  );
}
