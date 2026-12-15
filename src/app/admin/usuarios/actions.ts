"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/components/admin/form/fields";
import { fieldErrorsOf } from "@/lib/admin-form";
import { authorizeAction } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { StaffRole } from "@/types/auth";

/** Roles que se pueden asignar desde el panel (repartidor: etapa 3). */
const ASSIGNABLE = ["admin", "cashier", "kitchen"] as const;
const BAN_FOREVER = "876000h"; // ~100 años: Supabase no tiene «para siempre»

function readRoles(formData: FormData): StaffRole[] {
  return [...new Set(formData.getAll("roles").map(String))].filter((r): r is (typeof ASSIGNABLE)[number] =>
    (ASSIGNABLE as readonly string[]).includes(r),
  );
}

const createSchema = z.object({
  fullName: z.string().trim().min(2, "Escribe el nombre.").max(120),
  email: z.email("Correo no válido.").transform((v) => v.toLowerCase()),
  password: z.string().min(12, "Mínimo 12 caracteres.").max(72),
});

export async function createStaffUser(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await authorizeAction(["admin"]);
  if ("error" in me) return { error: me.error };
  const parsed = createSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Revisa los campos marcados.", fieldErrors: fieldErrorsOf(parsed.error) };
  const roles = readRoles(formData);
  if (roles.length === 0) return { error: "Elige al menos un rol.", fieldErrors: { roles: "Elige al menos un rol." } };

  let admin;
  try {
    admin = createSupabaseAdminClient();
  } catch {
    return { error: "Falta SUPABASE_SECRET_KEY en el servidor." };
  }
  const { data, error } = await admin.auth.admin.createUser({
    email: parsed.data.email,
    password: parsed.data.password,
    email_confirm: true,
    user_metadata: { full_name: parsed.data.fullName },
  });
  if (error || !data.user) {
    const exists = error?.message?.toLowerCase().includes("already");
    return exists
      ? { error: "Ya existe un usuario con ese correo.", fieldErrors: { email: "Ese correo ya está registrado." } }
      : { error: "No se pudo crear el usuario." };
  }

  // Los roles los asigna el admin con SU sesión: RLS registra quién los dio
  const supabase = await createSupabaseServerClient();
  const { error: rolesError } = await supabase.from("user_roles").insert(roles.map((role) => ({ user_id: data.user.id, role })));
  if (rolesError) {
    await admin.auth.admin.deleteUser(data.user.id); // no dejar cuentas sin rol
    return { error: "No se pudieron asignar los roles. No se creó el usuario." };
  }
  revalidatePath("/admin/usuarios");
  return { ok: true, id: data.user.id };
}

export async function updateStaffRoles(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await authorizeAction(["admin"]);
  if ("error" in me) return { error: me.error };
  const userId = String(formData.get("userId"));
  if (!z.uuid().safeParse(userId).success) return { error: "Usuario no válido." };
  if (userId === me.userId) return { error: "No puedes cambiar tus propios roles." };
  const wanted = readRoles(formData);
  if (wanted.length === 0) return { error: "Elige al menos un rol, o desactiva el usuario." };

  const supabase = await createSupabaseServerClient();
  const { data: current } = await supabase.from("user_roles").select("role").eq("user_id", userId);
  const have = (current ?? []).map((r) => r.role as StaffRole);
  const add = wanted.filter((r) => !have.includes(r));
  const remove = have.filter((r) => !wanted.includes(r) && (ASSIGNABLE as readonly string[]).includes(r));
  if (add.length) {
    const { error } = await supabase.from("user_roles").insert(add.map((role) => ({ user_id: userId, role })));
    if (error) return { error: "No se pudieron asignar los roles." };
  }
  if (remove.length) {
    const { error } = await supabase.from("user_roles").delete().eq("user_id", userId).in("role", remove);
    if (error) return { error: "No se pudieron quitar los roles." };
  }
  const fullName = String(formData.get("fullName") ?? "").trim().slice(0, 120);
  if (fullName) await supabase.from("profiles").update({ full_name: fullName }).eq("id", userId);

  revalidatePath("/admin/usuarios");
  return { ok: true };
}

/** Desactivar bloquea el acceso y retira los roles; nada se borra. */
export async function setStaffActive(userId: string, active: boolean): Promise<FormState> {
  const me = await authorizeAction(["admin"]);
  if ("error" in me) return { error: me.error };
  if (!z.uuid().safeParse(userId).success) return { error: "Usuario no válido." };
  if (userId === me.userId) return { error: "No puedes desactivar tu propia cuenta." };
  let admin;
  try {
    admin = createSupabaseAdminClient();
  } catch {
    return { error: "Falta SUPABASE_SECRET_KEY en el servidor." };
  }
  const { error } = await admin.auth.admin.updateUserById(userId, { ban_duration: active ? "none" : BAN_FOREVER });
  if (error) return { error: "No se pudo cambiar el acceso." };
  if (!active) {
    // Sin roles, aunque tuviera una sesión abierta, RLS ya no le deja ver nada
    const supabase = await createSupabaseServerClient();
    await supabase.from("user_roles").delete().eq("user_id", userId);
  }
  revalidatePath("/admin/usuarios");
  return { ok: true };
}

const passwordSchema = z.string().min(12, "Mínimo 12 caracteres.").max(72);

export async function resetStaffPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await authorizeAction(["admin"]);
  if ("error" in me) return { error: me.error };
  const userId = String(formData.get("userId"));
  if (!z.uuid().safeParse(userId).success) return { error: "Usuario no válido." };
  if (userId === me.userId) return { error: "Para tu propia clave usa «Cambiar contraseña»." };
  const pw = passwordSchema.safeParse(String(formData.get("password") ?? ""));
  if (!pw.success) return { error: pw.error.issues[0]?.message ?? "Contraseña no válida." };
  let admin;
  try {
    admin = createSupabaseAdminClient();
  } catch {
    return { error: "Falta SUPABASE_SECRET_KEY en el servidor." };
  }
  const { error } = await admin.auth.admin.updateUserById(userId, { password: pw.data });
  return error ? { error: "No se pudo cambiar la contraseña." } : { ok: true };
}
