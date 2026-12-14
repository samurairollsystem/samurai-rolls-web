import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ButtonLink } from "@/components/ui/button";
import { getPublicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "Cambiar contraseña", robots: { index: false, follow: false } };

async function Body() {
  await connection();
  if (!getPublicEnv()) return null;
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <div className="flex flex-col items-start gap-4">
        <p className="text-fg-muted">El enlace expiró o ya se usó. Solicita uno nuevo.</p>
        <ButtonLink href="/recuperar">Recuperar contraseña</ButtonLink>
      </div>
    );
  }
  return (
    <>
      <p className="text-sm text-fg-muted">
        Cuenta: <strong className="text-fg">{user.email}</strong>
      </p>
      <PasswordForm />
    </>
  );
}

export default function ChangePasswordPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-8 px-5 py-16">
      <h1 className="display text-5xl">Cambiar contraseña</h1>
      <Suspense fallback={<p className="text-sm text-fg-muted">Comprobando…</p>}>
        <Body />
      </Suspense>
      <Link href="/admin" className="text-sm font-bold text-gold hover:underline">
        Volver al panel
      </Link>
    </main>
  );
}
