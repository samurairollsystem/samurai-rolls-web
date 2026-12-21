import type { Metadata } from "next";
import { OriginForm, ProviderSettingsForm } from "@/components/admin/delivery/config-forms";
import { coord, Facts, NotReady, Panel } from "@/components/admin/delivery/delivery-ui";
import { ZoneMap } from "@/components/admin/delivery/zone-map";
import { Badge } from "@/components/ui/badge";
import { requireStaff } from "@/lib/auth";
import { getDeliveryAdminData } from "@/services/admin/delivery.admin";
import { DeliveryHeader, PAGE } from "../delivery-header";

export const metadata: Metadata = { title: "Despacho" };

export default async function DeliveryDispatchPage() {
  const staff = await requireStaff(["admin"]);
  const data = await getDeliveryAdminData();
  const header = (
    <DeliveryHeader title="Despacho" description="El único punto desde el que salen los envíos y los servicios (todos libres) que usa el delivery." roles={staff.roles} engineEnabled={data?.config.engineEnabled ?? null} />
  );
  if (!data) return <div className={PAGE}>{header}<NotReady /></div>;
  const { config, zones } = data;


  return (
    <div className={PAGE}>
      {header}
      <div className="grid gap-6 xl:grid-cols-2 xl:items-start xl:gap-5">
        <Panel
          title="Punto de despacho"
          description={
            <>
              <strong className="text-fg">Todos los cálculos parten de aquí.</strong> Hay un solo origen activo: no se pueden agregar otros.
            </>
          }
          actions={config.originActive ? <Badge tone="success">Activo</Badge> : <Badge tone="danger">Inactivo</Badge>}
        >
          <OriginForm config={config} />
          <ZoneMap zones={zones.map((z) => ({ id: z.id, name: z.name, mode: z.pricingMode, area: z.area, active: z.isActive }))} origin={{ lat: config.originLat, lng: config.originLng }} label="Punto de despacho y zonas" />
        </Panel>
        <div className="flex min-w-0 flex-col gap-6 xl:gap-5">
          <Panel title="Servicios externos" description="Todo libre y sin costo: no se usa Google ni otros servicios de pago.">
            <Facts
              items={[
                { label: "Mapa del panel", value: "OpenStreetMap vía OpenFreeMap (sin clave ni costo)" },
                { label: "Ubicación del cliente", value: "GPS del navegador; enlace a OpenStreetMap" },
                { label: "Zona del cliente", value: "Por polígono, calculada en el servidor" },
                { label: "Distancia por carretera", value: "Sin proveedor: las zonas por distancia quedan «por confirmar»" },
                { label: "Origen", value: <span className="tabular-nums">{coord(config.originLat)}, {coord(config.originLng)}</span> },
                { label: "Motor", value: config.engineEnabled ? <Badge tone="success">Activo</Badge> : <Badge tone="danger">Desactivado</Badge> },
              ]}
            />
            <p className="text-xs text-fg-subtle">
              Para cobrar más por la distancia sin costo, dibuja zonas fijas como anillos alrededor del despacho, con mayor prioridad la más cercana.
            </p>
          </Panel>
          <Panel title="Cotizaciones" description="Validez de las cotizaciones, qué hacer si no se puede calcular y límite diario.">
            <ProviderSettingsForm config={config} />
          </Panel>
        </div>
      </div>
    </div>
  );
}
