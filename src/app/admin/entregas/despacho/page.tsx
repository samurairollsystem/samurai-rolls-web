import type { Metadata } from "next";
import type { ReactNode } from "react";
import { OriginForm, ProviderSettingsForm } from "@/components/admin/delivery/config-forms";
import { coord, Facts, NotReady, Panel } from "@/components/admin/delivery/delivery-ui";
import { ZoneMap } from "@/components/admin/delivery/zone-map";
import { Badge } from "@/components/ui/badge";
import { requireStaff } from "@/lib/auth";
import { getDeliveryAdminData, getMapsBrowserAccess } from "@/services/admin/delivery.admin";
import { DeliveryHeader, PAGE } from "../delivery-header";

export const metadata: Metadata = { title: "Despacho y proveedor" };

export default async function DeliveryDispatchPage() {
  const staff = await requireStaff(["admin"]);
  const data = await getDeliveryAdminData();
  const header = (
    <DeliveryHeader title="Despacho y proveedor" description="El único punto desde el que salen los envíos y el servicio que mide la distancia por carretera." roles={staff.roles} engineEnabled={data?.config.engineEnabled ?? null} />
  );
  if (!data) return <div className={PAGE}>{header}<NotReady /></div>;
  const { config, keyStatus, zones } = data;
  const browser = getMapsBrowserAccess().status.state;
  const BROWSER: Record<typeof browser, ReactNode> = {
    ready: <Badge tone="success">Configurada</Badge>,
    missing: <Badge tone="warning">No configurada</Badge>,
    same_as_server: <Badge tone="danger">Igual a la del servidor</Badge>,
    malformed: <Badge tone="danger">Formato no válido</Badge>,
  };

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
          <Panel title="Estado del proveedor" description="Solo informativo. Este panel nunca consulta a Google.">
            <Facts
              items={[
                { label: "Proveedor", value: config.provider === "google" ? "Google Routes API" : "Mapbox (no implementado)" },
                { label: "Origen enviado", value: <span className="tabular-nums">{coord(config.originLat)}, {coord(config.originLng)}</span> },
                {
                  label: "Clave del servidor (MAPS_SERVER_KEY)",
                  value: keyStatus.configured ? <Badge tone="success">Configurada</Badge> : <Badge tone="warning">No configurada</Badge>,
                },
                { label: "Clave del mapa del panel (NEXT_PUBLIC_MAPS_BROWSER_KEY)", value: BROWSER[browser] },
                {
                  label: "Consultas reales en este entorno",
                  value: keyStatus.callsAllowed ? <Badge tone="gold">Permitidas</Badge> : <Badge>Bloqueadas</Badge>,
                },
                { label: "Motor", value: config.engineEnabled ? <Badge tone="success">Activo</Badge> : <Badge tone="danger">Desactivado</Badge> },
                { label: "Caché de rutas", value: "No se usa (condiciones de Google)" },
              ]}
            />
            {keyStatus.reason && <p className="text-xs text-fg-subtle">Bloqueo: {keyStatus.reason}.</p>}
            <p className="text-xs text-fg-subtle">
              El valor de MAPS_SERVER_KEY nunca se muestra ni sale del servidor. La clave del mapa es otra, pública y restringida por dominio. Mapbox figura solo como alternativa futura: no está implementado.
            </p>
          </Panel>
          <Panel title="Configuración del proveedor" description="Validez de las cotizaciones, contingencia y límite de consumo.">
            <ProviderSettingsForm config={config} />
          </Panel>
        </div>
      </div>
    </div>
  );
}
