import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { adminGroups, adminModules, type AdminModule } from "@/config/navigation";
import { ROLE_LABELS } from "@/types/auth";

export const metadata = { title: "Dashboard" };

const groupOrder = Object.keys(adminGroups) as AdminModule["group"][];

export default function AdminDashboardPage() {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-10">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-4xl font-medium text-ink">Dashboard</h1>
        <p className="max-w-[60ch] text-ink-soft">
          Las métricas del día aparecerán aquí cuando haya pedidos reales. Mientras tanto, este es el mapa de módulos del panel y
          quién tendrá acceso a cada uno.
        </p>
      </header>
      {groupOrder.map((group) => (
        <section key={group} aria-labelledby={`g-${group}`} className="flex flex-col gap-3">
          <h2 id={`g-${group}`} className="font-display text-xl text-ink">
            {adminGroups[group]}
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {adminModules
              .filter((m) => m.group === group)
              .map((m) => (
                <li key={m.slug}>
                  <Link
                    href={`/admin/${m.slug}`}
                    className="flex h-full flex-col gap-2 rounded-card bg-surface p-4 ring-1 ring-line hover:ring-ink-muted"
                  >
                    <span className="font-semibold text-ink">{m.label}</span>
                    <span className="text-sm leading-relaxed text-ink-soft">{m.description}</span>
                    <span className="mt-auto pt-1 text-xs text-ink-muted">{m.roles.map((r) => ROLE_LABELS[r]).join(", ")}</span>
                    {m.status === "planned" && <Badge className="self-start">Próxima fase</Badge>}
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
