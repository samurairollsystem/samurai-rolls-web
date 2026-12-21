import type { Metadata } from "next";
import { NotReady, Panel } from "@/components/admin/delivery/delivery-ui";
import { SurchargesEditor } from "@/components/admin/delivery/surcharges-editor";
import { requireStaff } from "@/lib/auth";
import { getDeliveryAdminData } from "@/services/admin/delivery.admin";
import { applicableSurcharges, caracasLocalTime } from "@/services/delivery/pricing";
import { DeliveryHeader, PAGE } from "../delivery-header";

export const metadata: Metadata = { title: "Recargos de entrega" };

export default async function DeliverySurchargesPage() {
  const staff = await requireStaff(["admin"]);
  const data = await getDeliveryAdminData();
  const header = (
    <DeliveryHeader title="Recargos" description="Importes que se suman a las zonas por distancia según el día y la hora de Caracas." roles={staff.roles} engineEnabled={data?.config.engineEnabled ?? null} />
  );
  if (!data) return <div className={PAGE}>{header}<NotReady /></div>;
  // «Aplica ahora»: la regla del motor con la hora actual de Caracas
  const now = caracasLocalTime(new Date());
  const activeNowIds = data.surcharges.filter((s) => applicableSurcharges([s], s.zoneId ?? "", now).length > 0).map((s) => s.id);
  return (
    <div className={PAGE}>
      {header}
      <Panel
        title="Recargos"
        description="Solo afectan a zonas por distancia: las fijas cobran su tarifa y las gratuitas siempre USD 0. Un horario con inicio mayor que el fin cruza la medianoche y cuenta para el día en que empieza."
      >
        <SurchargesEditor surcharges={data.surcharges} zones={data.zones} activeNowIds={activeNowIds} />
      </Panel>
    </div>
  );
}
