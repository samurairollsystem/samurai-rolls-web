import type { Metadata } from "next";
import { NotReady, Panel } from "@/components/admin/delivery/delivery-ui";
import { ZonesTable } from "@/components/admin/delivery/zones-table";
import { ButtonLink } from "@/components/ui/button";
import { requireStaff } from "@/lib/auth";
import { getDeliveryAdminData } from "@/services/admin/delivery.admin";
import { DeliveryHeader, PAGE } from "../delivery-header";

export const metadata: Metadata = { title: "Zonas de entrega" };

export default async function DeliveryZonesPage() {
  const staff = await requireStaff(["admin"]);
  const data = await getDeliveryAdminData();
  return (
    <div className={PAGE}>
      <DeliveryHeader
        title="Zonas"
        description="Cada zona tiene su polígono de cobertura, su modalidad de tarifa y una prioridad para resolver superposiciones."
        roles={staff.roles}
        engineEnabled={data?.config.engineEnabled ?? null}
        actions={data && <ButtonLink href="/admin/entregas/zonas/nueva">Nueva zona</ButtonLink>}
      />
      {!data ? (
        <NotReady />
      ) : (
        <Panel
          title={`${data.zones.length} zona${data.zones.length === 1 ? "" : "s"}`}
          description="Ordenadas por prioridad: si un destino cae en varias zonas, gana la de mayor prioridad. Borrar solo es posible si ningún pedido, dirección, cotización o recargo la usa."
        >
          {data.zones.length === 0 ? <p className="text-sm text-fg-muted">Todavía no hay zonas.</p> : <ZonesTable zones={data.zones} />}
        </Panel>
      )}
    </div>
  );
}
