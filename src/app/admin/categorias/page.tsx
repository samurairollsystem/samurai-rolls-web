import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ImageOff } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Suspense } from "react";
import { RememberListUrl } from "@/components/admin/back-link";
import { requireStaff } from "@/lib/auth";
import { SectionTabs } from "@/components/admin/section-tabs";
import { listAdminCategories } from "@/services/admin/catalog.admin";

export const metadata: Metadata = { title: "Categorías" };

export default async function CategoriesPage() {
  const staff = await requireStaff(["admin"]);
  const categories = await listAdminCategories();

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8 xl:max-w-6xl">
      <Suspense fallback={null}>
        <RememberListUrl />
      </Suspense>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="display page-title xl:text-5xl">Productos</h1>
          <p className="max-w-[60ch] text-fg-muted">Secciones del menú. El orden define cómo aparecen en la tienda.</p>
        </div>
        <ButtonLink href="/admin/categorias/nueva">Nueva categoría</ButtonLink>
      </header>
      <SectionTabs section="productos" roles={staff.roles} />

      {categories.length === 0 ? (
        <p className="rounded-panel bg-surface p-6 text-fg-muted ring-1 ring-line">
          Todavía no hay categorías. Crea la primera (por ejemplo «Rolls» o «Entradas») y luego agrega productos.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-line rounded-panel bg-surface ring-1 ring-line">
          {categories.map((c) => (
            <li key={c.id}>
              <Link href={`/admin/categorias/${c.id}`} className="flex items-center gap-4 p-4 hover:bg-surface-2 xl:grid xl:grid-cols-[2.5rem_minmax(0,1.6fr)_minmax(0,1fr)_auto] xl:gap-x-5 xl:py-2">
                <span className="relative size-14 shrink-0 overflow-hidden rounded-full bg-bg ring-1 ring-gold/50 xl:size-10">
                  {c.imageUrl ? (
                    <Image src={c.imageUrl} alt="" fill sizes="56px" className="object-cover" />
                  ) : (
                    <ImageOff className="absolute inset-0 m-auto size-4 text-fg-subtle" aria-hidden />
                  )}
                </span>
                <span className="flex min-w-0 flex-1 flex-col xl:contents">
                  <span className="truncate font-bold">{c.name}</span>
                  <span className="text-sm text-fg-subtle">
                    {c.productCount} {c.productCount === 1 ? "producto" : "productos"} · orden {c.sortOrder}
                  </span>
                </span>
                {c.isActive ? <Badge tone="success">Visible</Badge> : <Badge>Oculta</Badge>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
