"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getPublicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type PasswordState = { error?: string };

const schema = z
  .object({
    password: z.string().min(12, "La contraseña debe tener al menos 12 caracteres.").max(72, "Máximo 72 caracteres."),
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, { message: "Las contraseñas no coinciden.", path: ["confirm"] });

/** Cambia la contraseña del usuario con sesión activa (normal o abierta por el enlace del correo). */
export async function updatePassword(_prev: PasswordState, formData: FormData): Promise<PasswordState> {
  if (!getPublicEnv()) return { error: "Supabase aún no está conectado." };

  const parsed = schema.safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa la contraseña." };

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "El enlace expiró. Solicita uno nuevo desde «¿Olvidaste tu contraseña?»." };

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") return { error: "La contraseña nueva debe ser distinta de la anterior." };
    if (error.code === "weak_password") return { error: "Esa contraseña es demasiado débil. Usa una más larga o variada." };
    return { error: "No se pudo cambiar la contraseña. Inténtalo de nuevo." };
  }

  redirect("/admin?password=ok");
}
