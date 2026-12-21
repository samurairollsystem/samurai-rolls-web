import type { Metadata } from "next";
import { OrderList } from "@/components/admin/orders/order-list";
import { AutoRefresh } from "@/components/admin/orders/auto-refresh";
import { tabCounts } from "@/components/admin/orders/tab-counts";
import { requireStaff } from "@/lib/auth";
import { SectionTabs } from "@/components/admin/section-tabs";
import { listAdminOrders } from "@/services/admin/ordering.admin";

export const metadata: Metadata = { title: "Verificación de pagos" };

export default async function PaymentsPage() {
  const staff = await requireStaff(["admin", "cashier"]);
  // Se leen los pedidos en curso: de ahí salen los pendientes de pago y los contadores
  const active = await listAdminOrders("activos");
  const orders = active.filter((o) => o.status === "pending_payment");
  // Primero los que el cliente dice haber pagado
  const sorted = [...orders].sort((a, b) => Number(!!b.payment?.reportedAt) - Number(!!a.payment?.reportedAt));

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6 xl:max-w-none">
      <AutoRefresh />
      <header className="flex flex-col gap-2">
        <h1 className="display page-title xl:text-5xl">Verificación de pagos</h1>
        <p className="max-w-[64ch] text-fg-muted">
          Confirma cada pago en tu banco o Binance antes de aprobarlo. Al aprobar, el pedido pasa a cocina. Arriba, los que el cliente marcó como pagados.
        </p>
      </header>
      <SectionTabs section="pedidos" roles={staff.roles} counts={tabCounts(active)} />
      <OrderList orders={sorted} empty="No hay pagos por verificar." />
    </div>
  );
}
