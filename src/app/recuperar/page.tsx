import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SetupNotice } from "@/components/admin/setup-notice";
import { getPublicEnv } from "@/lib/env";
import { ResetRequestForm } from "./reset-request-form";

export const metadata: Metadata = { title: "Recuperar contraseña", robots: { index: false, follow: false } };

async function LinkError({ searchParams }: { searchParams: PageProps<"/recuperar">["searchParams"] }) {
  const { error } = await searchParams;
  if (error !== "enlace") return null;
  return (
    <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">
      El enlace no es válido o ya expiró. Solicita uno nuevo.
    </p>
  );
}

export default async function ResetRequestPage({ searchParams }: PageProps<"/recuperar">) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-8 px-5 py-16">
      <div className="flex flex-col gap-2">
        <h1 className="display text-5xl">Recuperar contraseña</h1>
        <p className="text-sm text-fg-muted">Te enviaremos un enlace para crear una contraseña nueva.</p>
      </div>
      <Suspense>
        <LinkError searchParams={searchParams} />
      </Suspense>
      {getPublicEnv() ? <ResetRequestForm /> : <SetupNotice compact />}
      <Link href="/login" className="text-sm font-bold text-gold hover:underline">
        Volver a iniciar sesión
      </Link>
    </main>
  );
}
