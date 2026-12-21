import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { BackLink } from "@/components/admin/back-link";
import { requireStaff } from "@/lib/auth";
import { getAdminCategory } from "@/services/admin/catalog.admin";
import { listMediaAssets } from "@/services/admin/media.admin";
import { CategoryForm } from "../category-form";

export const metadata: Metadata = { title: "Editar categoría" };

export default async function EditCategoryPage({ params, searchParams }: PageProps<"/admin/categorias/[id]">) {
  await requireStaff(["admin"]);
  const [{ id }, { creada }] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(id).success) notFound();
  const [category, assets] = await Promise.all([getAdminCategory(id), listMediaAssets()]);
  if (!category) notFound();

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-8">
      <header className="flex flex-col gap-2">
        <BackLink href="/admin/categorias" label="Categorías" />
        <h1 className="display page-title xl:text-5xl">{category.name}</h1>
        <Link href={`/admin/productos?categoria=${category.id}`} className="self-start text-sm font-bold text-gold hover:underline">
          Ver sus {category.productCount} productos
        </Link>
      </header>
      <CategoryForm key={category.id} category={category} assets={assets} created={creada === "1"} />
    </div>
  );
}
