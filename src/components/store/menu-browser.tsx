"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { ProductCard } from "@/components/store/product-card";
import type { Category, Product } from "@/types/catalog";

/** Quita acentos y pasa a minúsculas: "Salmón" coincide con "salmon". */
function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/**
 * Búsqueda y filtro del menú en el navegador.
 * El catálogo completo ya viene del servidor (decenas de platos), así
 * que filtrar en memoria es instantáneo: O(n · k) con k = términos.
 */
export function MenuBrowser({ categories, products }: { categories: Category[]; products: Product[] }) {
  const [query, setQuery] = useState("");
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const deferred = useDeferredValue(query);

  // Índice de texto precalculado una sola vez por producto
  const index = useMemo(
    () =>
      new Map(
        products.map((p) => [p.id, normalize([p.name, p.description, ...p.ingredients, ...p.tags].join(" "))]),
      ),
    [products],
  );

  const filtered = useMemo(() => {
    const terms = normalize(deferred).split(/\s+/).filter(Boolean);
    return products.filter(
      (p) => (!onlyAvailable || p.isAvailable) && terms.every((t) => index.get(p.id)?.includes(t)),
    );
  }, [deferred, onlyAvailable, products, index]);

  const groups = categories
    .map((c) => ({ category: c, items: filtered.filter((p) => p.categoryId === c.id) }))
    .filter((g) => g.items.length > 0);
  const showGroupHeadings = categories.length > 1;

  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <span className="sr-only">Buscar en el menú</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-fg-subtle" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Busca un roll o un ingrediente: salmón, tempura…"
            className="field h-12 pl-10 pr-10"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute right-1 top-1/2 inline-flex size-10 -translate-y-1/2 items-center justify-center text-fg-subtle hover:text-fg"
            >
              <X className="size-4" aria-hidden />
              <span className="sr-only">Borrar búsqueda</span>
            </button>
          )}
        </label>
        <label className="inline-flex h-12 cursor-pointer items-center gap-3 rounded-control px-1 text-sm font-bold text-fg-muted">
          <input
            type="checkbox"
            checked={onlyAvailable}
            onChange={(e) => setOnlyAvailable(e.target.checked)}
            className="size-5 accent-[var(--color-gold)]"
          />
          Solo disponibles hoy
        </label>
      </div>

      <p className="sr-only" aria-live="polite">
        {filtered.length} {filtered.length === 1 ? "plato" : "platos"}
      </p>

      {groups.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-panel border border-dashed border-line-strong p-8">
          <p className="display text-3xl">Sin resultados</p>
          <p className="text-sm text-fg-muted">
            Ningún plato coincide con «{deferred}». Prueba con otra palabra o quita el filtro de disponibilidad.
          </p>
        </div>
      ) : (
        groups.map(({ category, items }) => (
          <section key={category.id} aria-labelledby={`cat-${category.slug}`} className="flex flex-col gap-5">
            {showGroupHeadings && (
              <div className="flex scroll-mt-36 items-baseline justify-between gap-4 border-b border-line pb-3">
                <h2 id={`cat-${category.slug}`} className="display flex items-center gap-3 text-4xl">
                  <span aria-hidden className="h-6 w-1 rounded-full bg-primary" />
                  {category.name}
                </h2>
                <span className="text-sm text-fg-subtle">{category.description}</span>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
              {items.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
