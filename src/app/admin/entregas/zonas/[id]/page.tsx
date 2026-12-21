import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NotReady } from "@/components/admin/delivery/delivery-ui";
import { ZoneEditor } from "@/components/admin/delivery/zone-editor";
import { requireStaff } from "@/lib/auth";
import { countZoneReferences, getDeliveryAdminData, getMapsBrowserAccess } from "@/services/admin/delivery.admin";
import { DeliveryHeader, PAGE } from "../../delivery-header";

export const metadata: Metadata = { title: "Editar zona de entrega" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditDeliveryZonePage({ params }: PageProps<"/admin/entregas/zonas/[id]">) {
  const staff = await requireStaff(["admin"]);
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const data = await getDeliveryAdminData();
  if (!data)
    return (
      <div className={PAGE}>
        <DeliveryHeader title="Zona" description="" roles={staff.roles} engineEnabled={null} />
        <NotReady />
      </div>
    );
  const zone = data.zones.find((z) => z.id === id);
  if (!zone) notFound();
  const references = await countZoneReferences(id);
  return (
    <div className={PAGE}>
      <DeliveryHeader title={zone.name} description="Cambios de tarifa, prioridad, estado o cobertura piden confirmación y quedan en la auditoría." roles={staff.roles} engineEnabled={data.config.engineEnabled} />
      <ZoneEditor
        zone={zone}
        others={data.zones.filter((z) => z.id !== id)}
        config={{ maxDistanceKm: data.config.maxDistanceKm, roundingStepUsdCents: data.config.roundingStepUsdCents, tariffVersion: data.config.tariffVersion }}
        origin={{ lat: data.config.originLat, lng: data.config.originLng }}
        references={references}
        maps={getMapsBrowserAccess()}
      />
    </div>
  );
}
