import type { Metadata } from "next";
import Link from "next/link";
import { ProductForm } from "@/app/admin/productos/product-form";
import { requireStaff } from "@/lib/auth";
import { listAdminCategories, listAdminProducts } from "@/services/admin/catalog.admin";
import { listMediaAssets } from "@/services/admin/media.admin";

export const metadata: Metadata = { title: "Nuevo combo" };

export default async function NewComboPage() {
  await requireStaff(["admin"]);
  const [categories, assets, items] = await Promise.all([listAdminCategories(), listMediaAssets(), listAdminProducts("item")]);
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-8">
      <header className="flex flex-col gap-2">
        <Link href="/admin/combos" className="text-sm font-bold text-fg-muted hover:text-fg">
          Combos
        </Link>
        <h1 className="display text-6xl">Nuevo combo</h1>
      </header>
      <ProductForm kind="combo" categories={categories} assets={assets} items={items} />
    </div>
  );
}
