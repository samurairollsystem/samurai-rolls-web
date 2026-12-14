import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ButtonLink } from "@/components/ui/button";
import { SetupNotice } from "@/components/admin/setup-notice";
import { getPublicEnv, getServerEnv } from "@/lib/env";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { SetupForm } from "./setup-form";

export const metadata: Metadata = { title: "Configuración inicial", robots: { index: false, follow: false } };

/** Se evalúa en cada visita: en cuanto existe un admin, la pantalla se cierra sola. */
async function SetupBody() {
  await connection();
  const server = getServerEnv();
  const supabase = createSupabasePublicClient();
  if (!supabase || !server?.SUPABASE_SECRET_KEY) return <SetupNotice />;

  const { data: hasAdmin, error } = await supabase.rpc("has_any_admin");
  if (error) {
    return (
      <p role="alert" className="text-sm text-danger">
        No se pudo consultar la base de datos. ¿Ya aplicaste las migraciones? ({error.message})
      </p>
    );
  }
  if (hasAdmin) {
    return (
      <div className="flex flex-col items-start gap-4">
        <p className="text-fg-muted">
          La tienda ya tiene un administrador, así que esta pantalla está deshabilitada. El personal nuevo lo crea un
          administrador desde el panel.
        </p>
        <ButtonLink href="/login">Iniciar sesión</ButtonLink>
      </div>
    );
  }
  if (!server.SETUP_TOKEN) {
    return (
      <p className="text-sm text-warning">
        Para continuar, agrega la variable SETUP_TOKEN (mínimo 24 caracteres) en el servidor y vuelve a cargar esta página.
      </p>
    );
  }
  return <SetupForm />;
}

export default function SetupPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-8 px-5 py-16">
      <div className="flex flex-col gap-2">
        <h1 className="display text-5xl">Configuración inicial</h1>
        <p className="text-sm text-fg-muted">Crea el primer administrador de la tienda. Solo funciona una vez.</p>
      </div>
      {getPublicEnv() ? (
        <Suspense fallback={<p className="text-sm text-fg-muted">Comprobando…</p>}>
          <SetupBody />
        </Suspense>
      ) : (
        <SetupNotice compact />
      )}
    </main>
  );
}
