import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { listMediaAssets } from "@/services/admin/media.admin";
import { CategoryForm } from "../category-form";

export const metadata: Metadata = { title: "Nueva categoría" };

export default async function NewCategoryPage() {
  await requireStaff(["admin"]);
  const assets = await listMediaAssets();
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-8">
      <header className="flex flex-col gap-2">
        <Link href="/admin/categorias" className="text-sm font-bold text-fg-muted hover:text-fg">
          Categorías
        </Link>
        <h1 className="display text-6xl">Nueva categoría</h1>
      </header>
      <CategoryForm assets={assets} />
    </div>
  );
}
