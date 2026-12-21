import type { Metadata } from "next";
import { NotReady } from "@/components/admin/delivery/delivery-ui";
import { DeliverySimulator } from "@/components/admin/delivery/simulator";
import { requireStaff } from "@/lib/auth";
import { getDeliveryAdminData } from "@/services/admin/delivery.admin";
import { caracasLocalTime } from "@/services/delivery/pricing";
import { DeliveryHeader, PAGE } from "../delivery-header";

export const metadata: Metadata = { title: "Calculadora de delivery" };

export default async function DeliveryCalculatorPage() {
  const staff = await requireStaff(["admin"]);
  const data = await getDeliveryAdminData();
  const header = (
    <DeliveryHeader
      title="Calculadora"
      description="Prueba las zonas y tarifas guardadas con un destino. Es una simulación: no consulta a Google, no crea cotizaciones ni consume cuota."
      roles={staff.roles}
      engineEnabled={data?.config.engineEnabled ?? null}
    />
  );
  if (!data) return <div className={PAGE}>{header}<NotReady /></div>;
  return (
    <div className={PAGE}>
      {header}
      <DeliverySimulator
        zones={data.zones}
        surcharges={data.surcharges}
        config={{ maxDistanceKm: data.config.maxDistanceKm, roundingStepUsdCents: data.config.roundingStepUsdCents, tariffVersion: data.config.tariffVersion }}
        initialTime={caracasLocalTime(new Date())}
      />
    </div>
  );
}
