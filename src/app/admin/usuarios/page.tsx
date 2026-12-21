import type { Metadata } from "next";
import Link from "next/link";
import { AutoSubmitSelect } from "@/components/admin/form/auto-submit-select";
import { Suspense } from "react";
import { Search } from "lucide-react";
import { RememberListUrl } from "@/components/admin/back-link";
import { buttonClasses } from "@/components/ui/button";
import { requireStaff } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { getServerEnv } from "@/lib/env";
import { listStaffUsers } from "@/services/admin/users.admin";
import { filterStaffUsers, parseStaffQuery, type StaffQuery } from "@/services/admin/users.query";
import { ROLE_LABELS, STAFF_ROLES } from "@/types/auth";
import { UsersEditor } from "./users-editor";

export const metadata: Metadata = { title: "Usuarios" };

/** URL de la lista con los filtros actuales y los cambios indicados. */
function listHref(query: StaffQuery, patch: Partial<StaffQuery>): string {
  const next = { ...query, ...patch };
  const params = new URLSearchParams();
  if (next.q) params.set("q", next.q);
  if (next.rol) params.set("rol", next.rol);
  if (next.estado) params.set("estado", next.estado);
  if (next.pagina > 1) params.set("pagina", String(next.pagina));
  const qs = params.toString();
  return qs ? `/admin/usuarios?${qs}` : "/admin/usuarios";
}

export default async function UsersPage({ searchParams }: PageProps<"/admin/usuarios">) {
  const staff = await requireStaff(["admin"]);
  if (!getServerEnv()?.SUPABASE_SECRET_KEY) {
    return <p className="mx-auto max-w-3xl rounded-panel bg-warning-soft p-6 text-warning">Falta SUPABASE_SECRET_KEY en las variables del servidor: sin ella no se pueden administrar usuarios.</p>;
  }
  const query = parseStaffQuery(await searchParams);
  const { users, truncated } = await listStaffUsers();
  const result = filterStaffUsers(users, query);
  const filtering = !!(query.q || query.rol || query.estado);

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6 xl:max-w-6xl">
      <Suspense fallback={null}>
        <RememberListUrl />
      </Suspense>
      <header className="flex flex-col gap-2">
        <h1 className="display page-title xl:text-5xl">Usuarios</h1>
        <p className="max-w-[64ch] text-fg-muted">
          Crea las cuentas del personal y elige su rol: cada persona solo ve las funciones de su rol. Desactivar una cuenta le quita el acceso sin borrar su historial.
        </p>
      </header>

      {/* Búsqueda y filtros: formulario GET, funciona aun sin JavaScript */}
      <form role="search" action="/admin/usuarios" className="grid gap-3 rounded-panel bg-surface p-4 ring-1 ring-line sm:grid-cols-[1fr_11rem_11rem_auto] sm:items-end">
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          Buscar
          <span className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
            <input type="search" name="q" defaultValue={query.q} placeholder="Nombre o correo" className="field pl-9 font-normal" />
          </span>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          Rol
          <AutoSubmitSelect name="rol" defaultValue={query.rol} className="field font-normal">
            <option value="">Todos</option>
            {STAFF_ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
            <option value="sin-rol">Sin rol</option>
          </AutoSubmitSelect>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          Estado
          <AutoSubmitSelect name="estado" defaultValue={query.estado} className="field font-normal">
            <option value="">Todos</option>
            <option value="activos">Activos</option>
            <option value="desactivados">Desactivados</option>
          </AutoSubmitSelect>
        </label>
        <div className="flex gap-2">
          <button type="submit" className={buttonClasses({ variant: "secondary" })}>
            Buscar
          </button>
          {filtering && (
            <Link href="/admin/usuarios" className={buttonClasses({ variant: "ghost" })}>
              Limpiar
            </Link>
          )}
        </div>
      </form>

      {truncated && (
        <p role="alert" className="rounded-card bg-warning-soft p-3 text-sm text-warning">
          Hay más cuentas de las que se pueden mostrar de una vez. Usa la búsqueda para encontrar a una persona.
        </p>
      )}

      <UsersEditor
        summary={
          <p className="text-sm text-fg-muted" aria-live="polite">
            {result.total === users.length
              ? `${users.length} ${users.length === 1 ? "usuario" : "usuarios"}`
              : `${result.total} de ${users.length} usuarios coinciden`}
            {result.pages > 1 && ` · página ${result.page} de ${result.pages}`}
          </p>
        }
        users={result.items}
        myId={staff.userId} emptyText={filtering ? "Ningún usuario coincide con la búsqueda o los filtros." : "Todavía no hay usuarios."} />

      {result.pages > 1 && (
        <nav aria-label="Páginas de usuarios" className="flex flex-wrap items-center justify-between gap-3">
          <PageLink href={listHref(query, { pagina: result.page - 1 })} disabled={result.page <= 1}>
            ‹ Anterior
          </PageLink>
          <span className="text-sm text-fg-muted">
            Página {result.page} de {result.pages}
          </span>
          <PageLink href={listHref(query, { pagina: result.page + 1 })} disabled={result.page >= result.pages}>
            Siguiente ›
          </PageLink>
        </nav>
      )}
    </div>
  );
}

function PageLink({ href, disabled, children }: { href: string; disabled: boolean; children: React.ReactNode }) {
  if (disabled) {
    return (
      <span aria-disabled="true" className={cn(buttonClasses({ variant: "secondary" }), "pointer-events-none opacity-40")}>
        {children}
      </span>
    );
  }
  return (
    <Link href={href} className={buttonClasses({ variant: "secondary" })}>
      {children}
    </Link>
  );
}
