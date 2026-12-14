import type { Metadata } from "next";
import Link from "next/link";
import { AdminMobileNav, AdminSidebarNav } from "@/components/admin/admin-nav";
import { Wordmark } from "@/components/layout/wordmark";

export const metadata: Metadata = {
  title: { default: "Panel", template: "%s · Panel" },
  robots: { index: false, follow: false },
};

/**
 * Layout del panel administrativo.
 * IMPORTANTE: en la Fase 1 el panel no tiene autenticación. La fase de
 * Auth agregará proxy.ts + verificación de rol en servidor y RLS.
 */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="flex min-h-full flex-1 flex-col md:flex-row">
      <aside className="bg-ink text-paper md:sticky md:top-0 md:h-dvh md:w-64 md:shrink-0 md:overflow-y-auto">
        <div className="flex items-center justify-between px-4 py-4 md:px-5 md:py-6">
          <Wordmark href="/admin" inverted />
        </div>
        <div className="md:hidden">
          <AdminMobileNav />
        </div>
        <div className="hidden px-2 pb-8 md:block">
          <AdminSidebarNav />
          <Link href="/" className="mt-8 block px-3 text-xs text-paper/50 hover:text-paper/80">
            Ver tienda
          </Link>
        </div>
      </aside>
      <div className="flex flex-1 flex-col">
        <p role="status" className="border-b border-warning/30 bg-warning-soft px-5 py-2 text-xs text-warning sm:px-8">
          Vista previa sin inicio de sesión. El acceso por roles se activa en la fase de autenticación.
        </p>
        <main className="flex-1 px-5 py-8 sm:px-8">{children}</main>
      </div>
    </div>
  );
}
