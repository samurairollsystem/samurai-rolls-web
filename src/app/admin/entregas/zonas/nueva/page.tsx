import type { Metadata } from "next";
import { NotReady } from "@/components/admin/delivery/delivery-ui";
import { ZoneEditor } from "@/components/admin/delivery/zone-editor";
import { requireStaff } from "@/lib/auth";
import { getDeliveryAdminData, getMapsBrowserAccess } from "@/services/admin/delivery.admin";
import { DeliveryHeader, PAGE } from "../../delivery-header";

export const metadata: Metadata = { title: "Nueva zona de entrega" };

export default async function NewDeliveryZonePage() {
  const staff = await requireStaff(["admin"]);
  const data = await getDeliveryAdminData();
  return (
    <div className={PAGE}>
      <DeliveryHeader title="Nueva zona" description="Define la modalidad, la tarifa y el polígono de cobertura." roles={staff.roles} engineEnabled={data?.config.engineEnabled ?? null} />
      {!data ? (
        <NotReady />
      ) : (
        <ZoneEditor
          others={data.zones}
          config={{ maxDistanceKm: data.config.maxDistanceKm, roundingStepUsdCents: data.config.roundingStepUsdCents, tariffVersion: data.config.tariffVersion }}
          origin={{ lat: data.config.originLat, lng: data.config.originLng }}
          maps={getMapsBrowserAccess()}
        />
      )}
    </div>
  );
}
