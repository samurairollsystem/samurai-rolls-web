import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ImageOff } from "lucide-react";
import { SectionTabs } from "@/components/admin/section-tabs";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Suspense } from "react";
import { RememberListUrl } from "@/components/admin/back-link";
import { requireStaff } from "@/lib/auth";
import { formatCents } from "@/lib/money";
import { listAdminProducts } from "@/services/admin/catalog.admin";

export const metadata: Metadata = { title: "Combos" };

export default async function CombosPage() {
  const staff = await requireStaff(["admin"]);
  const [combos, items] = await Promise.all([listAdminProducts("combo"), listAdminProducts("item")]);

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6 xl:max-w-6xl">
      <Suspense fallback={null}>
        <RememberListUrl />
      </Suspense>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="display page-title xl:text-5xl">Productos</h1>
          <p className="max-w-[60ch] text-fg-muted">Combos: varios platos a un precio propio.</p>
        </div>
        {items.length > 0 && <ButtonLink href="/admin/combos/nuevo">Nuevo combo</ButtonLink>}
      </header>
      <SectionTabs section="productos" roles={staff.roles} />
      {combos.length === 0 ? (
        <p className="rounded-panel bg-surface p-6 text-fg-muted ring-1 ring-line">
          {items.length === 0 ? "Primero crea platos en la pestaña Platos: un combo se arma con ellos." : "Todavía no hay combos."}
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-line rounded-panel bg-surface ring-1 ring-line">
          {combos.map((p) => (
            <li key={p.id}>
              <Link href={`/admin/combos/${p.id}`} className="flex items-center gap-4 p-3 hover:bg-surface-2 sm:p-4 xl:grid xl:grid-cols-[2.75rem_minmax(0,1.6fr)_minmax(0,1fr)_auto] xl:gap-x-5 xl:py-2">
                <span className="relative size-16 shrink-0 overflow-hidden rounded-card bg-bg ring-1 ring-line xl:size-11">
                  {p.imageUrl ? <Image src={p.imageUrl} alt="" fill sizes="64px" className="object-cover" /> : <ImageOff className="absolute inset-0 m-auto size-4 text-fg-subtle" aria-hidden />}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5 xl:contents">
                  <span className="truncate font-bold">{p.name}</span>
                  <span className="text-sm text-fg-muted xl:tabular-nums">
                    {[p.priceUsdCents !== null && formatCents(p.priceUsdCents, "USD"), p.priceVesCents !== null && formatCents(p.priceVesCents, "VES")].filter(Boolean).join(" · ")}
                  </span>
                </span>
                {!p.isActive ? <Badge>Oculto</Badge> : !p.isAvailable ? <Badge tone="warning">Agotado</Badge> : <Badge tone="success">Visible</Badge>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
