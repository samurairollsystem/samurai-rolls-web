import type { Metadata } from "next";
import Link from "next/link";
import { TariffSettingsForm } from "@/components/admin/delivery/config-forms";
import { kmText, ModeBadge, NotReady, Panel, usd } from "@/components/admin/delivery/delivery-ui";
import { requireStaff } from "@/lib/auth";
import { getDeliveryAdminData } from "@/services/admin/delivery.admin";
import { DeliveryHeader, PAGE } from "../delivery-header";

export const metadata: Metadata = { title: "Tarifas de entrega" };

export default async function DeliveryTariffsPage() {
  const staff = await requireStaff(["admin"]);
  const data = await getDeliveryAdminData();
  const header = (
    <DeliveryHeader title="Tarifas" description="Cómo se calcula el costo de cada envío y los parámetros globales." roles={staff.roles} engineEnabled={data?.config.engineEnabled ?? null} />
  );
  if (!data) return <div className={PAGE}>{header}<NotReady /></div>;
  const { config, zones } = data;

  return (
    <div className={PAGE}>
      {header}
      <div className="grid gap-6 xl:grid-cols-2 xl:items-start xl:gap-5">
        <Panel title="Fórmula" description="La aplica el motor de tarifas en el servidor. Esta pantalla no la reimplementa: las vistas previas llaman al mismo motor.">
          <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm">
            <li><strong>Zona gratuita:</strong> 0 USD. No mira la distancia, el monto del pedido ni los recargos.</li>
            <li><strong>Zona fija:</strong> su tarifa fija en USD, sin distancia ni recargos.</li>
            <li>
              <strong>Zona por distancia:</strong>
              <code className="mt-1 block rounded-card bg-bg px-3 py-2 text-xs ring-1 ring-line">bruto = base + km × precio_por_km + recargo de zona + recargos por horario</code>
              <span className="mt-1 block text-fg-muted">
                Luego mínimo y máximo de la zona; después redondeo <em>hacia arriba</em> al paso global, sin pasar del máximo. El importe por distancia se redondea al centavo. Si la distancia supera el límite (el menor entre zona y global), queda fuera de cobertura.
              </span>
            </li>
            <li><strong>Distancia:</strong> por carretera, en metros, desde el punto de despacho, calculada por un proveedor de rutas (hoy Google Routes, de pago y opcional). Nunca en línea recta. Sin proveedor, las zonas por distancia quedan «por confirmar»: para cobrar por lejanía sin costo, usa zonas fijas anidadas con prioridades.</li>
            <li><strong>Unidades:</strong> importes en centavos enteros de USD; en Bs. se convierten con la tasa BCV vigente al crear el pedido. Distancias en metros (se muestran en km).</li>
          </ol>
        </Panel>
        <Panel title="Parámetros globales" description={`Versión de tarifas actual: v${config.tariffVersion}. Sube sola con cada cambio de zonas, recargos, origen o estos parámetros.`}>
          <TariffSettingsForm config={config} zones={zones} />
        </Panel>
      </div>
      <Panel title="Tarifas por zona" description="Se editan en cada zona.">
        <div className="overflow-x-auto rounded-card ring-1 ring-line">
          <table className="w-full min-w-[44rem] text-sm">
            <thead className="bg-surface-2 text-left text-xs uppercase tracking-wide text-fg-subtle">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Zona</th>
                <th className="px-3 py-2.5 font-semibold">Modalidad</th>
                <th className="px-3 py-2.5 text-right font-semibold">Fija</th>
                <th className="px-3 py-2.5 text-right font-semibold">Base</th>
                <th className="px-3 py-2.5 text-right font-semibold">Por km</th>
                <th className="px-3 py-2.5 text-right font-semibold">Recargo</th>
                <th className="px-3 py-2.5 text-right font-semibold">Mín.</th>
                <th className="px-3 py-2.5 text-right font-semibold">Máx.</th>
                <th className="px-3 py-2.5 text-right font-semibold">Dist. máx.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line bg-bg tabular-nums">
              {zones.map((z) => (
                <tr key={z.id} className={z.isActive ? undefined : "text-fg-muted"}>
                  <td className="px-3 py-2.5">
                    <Link href={`/admin/entregas/zonas/${z.id}`} className="font-bold hover:text-gold">{z.name}</Link>
                    {!z.isActive && <span className="ml-2 text-xs">(inactiva)</span>}
                  </td>
                  <td className="px-3 py-2.5"><ModeBadge mode={z.pricingMode} /></td>
                  <td className="px-3 py-2.5 text-right">{z.pricingMode === "free" ? usd(0) : usd(z.feeUsdCents)}</td>
                  <td className="px-3 py-2.5 text-right">{usd(z.baseUsdCents)}</td>
                  <td className="px-3 py-2.5 text-right">{usd(z.perKmUsdCents)}</td>
                  <td className="px-3 py-2.5 text-right">{usd(z.surchargeUsdCents)}</td>
                  <td className="px-3 py-2.5 text-right">{usd(z.minFeeUsdCents)}</td>
                  <td className="px-3 py-2.5 text-right">{usd(z.maxFeeUsdCents)}</td>
                  <td className="px-3 py-2.5 text-right">{z.pricingMode === "distance" ? kmText(z.maxDistanceKm) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
