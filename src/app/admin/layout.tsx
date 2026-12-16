import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { KeyRound, LogOut } from "lucide-react";
import { AdminMobileNav, AdminSidebarNav } from "@/components/admin/admin-nav";
import { UnsavedChangesProvider } from "@/components/admin/form/form-guard";
import { SetupNotice } from "@/components/admin/setup-notice";
import { environmentTitlePrefix } from "@/config/environment";
import { BrandMark } from "@/components/layout/brand-mark";
import { requireStaff } from "@/lib/auth";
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
  const accountLinks = (
    <div className="flex flex-col gap-1">
      <Link href="/" target="_blank" className="inline-flex min-h-11 items-center rounded-control px-2 text-fg-muted hover:bg-surface-2 hover:text-fg">
        Ver tienda
      </Link>
      <Link href="/cambiar-contrasena" className="inline-flex min-h-11 items-center gap-2 rounded-control px-2 text-fg-muted hover:bg-surface-2 hover:text-fg">
        <KeyRound className="size-4" aria-hidden /> Cambiar contraseña
      </Link>
      <form action={signOut}>
        <button type="submit" className="inline-flex min-h-11 w-full items-center gap-2 rounded-control px-2 text-left text-fg-muted hover:bg-surface-2 hover:text-fg">
          <LogOut className="size-4" aria-hidden /> Cerrar sesión
        </button>
      </form>
    </div>
  );

  return (
    <UnsavedChangesProvider>
      <div className="flex min-h-full flex-1 flex-col md:flex-row">
        <aside className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur md:h-dvh md:w-64 md:shrink-0 md:overflow-y-auto md:border-b-0 md:border-r md:bg-surface">
          <div className="flex items-center justify-between gap-3 px-4 py-3 md:px-5 md:py-6">
            <BrandMark settings={settings} href="/admin" />
          </div>
          <div className="md:hidden">
            <AdminMobileNav roles={staff.roles} account={account} footer={accountLinks} />
          </div>
          <div className="hidden flex-col gap-8 px-2 pb-8 md:flex">
            <AdminSidebarNav roles={staff.roles} />
            <div className="flex flex-col gap-2 border-t border-line px-3 pt-4 text-sm">
              <span className="truncate text-xs text-fg-subtle">{account}</span>
              {accountLinks}
            </div>
          </div>
        </aside>
        <main className="min-w-0 flex-1 px-5 py-6 sm:px-8 sm:py-8">{children}</main>
      </div>
    </UnsavedChangesProvider>
  );
}

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  if (!getPublicEnv()) {
    return (
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-6 px-5 py-16">
        <h1 className="display text-6xl">Panel</h1>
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
