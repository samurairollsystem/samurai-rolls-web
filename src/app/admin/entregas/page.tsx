import type { Metadata } from "next";
import Link from "next/link";
import { coord, Facts, kmText, NotReady, Panel, Stat, usd } from "@/components/admin/delivery/delivery-ui";
import { ZoneMap } from "@/components/admin/delivery/zone-map";
import { Badge } from "@/components/ui/badge";
import { requireStaff } from "@/lib/auth";
import { getDeliveryAdminData } from "@/services/admin/delivery.admin";
import { findOverlaps } from "@/services/delivery/admin-rules";
import { DeliveryHeader, PAGE } from "./delivery-header";

export const metadata: Metadata = { title: "Entregas" };

export default async function DeliveryOverviewPage() {
  const staff = await requireStaff(["admin"]);
  const data = await getDeliveryAdminData();
  const header = (enabled: boolean | null) => (
    <DeliveryHeader title="Entregas" description="Motor de delivery: cobertura por zonas, tarifas, recargos y punto de despacho." roles={staff.roles} engineEnabled={enabled} />
  );
  if (!data) return <div className={PAGE}>{header(null)}<NotReady /></div>;

  const { config, zones, surcharges, keyStatus } = data;
  const active = zones.filter((z) => z.isActive);
  const count = (mode: string) => active.filter((z) => z.pricingMode === mode).length;
  const ties = findOverlaps(zones).filter((o) => o.samePriority);
  const withoutArea = active.filter((z) => z.area === null);

  return (
    <div className={PAGE}>
      {header(config.engineEnabled)}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <Stat label="Motor" value={config.engineEnabled ? "Activo" : "Apagado"} tone={config.engineEnabled ? "success" : "danger"} />
        <Stat label="Zonas activas" value={active.length} hint={`${zones.length} en total`} />
        <Stat label="Gratuitas" value={count("free")} />
        <Stat label="Por distancia" value={count("distance")} />
        <Stat label="Fijas" value={count("fixed")} />
        <Stat label="Recargos activos" value={surcharges.filter((s) => s.isActive).length} hint={`${surcharges.length} en total`} />
      </div>

      {(ties.length > 0 || withoutArea.length > 0) && (
        <ul className="flex flex-col gap-2 rounded-card bg-bg p-4 text-sm ring-1 ring-warning/40">
          {ties.map((o) => (
            <li key={`${o.a.id}-${o.b.id}`} className="text-warning">
              «{o.a.name}» y «{o.b.name}» se superponen con la misma prioridad ({o.a.priority}): en esa área el motor no elige y deja el costo por confirmar.{" "}
              <Link href="/admin/entregas/cobertura" className="font-bold underline">Revisar cobertura</Link>
            </li>
          ))}
          {withoutArea.length > 0 && (
            <li className="text-fg-muted">
              {withoutArea.length} zona(s) activa(s) sin polígono ({withoutArea.map((z) => z.name).join(", ")}): siguen funcionando con el checkout actual, pero el motor no puede ubicar direcciones en ellas.
            </li>
          )}
        </ul>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] xl:gap-5">
        <Panel title="Cobertura" description="Polígonos guardados de las zonas y el punto de despacho." actions={<Link href="/admin/entregas/cobertura" className="text-sm font-bold text-gold hover:underline">Ver detalle</Link>}>
          <ZoneMap zones={zones.map((z) => ({ id: z.id, name: z.name, mode: z.pricingMode, area: z.area, active: z.isActive }))} origin={{ lat: config.originLat, lng: config.originLng }} />
        </Panel>
        <div className="flex min-w-0 flex-col gap-6 xl:gap-5">
          <Panel title="Punto de despacho" description="Todas las distancias se calculan desde aquí." actions={<Link href="/admin/entregas/despacho" className="text-sm font-bold text-gold hover:underline">Editar</Link>}>
            <Facts
              items={[
                { label: "Nombre", value: config.originName },
                { label: "Coordenadas", value: <span className="tabular-nums">{coord(config.originLat)}, {coord(config.originLng)}</span> },
                { label: "Dirección", value: config.originAddress || <span className="text-fg-subtle">Pendiente de verificar</span> },
                { label: "Place ID", value: config.originPlaceId ?? <span className="text-fg-subtle">Sin Place ID</span> },
              ]}
            />
          </Panel>
          <Panel title="Proveedor y tarifas" actions={<Link href="/admin/entregas/despacho" className="text-sm font-bold text-gold hover:underline">Configurar</Link>}>
            <Facts
              items={[
                { label: "Proveedor", value: config.provider === "google" ? "Google Routes API" : "Mapbox (no implementado)" },
                {
                  label: "Clave del servidor",
                  value: keyStatus.configured ? <Badge tone="success">Configurada</Badge> : <Badge tone="warning">No configurada</Badge>,
                },
                { label: "Versión de tarifas", value: <span className="tabular-nums">v{config.tariffVersion}</span> },
                { label: "Distancia máxima global", value: kmText(config.maxDistanceKm) },
                { label: "Paso de redondeo", value: config.roundingStepUsdCents === 1 ? "Sin redondeo" : usd(config.roundingStepUsdCents) },
                { label: "Si no hay ruta", value: config.fallbackPolicy === "manual" ? "Costo por confirmar" : "Bloquear el pedido" },
              ]}
            />
          </Panel>
        </div>
      </div>
    </div>
  );
}
