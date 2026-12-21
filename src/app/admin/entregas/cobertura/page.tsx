import type { Metadata } from "next";
import Link from "next/link";
import { NotReady, Panel } from "@/components/admin/delivery/delivery-ui";
import { PriorityList } from "@/components/admin/delivery/priority-list";
import { ZoneMap } from "@/components/admin/delivery/zone-map";
import { requireStaff } from "@/lib/auth";
import { getDeliveryAdminData, getMapsBrowserAccess } from "@/services/admin/delivery.admin";
import { GoogleZoneEditor, MapsUnavailable } from "@/components/admin/delivery/maps-panel";
import { parseAreaText } from "@/services/delivery/admin-rules";
import { findOverlaps } from "@/services/delivery/admin-rules";
import { DeliveryHeader, PAGE } from "../delivery-header";

export const metadata: Metadata = { title: "Cobertura de entregas" };

export default async function DeliveryCoveragePage() {
  const staff = await requireStaff(["admin"]);
  const data = await getDeliveryAdminData();
  const header = (
    <DeliveryHeader
      title="Cobertura"
      description="Polígonos de todas las zonas, sus superposiciones y la prioridad que decide cuál se aplica."
      roles={staff.roles}
      engineEnabled={data?.config.engineEnabled ?? null}
    />
  );
  if (!data) return <div className={PAGE}>{header}<NotReady /></div>;

  const overlaps = findOverlaps(data.zones);
  const maps = getMapsBrowserAccess();
  const tiedIds = [...new Set(overlaps.filter((o) => o.samePriority).flatMap((o) => [o.a.id, o.b.id]))];
  return (
    <div className={PAGE}>
      {header}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] xl:items-start xl:gap-5">
        <Panel
          title={maps.key ? "Mapa" : "Esquema"}
          description={maps.key ? "Todas las zonas sobre Google Maps. Para dibujar o corregir un polígono, abre la zona." : "A escala, sin mapa de fondo. Para dibujar o corregir un polígono, edita la zona."}
        >
          {maps.key ? (
            <GoogleZoneEditor
              readOnly
              apiKey={maps.key}
              value={null}
              initial={null}
              others={data.zones.flatMap((z) => {
                const p = parseAreaText(z.area ? JSON.stringify(z.area) : "");
                return p.ok && p.value ? [{ id: z.id, name: z.name, mode: z.pricingMode, active: z.isActive, area: p.value, overlapTie: tiedIds.includes(z.id) }] : [];
              })}
              origin={{ lat: data.config.originLat, lng: data.config.originLng }}
              mode="fixed"
              name=""
            />
          ) : (
            <>
          <MapsUnavailable status={maps.status} />
          <ZoneMap
            zones={data.zones.map((z) => ({ id: z.id, name: z.name, mode: z.pricingMode, area: z.area, active: z.isActive, emphasis: tiedIds.includes(z.id) ? ("overlap" as const) : undefined }))}
            origin={{ lat: data.config.originLat, lng: data.config.originLng }}
          />
            </>
          )}
        </Panel>
        <div className="flex min-w-0 flex-col gap-6 xl:gap-5">
          <Panel title="Superposiciones" description="Solo zonas activas. Compartir un borde también cuenta: el borde pertenece a las dos.">
            {overlaps.length === 0 ? (
              <p className="text-sm text-fg-muted">No hay zonas activas superpuestas.</p>
            ) : (
              <ul className="flex flex-col gap-2 text-sm">
                {overlaps.map((o) => {
                  const winner = o.a.priority > o.b.priority ? o.a : o.b;
                  return (
                    <li key={`${o.a.id}-${o.b.id}`} className="rounded-card bg-bg p-3 ring-1 ring-line">
                      <span className="font-bold">{o.a.name}</span> ({o.a.priority}) y <span className="font-bold">{o.b.name}</span> ({o.b.priority}):{" "}
                      {o.samePriority ? (
                        <span className="text-danger">misma prioridad. En esa área el motor no elige y el costo queda por confirmar.</span>
                      ) : (
                        <span className="text-fg-muted">gana «{winner.name}».</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
          <Panel title="Prioridades" description="Mayor número gana donde dos zonas se superponen.">
            {data.zones.length ? <PriorityList zones={data.zones} tiedIds={tiedIds} /> : <p className="text-sm text-fg-muted">Sin zonas. <Link className="text-gold underline" href="/admin/entregas/zonas/nueva">Crear una</Link></p>}
          </Panel>
        </div>
      </div>
      {data.zones.some((z) => z.area === null) && (
        <p className="text-sm text-fg-muted">
          Sin polígono: {data.zones.filter((z) => z.area === null).map((z) => z.name).join(", ")}. No se dibujan ni las usa el motor para ubicar direcciones.
        </p>
      )}
    </div>
  );
}
