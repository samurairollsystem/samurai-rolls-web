import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { AdminMobileNav, AdminSectionTitle, AdminSidebar } from "@/components/admin/admin-nav";
import { UnsavedChangesProvider } from "@/components/admin/form/form-guard";
import { SetupNotice } from "@/components/admin/setup-notice";
import { environmentTitlePrefix } from "@/config/environment";
import { SIDEBAR_COOKIE } from "@/config/navigation";
import { BrandMark } from "@/components/layout/brand-mark";
import { hasAnyRole, requireStaff } from "@/lib/auth";
import { NewOrderAlerts } from "@/components/admin/orders/new-order-alerts";
import { getPublicEnv } from "@/lib/env";
import { getSiteSettings } from "@/services/site.service";
import { ROLE_LABELS } from "@/types/auth";
import { signOut } from "../login/actions";

/** El panel nunca se indexa; en pruebas/desarrollo el título lleva el prefijo del entorno. */
export const metadata: Metadata = {
  title: { default: `${environmentTitlePrefix()}Panel`, template: `${environmentTitlePrefix()}%s · Panel` },
  robots: { index: false, follow: false },
};

/**
 * Layout del panel. Verifica la sesión y el rol EN SERVIDOR antes de
 * mostrar nada. Sin Supabase configurado, solo muestra la guía de conexión.
 */
async function AdminShell({ children }: { children: React.ReactNode }) {
  const [staff, settings] = await Promise.all([
    requireStaff(),
    getSiteSettings(),
  ]);

  const account = `${staff.fullName || staff.email} · ${staff.roles.map((r) => ROLE_LABELS[r]).join(", ")}`;
  // Preferencia de la barra lateral (escritorio), guardada en cookie: se pinta ya en su estado.
  const collapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === "collapsed";

  return (
    <UnsavedChangesProvider>
      <div className="flex min-h-full flex-1 flex-col md:flex-row">
        {/* Teléfono: una sola barra compacta con la marca y el botón de menú */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-line bg-surface/95 px-4 py-2 backdrop-blur md:hidden">
          <div className="min-w-0">
            <BrandMark settings={settings} href="/admin" />
          </div>
          <AdminMobileNav roles={staff.roles} account={account} signOutAction={signOut} />
        </header>
        {/* Tablet y escritorio: barra lateral contraíble */}
        <AdminSidebar
          roles={staff.roles}
          account={account}
          signOutAction={signOut}
          initialCollapsed={collapsed}
          brand={<BrandMark settings={settings} href="/admin" />}
        />
        {/* Avisos de pedido nuevo (sonido, aviso flotante y título): solo caja y administración */}
        {hasAnyRole(staff, ["admin", "cashier"]) && <NewOrderAlerts />}
        <main className="min-w-0 flex-1 px-5 py-6 sm:px-8 sm:py-8 xl:py-6">
          <AdminSectionTitle roles={staff.roles} />
          {children}
        </main>
      </div>
    </UnsavedChangesProvider>
  );
}

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  if (!getPublicEnv()) {
    return (
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-6 px-5 py-16">
        <h1 className="display page-title xl:text-5xl">Panel</h1>
        <SetupNotice />
      </main>
    );
  }
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center text-sm text-fg-muted">
          Verificando acceso…
        </div>
      }
    >
      <AdminShell>{children}</AdminShell>
    </Suspense>
  );
}
