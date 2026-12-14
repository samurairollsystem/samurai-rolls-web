import "server-only";

import { createClient } from "@supabase/supabase-js";
import { getPublicEnv, getServerEnv } from "@/lib/env";
import type { Database } from "@/types/database";

/**
 * Cliente con la clave SECRETA (rol service_role): salta RLS.
 * ---------------------------------------------------------------
 * Solo servidor. Se usa únicamente para operaciones que la base de datos
 * reserva a service_role, y que validan todo por dentro:
 *   · create_order()           checkout de invitados
 *   · bootstrap_first_admin()  configuración inicial (/setup)
 * Nunca para leer o escribir tablas en nombre del personal: para eso se
 * usa el cliente con la sesión del usuario (RLS aplica).
 */
export function createSupabaseAdminClient() {
  const pub = getPublicEnv();
  const server = getServerEnv();
  if (!pub || !server?.SUPABASE_SECRET_KEY) {
    throw new Error("Falta SUPABASE_SECRET_KEY en las variables de entorno del servidor.");
  }
  return createClient<Database>(pub.NEXT_PUBLIC_SUPABASE_URL, server.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
