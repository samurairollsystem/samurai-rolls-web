"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setDeliveryZoneActive } from "@/app/admin/entregas/actions";
import { Button, buttonClasses } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { AdminDeliveryZone } from "@/services/admin/delivery.admin";
import { ActiveBadge, kmText, ModeBadge, usd, when } from "./delivery-ui";

/** Tarifa resumida según la modalidad. */
export function tariffSummary(z: AdminDeliveryZone): string {
  if (z.pricingMode === "free") return "$0,00 siempre";
  if (z.pricingMode === "fixed") return z.feeUsdCents === null ? "Por confirmar" : usd(z.feeUsdCents);
  const limits = [z.minFeeUsdCents !== null && `mín ${usd(z.minFeeUsdCents)}`, z.maxFeeUsdCents !== null && `máx ${usd(z.maxFeeUsdCents)}`].filter(Boolean).join(" · ");
  return `${usd(z.baseUsdCents)} + ${usd(z.perKmUsdCents)}/km${limits ? ` (${limits})` : ""}`;
}

export function ZonesTable({ zones }: { zones: AdminDeliveryZone[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<AdminDeliveryZone | null>(null);

  const toggle = (z: AdminDeliveryZone, confirmed: boolean) =>
    start(async () => {
      const r = await setDeliveryZoneActive(z.id, !z.isActive, confirmed);
      setError(r.error ?? null);
      if (r.ok) router.refresh();
    });

  const action = (z: AdminDeliveryZone) => (
    <div className="flex flex-wrap justify-end gap-2">
      <Link href={`/admin/entregas/zonas/${z.id}`} className={buttonClasses({ variant: "secondary", size: "sm" })}>
        Editar
      </Link>
      <Button size="sm" variant="secondary" disabled={pending} onClick={() => (z.isActive ? setConfirm(z) : toggle(z, false))}>
        {z.isActive ? "Desactivar" : "Activar"}
      </Button>
    </div>
  );

  return (
    <>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {/* Escritorio y tableta horizontal: tabla compacta */}
      <div className="hidden overflow-hidden rounded-card ring-1 ring-line lg:block">
        <table className="w-full text-sm">
          <thead className="bg-surface-2 text-left text-xs uppercase tracking-wide text-fg-subtle">
            <tr>
              <th className="px-3 py-2.5 font-semibold">Zona</th>
              <th className="px-3 py-2.5 font-semibold">Estado</th>
              <th className="px-3 py-2.5 font-semibold">Modalidad</th>
              <th className="px-3 py-2.5 text-right font-semibold">Prioridad</th>
              <th className="px-3 py-2.5 font-semibold">Tarifa</th>
              <th className="px-3 py-2.5 font-semibold">Dist. máx.</th>
              <th className="px-3 py-2.5 font-semibold">Modificada</th>
              <th className="px-3 py-2.5"><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line bg-bg">
            {zones.map((z) => (
              <tr key={z.id} className={z.isActive ? undefined : "text-fg-muted"}>
                <td className="px-3 py-2.5">
                  <span className="font-bold">{z.name}</span>
                  {z.area === null && <span className="block text-xs text-warning">Sin polígono</span>}
                </td>
                <td className="px-3 py-2.5"><ActiveBadge active={z.isActive} /></td>
                <td className="px-3 py-2.5"><ModeBadge mode={z.pricingMode} /></td>
                <td className="px-3 py-2.5 text-right tabular-nums">{z.priority}</td>
                <td className="px-3 py-2.5 tabular-nums">{tariffSummary(z)}</td>
                <td className="px-3 py-2.5 tabular-nums">{z.pricingMode === "distance" ? kmText(z.maxDistanceKm) : "—"}</td>
                <td className="px-3 py-2.5 whitespace-nowrap text-fg-muted">{when(z.updatedAt)}</td>
                <td className="px-3 py-2">{action(z)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* Móvil y tableta vertical: tarjetas */}
      <ul className="flex flex-col gap-3 lg:hidden">
        {zones.map((z) => (
          <li key={z.id} className="flex flex-col gap-3 rounded-card bg-bg p-4 ring-1 ring-line">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-auto font-bold">{z.name}</span>
              <ActiveBadge active={z.isActive} />
              <ModeBadge mode={z.pricingMode} />
            </div>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <div><dt className="text-xs text-fg-subtle">Tarifa</dt><dd className="tabular-nums">{tariffSummary(z)}</dd></div>
              <div><dt className="text-xs text-fg-subtle">Prioridad</dt><dd className="tabular-nums">{z.priority}</dd></div>
              <div><dt className="text-xs text-fg-subtle">Dist. máx.</dt><dd>{z.pricingMode === "distance" ? kmText(z.maxDistanceKm) : "—"}</dd></div>
              <div><dt className="text-xs text-fg-subtle">Modificada</dt><dd>{when(z.updatedAt)}</dd></div>
            </dl>
            {z.area === null && <p className="text-xs text-warning">Sin polígono de cobertura.</p>}
            {action(z)}
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={!!confirm}
        title={`¿Desactivar «${confirm?.name}»?`}
        message="Dejará de aparecer en el checkout actual y el motor no la usará. Los pedidos y direcciones que la usan no cambian."
        confirmLabel="Desactivar"
        cancelLabel="Cancelar"
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          if (confirm) toggle(confirm, true);
          setConfirm(null);
        }}
      />
    </>
  );
}
