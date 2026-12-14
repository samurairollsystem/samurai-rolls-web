import "server-only";

import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getPublicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { STAFF_ROLES, type StaffRole } from "@/types/auth";

export type StaffSession = {
  userId: string;
  email: string;
  fullName: string;
  /** Todos los roles del usuario (tabla user_roles) */
  roles: StaffRole[];
  /** Rol principal para la interfaz: admin > cashier > kitchen > driver */
  role: StaffRole;
};

/** Personal autenticado con al menos un rol, o null. */
export async function getStaffSession(): Promise<StaffSession | null> {
  if (!getPublicEnv()) return null;
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: roleRows }, { data: profile }] = await Promise.all([
    supabase.from("user_roles").select("role").eq("user_id", user.id),
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
  ]);
  const roles = STAFF_ROLES.filter((r) => roleRows?.some((x) => x.role === r));
  if (roles.length === 0) return null;

  return { userId: user.id, email: user.email ?? "", fullName: profile?.full_name ?? "", roles, role: roles[0] };
}

export function hasAnyRole(session: StaffSession, roles: StaffRole[]): boolean {
  return session.roles.some((r) => roles.includes(r));
}

/**
 * Guarda de servidor para páginas y acciones del panel.
 * Sin sesión → /login. Sin el rol requerido → /admin/sin-acceso.
 * (La base de datos vuelve a comprobarlo con RLS: esto es la primera barrera.)
 */
export async function requireStaff(roles?: StaffRole[]): Promise<StaffSession> {
  // El panel siempre se genera en el momento de la petición (sesión, roles y
  // la hora que usa Supabase para validar el token): nunca se prerenderiza.
  await connection();
  const session = await getStaffSession();
  if (!session) redirect("/login");
  if (roles && !hasAnyRole(session, roles)) redirect("/admin/sin-acceso");
  return session;
}

/** Variante para Server Actions: devuelve un error en vez de redirigir. */
export async function authorizeAction(roles: StaffRole[]): Promise<StaffSession | { error: string }> {
  const session = await getStaffSession();
  if (!session) return { error: "Tu sesión expiró. Vuelve a iniciar sesión." };
  if (!hasAnyRole(session, roles)) return { error: "Tu rol no tiene permiso para esta acción." };
  return session;
}
