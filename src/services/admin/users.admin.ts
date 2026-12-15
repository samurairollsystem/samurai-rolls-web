import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { STAFF_ROLES, type StaffRole } from "@/types/auth";

export type StaffUser = {
  id: string;
  email: string;
  fullName: string;
  roles: StaffRole[];
  active: boolean;
  lastSignInAt: string | null;
  createdAt: string;
};

/**
 * Personal del local. Los correos y el estado de acceso vienen de Supabase
 * Auth (requiere la clave secreta: solo en servidor y tras verificar que
 * quien pide es admin); nombres y roles, de las tablas con RLS.
 */
export async function listStaffUsers(): Promise<StaffUser[]> {
  const admin = createSupabaseAdminClient();
  const supabase = await createSupabaseServerClient();
  const [{ data: auth, error }, { data: profiles }, { data: roles }] = await Promise.all([
    admin.auth.admin.listUsers({ page: 1, perPage: 200 }),
    supabase.from("profiles").select("id, full_name"),
    supabase.from("user_roles").select("user_id, role"),
  ]);
  if (error) throw new Error(`No se pudieron leer los usuarios: ${error.message}`);
  const names = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));
  const now = Date.now();
  return auth.users
    .map((u) => ({
      id: u.id,
      email: u.email ?? "",
      fullName: names.get(u.id) ?? "",
      roles: STAFF_ROLES.filter((r) => (roles ?? []).some((x) => x.user_id === u.id && x.role === r)),
      active: !(u.banned_until && new Date(u.banned_until).getTime() > now),
      lastSignInAt: u.last_sign_in_at ?? null,
      createdAt: u.created_at,
    }))
    .sort((a, b) => Number(b.active) - Number(a.active) || a.email.localeCompare(b.email));
}
