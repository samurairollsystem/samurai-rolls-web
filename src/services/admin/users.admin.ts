import "server-only";

import type { User } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { STAFF_ROLES } from "@/types/auth";
import type { StaffUser } from "./users.query";

export type { StaffUser };

/** Usuarios por página al leer Supabase Auth (máximo que admite la API). */
const AUTH_PAGE_SIZE = 1000;
/** Tope de seguridad: 50 000 cuentas. Si se alcanza, se avisa en vez de cortar en silencio. */
const AUTH_MAX_PAGES = 50;

export type StaffUserList = { users: StaffUser[]; truncated: boolean };

/**
 * Personal del local. Los correos y el estado de acceso vienen de Supabase
 * Auth (requiere la clave secreta: solo en servidor y tras verificar que
 * quien pide es admin); nombres y roles, de las tablas con RLS.
 * Recorre TODAS las páginas de Auth (antes se cortaba en 200 sin avisar).
 */
export async function listStaffUsers(): Promise<StaffUserList> {
  const admin = createSupabaseAdminClient();
  const supabase = await createSupabaseServerClient();

  const authUsers: User[] = [];
  let truncated = false;
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: AUTH_PAGE_SIZE });
    if (error) throw new Error(`No se pudieron leer los usuarios: ${error.message}`);
    authUsers.push(...data.users);
    if (data.users.length < AUTH_PAGE_SIZE) break;
    if (page >= AUTH_MAX_PAGES) {
      truncated = true;
      break;
    }
  }

  const [{ data: profiles }, { data: roles }] = await Promise.all([
    supabase.from("profiles").select("id, full_name"),
    supabase.from("user_roles").select("user_id, role"),
  ]);
  const names = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));
  const rolesByUser = new Map<string, Set<string>>();
  for (const r of roles ?? []) {
    if (!rolesByUser.has(r.user_id)) rolesByUser.set(r.user_id, new Set());
    rolesByUser.get(r.user_id)!.add(r.role);
  }
  const now = Date.now();
  const users = authUsers
    .map((u) => ({
      id: u.id,
      email: u.email ?? "",
      fullName: names.get(u.id) ?? "",
      roles: STAFF_ROLES.filter((r) => rolesByUser.get(u.id)?.has(r)),
      active: !(u.banned_until && new Date(u.banned_until).getTime() > now),
      lastSignInAt: u.last_sign_in_at ?? null,
      createdAt: u.created_at,
    }))
    .sort((a, b) => Number(b.active) - Number(a.active) || a.email.localeCompare(b.email));
  return { users, truncated };
}
