"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setDeliveryZonePriority } from "@/app/admin/entregas/actions";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { AdminDeliveryZone } from "@/services/admin/delivery.admin";
import { ActiveBadge, ModeBadge } from "./delivery-ui";

/** Prioridades de las zonas, editables una a una con confirmación. */
export function PriorityList({ zones, tiedIds }: { zones: AdminDeliveryZone[]; tiedIds: string[] }) {
  const router = useRouter();
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [ask, setAsk] = useState<{ zone: AdminDeliveryZone; priority: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const request = (z: AdminDeliveryZone) => {
    const n = Number(draft[z.id]);
    if (!Number.isInteger(n) || n < -1000 || n > 1000) return setError(`«${z.name}»: la prioridad debe ser un entero entre -1000 y 1000.`);
    setError(null);
    setAsk({ zone: z, priority: n });
  };

  return (
    <>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <ul className="divide-y divide-line overflow-hidden rounded-card bg-bg ring-1 ring-line">
        {zones.map((z) => {
          const value = draft[z.id] ?? String(z.priority);
          const changed = value !== String(z.priority);
          return (
            <li key={z.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-2.5 text-sm">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <Link href={`/admin/entregas/zonas/${z.id}`} className="min-w-0 font-bold hover:text-gold">
                  {z.name}
                </Link>
                {tiedIds.includes(z.id) && <span className="text-xs font-semibold text-danger">empate</span>}
                <ModeBadge mode={z.pricingMode} />
                <ActiveBadge active={z.isActive} />
              </div>
              <div className="flex items-center gap-2">
              <label className="flex items-center gap-2">
                <span className="sr-only">Prioridad de {z.name}</span>
                <input
                  className="field h-10 w-20 text-right tabular-nums"
                  inputMode="numeric"
                  value={value}
                  onChange={(e) => setDraft((d) => ({ ...d, [z.id]: e.target.value }))}
                />
              </label>
              <Button size="sm" variant={changed ? "gold" : "secondary"} disabled={!changed || pending} onClick={() => request(z)}>
                Aplicar
              </Button>
              </div>
            </li>
          );
        })}
      </ul>
      <ConfirmDialog
        open={!!ask}
        tone="primary"
        title="¿Cambiar la prioridad?"
        message={ask ? `«${ask.zone.name}»: ${ask.zone.priority} → ${ask.priority}. Cambia qué zona gana donde se superponen.` : undefined}
        confirmLabel="Sí, cambiar"
        cancelLabel="Cancelar"
        onCancel={() => setAsk(null)}
        onConfirm={() => {
          const a = ask;
          setAsk(null);
          if (!a) return;
          start(async () => {
            const r = await setDeliveryZonePriority(a.zone.id, a.priority, true);
            if (r.error) setError(r.error);
            else {
              setDraft((d) => {
                const next = { ...d };
                delete next[a.zone.id];
                return next;
              });
              router.refresh();
            }
          });
        }}
      />
    </>
  );
}
