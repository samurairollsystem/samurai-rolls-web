"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getPublicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type LoginState = { error?: string };

const schema = z.object({
  email: z.email("Escribe un correo válido."),
  password: z.string().min(6, "La contraseña tiene al menos 6 caracteres."),
  next: z.string().optional(),
});

/** Solo rutas internas del panel: evita redirecciones abiertas (?next=https://…). */
function safeNext(next: string | undefined): string {
  return next && next.startsWith("/admin") && !next.startsWith("//") ? next : "/admin";
}

export async function signIn(_prev: LoginState, formData: FormData): Promise<LoginState> {
  if (!getPublicEnv()) return { error: "Supabase aún no está conectado." };

  const parsed = schema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    next: formData.get("next") ?? undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa los datos." };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  // Mensaje genérico: no revela si el correo existe
  if (error) return { error: "Correo o contraseña incorrectos." };

  redirect(safeNext(parsed.data.next));
}

export async function signOut() {
  if (getPublicEnv()) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }
  redirect("/login");
}
