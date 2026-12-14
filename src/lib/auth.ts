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

type AuthState =
  | { kind: "anon" }
  /** Hay sesión pero no se pudieron leer los roles (p. ej. faltan permisos en la base). */
  | { kind: "db-error" }
  /** Hay sesión pero el usuario no tiene ningún rol del personal. */
  | { kind: "no-role" }
  | { kind: "staff"; session: StaffSession };

async function getAuthState(): Promise<AuthState> {
  if (!getPublicEnv()) return { kind: "anon" };
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { kind: "anon" };

  const [{ data: roleRows, error: rolesError }, { data: profile }] = await Promise.all([
    supabase.from("user_roles").select("role").eq("user_id", user.id),
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
  ]);
  if (rolesError) {
    // Se registra en los logs del servidor (Vercel → Logs) sin datos sensibles.
    console.error("[auth] No se pudieron leer los roles:", rolesError.code, rolesError.message);
    return { kind: "db-error" };
  }
  const roles = STAFF_ROLES.filter((r) => roleRows?.some((x) => x.role === r));
  if (roles.length === 0) return { kind: "no-role" };

  return {
    kind: "staff",
    session: { userId: user.id, email: user.email ?? "", fullName: profile?.full_name ?? "", roles, role: roles[0] },
  };
}

/** Personal autenticado con al menos un rol, o null. */
export async function getStaffSession(): Promise<StaffSession | null> {
  const state = await getAuthState();
  return state.kind === "staff" ? state.session : null;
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
  const state = await getAuthState();
  if (state.kind === "anon") redirect("/login");
  // Con sesión pero sin rol (o sin permisos en la base): volver a /login sin
  // explicación parecía un fallo de contraseña. Ahora se dice qué pasa.
  if (state.kind === "db-error") redirect("/login?error=permisos");
  if (state.kind === "no-role") redirect("/login?error=sin-rol");
  const session = state.session;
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
