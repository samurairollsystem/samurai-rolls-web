import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { getServerEnv } from "@/lib/env";
import { listAdminProducts } from "@/services/admin/catalog.admin";
import { getAdminOrderingSettings } from "@/services/admin/ordering.admin";
import { after } from "next/server";
import { refreshRateIfStale } from "@/services/exchange-rate.service";
import { ExchangeRateSection, OrderingSettingsForm, PaymentMethodsSection, ZonesSection } from "./ventas-forms";

export const metadata: Metadata = { title: "Pagos y entrega" };

export default async function SalesSettingsPage() {
  await requireStaff(["admin"]);
  const [data, products] = await Promise.all([getAdminOrderingSettings(), listAdminProducts()]);
  if (!data) return null;

  // Lo que falta para que un cliente pueda completar una compra
  const readiness: string[] = [];
  if (!getServerEnv()?.SUPABASE_SECRET_KEY)
    readiness.push("Falta SUPABASE_SECRET_KEY en las variables de entorno del servidor (Vercel): sin ella no se pueden registrar pedidos.");
  if (!products.some((p) => p.isActive && p.isAvailable)) readiness.push("Carga al menos un producto visible y disponible.");
  if (!data.methods.some((m) => m.isActive)) readiness.push("Agrega y activa al menos un método de pago con sus datos de cobro.");
  for (const c of data.store.currencies) {
    if (!data.methods.some((m) => m.isActive && m.currencies.includes(c)))
      readiness.push(`Ningún método de pago activo acepta ${c === "USD" ? "dólares" : "bolívares"}: desactiva esa moneda o agrega un método.`);
  }

  // La lista viene ordenada de la más reciente a la más antigua
  const now = new Date().toISOString();
  const currentRate = data.rates.find((r) => r.effectiveAt <= now) ?? null;
  const upcomingRate = data.rates.find((r) => r.effectiveAt > now) ?? null;
  if (data.store.vesPolicy === "convert_from_usd") {
    if (!currentRate)
      readiness.push("No hay tasa BCV registrada: pulsa «Actualizar ahora» en Tasa oficial BCV o regístrala a mano.");
    // Al abrir esta página también se renueva la tasa si está vieja
    after(() => refreshRateIfStale(12));
  }

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-8 xl:max-w-7xl">
      <header className="flex flex-col gap-2">
        <h1 className="display page-title xl:text-5xl">Pagos y entrega</h1>
        <p className="max-w-[64ch] text-fg-muted">Abre o cierra la tienda, elige monedas y modalidades de entrega, y carga tus métodos de pago y zonas.</p>
      </header>
      <div className="contents xl:grid xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] xl:items-start xl:gap-6">
        <div className="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-6">
      <OrderingSettingsForm store={data.store} readiness={readiness} />
      <ExchangeRateSection rates={data.rates} current={currentRate} upcoming={upcomingRate} policy={data.store.vesPolicy} />
        </div>
        <div className="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-6">
      <PaymentMethodsSection methods={data.methods} />
      <ZonesSection zones={data.zones} />
        </div>
      </div>
    </div>
  );
}
