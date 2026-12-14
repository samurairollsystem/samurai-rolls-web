"use server";

/**
 * Configuración inicial: crea el PRIMER administrador.
 * ---------------------------------------------------------------
 * Protecciones:
 *   1. Exige SETUP_TOKEN (variable de servidor, nunca en el navegador),
 *      comparado en tiempo constante.
 *   2. La función SQL bootstrap_first_admin() solo la ejecuta service_role
 *      y falla si ya existe un administrador (se autodeshabilita).
 *   3. Si algo falla después de crear el usuario, se elimina (sin restos).
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getPublicEnv, getServerEnv } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export type SetupState = { error?: string };

const schema = z.object({
  token: z.string().min(1, "Escribe el token de configuración."),
  fullName: z.string().trim().min(2, "Escribe tu nombre.").max(120),
  email: z.email("Escribe un correo válido."),
  password: z.string().min(12, "La contraseña debe tener al menos 12 caracteres.").max(72),
});

function sameToken(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export async function setupFirstAdmin(_prev: SetupState, formData: FormData): Promise<SetupState> {
  const server = getServerEnv();
  if (!getPublicEnv() || !server?.SUPABASE_SECRET_KEY) {
    return { error: "Faltan las variables de Supabase en el servidor." };
  }
  if (!server.SETUP_TOKEN) {
    return { error: "La configuración inicial está desactivada (no hay SETUP_TOKEN en el servidor)." };
  }

  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa los datos." };
  const { token, fullName, email, password } = parsed.data;

  if (!sameToken(token, server.SETUP_TOKEN)) {
    // Pausa para frenar intentos por fuerza bruta
    await new Promise((r) => setTimeout(r, 1500));
    return { error: "El token de configuración no es correcto." };
  }

  const admin = createSupabaseAdminClient();
  const { data: exists } = await admin.rpc("has_any_admin");
  if (exists) return { error: "Ya existe un administrador. La configuración inicial está deshabilitada." };

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (createError || !created.user) {
    return { error: "No se pudo crear el usuario. ¿Ese correo ya está registrado?" };
  }

  const { error: bootstrapError } = await admin.rpc("bootstrap_first_admin", {
    p_user_id: created.user.id,
    p_full_name: fullName,
  });
  if (bootstrapError) {
    await admin.auth.admin.deleteUser(created.user.id);
    return { error: bootstrapError.message || "No se pudo asignar el rol de administrador." };
  }

  redirect("/login?setup=ok");
}
