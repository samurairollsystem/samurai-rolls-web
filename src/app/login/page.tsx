import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BrandMark } from "@/components/layout/brand-mark";
import { SetupNotice } from "@/components/admin/setup-notice";
import { getPublicEnv } from "@/lib/env";
import { getSiteSettings } from "@/services/site.service";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Acceso del personal", robots: { index: false, follow: false } };

async function LoginBody({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const { next, setup, error } = await searchParams;
  return (
    <div className="flex flex-col gap-4">
      {setup === "ok" && (
        <p role="status" className="rounded-control bg-success-soft px-3 py-2 text-sm text-success">
          Administrador creado. Ya puedes iniciar sesión.
        </p>
      )}
      {error === "permisos" && (
        <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">
          Tu contraseña es correcta, pero la base de datos no dejó leer tu rol. Falta aplicar los permisos:
          ejecuta <code>supabase/deploy/actualizar-1000-permisos.sql</code> en el SQL Editor de Supabase.
        </p>
      )}
      {error === "sin-rol" && (
        <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">
          Tu contraseña es correcta, pero esta cuenta no tiene ningún rol del personal asignado.
        </p>
      )}
      <LoginForm next={typeof next === "string" ? next : undefined} />
      <Link href="/recuperar" className="self-start text-sm font-bold text-gold hover:underline">
        ¿Olvidaste tu contraseña?
      </Link>
    </div>
  );
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const settings = await getSiteSettings();
  const configured = !!getPublicEnv();

  return (
    <main className="flex flex-1 items-center justify-center px-5 py-16">
      <div className="flex w-full max-w-sm flex-col gap-8">
        <BrandMark settings={settings} href="/" />
        <div className="flex flex-col gap-2">
          <h1 className="display text-5xl">Acceso del personal</h1>
          <p className="text-sm text-fg-muted">Panel de administración de {settings.businessName}.</p>
        </div>
        {configured ? (
          <Suspense>
            <LoginBody searchParams={searchParams} />
          </Suspense>
        ) : (
          <SetupNotice compact />
        )}
      </div>
    </main>
  );
}
