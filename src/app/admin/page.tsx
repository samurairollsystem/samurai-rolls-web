import Link from "next/link";
import { hasAnyRole, requireStaff } from "@/lib/auth";
import { AutoRefresh } from "@/components/admin/orders/auto-refresh";
import { BigCount, DailyBars, MoneyLines, RankBars, StatTile } from "@/components/admin/stats/stats-ui";
import { getDashboardStats } from "@/services/admin/stats.admin";
import { getSiteSettings } from "@/services/site.service";
import { getOrderingConfig } from "@/services/ordering.service";
import { ROLE_LABELS } from "@/types/auth";

export const metadata = { title: "Dashboard" };


export default async function AdminDashboardPage() {
  const [staff, settings, ordering] = await Promise.all([requireStaff(), getSiteSettings(), getOrderingConfig()]);

  const checklist = [
    { done: !!settings.logo, label: "Subir el logotipo original", href: "/admin/configuracion" },
    { done: !!settings.heroImage, label: "Elegir la foto de portada", href: "/admin/configuracion" },
    { done: settings.contactConfirmed, label: "Confirmar WhatsApp, Instagram y zona de delivery", href: "/admin/configuracion" },
    { done: !!settings.favicon, label: "Subir el favicon", href: "/admin/configuracion" },
    { done: ordering.paymentMethods.length > 0, label: "Cargar los métodos de pago (Pago Móvil, transferencia, Binance)", href: "/admin/ventas" },
    { done: ordering.ordersEnabled, label: "Abrir la tienda para recibir pedidos", href: "/admin/ventas" },
  ];
  const pending = checklist.filter((c) => !c.done);

  const canSell = hasAnyRole(staff, ["admin", "cashier"]);
  const stats = await getDashboardStats();

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-8 xl:max-w-7xl xl:gap-6">
      <AutoRefresh seconds={30} />
      <header className="flex flex-col gap-2">
        <h1 className="display page-title xl:text-5xl">Hola{staff.fullName ? `, ${staff.fullName.split(" ")[0]}` : ""}</h1>
        <p className="text-fg-muted">{staff.roles.map((r) => ROLE_LABELS[r]).join(", ")} · Datos actualizados cada 30 segundos.</p>
      </header>

      {staff.roles.includes("admin") && pending.length > 0 && (
        <section aria-labelledby="pendientes" className="flex flex-col gap-3 rounded-panel bg-surface p-5 ring-1 ring-gold/40 sm:p-6 xl:gap-2 xl:py-5">
          <h2 id="pendientes" className="display text-3xl text-gold">
            Para dejar la tienda lista
          </h2>
          <ul className="flex flex-col divide-y divide-line xl:grid xl:grid-cols-2 xl:gap-x-8 xl:divide-y-0">
            {pending.map((c) => (
              <li key={c.label} className="xl:border-t xl:border-line">
                <Link href={c.href} className="flex items-center justify-between gap-4 py-3 text-sm hover:text-gold xl:py-2.5">
                  {c.label}
                  <span aria-hidden className="text-fg-subtle">
                    Ir
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {stats && (
        <>
          <section aria-labelledby="ahora" className="flex flex-col gap-3">
            <h2 id="ahora" className="display text-3xl">Ahora</h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {canSell && (
                <StatTile label="Por verificar" hint="Pagos reportados" href="/admin/pagos" dot="gold" tone={stats.live.reportedPaid > 0 ? "alert" : undefined}>
                  <BigCount value={stats.live.reportedPaid} />
                </StatTile>
              )}
              {canSell && (
                <StatTile label="Esperando pago" hint="Aún sin pagar" href="/admin/pedidos?vista=pago" dot="warning">
                  <BigCount value={stats.live.awaitingPayment} />
                </StatTile>
              )}
              <StatTile label="En cocina" hint="Preparándose" href="/admin/pedidos?vista=cocina" dot="primary">
                <BigCount value={stats.live.inKitchen} />
              </StatTile>
              <StatTile label="Listos o en camino" hint="Por retirar o entregar" href="/admin/pedidos?vista=cocina" dot="success">
                <BigCount value={stats.live.onTheWay} />
              </StatTile>
            </div>
          </section>

          {canSell && (
            <>
              <section aria-labelledby="hoy" className="flex flex-col gap-3">
                <h2 id="hoy" className="display text-3xl">Hoy</h2>
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <StatTile label="Ventas de hoy" hint="Pagos aprobados" className="col-span-2 sm:col-span-1">
                    <MoneyLines value={stats.today.revenue} />
                  </StatTile>
                  <StatTile label="Pedidos vendidos">
                    <BigCount value={stats.today.sold} />
                  </StatTile>
                  <StatTile label="Pedidos recibidos" hint="Incluye los que esperan pago">
                    <BigCount value={stats.today.orders} />
                  </StatTile>
                  <StatTile label="Ticket promedio" className="col-span-2 sm:col-span-1">
                    <MoneyLines value={stats.today.avgTicket} size="md" />
                  </StatTile>
                </div>
              </section>

              <section aria-labelledby="mes" className="flex flex-col gap-3">
                <h2 id="mes" className="display text-3xl">Últimos 30 días</h2>
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <StatTile label="Ventas" hint="USD y Bs. por separado" className="col-span-2 sm:col-span-1">
                    <MoneyLines value={stats.month.revenue} />
                  </StatTile>
                  <StatTile label="Pedidos vendidos" hint={`${stats.month.cancelled} cancelados de ${stats.month.orders} recibidos`}>
                    <BigCount value={stats.month.sold} />
                  </StatTile>
                  <StatTile label="Clientes distintos" hint="Por número de teléfono">
                    <BigCount value={stats.month.customers} />
                  </StatTile>
                  <StatTile label="Ticket promedio" className="col-span-2 sm:col-span-1">
                    <MoneyLines value={stats.month.avgTicket} size="md" />
                  </StatTile>
                </div>

                <div className="grid gap-3 lg:grid-cols-[2fr_1fr]">
                  <div className="flex flex-col gap-3 rounded-card bg-surface p-5 ring-1 ring-line">
                    <h3 className="font-bold">Pedidos vendidos por día · últimos 14 días</h3>
                    <DailyBars data={stats.daily} />
                  </div>
                  <div className="flex flex-col gap-3 rounded-card bg-surface p-5 ring-1 ring-line">
                    <h3 className="font-bold">Platos más vendidos</h3>
                    <RankBars items={stats.topProducts.map((p) => ({ name: p.name, value: p.quantity }))} unit="uds." />
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-3">
                  <div className="flex flex-col gap-3 rounded-card bg-surface p-5 ring-1 ring-line">
                    <h3 className="font-bold">Métodos de pago</h3>
                    <RankBars items={stats.paymentMethods.map((m) => ({ name: m.name, value: m.count }))} unit="pedidos" />
                  </div>
                  <div className="flex flex-col gap-3 rounded-card bg-surface p-5 ring-1 ring-line">
                    <h3 className="font-bold">Entrega</h3>
                    <RankBars items={[{ name: "Delivery", value: stats.month.delivery }, { name: "Retiro en el local", value: stats.month.pickup }].filter((x) => x.value > 0)} unit="pedidos" />
                  </div>
                  <div className="flex flex-col gap-2 rounded-card bg-surface p-5 ring-1 ring-line">
                    <h3 className="font-bold">Menú</h3>
                    <p className="text-sm text-fg-muted">
                      <span className="text-2xl font-extrabold tabular-nums text-fg">{stats.catalog.available}</span> de {stats.catalog.products} platos disponibles hoy
                    </p>
                    <p className="text-sm text-fg-muted">{stats.catalog.categories} categorías visibles</p>
                    {staff.roles.includes("admin") && (
                      <Link href="/admin/productos" className="mt-auto text-sm font-bold text-gold hover:underline">
                        Ir a Productos
                      </Link>
                    )}
                  </div>
                </div>
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}
