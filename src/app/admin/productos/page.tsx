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
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/cn";
import { listAdminCategories, listAdminProducts } from "@/services/admin/catalog.admin";

export const metadata: Metadata = { title: "Productos" };

export default async function ProductsPage({ searchParams }: PageProps<"/admin/productos">) {
  const staff = await requireStaff(["admin"]);
  const { categoria } = await searchParams;
  const [products, categories] = await Promise.all([listAdminProducts("item"), listAdminCategories()]);
  const filter = typeof categoria === "string" ? categoria : "";
  const visible = filter ? products.filter((p) => p.categoryId === filter) : products;

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8 xl:max-w-6xl">
      <Suspense fallback={null}>
        <RememberListUrl />
      </Suspense>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="display page-title xl:text-5xl">Productos</h1>
          <p className="max-w-[60ch] text-fg-muted">Platos del menú con sus precios, fotos y disponibilidad.</p>
        </div>
        {categories.length > 0 && <ButtonLink href={filter ? `/admin/productos/nuevo?categoria=${filter}` : "/admin/productos/nuevo"}>Nuevo producto</ButtonLink>}
      </header>
      <SectionTabs section="productos" roles={staff.roles} />

      {categories.length === 0 ? (
        <p className="rounded-panel bg-surface p-6 text-fg-muted ring-1 ring-line">
          Primero crea una categoría en{" "}
          <Link href="/admin/categorias/nueva" className="font-bold text-gold hover:underline">
            Categorías
          </Link>
          : cada producto pertenece a una.
        </p>
      ) : (
        <>
          <nav aria-label="Filtrar por categoría" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {[{ id: "", name: `Todas (${products.length})` }, ...categories].map((c) => (
              <Link
                key={c.id || "all"}
                href={c.id ? `/admin/productos?categoria=${c.id}` : "/admin/productos"}
                aria-current={filter === c.id ? "page" : undefined}
                className={cn(
                  "h-9 shrink-0 content-center rounded-full px-3 text-sm font-bold",
                  filter === c.id ? "bg-gold text-on-gold" : "bg-surface text-fg-muted ring-1 ring-inset ring-line",
                )}
              >
                {c.name}
              </Link>
            ))}
          </nav>

          {visible.length === 0 ? (
            <p className="rounded-panel bg-surface p-6 text-fg-muted ring-1 ring-line">No hay productos aquí todavía.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line rounded-panel bg-surface ring-1 ring-line">
              {visible.map((p) => (
                <li key={p.id}>
                  <Link href={`/admin/productos/${p.id}`} className="flex items-center gap-4 p-3 hover:bg-surface-2 sm:p-4 xl:grid xl:grid-cols-[2.75rem_minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_11rem] xl:gap-x-5 xl:py-2">
                    <span className="relative size-16 shrink-0 overflow-hidden rounded-card bg-bg ring-1 ring-line xl:size-11">
                      {p.imageUrl ? (
                        <Image src={p.imageUrl} alt="" fill sizes="64px" className="object-cover" />
                      ) : (
                        <ImageOff className="absolute inset-0 m-auto size-4 text-fg-subtle" aria-hidden />
                      )}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5 xl:contents">
                      <span className="truncate font-bold">{p.name}</span>
                      <span className="truncate text-sm text-fg-subtle">{p.categoryName}</span>
                      <span className="text-sm text-fg-muted xl:tabular-nums">
                        {[p.priceUsdCents !== null && formatCents(p.priceUsdCents, "USD"), p.priceVesCents !== null && formatCents(p.priceVesCents, "VES")]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                    <span className="flex flex-col items-end gap-1 xl:flex-row xl:flex-wrap xl:justify-end">
                      {!p.isActive ? <Badge>Oculto</Badge> : !p.isAvailable ? <Badge tone="warning">Agotado</Badge> : <Badge tone="success">Visible</Badge>}
                      {p.isFeatured && <Badge tone="gold">Destacado</Badge>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
