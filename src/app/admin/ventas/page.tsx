import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { getServerEnv } from "@/lib/env";
import { listAdminProducts } from "@/services/admin/catalog.admin";
import { getAdminOrderingSettings } from "@/services/admin/ordering.admin";
import { OrderingSettingsForm, PaymentMethodsSection, ZonesSection } from "./ventas-forms";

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

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="display text-6xl">Pagos y entrega</h1>
        <p className="max-w-[64ch] text-fg-muted">Abre o cierra la tienda, elige monedas y modalidades de entrega, y carga tus métodos de pago y zonas.</p>
      </header>
      <OrderingSettingsForm store={data.store} readiness={readiness} />
      <PaymentMethodsSection methods={data.methods} />
      <ZonesSection zones={data.zones} />
    </div>
  );
}
