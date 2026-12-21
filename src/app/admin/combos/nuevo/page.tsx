import type { Metadata } from "next";
import { ProductForm } from "@/app/admin/productos/product-form";
import { BackLink } from "@/components/admin/back-link";
import { requireStaff } from "@/lib/auth";
import { listAdminCategories, listAdminProducts } from "@/services/admin/catalog.admin";
import { listMediaAssets } from "@/services/admin/media.admin";

export const metadata: Metadata = { title: "Nuevo combo" };

export default async function NewComboPage() {
  await requireStaff(["admin"]);
  const [categories, assets, items] = await Promise.all([listAdminCategories(), listMediaAssets(), listAdminProducts("item")]);
  return (
    <div className="mx-auto flex max-w-4xl xl:max-w-6xl flex-col gap-8">
      <header className="flex flex-col gap-2">
        <BackLink href="/admin/combos" label="Combos" />
        <h1 className="display page-title xl:text-5xl">Nuevo combo</h1>
      </header>
      <ProductForm kind="combo" categories={categories} assets={assets} items={items} />
    </div>
  );
}
