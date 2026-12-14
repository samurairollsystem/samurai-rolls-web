import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { adminGroups, adminModules, type AdminModule } from "@/config/navigation";
import { requireStaff } from "@/lib/auth";
import { getSiteSettings } from "@/services/site.service";
import { getOrderingConfig } from "@/services/ordering.service";
import { ROLE_LABELS } from "@/types/auth";

export const metadata = { title: "Dashboard" };

const groupOrder = Object.keys(adminGroups) as AdminModule["group"][];

export default async function AdminDashboardPage() {
  const [staff, settings, ordering] = await Promise.all([requireStaff(), getSiteSettings(), getOrderingConfig()]);
  const modules = adminModules.filter((m) => m.roles.some((r) => staff.roles.includes(r)));

  const checklist = [
    { done: !!settings.logo, label: "Subir el logotipo original", href: "/admin/configuracion" },
    { done: !!settings.heroImage, label: "Elegir la foto de portada", href: "/admin/configuracion" },
    { done: settings.contactConfirmed, label: "Confirmar WhatsApp, Instagram y zona de delivery", href: "/admin/configuracion" },
    { done: !!settings.favicon, label: "Subir el favicon", href: "/admin/configuracion" },
    { done: ordering.paymentMethods.length > 0, label: "Cargar los métodos de pago (Pago Móvil, transferencia, Binance)", href: "/admin/ventas" },
    { done: ordering.ordersEnabled, label: "Abrir la tienda para recibir pedidos", href: "/admin/ventas" },
  ];
  const pending = checklist.filter((c) => !c.done);

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-10">
      <header className="flex flex-col gap-2">
        <h1 className="display text-6xl">Hola{staff.fullName ? `, ${staff.fullName.split(" ")[0]}` : ""}</h1>
        <p className="text-fg-muted">
          {staff.roles.map((r) => ROLE_LABELS[r]).join(", ")} · Los pedidos nuevos y los pagos por verificar están en Pedidos.
        </p>
      </header>

      {staff.roles.includes("admin") && pending.length > 0 && (
        <section aria-labelledby="pendientes" className="flex flex-col gap-3 rounded-panel bg-surface p-5 ring-1 ring-gold/40 sm:p-6">
          <h2 id="pendientes" className="display text-3xl text-gold">
            Para dejar la tienda lista
          </h2>
          <ul className="flex flex-col divide-y divide-line">
            {pending.map((c) => (
              <li key={c.label}>
                <Link href={c.href} className="flex items-center justify-between gap-4 py-3 text-sm hover:text-gold">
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

      {groupOrder.map((group) => {
        const items = modules.filter((m) => m.group === group);
        if (!items.length) return null;
        return (
          <section key={group} aria-labelledby={`g-${group}`} className="flex flex-col gap-3">
            <h2 id={`g-${group}`} className="display text-3xl">
              {adminGroups[group]}
            </h2>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((m) => (
                <li key={m.slug}>
                  <Link href={`/admin/${m.slug}`} className="flex h-full flex-col gap-2 rounded-card bg-surface p-4 ring-1 ring-line hover:ring-gold/60">
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-bold text-fg">{m.label}</span>
                      {m.status === "ready" ? <Badge tone="success">Activo</Badge> : <Badge>Etapa {m.stage}</Badge>}
                    </span>
                    <span className="text-sm leading-relaxed text-fg-muted">{m.description}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
