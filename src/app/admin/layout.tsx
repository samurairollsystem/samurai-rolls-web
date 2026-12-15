import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { KeyRound, LogOut } from "lucide-react";
import { AdminMobileNav, AdminSidebarNav } from "@/components/admin/admin-nav";
import { SetupNotice } from "@/components/admin/setup-notice";
import { BrandMark } from "@/components/layout/brand-mark";
import { requireStaff } from "@/lib/auth";
import { getPublicEnv } from "@/lib/env";
import { getSiteSettings } from "@/services/site.service";
import { ROLE_LABELS } from "@/types/auth";
import { signOut } from "../login/actions";

export const metadata: Metadata = {
  title: { default: "Panel", template: "%s · Panel" },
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

  return (
    <div className="flex min-h-full flex-1 flex-col md:flex-row">
      <aside className="border-b border-line bg-surface md:sticky md:top-0 md:h-dvh md:w-64 md:shrink-0 md:overflow-y-auto md:border-b-0 md:border-r">
        <div className="flex items-center justify-between gap-3 px-4 py-4 md:px-5 md:py-6">
          <BrandMark settings={settings} href="/admin" />
          <div className="flex gap-2 md:hidden">
            <Link
              href="/"
              target="_blank"
              className="inline-flex h-10 items-center rounded-control px-3 text-sm font-bold text-fg-muted ring-1 ring-inset ring-line-strong"
            >
              Tienda
            </Link>
            <Link
              href="/cambiar-contrasena"
              className="inline-flex size-10 items-center justify-center rounded-control text-fg-muted ring-1 ring-inset ring-line-strong"
            >
              <KeyRound className="size-4" aria-hidden />
              <span className="sr-only">Cambiar contraseña</span>
            </Link>
            <form action={signOut}>
              <button
                type="submit"
                className="inline-flex size-10 items-center justify-center rounded-control text-fg-muted ring-1 ring-inset ring-line-strong"
              >
                <LogOut className="size-4" aria-hidden />
                <span className="sr-only">Cerrar sesión</span>
              </button>
            </form>
          </div>
        </div>
        <div className="md:hidden">
          <AdminMobileNav roles={staff.roles} />
        </div>
        <div className="hidden flex-col gap-8 px-2 pb-8 md:flex">
          <AdminSidebarNav roles={staff.roles} />
          <div className="flex flex-col gap-2 border-t border-line px-3 pt-4 text-xs text-fg-subtle">
            <span className="truncate text-fg-muted">
              {staff.fullName || staff.email}
            </span>
            <span>{staff.roles.map((r) => ROLE_LABELS[r]).join(", ")}</span>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
              <Link href="/" target="_blank" className="hover:text-fg">
                Ver tienda
              </Link>
              <Link href="/cambiar-contrasena" className="hover:text-fg">
                Cambiar contraseña
              </Link>
              <form action={signOut}>
                <button type="submit" className="hover:text-fg">
                  Cerrar sesión
                </button>
              </form>
            </div>
          </div>
        </div>
      </aside>
      <main className="flex-1 px-5 py-8 sm:px-8">{children}</main>
    </div>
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
