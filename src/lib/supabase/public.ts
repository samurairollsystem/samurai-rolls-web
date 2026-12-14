import "server-only";

import { createClient } from "@supabase/supabase-js";
import { getPublicEnv } from "@/lib/env";
import type { Database } from "@/types/database";

/**
 * Cliente anónimo y sin sesión para lecturas públicas cacheadas
 * (catálogo, marca). No lee cookies, por eso puede vivir dentro de
 * `'use cache'`. RLS limita lo que devuelve a contenido público.
 */
export function createSupabasePublicClient() {
  const env = getPublicEnv();
  if (!env) return null;
  return createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
